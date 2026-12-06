import { describe, expect, it } from "vitest";

import mongoose from "mongoose";

import {
  createPostSchema,
  updatePostSchema,
  createPostQuerySchema,
  createManagePostQuerySchema,
  getPublicationStatus,
  toPostSummaryDto,
  toPostDetailDto,
} from "../src/modules/posts/dto/post.dto.js";

import type { PostDetailSource } from "../src/modules/posts/dto/post.dto.js";

import {
  createTagSchema,
  createTagQuerySchema,
  toTagDto,
} from "../src/modules/tags/dto/tag.dto.js";

import { normalizeTagName } from "../src/modules/tags/tag.repository.js";

import {
  publicPostFilter,
  postSort,
} from "../src/modules/posts/post.repository.js";

const validPost = {
  title: "Gentoo and Wayland",
  body: "# Introduction\n\nMy experience.",
};

const tagId = "0123456789abcdef01234567";

describe("Post creation DTO", () => {
  it("defaults to a draft", () => {
    const result = createPostSchema.parse(validPost);

    expect(result.status).toBe("draft");

    expect(result.tagIds).toEqual([]);

    expect(result.headerImage).toBeNull();
  });

  it.each([
    { reads: 10000 },
    { viewCount: 10000 },
    { user: tagId },
    { author: tagId },
    { slug: "custom-slug" },
    { deletedAt: null },
    { revision: 1 },
    { comments: [] },
    { _id: tagId },
  ])("rejects protected fields %j", (fields) => {
    expect(
      createPostSchema.safeParse({
        ...validPost,
        ...fields,
      }).success,
    ).toBe(false);
  });

  it("rejects whitespace-only titles", () => {
    expect(
      createPostSchema.safeParse({
        ...validPost,
        title: "   ",
      }).success,
    ).toBe(false);
  });

  it("enables comments by default", () => {
    expect(createPostSchema.parse(validPost).commentsEnabled).toBe(true);
  });

  it("allows comments to be disabled", () => {
    expect(
      createPostSchema.parse({
        ...validPost,
        commentsEnabled: false,
      }).commentsEnabled,
    ).toBe(false);
  });

  it("rejects internal comment write versions", () => {
    expect(
      createPostSchema.safeParse({
        ...validPost,
        commentWriteVersion: 100,
      }).success,
    ).toBe(false);
  });

  it("rejects empty bodies", () => {
    expect(
      createPostSchema.safeParse({
        ...validPost,
        body: "",
      }).success,
    ).toBe(false);
  });

  it("accepts valid tag references", () => {
    expect(
      createPostSchema.safeParse({
        ...validPost,
        tagIds: [tagId],
      }).success,
    ).toBe(true);
  });

  it("rejects duplicate tag references", () => {
    expect(
      createPostSchema.safeParse({
        ...validPost,
        tagIds: [tagId, tagId],
      }).success,
    ).toBe(false);
  });

  it("rejects invalid tag references", () => {
    expect(
      createPostSchema.safeParse({
        ...validPost,
        tagIds: ["not-an-id"],
      }).success,
    ).toBe(false);
  });

  it("rejects invalid publication dates", () => {
    expect(
      createPostSchema.safeParse({
        ...validPost,
        publishedAt: "tomorrow",
      }).success,
    ).toBe(false);
  });

  it("parses publication dates", () => {
    const result = createPostSchema.parse({
      ...validPost,
      publishedAt: "2027-01-01T00:00:00Z",
    });

    expect(result.publishedAt).toBeInstanceOf(Date);
  });

  it("rejects unsafe image protocols", () => {
    expect(
      createPostSchema.safeParse({
        ...validPost,
        headerImage: "javascript:alert(1)",
      }).success,
    ).toBe(false);
  });
});

describe("Post update DTO", () => {
  it("accepts partial updates", () => {
    expect(
      updatePostSchema.safeParse({
        title: "Updated title",
      }).success,
    ).toBe(true);
  });

  it("rejects empty updates", () => {
    expect(updatePostSchema.safeParse({}).success).toBe(false);
  });

  it("rejects direct view count modification", () => {
    expect(
      updatePostSchema.safeParse({
        reads: 99999,
      }).success,
    ).toBe(false);
  });

  it("rejects direct slug modification", () => {
    expect(
      updatePostSchema.safeParse({
        slug: "new-slug",
      }).success,
    ).toBe(false);
  });

  it("allows automatic excerpt regeneration", () => {
    expect(
      updatePostSchema.safeParse({
        excerpt: null,
      }).success,
    ).toBe(true);
  });

  it("supports changing comment settings", () => {
    expect(
      updatePostSchema.parse({
        commentsEnabled: false,
      }),
    ).toEqual({
      commentsEnabled: false,
    });
  });
});

describe("Post query DTO", () => {
  const schema = createPostQuerySchema(10, 100);

  it("uses pagination defaults", () => {
    expect(schema.parse({})).toEqual({
      page: 1,
      perPage: 10,
      sort: "newest",
    });
  });

  it("supports tag filtering", () => {
    expect(
      schema.parse({
        tag: "gentoo",
        page: "2",
      }),
    ).toMatchObject({
      tag: "gentoo",
      page: 2,
    });
  });

  it("supports popularity sorting", () => {
    expect(
      schema.parse({
        sort: "popular",
      }).sort,
    ).toBe("popular");
  });

  it("rejects unsupported sorting", () => {
    expect(
      schema.safeParse({
        sort: "$where",
      }).success,
    ).toBe(false);
  });

  it("rejects public draft queries", () => {
    expect(
      schema.safeParse({
        status: "draft",
      }).success,
    ).toBe(false);
  });

  it("allows status filtering for management", () => {
    const managementSchema = createManagePostQuerySchema(10, 100);

    expect(
      managementSchema.parse({
        status: "scheduled",
      }).status,
    ).toBe("scheduled");
  });
});

describe("Publication visibility", () => {
  const now = new Date("2026-12-05T12:00:00Z");

  it("restricts public queries to published articles", () => {
    expect(publicPostFilter(now)).toMatchObject({
      status: "published",
      deletedAt: null,
      postDate: {
        $lte: now,
      },
    });
  });

  it("identifies drafts", () => {
    expect(
      getPublicationStatus(
        {
          status: "draft",
          postDate: now,
        },
        now,
      ),
    ).toBe("draft");
  });

  it("identifies scheduled articles", () => {
    expect(
      getPublicationStatus(
        {
          status: "published",
          postDate: new Date("2027-01-01T00:00:00Z"),
        },
        now,
      ),
    ).toBe("scheduled");
  });

  it("identifies published articles", () => {
    expect(
      getPublicationStatus(
        {
          status: "published",
          postDate: new Date("2026-12-01T00:00:00Z"),
        },
        now,
      ),
    ).toBe("published");
  });

  it("publishes exactly at the scheduled time", () => {
    expect(
      getPublicationStatus(
        {
          status: "published",
          postDate: now,
        },
        now,
      ),
    ).toBe("published");
  });
});

describe("Post sorting", () => {
  it("sorts newest articles deterministically", () => {
    expect(postSort("newest")).toEqual({
      postDate: -1,
      _id: -1,
    });
  });

  it("sorts oldest articles deterministically", () => {
    expect(postSort("oldest")).toEqual({
      postDate: 1,
      _id: 1,
    });
  });

  it("sorts popular articles by views", () => {
    expect(postSort("popular")).toEqual({
      reads: -1,
      postDate: -1,
      _id: -1,
    });
  });
});

describe("Post response DTOs", () => {
  const now = new Date();

  const post: PostDetailSource = {
    _id: new mongoose.Types.ObjectId(),
    title: "Gentoo",
    slug: "gentoo",
    body: "Full article body",
    bodyPreview: "Article preview",
    excerptMode: "auto",
    headerImage: null,
    commentsEnabled: true,
    postDate: now,
    status: "published",
    reads: 42,
    tags: [],
    user: {
      _id: new mongoose.Types.ObjectId(),
      username: "catie",
    },
    deletedAt: null,
    revision: 0,
    createdAt: now,
    updatedAt: now,
  };

  it("excludes article bodies from summaries", () => {
    const dto = toPostSummaryDto(post);

    expect(dto).not.toHaveProperty("body");

    expect(dto.viewCount).toBe(42);
  });

  it("excludes comment settings from summaries", () => {
    expect(toPostSummaryDto(post)).not.toHaveProperty("commentsEnabled");
  });

  it("includes comment settings in article details", () => {
    expect(toPostDetailDto(post).commentsEnabled).toBe(true);
  });

  it("includes the body in detail DTOs", () => {
    expect(toPostDetailDto(post).body).toBe("Full article body");
  });

  it("excludes internal persistence fields", () => {
    const dto = toPostDetailDto(post);

    expect(dto).not.toHaveProperty("_id");

    expect(dto).not.toHaveProperty("revision");

    expect(dto).not.toHaveProperty("deletedAt");

    expect(dto).not.toHaveProperty("status");

    expect(dto).not.toHaveProperty("reads");
  });
});

describe("Tag DTOs", () => {
  it("accepts a valid tag", () => {
    expect(
      createTagSchema.safeParse({
        name: "Gentoo",
      }).success,
    ).toBe(true);
  });

  it("rejects user-supplied slugs", () => {
    expect(
      createTagSchema.safeParse({
        name: "Gentoo",
        slug: "custom-slug",
      }).success,
    ).toBe(false);
  });

  it("normalizes case and whitespace", () => {
    expect(normalizeTagName("  Software   Engineering ")).toBe(
      "software engineering",
    );
  });

  it("excludes internal tag fields", () => {
    const dto = toTagDto({
      _id: new mongoose.Types.ObjectId(),
      name: "Gentoo",
      slug: "gentoo",
    });

    expect(Object.keys(dto).sort()).toEqual(["id", "name", "slug"]);
  });

  it("supports tag pagination", () => {
    const schema = createTagQuerySchema(10, 100);

    expect(
      schema.parse({
        page: "2",
        sort: "popular",
      }),
    ).toEqual({
      page: 2,
      perPage: 10,
      sort: "popular",
    });
  });
});
