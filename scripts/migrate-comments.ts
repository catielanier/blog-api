import mongoose from "mongoose";

import { loadEnvironment } from "../src/config/environment.js";

import { createLogger } from "../src/config/logger.js";

import { connectDatabase, disconnectDatabase } from "../src/config/database.js";

import { Comment } from "../src/modules/comments/comment.model.js";

import { COMMENT_STATUSES } from "../src/modules/comments/comment.model.js";

import type { CommentStatus } from "../src/modules/comments/comment.model.js";

type ObjectId = mongoose.Types.ObjectId;

interface LegacyPost {
  _id: ObjectId;
  comments?: ObjectId[];
  commentsEnabled?: boolean;
  commentWriteVersion?: number;
}

interface LegacyComment {
  _id: ObjectId;
  postId?: ObjectId;
  user: ObjectId;
  body: string;
  commentDate: Date;
  status?: CommentStatus;
  editedAt?: Date | null;
  moderatedAt?: Date | null;
  moderatedBy?: ObjectId | null;
  moderationReason?: string | null;
  deletedAt?: Date | null;
  revision?: number;
  createdAt?: Date;
  updatedAt?: Date;
}

interface LegacyUser {
  _id: ObjectId;
}

function validDate(value: unknown): value is Date {
  return value instanceof Date && Number.isFinite(value.getTime());
}

function validOptionalDate(value: unknown): boolean {
  return value === undefined || value === null || validDate(value);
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

    const postsCollection = database.collection<LegacyPost>("posts");

    const commentsCollection = database.collection<LegacyComment>("comments");

    const usersCollection = database.collection<LegacyUser>("users");

    const posts = await postsCollection.find({}).toArray();

    const comments = await commentsCollection.find({}).toArray();

    const users = await usersCollection
      .find(
        {},
        {
          projection: { _id: 1 },
        },
      )
      .toArray();

    const postIds = new Set(posts.map((post) => post._id.toString()));

    const commentIds = new Set(
      comments.map((comment) => comment._id.toString()),
    );

    const userIds = new Set(users.map((user) => user._id.toString()));

    const relationships = new Map<string, string>();

    const conflicts: string[] = [];
    const warnings: string[] = [];

    // Establish relationships from the
    // legacy article comment arrays.
    for (const post of posts) {
      const postId = post._id.toString();

      if (
        post.commentsEnabled !== undefined &&
        typeof post.commentsEnabled !== "boolean"
      ) {
        conflicts.push(`Invalid commentsEnabled: ${postId}`);
      }

      if (
        post.commentWriteVersion !== undefined &&
        (!Number.isSafeInteger(post.commentWriteVersion) ||
          post.commentWriteVersion < 0)
      ) {
        conflicts.push(`Invalid commentWriteVersion: ${postId}`);
      }

      if (post.comments !== undefined && !Array.isArray(post.comments)) {
        conflicts.push(`Invalid comments array: ${postId}`);

        continue;
      }

      for (const reference of post.comments ?? []) {
        if (!mongoose.isObjectIdOrHexString(reference)) {
          conflicts.push(`Invalid comment reference: ${postId}`);

          continue;
        }

        const commentId = reference.toString();

        if (!commentIds.has(commentId)) {
          conflicts.push(
            `Missing comment ${commentId} referenced by ${postId}`,
          );

          continue;
        }

        const previous = relationships.get(commentId);

        if (previous && previous !== postId) {
          conflicts.push(`Comment ${commentId} belongs to multiple posts`);

          continue;
        }

        relationships.set(commentId, postId);
      }
    }

    let alreadyMigrated = 0;

    // Validate comment content and resolve
    // relationships, including partial migrations.
    for (const comment of comments) {
      const id = comment._id.toString();

      if (
        typeof comment.body !== "string" ||
        !comment.body.trim() ||
        comment.body.length > 5000
      ) {
        conflicts.push(`Invalid comment body: ${id}`);
      }

      if (!validDate(comment.commentDate)) {
        conflicts.push(`Invalid comment date: ${id}`);
      }

      if (!mongoose.isObjectIdOrHexString(comment.user)) {
        conflicts.push(`Invalid author reference: ${id}`);
      } else if (!userIds.has(comment.user.toString())) {
        warnings.push(`Comment ${id} has a missing author account`);
      }

      if (
        comment.status !== undefined &&
        !COMMENT_STATUSES.includes(comment.status)
      ) {
        conflicts.push(`Invalid moderation status: ${id}`);
      }

      if (
        comment.revision !== undefined &&
        (!Number.isSafeInteger(comment.revision) || comment.revision < 0)
      ) {
        conflicts.push(`Invalid comment revision: ${id}`);
      }

      for (const [field, value] of [
        ["editedAt", comment.editedAt],
        ["moderatedAt", comment.moderatedAt],
        ["deletedAt", comment.deletedAt],
        ["createdAt", comment.createdAt],
        ["updatedAt", comment.updatedAt],
      ] as const) {
        if (!validOptionalDate(value)) {
          conflicts.push(`Invalid ${field}: ${id}`);
        }
      }

      if (comment.postId !== undefined) {
        if (!mongoose.isObjectIdOrHexString(comment.postId)) {
          conflicts.push(`Invalid existing postId: ${id}`);

          continue;
        }

        const existingPostId = comment.postId.toString();

        if (!postIds.has(existingPostId)) {
          conflicts.push(`Missing parent article: ${id}`);

          continue;
        }

        const legacyPostId = relationships.get(id);

        if (legacyPostId && legacyPostId !== existingPostId) {
          conflicts.push(`Conflicting parent articles: ${id}`);

          continue;
        }

        relationships.set(id, existingPostId);

        alreadyMigrated++;
      }

      if (!relationships.has(id)) {
        conflicts.push(`Orphaned comment: ${id}`);
      }
    }

    if (warnings.length > 0) {
      logger.warn({ warnings }, "Comment migration warnings");
    }

    if (conflicts.length > 0) {
      logger.error({ conflicts }, "Comment migration preflight failed");

      process.exitCode = 1;
      return;
    }

    logger.info(
      {
        posts: posts.length,
        comments: comments.length,
        relationships: relationships.size,
        alreadyMigrated,

        commentsRequiringMigration: comments.length - alreadyMigrated,

        postsRequiringSettings: posts.filter(
          (post) =>
            post.commentsEnabled === undefined ||
            post.commentWriteVersion === undefined,
        ).length,

        mode: apply ? "apply" : "dry-run",
      },
      "Comment migration preflight passed",
    );

    if (!apply) {
      logger.info("Dry run completed. No database changes made.");

      return;
    }

    const collections = await database
      .listCollections({}, { nameOnly: true })
      .toArray();

    const names = new Set(collections.map((collection) => collection.name));

    if (!names.has("comments")) {
      await Comment.createCollection();
    }

    // Migrate comments before removing any
    // legacy article references.
    for (const comment of comments) {
      const id = comment._id.toString();

      const postId = relationships.get(id);

      if (!postId) {
        throw new Error(`Unresolved comment relationship: ${id}`);
      }

      const createdAt = comment.createdAt ?? comment.commentDate;

      await commentsCollection.updateOne(
        {
          _id: comment._id,
        },
        {
          $set: {
            postId: new mongoose.Types.ObjectId(postId),

            user: new mongoose.Types.ObjectId(comment.user.toString()),

            status: comment.status ?? "approved",

            editedAt: comment.editedAt ?? null,

            moderatedAt: comment.moderatedAt ?? null,

            moderatedBy: comment.moderatedBy ?? null,

            moderationReason: comment.moderationReason ?? null,

            deletedAt: comment.deletedAt ?? null,

            revision: comment.revision ?? 0,

            createdAt,

            updatedAt: comment.updatedAt ?? createdAt,
          },
        },
      );
    }

    // Backfill the new article settings.
    for (const post of posts) {
      await postsCollection.updateOne(
        {
          _id: post._id,
        },
        {
          $set: {
            commentsEnabled: post.commentsEnabled ?? true,

            commentWriteVersion: post.commentWriteVersion ?? 0,
          },
        },
      );
    }

    await Comment.createIndexes();

    // Verify the migrated relationships
    // before removing the old source arrays.
    const migratedComments = await commentsCollection.find({}).toArray();

    if (migratedComments.length !== comments.length) {
      throw new Error("Comment count changed during migration");
    }

    for (const comment of migratedComments) {
      const expected = relationships.get(comment._id.toString());

      if (!expected || comment.postId?.toString() !== expected) {
        throw new Error("Migrated relationship verification failed");
      }
    }

    // The new relationships are now authoritative.
    await postsCollection.updateMany(
      {},
      {
        $unset: {
          comments: "",
        },
      },
    );

    logger.info(
      {
        migratedComments: migratedComments.length,

        updatedPosts: posts.length,
      },
      "Comment migration completed",
    );
  } finally {
    await disconnectDatabase(logger);
  }
}

migrate().catch((error: unknown) => {
  console.error(
    "Comment migration failed:",
    error instanceof Error ? error.name : "UnknownError",
  );

  process.exitCode = 1;
});
