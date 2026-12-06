import { z } from "zod";

import type { Types } from "mongoose";

import { createPaginationQuerySchema } from "../../../shared/dto/pagination.dto.js";

import { objectIdSchema } from "../../users/dto/user.dto.js";

import { slugSchema, toTagDto } from "../../tags/dto/tag.dto.js";

import type { TagDto } from "../../tags/dto/tag.dto.js";

import { POST_STATUSES } from "../post.model.js";

import type { IPost } from "../post.model.js";

const headerImageSchema = z
  .url()
  .max(2048)
  .refine((value) => {
    const url = new URL(value);

    return (
      ["http:", "https:"].includes(url.protocol) &&
      !url.username &&
      !url.password
    );
  }, "Expected an HTTP or HTTPS image URL")
  .nullable();

const tagIdsSchema = z
  .array(objectIdSchema.transform((id) => id.toLowerCase()))
  .max(20)
  .refine(
    (ids) => new Set(ids).size === ids.length,
    "Duplicate tags are not permitted",
  );

const articleFields = {
  title: z.string().trim().min(1).max(200),

  body: z
    .string()
    .min(1)
    .max(500000)
    .refine((value) => value.trim().length > 0, "Article body cannot be empty"),

  excerpt: z.string().trim().max(500).nullable(),

  headerImage: headerImageSchema,

  publishedAt: z.iso
    .datetime({ offset: true })
    .transform((value) => new Date(value)),

  status: z.enum(POST_STATUSES),

  commentsEnabled: z.boolean(),

  tagIds: tagIdsSchema,
};

export const createPostSchema = z.strictObject({
  title: articleFields.title,
  body: articleFields.body,

  excerpt: articleFields.excerpt.optional(),

  headerImage: articleFields.headerImage.default(null),

  publishedAt: articleFields.publishedAt.optional(),

  status: articleFields.status.default("draft"),

  tagIds: articleFields.tagIds.default([]),

  commentsEnabled: articleFields.commentsEnabled.default(true),
});

export const updatePostSchema = z
  .strictObject({
    title: articleFields.title.optional(),
    body: articleFields.body.optional(),
    excerpt: articleFields.excerpt.optional(),
    headerImage: articleFields.headerImage.optional(),
    publishedAt: articleFields.publishedAt.optional(),
    status: articleFields.status.optional(),
    tagIds: articleFields.tagIds.optional(),
    commentsEnabled: articleFields.commentsEnabled.optional(),
  })
  .refine(
    (value) => Object.keys(value).length > 0,
    "At least one field is required",
  );

export const postIdParamsSchema = z.strictObject({
  id: objectIdSchema,
});

export const postSlugParamsSchema = z.strictObject({
  slug: slugSchema,
});

export function createPostQuerySchema(
  defaultPageSize: number,
  maxPageSize: number,
) {
  return createPaginationQuerySchema({
    defaultPageSize,
    maxPageSize,
  })
    .extend({
      tag: slugSchema.optional(),

      author: objectIdSchema.optional(),

      search: z.string().trim().min(1).max(100).optional(),

      sort: z.enum(["newest", "oldest", "popular"]).default("newest"),
    })
    .strict();
}

export function createManagePostQuerySchema(
  defaultPageSize: number,
  maxPageSize: number,
) {
  return createPostQuerySchema(defaultPageSize, maxPageSize).extend({
    status: z.enum(["draft", "scheduled", "published"]).optional(),
  });
}

export type CreatePostDto = z.infer<typeof createPostSchema>;

export type UpdatePostDto = z.infer<typeof updatePostSchema>;

export type PostQueryDto = z.infer<ReturnType<typeof createPostQuerySchema>>;

export type ManagePostQueryDto = z.infer<
  ReturnType<typeof createManagePostQuerySchema>
>;

export interface PostAuthorDto {
  id: string;
  username: string;
}

export interface PostSummaryDto {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  headerImage: string | null;
  publishedAt: string;
  viewCount: number;
  author: PostAuthorDto | null;
  tags: TagDto[];
}

export interface PostDetailDto extends PostSummaryDto {
  body: string;
  commentsEnabled: boolean;
}

export interface ManagedPostSummaryDto extends PostSummaryDto {
  status: "draft" | "scheduled" | "published";
  excerptMode: "auto" | "manual";
  createdAt: string;
  updatedAt: string;
}

export interface ManagedPostDetailDto extends ManagedPostSummaryDto {
  body: string;
  commentsEnabled: boolean;
}

interface PopulatedAuthor {
  _id: Types.ObjectId;
  username: string;
}

interface PopulatedTag {
  _id: Types.ObjectId;
  name: string;
  slug: string;
}

export interface PostSummarySource extends Omit<
  IPost,
  "user" | "tags" | "body" | "commentsEnabled" | "commentWriteVersion"
> {
  _id: Types.ObjectId;
  user: PopulatedAuthor | null;
  tags: PopulatedTag[];
}

export interface PostDetailSource extends PostSummarySource {
  body: string;
  commentsEnabled: boolean;
}

export function toPostSummaryDto(post: PostSummarySource): PostSummaryDto {
  return {
    id: post._id.toString(),
    title: post.title,
    slug: post.slug,
    excerpt: post.bodyPreview ?? "",
    headerImage: post.headerImage ?? null,
    publishedAt: post.postDate.toISOString(),
    viewCount: post.reads ?? 0,

    author: post.user
      ? {
          id: post.user._id.toString(),
          username: post.user.username,
        }
      : null,

    tags: post.tags.map(toTagDto),
  };
}

export function toPostDetailDto(post: PostDetailSource): PostDetailDto {
  return {
    ...toPostSummaryDto(post),
    body: post.body,
    commentsEnabled: post.commentsEnabled,
  };
}

export function getPublicationStatus(
  post: Pick<IPost, "status" | "postDate">,
  now = new Date(),
): ManagedPostSummaryDto["status"] {
  if (post.status === "draft") {
    return "draft";
  }

  return post.postDate > now ? "scheduled" : "published";
}

export function toManagedPostSummaryDto(
  post: PostSummarySource,
): ManagedPostSummaryDto {
  return {
    ...toPostSummaryDto(post),
    status: getPublicationStatus(post),
    excerptMode: post.excerptMode,
    createdAt: post.createdAt.toISOString(),
    updatedAt: post.updatedAt.toISOString(),
  };
}

export function toManagedPostDetailDto(
  post: PostDetailSource,
): ManagedPostDetailDto {
  return {
    ...toManagedPostSummaryDto(post),
    body: post.body,
    commentsEnabled: post.commentsEnabled,
  };
}
