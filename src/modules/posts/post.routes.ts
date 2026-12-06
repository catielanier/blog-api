import { Router } from "express";

import type { RequestHandler } from "express";

import type { Environment } from "../../config/environment.js";

import { authenticate } from "../../middleware/authenticate.js";

import { authorize } from "../../middleware/authorize.js";

import { PostController } from "./post.controller.js";

const noStore: RequestHandler = (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");

  next();
};

export function createPostRouter(config: Environment): Router {
  const router = Router();

  const controller = new PostController(config);

  const authenticated = authenticate(config);

  const authorOrAdmin = authorize("Author", "Admin");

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
