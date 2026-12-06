import mongoose from "mongoose";

import { loadEnvironment } from "../src/config/environment.js";

import { createLogger } from "../src/config/logger.js";

import { connectDatabase, disconnectDatabase } from "../src/config/database.js";

import { View } from "../src/modules/views/view.model.js";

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

    const collections = await database
      .listCollections({}, { nameOnly: true })
      .toArray();

    const exists = collections.some(
      (collection) => collection.name === "post_views",
    );

    logger.info(
      {
        collection: "post_views",
        collectionExists: exists,

        indexes: [
          {
            name: "unique_post_visitor",
            unique: true,
          },
          {
            name: "view_expiration",
            expireAfterSeconds: 0,
          },
        ],

        mode: apply ? "apply" : "dry-run",
      },
      "View migration plan",
    );

    if (!apply) {
      logger.info("Dry run completed. No database changes made.");

      return;
    }

    if (!exists) {
      await View.createCollection();
    }

    await View.createIndexes();

    const indexes = await View.collection.indexes();

    logger.info(
      {
        collection: "post_views",
        indexes,
      },
      "View migration completed",
    );
  } finally {
    await disconnectDatabase(logger);
  }
}

migrate().catch((error: unknown) => {
  console.error(
    "View migration failed:",
    error instanceof Error ? error.name : "UnknownError",
  );

  process.exitCode = 1;
});
