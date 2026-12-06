import { createHash, randomBytes } from "node:crypto";

import jwt from "jsonwebtoken";

import { z } from "zod";

import type { Environment } from "../../config/environment.js";

import type { UserDocument } from "../users/user.model.js";

import { objectIdSchema } from "../users/dto/user.dto.js";

import { AppError } from "../../shared/errors/app-error.js";

const accessTokenPayloadSchema = z.object({
  sub: objectIdSchema,
  sid: objectIdSchema,
  ver: z.number().int().nonnegative(),
  exp: z.number().int(),
  iat: z.number().int(),
  type: z.literal("access"),
});

export type AccessTokenPayload = z.infer<typeof accessTokenPayloadSchema>;

export class TokenService {
  constructor(private readonly config: Environment) {}

  issueAccessToken(user: UserDocument, sessionId: string): string {
    return jwt.sign(
      {
        sid: sessionId,
        ver: user.authVersion ?? 0,
        type: "access",
      },
      this.config.SECRET,
      {
        algorithm: "HS256",
        subject: user._id.toString(),
        issuer: this.config.JWT_ISSUER,
        audience: this.config.JWT_AUDIENCE,
        expiresIn: this.config.ACCESS_TOKEN_TTL_SECONDS,
      },
    );
  }

  verifyAccessToken(token: string): AccessTokenPayload {
    try {
      const decoded = jwt.verify(token, this.config.SECRET, {
        algorithms: ["HS256"],
        issuer: this.config.JWT_ISSUER,
        audience: this.config.JWT_AUDIENCE,
      });

      return accessTokenPayloadSchema.parse(decoded);
    } catch {
      throw new AppError(
        401,
        "INVALID_ACCESS_TOKEN",
        "Authentication token is invalid or expired",
      );
    }
  }

  generateRefreshToken(): string {
    return randomBytes(32).toString("hex");
  }

  hashRefreshToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
  }

  getRefreshExpiration(): Date {
    const duration = this.config.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000;

    return new Date(Date.now() + duration);
  }
}
