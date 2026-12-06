import { Router } from "express";

import type { Environment } from "../../config/environment.js";

import { authenticate } from "../../middleware/authenticate.js";

import { authorize } from "../../middleware/authorize.js";

import { UserController } from "./user.controller.js";

export function createUserRouter(config: Environment): Router {
  const router = Router();

  const controller = new UserController(config);

  const authenticated = authenticate(config);

  const adminOnly = authorize("Admin");

  router.use((_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");

    next();
  });

  router.get("/", authenticated, adminOnly, controller.getUsers);

  router.patch("/me", authenticated, controller.updateProfile);

  router.patch("/me/email", authenticated, controller.changeEmail);

  router.patch("/me/password", authenticated, controller.changePassword);

  router.patch("/:id/role", authenticated, adminOnly, controller.updateRole);

  router.patch("/:id/ban", authenticated, adminOnly, controller.updateBan);

  router.get("/:id", controller.getPublicUser);

  return router;
}
