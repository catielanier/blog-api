import mongoose from "mongoose";

import type { AuthenticatedUser } from "../../middleware/authenticate.js";

import { AppError } from "../../shared/errors/app-error.js";

import { createPaginatedResponse } from "../../shared/dto/pagination.dto.js";

import {
  generateSlug,
  slugWithSuffix,
  isDuplicateKey,
} from "../../shared/utils/slug.js";

import { Post } from "../posts/post.model.js";

import { TagRepository } from "./tag.repository.js";

import { toTagDto, toTagSummaryDto } from "./dto/tag.dto.js";

import type { TagQueryDto, CreateTagDto, UpdateTagDto } from "./dto/tag.dto.js";

export class TagService {
  private readonly tags = new TagRepository();

  async listPublic(query: TagQueryDto) {
    const result = await this.tags.list(query, {
      publicOnly: true,

      ...(query.search ? { search: query.search } : {}),
    });

    return createPaginatedResponse(
      result.tags.map((tag) => toTagSummaryDto(tag, tag.postCount)),
      query,
      result.totalItems,
    );
  }

  async listManaged(query: TagQueryDto, auth: AuthenticatedUser) {
    const result = await this.tags.list(query, {
      publicOnly: false,

      ...(auth.role === "Admin" ? {} : { authorId: auth.id }),

      ...(query.search ? { search: query.search } : {}),
    });

    return createPaginatedResponse(
      result.tags.map((tag) => toTagSummaryDto(tag, tag.postCount)),
      query,
      result.totalItems,
    );
  }

  async getPublic(slug: string) {
    const tag = await this.tags.findPublicSummary(slug);

    if (!tag) {
      throw this.notFound();
    }

    return toTagSummaryDto(tag, tag.postCount);
  }

  async create(input: CreateTagDto) {
    const base = generateSlug(input.name, "tag");

    for (let attempt = 1; attempt <= 1000; attempt++) {
      const slug = slugWithSuffix(base, attempt);

      if (slug === "manage") {
        continue;
      }

      try {
        const tag = await this.tags.create(input.name, slug);

        return toTagDto(tag);
      } catch (error) {
        if (isDuplicateKey(error, "normalizedName")) {
          throw new AppError(
            409,
            "TAG_ALREADY_EXISTS",
            "A tag with this name already exists",
          );
        }

        if (isDuplicateKey(error, "slug")) {
          continue;
        }

        throw error;
      }
    }

    throw new AppError(
      409,
      "SLUG_UNAVAILABLE",
      "Could not generate a unique tag slug",
    );
  }

  async update(id: string, input: UpdateTagDto) {
    const tag = await this.tags.rename(id, input.name);

    if (!tag) {
      throw this.notFound();
    }

    return toTagDto(tag);
  }

  async delete(id: string): Promise<void> {
    await mongoose.connection.transaction(async (session) => {
      // Acquire a write on the tag before checking
      // whether articles reference it.
      const tag = await this.tags.delete(id, session);

      if (!tag) {
        throw this.notFound();
      }

      const referenced = await Post.exists({
        tags: tag._id,
      }).session(session);

      if (referenced) {
        throw new AppError(
          409,
          "TAG_IN_USE",
          "Remove this tag from its articles before deleting it",
        );
      }
    });
  }

  private notFound(): AppError {
    return new AppError(
      404,
      "TAG_NOT_FOUND",
      "The requested tag does not exist",
    );
  }
}
