import { describe, expect, it } from "vitest";

import {
  createPaginationQuerySchema,
  createPaginationDto,
  createPaginatedResponse,
  getPaginationOffset,
} from "../src/shared/dto/pagination.dto.js";

const schema = createPaginationQuerySchema({
  defaultPageSize: 10,
  maxPageSize: 100,
});

describe("Pagination DTO", () => {
  it("provides default pagination", () => {
    expect(schema.parse({})).toEqual({
      page: 1,
      perPage: 10,
    });
  });

  it("parses query string values", () => {
    expect(
      schema.parse({
        page: "2",
        perPage: "20",
      }),
    ).toEqual({
      page: 2,
      perPage: 20,
    });
  });

  it.each([
    { page: "0" },
    { page: "-1" },
    { page: "1.5" },
    { page: "abc" },
    { page: "" },
    { page: true },
    { page: ["1", "2"] },
    { perPage: "101" },
    { perPage: "0" },
  ])("rejects invalid query %j", (input) => {
    expect(schema.safeParse(input).success).toBe(false);
  });

  it("calculates the database offset", () => {
    expect(
      getPaginationOffset({
        page: 3,
        perPage: 10,
      }),
    ).toBe(20);
  });

  it("calculates total pages correctly", () => {
    expect(createPaginationDto({ page: 1, perPage: 10 }, 47)).toEqual({
      page: 1,
      perPage: 10,
      totalItems: 47,
      totalPages: 5,
      hasNextPage: true,
      hasPreviousPage: false,
    });
  });

  it("handles the final page", () => {
    expect(createPaginationDto({ page: 5, perPage: 10 }, 47)).toMatchObject({
      totalPages: 5,
      hasNextPage: false,
      hasPreviousPage: true,
    });
  });

  it("handles empty collections", () => {
    expect(createPaginationDto({ page: 1, perPage: 10 }, 0)).toEqual({
      page: 1,
      perPage: 10,
      totalItems: 0,
      totalPages: 0,
      hasNextPage: false,
      hasPreviousPage: false,
    });
  });

  it("creates a typed paginated response", () => {
    expect(
      createPaginatedResponse([{ id: "post-1" }], { page: 1, perPage: 10 }, 1),
    ).toEqual({
      data: [{ id: "post-1" }],
      pagination: {
        page: 1,
        perPage: 10,
        totalItems: 1,
        totalPages: 1,
        hasNextPage: false,
        hasPreviousPage: false,
      },
    });
  });
});
