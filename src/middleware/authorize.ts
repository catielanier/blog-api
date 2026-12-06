import type { Request, RequestHandler } from "express";

import type { UserRole } from "../modules/users/user.model.js";

import type { AuthenticatedUser } from "./authenticate.js";

import { AppError } from "../shared/errors/app-error.js";

export function requireAuth(req: Request): AuthenticatedUser {
  if (!req.auth) {
    throw new AppError(
      401,
      "AUTHENTICATION_REQUIRED",
      "Authentication is required",
    );
  }

  return req.auth;
}

export function authorize(...roles: UserRole[]): RequestHandler {
  return (req, _res, next) => {
    const auth = requireAuth(req);

    if (!roles.includes(auth.role)) {
      throw new AppError(
        403,
        "INSUFFICIENT_PERMISSIONS",
        "You do not have permission to perform this operation",
      );
    }

    next();
  };
}

export function requireOwnerOrAdmin(
  auth: AuthenticatedUser,
  ownerId: string,
): void {
  if (auth.role !== "Admin" && auth.id !== ownerId) {
    throw new AppError(
      403,
      "INSUFFICIENT_PERMISSIONS",
      "You do not have permission to modify this resource",
    );
  }
}
