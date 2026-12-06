import { describe, expect, it } from "vitest";

import { loadEnvironment } from "../src/config/environment.js";

import {
  registerSchema,
  loginSchema,
} from "../src/modules/auth/dto/auth.dto.js";

import {
  changePasswordSchema,
  updateProfileSchema,
  updateUserRoleSchema,
} from "../src/modules/users/dto/user.dto.js";

import { User } from "../src/modules/users/user.model.js";

import {
  toPublicUserDto,
  toCurrentUserDto,
  toAdminUserDto,
} from "../src/modules/users/dto/user.dto.js";

import { TokenService } from "../src/modules/auth/token.service.js";

import { requireOwnerOrAdmin } from "../src/middleware/authorize.js";

const config = loadEnvironment({
  NODE_ENV: "test",
  MONGODB_URI: "mongodb://localhost:27017/blog_test",
  SECRET: "a".repeat(128),
  CORS_ORIGINS: "https://blog.catielanier.ca",
  LOG_LEVEL: "silent",
});

const validRegistration = {
  email: "test@example.com",
  username: "test-user",
  password: "a-secure-test-password",
};

describe("Registration DTO", () => {
  it("accepts valid registration", () => {
    expect(registerSchema.safeParse(validRegistration).success).toBe(true);
  });

  it("normalizes email addresses", () => {
    const result = registerSchema.parse({
      ...validRegistration,
      email: " Test@Example.com ",
    });

    expect(result.email).toBe("test@example.com");
  });

  it.each([
    { role: "Admin" },
    { role: "Author" },
    { role: "User" },
    { banned: false },
    { authVersion: 0 },
    { id: "123" },
    { joinDate: "2020-01-01" },
  ])("rejects protected fields %j", (fields) => {
    expect(
      registerSchema.safeParse({
        ...validRegistration,
        ...fields,
      }).success,
    ).toBe(false);
  });

  it("rejects short passwords", () => {
    expect(
      registerSchema.safeParse({
        ...validRegistration,
        password: "short",
      }).success,
    ).toBe(false);
  });

  it("rejects passwords exceeding bcrypt limits", () => {
    expect(
      registerSchema.safeParse({
        ...validRegistration,
        password: "a".repeat(73),
      }).success,
    ).toBe(false);
  });

  it("rejects oversized Unicode passwords", () => {
    expect(
      registerSchema.safeParse({
        ...validRegistration,
        password: "界".repeat(30),
      }).success,
    ).toBe(false);
  });

  it("rejects invalid usernames", () => {
    expect(
      registerSchema.safeParse({
        ...validRegistration,
        username: "<script>",
      }).success,
    ).toBe(false);
  });
});

describe("Login DTO", () => {
  it("accepts legacy short passwords", () => {
    expect(
      loginSchema.safeParse({
        email: "test@example.com",
        password: "old",
      }).success,
    ).toBe(true);
  });

  it("rejects object injection", () => {
    expect(
      loginSchema.safeParse({
        email: {
          $ne: null,
        },
        password: "password",
      }).success,
    ).toBe(false);
  });
});

describe("User model and DTOs", () => {
  const user = new User({
    ...validRegistration,
  });

  it("defaults to the User role", () => {
    expect(user.role).toBe("User");
  });

  it("defaults to an unbanned account", () => {
    expect(user.banned).toBe(false);
  });

  it("excludes passwords from public DTOs", () => {
    const dto = toPublicUserDto(user);

    expect(dto).not.toHaveProperty("password");
    expect(dto).not.toHaveProperty("email");
    expect(dto).not.toHaveProperty("role");
    expect(dto).not.toHaveProperty("authVersion");
  });

  it("excludes passwords from private DTOs", () => {
    const dto = toCurrentUserDto(user);

    expect(dto).toHaveProperty("email");
    expect(dto).toHaveProperty("role");
    expect(dto).not.toHaveProperty("password");
    expect(dto).not.toHaveProperty("authVersion");
  });

  it("excludes passwords from Admin DTOs", () => {
    const dto = toAdminUserDto(user);

    expect(dto).toHaveProperty("banned");
    expect(dto).not.toHaveProperty("password");
    expect(dto).not.toHaveProperty("authVersion");
  });

  it("rejects role changes through profile updates", () => {
    expect(
      updateProfileSchema.safeParse({
        username: "new-name",
        role: "Admin",
      }).success,
    ).toBe(false);
  });

  it("rejects unknown roles", () => {
    expect(
      updateUserRoleSchema.safeParse({
        role: "SuperAdmin",
      }).success,
    ).toBe(false);
  });

  it("requires the existing password", () => {
    expect(
      changePasswordSchema.safeParse({
        newPassword: "a-new-secure-password",
      }).success,
    ).toBe(false);
  });
});

describe("Token service", () => {
  const service = new TokenService(config);

  const user = new User({
    ...validRegistration,
  });

  const sessionId = "0123456789abcdef01234567";

  it("issues and verifies access tokens", () => {
    const token = service.issueAccessToken(user, sessionId);

    const payload = service.verifyAccessToken(token);

    expect(payload.sub).toBe(user._id.toString());

    expect(payload.sid).toBe(sessionId);

    expect(payload.type).toBe("access");

    expect(payload.exp - payload.iat).toBe(config.ACCESS_TOKEN_TTL_SECONDS);
  });

  it("rejects malformed tokens", () => {
    expect(() => service.verifyAccessToken("invalid-token")).toThrow();
  });

  it("rejects tokens signed by another secret", () => {
    const otherService = new TokenService({
      ...config,
      SECRET: "b".repeat(128),
    });

    const token = otherService.issueAccessToken(user, sessionId);

    expect(() => service.verifyAccessToken(token)).toThrow();
  });

  it("generates unique refresh tokens", () => {
    const first = service.generateRefreshToken();

    const second = service.generateRefreshToken();

    expect(first).toHaveLength(64);
    expect(first).not.toBe(second);
  });

  it("hashes refresh tokens consistently", () => {
    const token = service.generateRefreshToken();

    const hash = service.hashRefreshToken(token);

    expect(hash).toHaveLength(64);
    expect(hash).not.toBe(token);

    expect(service.hashRefreshToken(token)).toBe(hash);
  });
});

describe("Ownership authorization", () => {
  const auth = {
    id: "user-1",
    role: "User" as const,
    sessionId: "session-1",
    authVersion: 0,
  };

  it("allows owners to modify resources", () => {
    expect(() => requireOwnerOrAdmin(auth, "user-1")).not.toThrow();
  });

  it("rejects another user's resource", () => {
    expect(() => requireOwnerOrAdmin(auth, "user-2")).toThrow();
  });

  it("allows Admins to modify resources", () => {
    expect(() =>
      requireOwnerOrAdmin(
        {
          ...auth,
          role: "Admin",
        },
        "user-2",
      ),
    ).not.toThrow();
  });
});
