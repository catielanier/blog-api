import { z } from "zod";

interface PaginationOptions {
  defaultPageSize: number;
  maxPageSize: number;
}

function positiveInteger(max: number) {
  return z
    .union([z.number(), z.string().regex(/^[1-9]\d*$/)])
    .transform((value) => Number(value))
    .pipe(z.number().int().min(1).max(max));
}

export function createPaginationQuerySchema(options: PaginationOptions) {
  return z.object({
    page: positiveInteger(1000000).default(1),

    perPage: positiveInteger(options.maxPageSize).default(
      options.defaultPageSize,
    ),
  });
}

export interface PaginationQueryDto {
  page: number;
  perPage: number;
}

export interface PaginationDto {
  page: number;
  perPage: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface PaginatedResponseDto<T> {
  data: T[];
  pagination: PaginationDto;
}

export function getPaginationOffset(query: PaginationQueryDto): number {
  return (query.page - 1) * query.perPage;
}

export function createPaginationDto(
  query: PaginationQueryDto,
  totalItems: number,
): PaginationDto {
  const totalPages = Math.ceil(totalItems / query.perPage);

  return {
    page: query.page,
    perPage: query.perPage,
    totalItems,
    totalPages,
    hasNextPage: query.page < totalPages,
    hasPreviousPage: totalPages > 0 && query.page > 1,
  };
}

export function createPaginatedResponse<T>(
  data: T[],
  query: PaginationQueryDto,
  totalItems: number,
): PaginatedResponseDto<T> {
  return {
    data,
    pagination: createPaginationDto(query, totalItems),
  };
}
