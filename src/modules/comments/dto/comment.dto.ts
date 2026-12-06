import { z } from "zod";

import type { Types } from "mongoose";

import { objectIdSchema } from "../../users/dto/user.dto.js";

import { createPaginationQuerySchema } from "../../../shared/dto/pagination.dto.js";

import { COMMENT_STATUSES } from "../comment.model.js";

import type { IComment, CommentStatus } from "../comment.model.js";

export const commentBodySchema = z.string().trim().min(1).max(5000);

export const createCommentSchema = z.strictObject({
  body: commentBodySchema,
});

export const updateCommentSchema = createCommentSchema;

export const commentIdParamsSchema = z.strictObject({
  id: objectIdSchema,
});

export const moderateCommentSchema = z.strictObject({
  status: z.enum(COMMENT_STATUSES),

  reason: z.string().trim().min(1).max(500).nullable().optional(),
});

export function createCommentQuerySchema(
  defaultPageSize: number,
  maxPageSize: number,
) {
  return createPaginationQuerySchema({
    defaultPageSize,
    maxPageSize,
  })
    .extend({
      sort: z.enum(["newest", "oldest"]).default("oldest"),
    })
    .strict();
}

export function createManageCommentQuerySchema(
  defaultPageSize: number,
  maxPageSize: number,
) {
  return createCommentQuerySchema(defaultPageSize, maxPageSize).extend({
    status: z.enum(COMMENT_STATUSES).optional(),

    postId: objectIdSchema.optional(),

    author: objectIdSchema.optional(),
  });
}

export function createOwnCommentQuerySchema(
  defaultPageSize: number,
  maxPageSize: number,
) {
  return createCommentQuerySchema(defaultPageSize, maxPageSize).extend({
    status: z.enum(COMMENT_STATUSES).optional(),

    postId: objectIdSchema.optional(),
  });
}

export type CreateCommentDto = z.infer<typeof createCommentSchema>;

export type UpdateCommentDto = z.infer<typeof updateCommentSchema>;

export type ModerateCommentDto = z.infer<typeof moderateCommentSchema>;

export type CommentQueryDto = z.infer<
  ReturnType<typeof createCommentQuerySchema>
>;

export type ManageCommentQueryDto = z.infer<
  ReturnType<typeof createManageCommentQuerySchema>
>;

export type OwnCommentQueryDto = z.infer<
  ReturnType<typeof createOwnCommentQuerySchema>
>;

export interface CommentAuthorDto {
  id: string;
  username: string;
}

export interface CommentDto {
  id: string;
  postId: string;
  body: string;
  author: CommentAuthorDto | null;
  createdAt: string;
  editedAt: string | null;
}

export interface OwnCommentDto extends CommentDto {
  status: CommentStatus;
  moderationReason: string | null;
}

export interface ManagedCommentDto extends OwnCommentDto {
  moderatedAt: string | null;
  moderatedBy: string | null;
  updatedAt: string;
}

export interface CommentSource extends Omit<IComment, "user"> {
  _id: Types.ObjectId;

  user: {
    _id: Types.ObjectId;
    username: string;
  } | null;
}

export function toCommentDto(comment: CommentSource): CommentDto {
  return {
    id: comment._id.toString(),
    postId: comment.postId.toString(),
    body: comment.body,

    author: comment.user
      ? {
          id: comment.user._id.toString(),
          username: comment.user.username,
        }
      : null,

    createdAt: comment.commentDate.toISOString(),

    editedAt: comment.editedAt?.toISOString() ?? null,
  };
}

export function toOwnCommentDto(comment: CommentSource): OwnCommentDto {
  return {
    ...toCommentDto(comment),
    status: comment.status,

    moderationReason:
      comment.status === "rejected" ? comment.moderationReason : null,
  };
}

export function toManagedCommentDto(comment: CommentSource): ManagedCommentDto {
  return {
    ...toOwnCommentDto(comment),

    moderationReason: comment.moderationReason,

    moderatedAt: comment.moderatedAt?.toISOString() ?? null,

    moderatedBy: comment.moderatedBy?.toString() ?? null,

    updatedAt: comment.updatedAt.toISOString(),
  };
}
