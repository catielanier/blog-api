import { Router } from "express";

import rateLimit from "express-rate-limit";

import type { RequestHandler } from "express";

import type { Environment } from "../../config/environment.js";

import { authenticate } from "../../middleware/authenticate.js";

import { AuthController } from "./auth.controller.js";

import { AppError } from "../../shared/errors/app-error.js";

export function createAuthRouter(config: Environment): Router {
  const router = Router();

  const controller = new AuthController(config);

  const allowedOrigins = new Set(config.CORS_ORIGINS);

  const requireTrustedOrigin: RequestHandler = (req, _res, next) => {
    const origin = req.get("Origin");

    if (!origin || !allowedOrigins.has(origin)) {
      throw new AppError(
        403,
        "ORIGIN_NOT_ALLOWED",
        "A trusted request origin is required",
      );
    }

    next();
  };

  const authenticationLimiter = rateLimit({
    windowMs: config.AUTH_RATE_LIMIT_WINDOW_MS,

    limit: config.AUTH_RATE_LIMIT_MAX,

    standardHeaders: "draft-7",
    legacyHeaders: false,

    skipSuccessfulRequests: true,

    handler: (_req, _res, next) => {
      next(
        new AppError(
          429,
          "AUTH_RATE_LIMIT_EXCEEDED",
          "Too many authentication attempts",
        ),
      );
    },
  });

  router.use((_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");

    next();
  });

  router.post(
    "/register",
    authenticationLimiter,
    requireTrustedOrigin,
    controller.register,
  );

  router.post(
    "/login",
    authenticationLimiter,
    requireTrustedOrigin,
    controller.login,
  );

  router.post("/refresh", requireTrustedOrigin, controller.refresh);

  router.post("/logout", requireTrustedOrigin, controller.logout);

  router.get("/me", authenticate(config), controller.me);

  return router;
}
