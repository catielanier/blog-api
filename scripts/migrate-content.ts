import mongoose from "mongoose";

import { loadEnvironment } from "../src/config/environment.js";

import { createLogger } from "../src/config/logger.js";

import { connectDatabase, disconnectDatabase } from "../src/config/database.js";

import { Post } from "../src/modules/posts/post.model.js";

import { Tag } from "../src/modules/tags/tag.model.js";

import {
  TagRepository,
  normalizeTagName,
} from "../src/modules/tags/tag.repository.js";

import {
  generateSlug,
  slugWithSuffix,
  isValidSlug,
  isDuplicateKey,
} from "../src/shared/utils/slug.js";

import { generateExcerpt } from "../src/shared/utils/excerpt.js";

const tagRepository = new TagRepository();

interface LegacyPost {
  _id: mongoose.Types.ObjectId;
  title: string;
  body: string;
  bodyPreview?: string;
  excerptMode?: "auto" | "manual";
  slug?: string;
  user: mongoose.Types.ObjectId;
  headerImage?: string | null;
  postDate: Date;
  reads?: number;
  tags?: string | mongoose.Types.ObjectId[];
  comments?: mongoose.Types.ObjectId[];
  status?: "draft" | "published";
  deletedAt?: Date | null;
  revision?: number;
  createdAt?: Date;
  updatedAt?: Date;
}

function parseLegacyTags(value: string | undefined): string[] {
  if (!value) {
    return [];
  }

  const tags = new Map<string, string>();

  for (const item of value.split(",")) {
    const name = item.trim().replace(/\s+/g, " ");

    if (name) {
      tags.set(normalizeTagName(name), name);
    }
  }

  return [...tags.values()];
}

function acceptableSlug(value: unknown): value is string {
  return (
    typeof value === "string" &&
    isValidSlug(value) &&
    value !== "manage" &&
    value !== "id"
  );
}

function validDate(value: unknown): value is Date {
  return value instanceof Date && !Number.isNaN(value.getTime());
}

async function ensureTag(name: string): Promise<mongoose.Types.ObjectId> {
  const normalizedName = normalizeTagName(name);

  const existing = await Tag.findOne({
    normalizedName,
  }).exec();

  if (existing) {
    return existing._id;
  }

  const base = generateSlug(name, "tag");

  for (let attempt = 1; attempt <= 1000; attempt++) {
    const slug = slugWithSuffix(base, attempt);

    if (slug === "manage") {
      continue;
    }

    try {
      const tag = await tagRepository.create(name, slug);

      return tag._id;
    } catch (error) {
      if (isDuplicateKey(error, "normalizedName")) {
        const duplicate = await Tag.findOne({
          normalizedName,
        }).exec();

        if (duplicate) {
          return duplicate._id;
        }
      }

      if (isDuplicateKey(error, "slug")) {
        continue;
      }

      throw error;
    }
  }

  throw new Error("Could not allocate tag slug");
}

async function migrate(): Promise<void> {
  const config = loadEnvironment();
  const logger = createLogger(config);

  const apply = process.argv.includes("--apply");

  try {
    await connectDatabase(config, logger);

    const database = mongoose.connection.db;

    if (!database) {
      throw new Error("Database connection unavailable");
    }

    const collection = database.collection<LegacyPost>("posts");

    const posts = await collection
      .find({})
      .sort({
        postDate: 1,
        _id: 1,
      })
      .toArray();

    const conflicts: string[] = [];

    const legacyTagNames = new Set<string>();

    const usedSlugs = new Set<string>();

    const assignedSlugs = new Map<string, string>();

    let postsRequiringTagMigration = 0;

    // Preflight: validate source data.
    for (const post of posts) {
      const id = post._id.toString();

      if (typeof post.title !== "string" || !post.title.trim()) {
        conflicts.push(`Invalid title: ${id}`);
      }

      if (typeof post.body !== "string" || !post.body.trim()) {
        conflicts.push(`Invalid body: ${id}`);
      }

      if (!validDate(post.postDate)) {
        conflicts.push(`Invalid publication date: ${id}`);
      }

      if (!mongoose.isObjectIdOrHexString(post.user)) {
        conflicts.push(`Invalid author reference: ${id}`);
      }

      if (
        post.status !== undefined &&
        !["draft", "published"].includes(post.status)
      ) {
        conflicts.push(`Invalid publication status: ${id}`);
      }

      if (
        post.reads !== undefined &&
        (!Number.isSafeInteger(post.reads) || post.reads < 0)
      ) {
        conflicts.push(`Invalid read count: ${id}`);
      }

      if (
        post.revision !== undefined &&
        (!Number.isSafeInteger(post.revision) || post.revision < 0)
      ) {
        conflicts.push(`Invalid revision: ${id}`);
      }

      if (typeof post.tags === "string") {
        postsRequiringTagMigration++;

        const names = parseLegacyTags(post.tags);

        if (names.length > 20) {
          conflicts.push(`Too many legacy tags: ${id}`);
        }

        for (const name of names) {
          if (name.length > 80 || !/[\p{L}\p{N}]/u.test(name)) {
            conflicts.push(`Invalid tag name: ${id}`);
          }

          legacyTagNames.add(normalizeTagName(name));
        }
      } else if (
        post.tags !== undefined &&
        post.tags !== null &&
        !Array.isArray(post.tags)
      ) {
        conflicts.push(`Unexpected tag format: ${id}`);
      }

      if (Array.isArray(post.tags)) {
        for (const tagId of post.tags) {
          if (!mongoose.isObjectIdOrHexString(tagId)) {
            conflicts.push(`Invalid tag reference: ${id}`);

            continue;
          }

          const existing = await Tag.exists({
            _id: tagId,
          });

          if (!existing) {
            conflicts.push(`Missing referenced tag: ${id}`);
          }
        }
      }

      // Reserve valid existing slugs first.
      if (acceptableSlug(post.slug) && !usedSlugs.has(post.slug)) {
        assignedSlugs.set(id, post.slug);

        usedSlugs.add(post.slug);
      }
    }

    if (conflicts.length > 0) {
      logger.error({ conflicts }, "Content migration preflight failed");

      process.exitCode = 1;
      return;
    }

    // Allocate slugs for missing, invalid,
    // or duplicate legacy slugs.
    for (const post of posts) {
      const id = post._id.toString();

      if (assignedSlugs.has(id)) {
        continue;
      }

      const base = generateSlug(post.title);

      let attempt = 1;

      while (true) {
        const slug = slugWithSuffix(base, attempt++);

        if (acceptableSlug(slug) && !usedSlugs.has(slug)) {
          assignedSlugs.set(id, slug);
          usedSlugs.add(slug);
          break;
        }
      }
    }

    const slugChanges = posts.filter(
      (post) => post.slug !== assignedSlugs.get(post._id.toString()),
    );

    logger.info(
      {
        posts: posts.length,
        postsRequiringTagMigration,
        uniqueLegacyTags: legacyTagNames.size,

        slugsRequiringChanges: slugChanges.length,

        slugChanges: slugChanges.map((post) => ({
          id: post._id.toString(),
          previous: post.slug ?? null,
          next: assignedSlugs.get(post._id.toString()),
        })),

        mode: apply ? "apply" : "dry-run",
      },
      "Content migration preflight passed",
    );

    if (!apply) {
      logger.info("Dry run completed. No database changes made.");

      return;
    }

    const collections = await database
      .listCollections({}, { nameOnly: true })
      .toArray();

    const collectionNames = new Set(
      collections.map((collection) => collection.name),
    );

    if (!collectionNames.has("tags")) {
      await Tag.createCollection();
    }

    if (!collectionNames.has("posts")) {
      await Post.createCollection();
    }

    // Ensure uniqueness before inserting tags.
    await Tag.createIndexes();

    for (const post of posts) {
      const id = post._id.toString();

      const slug = assignedSlugs.get(id);

      if (!slug) {
        throw new Error(`Missing assigned slug: ${id}`);
      }

      let tags: mongoose.Types.ObjectId[] = [];

      if (Array.isArray(post.tags)) {
        tags = [...new Set(post.tags.map((tag) => tag.toString()))].map(
          (tag) => new mongoose.Types.ObjectId(tag),
        );
      } else {
        const names = parseLegacyTags(post.tags);

        for (const name of names) {
          tags.push(await ensureTag(name));
        }
      }

      const usablePreview =
        typeof post.bodyPreview === "string" &&
        post.bodyPreview.trim().length > 0 &&
        post.bodyPreview.length <= 500;

      const bodyPreview = usablePreview
        ? post.bodyPreview!
        : generateExcerpt(post.body);

      const createdAt = post.createdAt ?? post.postDate;

      await collection.updateOne(
        {
          _id: post._id,
        },
        {
          $set: {
            slug,
            tags,

            bodyPreview,

            excerptMode:
              post.excerptMode ?? (usablePreview ? "manual" : "auto"),

            status: post.status ?? "published",

            reads: post.reads ?? 0,

            headerImage: post.headerImage ?? null,

            comments: post.comments ?? [],

            deletedAt: post.deletedAt ?? null,

            revision: post.revision ?? 0,

            createdAt,

            updatedAt: post.updatedAt ?? createdAt,
          },
        },
      );
    }

    await Post.createIndexes();

    logger.info(
      {
        migratedPosts: posts.length,
        repairedSlugs: slugChanges.length,
      },
      "Content migration completed",
    );
  } finally {
    await disconnectDatabase(logger);
  }
}

migrate().catch((error: unknown) => {
  console.error(
    "Content migration failed:",
    error instanceof Error ? error.name : "UnknownError",
  );

  process.exitCode = 1;
});
