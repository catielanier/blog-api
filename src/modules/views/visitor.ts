import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const VISITOR_COOKIE_NAME = "blog_visitor";

const VISITOR_ID_PATTERN = /^[a-f0-9]{64}$/;

function signVisitorId(visitorId: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(`blog:visitor-cookie:v1:${visitorId}`)
    .digest("hex");
}

export function createVisitorCookie(secret: string): {
  visitorId: string;
  cookie: string;
} {
  const visitorId = randomBytes(32).toString("hex");

  const signature = signVisitorId(visitorId, secret);

  return {
    visitorId,
    cookie: `${visitorId}.${signature}`,
  };
}

export function verifyVisitorCookie(
  cookie: unknown,
  secret: string,
): string | null {
  if (typeof cookie !== "string" || cookie.length !== 129) {
    return null;
  }

  const parts = cookie.split(".");

  if (parts.length !== 2) {
    return null;
  }

  const visitorId = parts[0];
  const signature = parts[1];

  if (
    !visitorId ||
    !signature ||
    !VISITOR_ID_PATTERN.test(visitorId) ||
    !VISITOR_ID_PATTERN.test(signature)
  ) {
    return null;
  }

  const expected = signVisitorId(visitorId, secret);

  const suppliedBuffer = Buffer.from(signature, "hex");

  const expectedBuffer = Buffer.from(expected, "hex");

  if (!timingSafeEqual(suppliedBuffer, expectedBuffer)) {
    return null;
  }

  return visitorId;
}

export function createVisitorKey(
  type: "anonymous" | "authenticated",
  identifier: string,
  secret: string,
): string {
  return createHmac("sha256", secret)
    .update(`blog:view-deduplication:v1:${type}:${identifier}`)
    .digest("hex");
}

export function getCooldownExpiry(now: Date, cooldownMinutes: number): Date {
  return new Date(now.getTime() + cooldownMinutes * 60 * 1000);
}

export function isWithinCooldown(expiresAt: Date, now: Date): boolean {
  return expiresAt.getTime() > now.getTime();
}
