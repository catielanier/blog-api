import { describe, expect, it } from "vitest";

import {
  createVisitorCookie,
  verifyVisitorCookie,
  createVisitorKey,
  getCooldownExpiry,
  isWithinCooldown,
} from "../src/modules/views/visitor.js";

import {
  registerViewParamsSchema,
  registerViewBodySchema,
} from "../src/modules/views/dto/view.dto.js";

const SECRET = "a".repeat(64);
const OTHER_SECRET = "b".repeat(64);

const POST_ID = "0123456789abcdef01234567";

describe("Visitor cookies", () => {
  it("generates a signed visitor cookie", () => {
    const visitor = createVisitorCookie(SECRET);

    expect(visitor.visitorId).toMatch(/^[a-f0-9]{64}$/);

    expect(visitor.cookie).toHaveLength(129);
  });

  it("generates unique visitor IDs", () => {
    const first = createVisitorCookie(SECRET);

    const second = createVisitorCookie(SECRET);

    expect(first.visitorId).not.toBe(second.visitorId);
  });

  it("verifies valid cookies", () => {
    const visitor = createVisitorCookie(SECRET);

    expect(verifyVisitorCookie(visitor.cookie, SECRET)).toBe(visitor.visitorId);
  });

  it("rejects cookies signed with another secret", () => {
    const visitor = createVisitorCookie(SECRET);

    expect(verifyVisitorCookie(visitor.cookie, OTHER_SECRET)).toBeNull();
  });

  it("rejects tampered visitor IDs", () => {
    const visitor = createVisitorCookie(SECRET);

    const replacement = visitor.visitorId.startsWith("a") ? "b" : "a";

    const tampered = replacement + visitor.cookie.slice(1);

    expect(verifyVisitorCookie(tampered, SECRET)).toBeNull();
  });

  it("rejects tampered signatures", () => {
    const visitor = createVisitorCookie(SECRET);

    const lastCharacter = visitor.cookie.at(-1);

    const replacement = lastCharacter === "a" ? "b" : "a";

    const tampered = visitor.cookie.slice(0, -1) + replacement;

    expect(verifyVisitorCookie(tampered, SECRET)).toBeNull();
  });

  it.each([undefined, null, "", "invalid-cookie", 123, {}, "a".repeat(129)])(
    "rejects malformed cookies",
    (cookie) => {
      expect(verifyVisitorCookie(cookie, SECRET)).toBeNull();
    },
  );
});

describe("Visitor keys", () => {
  it("produces deterministic keys", () => {
    const first = createVisitorKey("authenticated", POST_ID, SECRET);

    const second = createVisitorKey("authenticated", POST_ID, SECRET);

    expect(first).toBe(second);
  });

  it("separates anonymous and authenticated identities", () => {
    const anonymous = createVisitorKey("anonymous", POST_ID, SECRET);

    const authenticated = createVisitorKey("authenticated", POST_ID, SECRET);

    expect(anonymous).not.toBe(authenticated);
  });

  it("produces different keys for different visitors", () => {
    const first = createVisitorKey("anonymous", "visitor-one", SECRET);

    const second = createVisitorKey("anonymous", "visitor-two", SECRET);

    expect(first).not.toBe(second);
  });

  it("does not expose the original identifier", () => {
    const key = createVisitorKey("authenticated", POST_ID, SECRET);

    expect(key).toHaveLength(64);
    expect(key).not.toContain(POST_ID);
  });
});

describe("View cooldown", () => {
  const now = new Date("2026-12-06T03:00:00Z");

  const expiry = getCooldownExpiry(now, 30);

  it("calculates the expiration date", () => {
    expect(expiry.toISOString()).toBe("2026-12-06T03:30:00.000Z");
  });

  it("rejects views inside the cooldown", () => {
    expect(isWithinCooldown(expiry, new Date("2026-12-06T03:15:00Z"))).toBe(
      true,
    );
  });

  it("allows views at the expiration boundary", () => {
    expect(isWithinCooldown(expiry, new Date("2026-12-06T03:30:00Z"))).toBe(
      false,
    );
  });

  it("allows views after expiration", () => {
    expect(isWithinCooldown(expiry, new Date("2026-12-06T04:00:00Z"))).toBe(
      false,
    );
  });

  it("supports configurable cooldown durations", () => {
    expect(getCooldownExpiry(now, 5).toISOString()).toBe(
      "2026-12-06T03:05:00.000Z",
    );
  });
});

describe("View request validation", () => {
  it("accepts valid article IDs", () => {
    expect(
      registerViewParamsSchema.safeParse({
        id: POST_ID,
      }).success,
    ).toBe(true);
  });

  it("rejects invalid article IDs", () => {
    expect(
      registerViewParamsSchema.safeParse({
        id: "invalid-id",
      }).success,
    ).toBe(false);
  });

  it("accepts an empty body", () => {
    expect(registerViewBodySchema.safeParse({}).success).toBe(true);
  });

  it.each([
    { reads: 1000 },
    { viewCount: 1000 },
    { visitorId: "fake-visitor" },
    { userId: POST_ID },
    { countedAt: "2026-12-06T03:00:00Z" },
    { cooldown: 0 },
    { counted: true },
  ])("rejects client-controlled tracking fields", (body) => {
    expect(registerViewBodySchema.safeParse(body).success).toBe(false);
  });
});
