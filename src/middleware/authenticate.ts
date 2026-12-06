import mongoose from "mongoose";

import type { RequestHandler } from "express";

import type { Environment } from "../config/environment.js";

import type { UserRole } from "../modules/users/user.model.js";

import { UserRepository } from "../modules/users/user.repository.js";

import { TokenService } from "../modules/auth/token.service.js";

import { AuthSession } from "../modules/auth/session.model.js";

import { AppError } from "../shared/errors/app-error.js";

export interface AuthenticatedUser {
  id: string;
  role: UserRole;
  sessionId: string;
  authVersion: number;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthenticatedUser;
    }
  }
}

export function authenticate(config: Environment): RequestHandler {
  const tokens = new TokenService(config);
  const users = new UserRepository();

  return async (req, _res, next) => {
    const authorization = req.get("Authorization");

    const match = authorization?.match(/^Bearer ([^\s]+)$/i);

    const token = match?.[1];

    if (!token) {
      throw new AppError(
        401,
        "AUTHENTICATION_REQUIRED",
        "Authentication is required",
      );
    }

    const payload = tokens.verifyAccessToken(token);

    const [user, session] = await Promise.all([
      users.findById(payload.sub),

      AuthSession.findOne({
        _id: payload.sid,
        userId: payload.sub,

        expiresAt: mongoose.trusted({
          $gt: new Date(),
        }),
      }).exec(),
    ]);

    if (
      !user ||
      user.banned ||
      !session ||
      payload.ver !== (user.authVersion ?? 0) ||
      session.authVersion !== payload.ver
    ) {
      throw new AppError(
        401,
        "INVALID_SESSION",
        "Your session is invalid or expired",
      );
    }

    req.auth = {
      id: user._id.toString(),
      role: user.role,
      sessionId: session._id.toString(),
      authVersion: user.authVersion ?? 0,
    };

    next();
  };
}
