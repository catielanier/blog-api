import mongoose from "mongoose";

import type { ClientSession, PipelineStage, Types } from "mongoose";

import { Tag } from "./tag.model.js";

import type { TagQueryDto } from "./dto/tag.dto.js";

import { getPaginationOffset } from "../../shared/dto/pagination.dto.js";

import { AppError } from "../../shared/errors/app-error.js";

export interface TagWithCount {
  _id: Types.ObjectId;
  name: string;
  slug: string;
  postCount: number;
}

interface TagPage {
  data: TagWithCount[];
  metadata: Array<{ totalItems: number }>;
}

interface TagCountOptions {
  publicOnly: boolean;
  authorId?: string;
  slug?: string;
  search?: string;
}

export function normalizeTagName(value: string): string {
  return value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export class TagRepository {
  async findBySlug(slug: string) {
    return Tag.findOne({ slug }).exec();
  }

  async create(name: string, slug: string) {
    return Tag.create({
      name: name.trim().replace(/\s+/g, " "),
      normalizedName: normalizeTagName(name),
      slug,
    });
  }

  async rename(id: string, name: string) {
    return Tag.findByIdAndUpdate(
      id,
      {
        $set: {
          name: name.trim().replace(/\s+/g, " "),
          normalizedName: normalizeTagName(name),
        },
      },
      {
        returnDocument: "after",
        runValidators: true,
      },
    ).exec();
  }

  async lockReferences(
    ids: string[],
    session: ClientSession,
  ): Promise<Types.ObjectId[]> {
    const objectIds = ids.map((id) => new mongoose.Types.ObjectId(id));

    if (objectIds.length === 0) {
      return objectIds;
    }

    const result = await Tag.updateMany(
      {
        _id: mongoose.trusted({
          $in: objectIds,
        }),
      },
      {
        $inc: {
          referenceVersion: 1,
        },
      },
      {
        session,
        timestamps: false,
      },
    ).exec();

    if (result.matchedCount !== objectIds.length) {
      throw new AppError(
        400,
        "INVALID_TAGS",
        "One or more selected tags do not exist",
      );
    }

    return objectIds;
  }

  async delete(id: string, session: ClientSession) {
    return Tag.findByIdAndDelete(id, { session }).exec();
  }

  async list(query: TagQueryDto, options: TagCountOptions) {
    const pipeline = this.countPipeline(options);

    const sort: Record<string, 1 | -1> =
      query.sort === "popular"
        ? {
            postCount: -1,
            normalizedName: 1,
            _id: 1,
          }
        : {
            normalizedName: 1,
            _id: 1,
          };

    pipeline.push({
      $facet: {
        data: [
          { $sort: sort },
          {
            $skip: getPaginationOffset(query),
          },
          {
            $limit: query.perPage,
          },
          {
            $project: {
              name: 1,
              slug: 1,
              postCount: 1,
            },
          },
        ],

        metadata: [{ $count: "totalItems" }],
      },
    });

    const [result] = await Tag.aggregate<TagPage>(pipeline).exec();

    return {
      tags: result?.data ?? [],
      totalItems: result?.metadata[0]?.totalItems ?? 0,
    };
  }

  async findPublicSummary(slug: string) {
    const pipeline = this.countPipeline({
      publicOnly: true,
      slug,
    });

    pipeline.push({
      $project: {
        name: 1,
        slug: 1,
        postCount: 1,
      },
    });

    const [tag] = await Tag.aggregate<TagWithCount>(pipeline).exec();

    return tag ?? null;
  }

  private countPipeline(options: TagCountOptions): PipelineStage[] {
    const tagMatch: Record<string, unknown> = {};

    if (options.slug) {
      tagMatch.slug = options.slug;
    }

    if (options.search) {
      tagMatch.normalizedName = {
        $regex: escapeRegex(normalizeTagName(options.search)),
      };
    }

    const postMatch: Record<string, unknown> = {
      deletedAt: null,
    };

    if (options.publicOnly) {
      postMatch.status = "published";
      postMatch.postDate = {
        $lte: new Date(),
      };
    }

    if (options.authorId) {
      postMatch.user = new mongoose.Types.ObjectId(options.authorId);
    }

    const pipeline: PipelineStage[] = [
      {
        $match: tagMatch,
      },

      {
        $lookup: {
          from: "posts",
          localField: "_id",
          foreignField: "tags",

          pipeline: [
            {
              $match: postMatch,
            },
            {
              $count: "count",
            },
          ],

          as: "counts",
        },
      },

      {
        $set: {
          postCount: {
            $ifNull: [
              {
                $arrayElemAt: ["$counts.count", 0],
              },
              0,
            ],
          },
        },
      },
    ];

    if (options.publicOnly) {
      pipeline.push({
        $match: {
          postCount: { $gt: 0 },
        },
      });
    }

    return pipeline;
  }
}
