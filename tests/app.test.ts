import { describe, expect, it } from "vitest";
import request from "supertest";

import { createApp } from "../src/app.js";
import { createLogger } from "../src/config/logger.js";
import { loadEnvironment } from "../src/config/environment.js";

const config = loadEnvironment({
  NODE_ENV: "test",
  PORT: "4000",
  MONGODB_URI: "mongodb://localhost:27017/blog_test",
  SECRET: "a".repeat(128),
  CORS_ORIGINS: "https://blog.catielanier.ca",
  LOG_LEVEL: "silent",
});

const logger = createLogger(config);

function makeApp(databaseReady = true) {
  return createApp({
    config,
    logger,
    databaseReady: () => databaseReady,
  });
}

describe("Application", () => {
  it("returns a healthy application response", async () => {
    const response = await request(makeApp()).get("/api/v2/health");

    expect(response.status).toBe(200);
    expect(response.body.status).toBe("ok");
  });

  it("reports database readiness", async () => {
    const response = await request(makeApp()).get("/api/v2/health/ready");

    expect(response.status).toBe(200);
    expect(response.body.database).toBe("connected");
  });

  it("reports an unavailable database", async () => {
    const response = await request(makeApp(false)).get("/api/v2/health/ready");

    expect(response.status).toBe(503);
    expect(response.body.database).toBe("disconnected");
  });

  it("returns a consistent 404 response", async () => {
    const response = await request(makeApp()).get("/api/v2/unknown");

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("NOT_FOUND");
    expect(response.body.error.requestId).toBeDefined();
  });

  it("sets a request identifier", async () => {
    const response = await request(makeApp()).get("/api/v2/health");

    expect(response.headers["x-request-id"]).toBeDefined();
  });

  it("sets security headers", async () => {
    const response = await request(makeApp()).get("/api/v2/health");

    expect(response.headers["x-content-type-options"]).toBe("nosniff");

    expect(response.headers["x-powered-by"]).toBeUndefined();
  });

  it("allows configured origins", async () => {
    const response = await request(makeApp())
      .get("/api/v2/health")
      .set("Origin", "https://blog.catielanier.ca");

    expect(response.status).toBe(200);

    expect(response.headers["access-control-allow-origin"]).toBe(
      "https://blog.catielanier.ca",
    );
  });

  it("rejects unconfigured origins", async () => {
    const response = await request(makeApp())
      .get("/api/v2/health")
      .set("Origin", "https://example.com");

    expect(response.status).toBe(403);

    expect(response.body.error.code).toBe("ORIGIN_NOT_ALLOWED");
  });

  it("rejects malformed JSON", async () => {
    const response = await request(makeApp())
      .post("/api/v2/unknown")
      .set("Content-Type", "application/json")
      .send('{"invalid":');

    expect(response.status).toBe(400);

    expect(response.body.error.code).toBe("INVALID_JSON");
  });

  it("rate limits excessive requests", async () => {
    const app = createApp({
      config: {
        ...config,
        RATE_LIMIT_MAX: 1,
      },
      logger,
      databaseReady: () => true,
    });

    await request(app).get("/api/v2/unknown");

    const response = await request(app).get("/api/v2/unknown");

    expect(response.status).toBe(429);
    expect(response.body.error.code).toBe("RATE_LIMIT_EXCEEDED");
  });
});
