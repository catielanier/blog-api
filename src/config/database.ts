import mongoose from "mongoose";

import type { Logger } from "pino";
import type { Environment } from "./environment.js";

export async function connectDatabase(
  config: Environment,
  logger: Logger,
): Promise<void> {
  mongoose.set("strictQuery", true);
  mongoose.set("sanitizeFilter", true);
  mongoose.set("bufferCommands", false);

  await mongoose.connect(config.MONGODB_URI, {
    autoIndex: false,
    autoCreate: false,
    maxPoolSize: 10,
    minPoolSize: 0,
    serverSelectionTimeoutMS: 5000,
    connectTimeoutMS: 10000,
  });

  logger.info("Connected to MongoDB");

  mongoose.connection.on("disconnected", () => {
    logger.warn("MongoDB disconnected");
  });

  mongoose.connection.on("reconnected", () => {
    logger.info("MongoDB reconnected");
  });

  mongoose.connection.on("error", () => {
    logger.error("MongoDB connection error");
  });
}

export async function disconnectDatabase(logger: Logger): Promise<void> {
  await mongoose.disconnect();

  logger.info("MongoDB disconnected");
}

export function isDatabaseConnected(): boolean {
  return mongoose.connection.readyState === 1;
}
