import { z } from "zod";

import { objectIdSchema } from "../../users/dto/user.dto.js";

import { createPaginationQuerySchema } from "../../../shared/dto/pagination.dto.js";

import { isValidSlug } from "../../../shared/utils/slug.js";

export const slugSchema = z.string().refine(isValidSlug, "Invalid slug");

export const tagNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .refine(
    (value) => /[\p{L}\p{N}]/u.test(value),
    "Tag must contain letters or numbers",
  );

export const createTagSchema = z.strictObject({
  name: tagNameSchema,
});

export const updateTagSchema = createTagSchema;

export const tagIdParamsSchema = z.strictObject({
  id: objectIdSchema,
});

export const tagSlugParamsSchema = z.strictObject({
  slug: slugSchema,
});

export function createTagQuerySchema(
  defaultPageSize: number,
  maxPageSize: number,
) {
  return createPaginationQuerySchema({
    defaultPageSize,
    maxPageSize,
  })
    .extend({
      search: z.string().trim().min(1).max(80).optional(),

      sort: z.enum(["name", "popular"]).default("name"),
    })
    .strict();
}

export type CreateTagDto = z.infer<typeof createTagSchema>;

export type UpdateTagDto = z.infer<typeof updateTagSchema>;

export type TagQueryDto = z.infer<ReturnType<typeof createTagQuerySchema>>;

export interface TagDto {
  id: string;
  name: string;
  slug: string;
}

export interface TagSummaryDto extends TagDto {
  postCount: number;
}

interface TagSource {
  _id: { toString(): string };
  name: string;
  slug: string;
}

export function toTagDto(tag: TagSource): TagDto {
  return {
    id: tag._id.toString(),
    name: tag.name,
    slug: tag.slug,
  };
}

export function toTagSummaryDto(
  tag: TagSource,
  postCount: number,
): TagSummaryDto {
  return {
    ...toTagDto(tag),
    postCount,
  };
}
