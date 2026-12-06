import { createServer } from "node:http";

import { createApp } from "./app.js";

import { loadEnvironment } from "./config/environment.js";

import { createLogger } from "./config/logger.js";

import { connectDatabase, disconnectDatabase } from "./config/database.js";

async function main(): Promise<void> {
  const config = loadEnvironment();
  const logger = createLogger(config);

  try {
    await connectDatabase(config, logger);

    const app = createApp({
      config,
      logger,
    });

    const server = createServer(app);

    server.requestTimeout = 30000;
    server.headersTimeout = 15000;
    server.keepAliveTimeout = 5000;
    server.maxHeadersCount = 100;

    server.on("error", () => {
      logger.fatal("HTTP server failed");

      void shutdown("SERVER_ERROR", 1);
    });

    let shuttingDown = false;

    async function shutdown(signal: string, exitCode = 0): Promise<void> {
      if (shuttingDown) {
        return;
      }

      shuttingDown = true;

      logger.info({ signal }, "Shutting down API");

      const forceShutdown = setTimeout(() => {
        logger.fatal("Graceful shutdown timed out");
        process.exit(1);
      }, 10000);

      forceShutdown.unref();

      try {
        await new Promise<void>((resolve, reject) => {
          if (!server.listening) {
            resolve();
            return;
          }

          server.close((error) => {
            if (error) {
              reject(error);
              return;
            }

            resolve();
          });
        });

        await disconnectDatabase(logger);

        process.exitCode = exitCode;
      } catch {
        logger.error("Graceful shutdown failed");

        process.exitCode = 1;
      } finally {
        clearTimeout(forceShutdown);
      }
    }

    process.once("SIGTERM", () => {
      void shutdown("SIGTERM");
    });

    process.once("SIGINT", () => {
      void shutdown("SIGINT");
    });

    server.listen(config.PORT, () => {
      logger.info({ port: config.PORT }, "Blog API v2 started");
    });
  } catch {
    logger.fatal("API startup failed");

    await disconnectDatabase(logger).catch(() => {
      logger.error("Database cleanup failed");
    });

    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  console.error(
    error instanceof Error
      ? error.message
      : "Application initialization failed",
  );

  process.exitCode = 1;
});
