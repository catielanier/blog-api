import pino from "pino";

import type { Environment } from "./environment.js";

export function createLogger(config: Environment) {
  return pino({
    level: config.LOG_LEVEL,

    base: {
      service: "blog-api",
      environment: config.NODE_ENV,
    },

    redact: {
      paths: [
        "req.headers.authorization",
        "req.headers.cookie",
        "res.headers.set-cookie",
        "password",
        "token",
        "refreshToken",
        "secret",
        "MONGODB_URI",
      ],
      censor: "[REDACTED]",
    },
  });
}
