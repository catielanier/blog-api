import { Router } from "express";

import type { RequestHandler } from "express";

import { rateLimit } from "express-rate-limit";

import type { Environment } from "../../config/environment.js";

import { authenticate } from "../../middleware/authenticate.js";

import { authorize, requireAuth } from "../../middleware/authorize.js";

import { AppError } from "../../shared/errors/app-error.js";

import { CommentController } from "./comment.controller.js";

const noStore: RequestHandler = (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");

  next();
};

export interface CommentRouters {
  articleComments: Router;
  comments: Router;
}

export function createCommentRouters(config: Environment): CommentRouters {
  const articleComments = Router({
    mergeParams: true,
  });

  const comments = Router();

  const controller = new CommentController(config);

  const authenticated = authenticate(config);

  const adminOnly = authorize("Admin");

  const submissionLimiter = rateLimit({
    windowMs: config.COMMENT_RATE_LIMIT_WINDOW_MS,

    limit: config.COMMENT_RATE_LIMIT_MAX,

    standardHeaders: "draft-7",
    legacyHeaders: false,

    keyGenerator: (req) => `comment:${requireAuth(req).id}`,

    handler: (_req, _res, next) => {
      next(
        new AppError(
          429,
          "COMMENT_RATE_LIMIT_EXCEEDED",
          "Too many comment submissions or edits",
        ),
      );
    },
  });

  // /posts/:id/comments

  articleComments.get("/", controller.listPublic);

  articleComments.post(
    "/",
    noStore,
    authenticated,
    submissionLimiter,
    controller.create,
  );

  // /comments

  comments.use(noStore);

  comments.get("/me", authenticated, controller.listOwn);

  comments.get("/manage", authenticated, adminOnly, controller.listManaged);

  comments.get("/manage/:id", authenticated, adminOnly, controller.getManaged);

  comments.patch(
    "/:id/moderation",
    authenticated,
    adminOnly,
    controller.moderate,
  );

  comments.patch("/:id", authenticated, submissionLimiter, controller.update);

  comments.delete("/:id", authenticated, controller.delete);

  return {
    articleComments,
    comments,
  };
}
