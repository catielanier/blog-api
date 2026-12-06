import { Router } from "express";

import type { Environment } from "../../config/environment.js";

import type { RequestHandler } from "express";

import { authenticate } from "../../middleware/authenticate.js";

import { authorize } from "../../middleware/authorize.js";

import { TagController } from "./tag.controller.js";

const noStore: RequestHandler = (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");

  next();
};

export function createTagRouter(config: Environment): Router {
  const router = Router();

  const controller = new TagController(config);

  const authenticated = authenticate(config);

  const authorOrAdmin = authorize("Author", "Admin");

  const adminOnly = authorize("Admin");

  router.get("/", controller.listPublic);

  router.get(
    "/manage",
    noStore,
    authenticated,
    authorOrAdmin,
    controller.listManaged,
  );

  router.post("/", noStore, authenticated, authorOrAdmin, controller.create);

  router.patch("/:id", noStore, authenticated, adminOnly, controller.update);

  router.delete("/:id", noStore, authenticated, adminOnly, controller.delete);

  router.get("/:slug", controller.getPublic);

  return router;
}
