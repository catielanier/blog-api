import { describe, expect, it } from "vitest";

import mongoose from "mongoose";

import {
  createCommentSchema,
  updateCommentSchema,
  moderateCommentSchema,
  createCommentQuerySchema,
  createOwnCommentQuerySchema,
  createManageCommentQuerySchema,
  toCommentDto,
  toOwnCommentDto,
  toManagedCommentDto,
} from "../src/modules/comments/dto/comment.dto.js";

import type { CommentSource } from "../src/modules/comments/dto/comment.dto.js";

import {
  initialCommentStatus,
  editedCommentStatus,
} from "../src/modules/comments/comment.service.js";

import {
  commentSort,
  publicCommentFilter,
} from "../src/modules/comments/comment.repository.js";

const ID = "0123456789abcdef01234567";

describe("Comment creation", () => {
  it("accepts a valid comment", () => {
    expect(
      createCommentSchema.parse({
        body: "Great article!",
      }),
    ).toEqual({
      body: "Great article!",
    });
  });

  it("trims surrounding whitespace", () => {
    expect(
      createCommentSchema.parse({
        body: "  Hello world  ",
      }).body,
    ).toBe("Hello world");
  });

  it.each(["", " ", "\n\t", "a".repeat(5001)])(
    "rejects invalid comment bodies",
    (body) => {
      expect(
        createCommentSchema.safeParse({
          body,
        }).success,
      ).toBe(false);
    },
  );

  it.each([
    { user: ID },
    { author: ID },
    { postId: ID },
    { status: "approved" },
    { moderatedBy: ID },
    { moderationReason: "Approved" },
    { deletedAt: null },
    { revision: 0 },
    { commentDate: "2026-12-06T00:00:00Z" },
  ])("rejects protected fields %j", (fields) => {
    expect(
      createCommentSchema.safeParse({
        body: "Test comment",
        ...fields,
      }).success,
    ).toBe(false);
  });
});

describe("Comment updates", () => {
  it("accepts body updates", () => {
    expect(
      updateCommentSchema.safeParse({
        body: "Updated comment",
      }).success,
    ).toBe(true);
  });

  it("rejects ownership changes", () => {
    expect(
      updateCommentSchema.safeParse({
        body: "Updated comment",
        user: ID,
      }).success,
    ).toBe(false);
  });

  it("rejects moderation changes", () => {
    expect(
      updateCommentSchema.safeParse({
        body: "Updated comment",
        status: "approved",
      }).success,
    ).toBe(false);
  });

  it("rejects empty updates", () => {
    expect(updateCommentSchema.safeParse({}).success).toBe(false);
  });
});

describe("Moderation DTO", () => {
  it.each(["pending", "approved", "rejected"])("accepts %s", (status) => {
    expect(
      moderateCommentSchema.safeParse({
        status,
      }).success,
    ).toBe(true);
  });

  it("rejects invalid moderation status", () => {
    expect(
      moderateCommentSchema.safeParse({
        status: "published",
      }).success,
    ).toBe(false);
  });

  it("accepts a rejection reason", () => {
    expect(
      moderateCommentSchema.safeParse({
        status: "rejected",
        reason: "Spam",
      }).success,
    ).toBe(true);
  });

  it("rejects rewriting another user's body", () => {
    expect(
      moderateCommentSchema.safeParse({
        status: "approved",
        body: "Rewritten by moderator",
      }).success,
    ).toBe(false);
  });
});

describe("Moderation policy", () => {
  it("holds regular User submissions", () => {
    expect(initialCommentStatus("User", true)).toBe("pending");
  });

  it("holds Author submissions", () => {
    expect(initialCommentStatus("Author", true)).toBe("pending");
  });

  it("automatically approves Admin submissions", () => {
    expect(initialCommentStatus("Admin", true)).toBe("approved");
  });

  it("supports disabled submission moderation", () => {
    expect(initialCommentStatus("User", false)).toBe("approved");
  });

  it("returns edited approved comments to pending", () => {
    expect(editedCommentStatus("approved", "User", true)).toBe("pending");
  });

  it("returns edited rejected comments to pending", () => {
    expect(editedCommentStatus("rejected", "User", false)).toBe("pending");
  });

  it("does not approve pending comments through repeated edits", () => {
    expect(editedCommentStatus("pending", "User", false)).toBe("pending");
  });
});

describe("Comment query DTOs", () => {
  it("defaults to chronological ordering", () => {
    expect(createCommentQuerySchema(10, 100).parse({})).toEqual({
      page: 1,
      perPage: 10,
      sort: "oldest",
    });
  });

  it("supports pagination", () => {
    expect(
      createCommentQuerySchema(10, 100).parse({
        page: "2",
        perPage: "5",
      }),
    ).toEqual({
      page: 2,
      perPage: 5,
      sort: "oldest",
    });
  });

  it("rejects public moderation filtering", () => {
    expect(
      createCommentQuerySchema(10, 100).safeParse({
        status: "pending",
      }).success,
    ).toBe(false);
  });

  it("supports Admin moderation filtering", () => {
    expect(
      createManageCommentQuerySchema(10, 100).parse({
        status: "pending",
        author: ID,
      }),
    ).toMatchObject({
      status: "pending",
      author: ID,
    });
  });

  it("prevents overriding personal comment ownership", () => {
    expect(
      createOwnCommentQuerySchema(10, 100).safeParse({
        author: ID,
      }).success,
    ).toBe(false);
  });
});

describe("Comment database filters", () => {
  it("excludes pending, rejected and deleted comments", () => {
    expect(publicCommentFilter(ID)).toEqual({
      postId: ID,
      status: "approved",
      deletedAt: null,
    });
  });

  it("sorts chronologically", () => {
    expect(commentSort("oldest")).toEqual({
      commentDate: 1,
      _id: 1,
    });
  });

  it("sorts newest first", () => {
    expect(commentSort("newest")).toEqual({
      commentDate: -1,
      _id: -1,
    });
  });
});

describe("Comment response DTOs", () => {
  const now = new Date();

  const source: CommentSource = {
    _id: new mongoose.Types.ObjectId(),

    postId: new mongoose.Types.ObjectId(),

    user: {
      _id: new mongoose.Types.ObjectId(),
      username: "test-user",
    },

    body: "Test comment",
    commentDate: now,
    editedAt: null,
    status: "rejected",
    moderatedAt: now,

    moderatedBy: new mongoose.Types.ObjectId(),

    moderationReason: "Spam",
    deletedAt: null,
    revision: 1,
    createdAt: now,
    updatedAt: now,
  };

  it("maps the public response", () => {
    expect(toCommentDto(source)).toMatchObject({
      body: "Test comment",
      author: {
        username: "test-user",
      },
      editedAt: null,
    });
  });

  it("excludes moderation data from public DTOs", () => {
    const dto = toCommentDto(source);

    expect(dto).not.toHaveProperty("status");

    expect(dto).not.toHaveProperty("moderatedBy");

    expect(dto).not.toHaveProperty("moderationReason");

    expect(dto).not.toHaveProperty("revision");

    expect(dto).not.toHaveProperty("deletedAt");
  });

  it("allows owners to see rejection reasons", () => {
    expect(toOwnCommentDto(source)).toMatchObject({
      status: "rejected",
      moderationReason: "Spam",
    });
  });

  it("excludes moderator identity from owner DTOs", () => {
    expect(toOwnCommentDto(source)).not.toHaveProperty("moderatedBy");
  });

  it("includes moderation details for Admins", () => {
    expect(toManagedCommentDto(source)).toMatchObject({
      status: "rejected",
      moderationReason: "Spam",

      moderatedBy: source.moderatedBy?.toString(),
    });
  });

  it("handles a missing author account", () => {
    expect(
      toCommentDto({
        ...source,
        user: null,
      }).author,
    ).toBeNull();
  });
});
