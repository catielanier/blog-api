import { randomUUID } from "node:crypto";

import express from "express";
import type { Express } from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { pinoHttp } from "pino-http";

import type { Logger } from "pino";
import type { Environment } from "./config/environment.js";

import { isDatabaseConnected } from "./config/database.js";
import { createHealthRouter } from "./modules/health/health.routes.js";
import { AppError } from "./shared/errors/app-error.js";
import { notFound } from "./middleware/not-found.js";
import { errorHandler } from "./middleware/error-handler.js";

import cookieParser from "cookie-parser";

import { createAuthRouter } from "./modules/auth/auth.routes.js";

import { createUserRouter } from "./modules/users/user.routes.js";

import { createPostRouter } from "./modules/posts/post.routes.js";

import { createTagRouter } from "./modules/tags/tag.routes.js";

import { createCommentRouters } from "./modules/comments/comment.routes.js";

interface AppOptions {
  config: Environment;
  logger: Logger;
  databaseReady?: () => boolean;
}

export function createApp({
  config,
  logger,
  databaseReady = isDatabaseConnected,
}: AppOptions): Express {
  const app = express();

  app.disable("x-powered-by");

  const commentRouters = createCommentRouters(config);

  app.set("trust proxy", config.TRUST_PROXY);
  app.set("query parser", "simple");

  app.use(
    pinoHttp({
      logger,

      genReqId: () => randomUUID(),

      serializers: {
        req: (req) => ({
          id: req.id,
          method: req.method,
        }),

        res: (res) => ({
          statusCode: res.statusCode,
        }),
      },
    }),
  );

  app.use((req, res, next) => {
    res.setHeader("X-Request-ID", String(req.id));

    next();
  });

  app.use(helmet());

  const allowedOrigins = new Set(config.CORS_ORIGINS);

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.has(origin)) {
          callback(null, true);
          return;
        }

        callback(
          new AppError(
            403,
            "ORIGIN_NOT_ALLOWED",
            "Request origin is not allowed",
          ),
        );
      },

      methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],

      allowedHeaders: ["Content-Type", "Authorization"],

      exposedHeaders: ["X-Request-ID"],
      credentials: true,
      maxAge: 86400,
    }),
  );

  app.use("/api/v2/health", createHealthRouter(databaseReady));

  app.use(
    "/api",
    rateLimit({
      windowMs: config.RATE_LIMIT_WINDOW_MS,
      limit: config.RATE_LIMIT_MAX,

      standardHeaders: "draft-7",
      legacyHeaders: false,

      handler: (_req, _res, next) => {
        next(
          new AppError(
            429,
            "RATE_LIMIT_EXCEEDED",
            "Too many requests. Please try again later.",
          ),
        );
      },
    }),
  );

  app.use(
    express.json({
      limit: "1mb",
      strict: true,
    }),
  );

  // Additional v2 modules will be mounted here:
  //
  // /api/v2/comments

  app.use(cookieParser());

  app.use("/api/v2/auth", createAuthRouter(config));

  app.use("/api/v2/users", createUserRouter(config));

  app.use("/api/v2/posts", createPostRouter(config));

  app.use("/api/v2/tags", createTagRouter(config));

  app.use("/api/v2/posts/:id/comments", commentRouters.articleComments);

  app.use("/api/v2/comments", commentRouters.comments);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
