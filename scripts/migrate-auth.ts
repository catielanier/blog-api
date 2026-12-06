import mongoose from "mongoose";

import { loadEnvironment } from "../src/config/environment.js";

import { createLogger } from "../src/config/logger.js";

import { connectDatabase, disconnectDatabase } from "../src/config/database.js";

import { User, USER_ROLES } from "../src/modules/users/user.model.js";

import { AuthSession } from "../src/modules/auth/session.model.js";

async function migrate(): Promise<void> {
  const config = loadEnvironment();
  const logger = createLogger(config);

  const apply = process.argv.includes("--apply");

  try {
    await connectDatabase(config, logger);

    const users = await User.collection
      .find(
        {},
        {
          projection: {
            email: 1,
            username: 1,
            role: 1,
            banned: 1,
            authVersion: 1,
          },
        },
      )
      .toArray();

    const emails = new Set<string>();
    const usernames = new Set<string>();

    const conflicts: string[] = [];

    for (const user of users) {
      const email =
        typeof user.email === "string" ? user.email.trim().toLowerCase() : "";

      const username = typeof user.username === "string" ? user.username : "";

      if (!email || emails.has(email)) {
        conflicts.push(`Email conflict: ${user._id}`);
      }

      if (!username || usernames.has(username)) {
        conflicts.push(`Username conflict: ${user._id}`);
      }

      if (user.role !== undefined && !USER_ROLES.includes(user.role)) {
        conflicts.push(`Invalid role: ${user._id}`);
      }

      if (
        user.authVersion !== undefined &&
        (!Number.isInteger(user.authVersion) || user.authVersion < 0)
      ) {
        conflicts.push(`Invalid auth version: ${user._id}`);
      }

      if (user.banned !== undefined && typeof user.banned !== "boolean") {
        conflicts.push(`Invalid ban status: ${user._id}`);
      }

      emails.add(email);
      usernames.add(username);
    }

    if (conflicts.length > 0) {
      logger.error({ conflicts }, "Migration aborted due to account conflicts");

      process.exitCode = 1;
      return;
    }

    logger.info(
      {
        users: users.length,

        admins: users.filter((user) => user.role === "Admin").length,

        authors: users.filter((user) => user.role === "Author").length,

        mode: apply ? "apply" : "dry-run",
      },
      "Authentication migration preflight passed",
    );

    if (!apply) {
      logger.info("Dry run completed. No database changes made.");

      return;
    }

    for (const user of users) {
      const changes: Record<string, unknown> = {
        email: user.email.trim().toLowerCase(),
      };

      if (user.authVersion === undefined) {
        changes.authVersion = 0;
      }

      if (user.banned === undefined) {
        changes.banned = false;
      }

      if (user.role === undefined) {
        changes.role = "User";
      }

      await User.collection.updateOne({ _id: user._id }, { $set: changes });
    }

    const database = mongoose.connection.db;

    if (!database) {
      throw new Error("Database connection unavailable");
    }

    const collections = await database
      .listCollections({ name: "auth_sessions" }, { nameOnly: true })
      .toArray();

    if (collections.length === 0) {
      await AuthSession.createCollection();
    }

    await User.createIndexes();
    await AuthSession.createIndexes();

    logger.info("Authentication migration completed");
  } finally {
    await disconnectDatabase(logger);
  }
}

migrate().catch(() => {
  console.error("Authentication migration failed");

  process.exitCode = 1;
});
