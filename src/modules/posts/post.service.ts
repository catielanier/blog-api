import mongoose from "mongoose";

import type { QueryFilter } from "mongoose";

import type { AuthenticatedUser } from "../../middleware/authenticate.js";

import { requireOwnerOrAdmin } from "../../middleware/authorize.js";

import { AppError } from "../../shared/errors/app-error.js";

import { createPaginatedResponse } from "../../shared/dto/pagination.dto.js";

import {
  generateSlug,
  slugWithSuffix,
  isDuplicateKey,
} from "../../shared/utils/slug.js";

import { generateExcerpt } from "../../shared/utils/excerpt.js";

import { TagRepository } from "../tags/tag.repository.js";

import type { IPost } from "./post.model.js";

import { PostRepository, publicPostFilter } from "./post.repository.js";

import type { UpdatePostInput } from "./post.repository.js";

import type {
  CreatePostDto,
  UpdatePostDto,
  PostQueryDto,
  ManagePostQueryDto,
} from "./dto/post.dto.js";

import {
  toPostSummaryDto,
  toPostDetailDto,
  toManagedPostSummaryDto,
  toManagedPostDetailDto,
} from "./dto/post.dto.js";

export class PostService {
  private readonly posts = new PostRepository();

  private readonly tags = new TagRepository();

  async listPublic(query: PostQueryDto) {
    const filter = publicPostFilter();

    const found = await this.applyQueryFilters(filter, query);

    if (!found) {
      return createPaginatedResponse([], query, 0);
    }

    const result = await this.posts.findAll(filter, query);

    return createPaginatedResponse(
      result.posts.map(toPostSummaryDto),
      query,
      result.totalItems,
    );
  }

  async getPublic(slug: string) {
    const post = await this.posts.findDetail({
      ...publicPostFilter(),
      slug,
    });

    if (!post) {
      throw this.notFound();
    }

    return toPostDetailDto(post);
  }

  async getPublicById(id: string) {
    const post = await this.posts.findDetail({
      ...publicPostFilter(),
      _id: id,
    });

    if (!post) {
      throw this.notFound();
    }

    return toPostDetailDto(post);
  }

  async listManaged(query: ManagePostQueryDto, auth: AuthenticatedUser) {
    this.requireAuthor(auth);

    const filter: QueryFilter<IPost> = {
      deletedAt: null,
    };

    const found = await this.applyQueryFilters(filter, query);

    if (!found) {
      return createPaginatedResponse([], query, 0);
    }

    // Authors may only see their own articles.
    if (auth.role !== "Admin") {
      if (query.author && query.author.toLowerCase() !== auth.id) {
        return createPaginatedResponse([], query, 0);
      }

      filter.user = auth.id;
    }

    const now = new Date();

    if (query.status === "draft") {
      filter.status = "draft";
    }

    if (query.status === "scheduled") {
      filter.status = "published";

      filter.postDate = mongoose.trusted({
        $gt: now,
      });
    }

    if (query.status === "published") {
      filter.status = "published";

      filter.postDate = mongoose.trusted({
        $lte: now,
      });
    }

    const result = await this.posts.findAll(filter, query);

    return createPaginatedResponse(
      result.posts.map(toManagedPostSummaryDto),
      query,
      result.totalItems,
    );
  }

  async getManaged(id: string, auth: AuthenticatedUser) {
    this.requireAuthor(auth);

    const post = await this.posts.findDetail({
      _id: id,
      deletedAt: null,

      ...(auth.role === "Admin" ? {} : { user: auth.id }),
    });

    if (!post) {
      throw this.notFound();
    }

    return toManagedPostDetailDto(post);
  }

  async create(input: CreatePostDto, auth: AuthenticatedUser) {
    this.requireAuthor(auth);

    const base = generateSlug(input.title);

    for (let attempt = 1; attempt <= 1000; attempt++) {
      const slug = slugWithSuffix(base, attempt);

      if (slug === "manage" || slug === "id") {
        continue;
      }

      try {
        const id = await mongoose.connection.transaction(async (session) => {
          const tags = await this.tags.lockReferences(input.tagIds, session);

          const manualExcerpt = typeof input.excerpt === "string";

          const post = await this.posts.create(
            {
              title: input.title,
              body: input.body,

              bodyPreview: manualExcerpt
                ? input.excerpt!
                : generateExcerpt(input.body),

              excerptMode: manualExcerpt ? "manual" : "auto",

              slug,

              user: new mongoose.Types.ObjectId(auth.id),

              commentsEnabled: input.commentsEnabled,

              headerImage: input.headerImage,

              postDate: input.publishedAt ?? new Date(),

              status: input.status,

              tags,
            },
            session,
          );

          return post._id.toString();
        });

        return this.getManaged(id, auth);
      } catch (error) {
        if (isDuplicateKey(error, "slug")) {
          continue;
        }

        throw error;
      }
    }

    throw new AppError(
      409,
      "SLUG_UNAVAILABLE",
      "Could not generate a unique article slug",
    );
  }

  async update(id: string, input: UpdatePostDto, auth: AuthenticatedUser) {
    this.requireAuthor(auth);

    await mongoose.connection.transaction(async (session) => {
      const post = await this.posts.findForMutation(id, session);

      if (!post) {
        throw this.notFound();
      }

      requireOwnerOrAdmin(auth, post.user.toString());

      const data: UpdatePostInput = {};

      if (input.title !== undefined) {
        data.title = input.title;
      }

      if (input.body !== undefined) {
        data.body = input.body;
      }

      if (input.headerImage !== undefined) {
        data.headerImage = input.headerImage;
      }

      if (input.publishedAt !== undefined) {
        data.postDate = input.publishedAt;
      } else if (post.status === "draft" && input.status === "published") {
        // Publishing a draft without an explicit
        // date publishes it immediately.
        data.postDate = new Date();
      }

      if (input.status !== undefined) {
        data.status = input.status;
      }

      if (input.tagIds !== undefined) {
        data.tags = await this.tags.lockReferences(input.tagIds, session);
      }

      if (input.commentsEnabled !== undefined) {
        data.commentsEnabled = input.commentsEnabled;
      }

      const body = input.body ?? post.body;

      if (typeof input.excerpt === "string") {
        data.bodyPreview = input.excerpt;
        data.excerptMode = "manual";
      } else if (input.excerpt === null) {
        data.bodyPreview = generateExcerpt(body);

        data.excerptMode = "auto";
      } else if (input.body !== undefined && post.excerptMode === "auto") {
        data.bodyPreview = generateExcerpt(body);
      }

      const updated = await this.posts.update(
        post._id,
        post.revision,
        data,
        session,
      );

      if (!updated) {
        throw this.conflict();
      }
    });

    return this.getManaged(id, auth);
  }

  async delete(id: string, auth: AuthenticatedUser): Promise<void> {
    this.requireAuthor(auth);

    await mongoose.connection.transaction(async (session) => {
      const post = await this.posts.findForMutation(id, session);

      if (!post) {
        throw this.notFound();
      }

      requireOwnerOrAdmin(auth, post.user.toString());

      const deleted = await this.posts.softDelete(
        post._id,
        post.revision,
        session,
      );

      if (!deleted) {
        throw this.conflict();
      }
    });
  }

  private async applyQueryFilters(
    filter: QueryFilter<IPost>,
    query: PostQueryDto,
  ): Promise<boolean> {
    if (query.author) {
      filter.user = query.author;
    }

    if (query.tag) {
      const tag = await this.tags.findBySlug(query.tag);

      if (!tag) {
        return false;
      }

      filter.tags = tag._id;
    }

    if (query.search) {
      filter.$text = mongoose.trusted({
        $search: query.search,
      });
    }

    return true;
  }

  private requireAuthor(auth: AuthenticatedUser): void {
    if (auth.role !== "Author" && auth.role !== "Admin") {
      throw new AppError(
        403,
        "INSUFFICIENT_PERMISSIONS",
        "You do not have permission to manage articles",
      );
    }
  }

  private notFound(): AppError {
    return new AppError(
      404,
      "POST_NOT_FOUND",
      "The requested article does not exist",
    );
  }

  private conflict(): AppError {
    return new AppError(
      409,
      "POST_CHANGED",
      "The article has changed. Please reload it and try again.",
    );
  }
}
