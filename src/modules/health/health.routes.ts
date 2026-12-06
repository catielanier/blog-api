import { Router } from "express";

import type { HealthResponseDto, ReadinessResponseDto } from "./health.dto.js";

export function createHealthRouter(databaseReady: () => boolean): Router {
  const router = Router();

  router.get("/", (_req, res) => {
    const response: HealthResponseDto = {
      status: "ok",
      timestamp: new Date().toISOString(),
    };

    res.status(200).json(response);
  });

  router.get("/ready", (_req, res) => {
    const connected = databaseReady();

    const response: ReadinessResponseDto = {
      status: connected ? "ok" : "unavailable",
      database: connected ? "connected" : "disconnected",
      timestamp: new Date().toISOString(),
    };

    res.status(connected ? 200 : 503).json(response);
  });

  return router;
}
