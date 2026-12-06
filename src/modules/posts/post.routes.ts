import { Router } from "express";

import type { Environment } from "../../config/environment.js";

import type { RequestHandler } from "express";

import { rateLimit } from "express-rate-limit";

import { authenticate } from "../../middleware/authenticate.js";

import { authorize } from "../../middleware/authorize.js";

import { PostController } from "./post.controller.js";

import { ViewController } from "../views/view.controller.js";

import { AppError } from "../../shared/errors/app-error.js";

const noStore: RequestHandler = (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");

  next();
};

export function createPostRouter(config: Environment): Router {
  const router = Router();

  const controller = new PostController(config);

  const viewController = new ViewController(config);

  const authenticated = authenticate(config);

  const authorOrAdmin = authorize("Author", "Admin");

  const optionallyAuthenticated: RequestHandler = (req, res, next) => {
    if (req.get("Authorization") === undefined) {
      next();
      return;
    }

    return authenticated(req, res, next);
  };

  const viewRateLimiter = rateLimit({
    windowMs: config.VIEW_RATE_LIMIT_WINDOW_MS,

    limit: config.VIEW_RATE_LIMIT_MAX,

    standardHeaders: "draft-7",
    legacyHeaders: false,

    handler: (_req, _res, next) => {
      next(
        new AppError(
          429,
          "VIEW_RATE_LIMIT_EXCEEDED",
          "Too many view registration requests",
        ),
      );
    },
  });

  router.get("/", controller.listPublic);

  router.get(
    "/manage",
    noStore,
    authenticated,
    authorOrAdmin,
    controller.listManaged,
  );

  router.get(
    "/manage/:id",
    noStore,
    authenticated,
    authorOrAdmin,
    controller.getManaged,
  );

  router.get("/id/:id", controller.getPublicById);

  router.post(
    "/:id/views",
    noStore,
    viewRateLimiter,
    optionallyAuthenticated,
    viewController.register,
  );

  router.post("/", noStore, authenticated, authorOrAdmin, controller.create);

  router.patch(
    "/:id",
    noStore,
    authenticated,
    authorOrAdmin,
    controller.update,
  );

  router.delete(
    "/:id",
    noStore,
    authenticated,
    authorOrAdmin,
    controller.delete,
  );

  router.get("/:slug", controller.getPublic);

  return router;
}
