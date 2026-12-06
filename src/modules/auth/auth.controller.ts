import type { CookieOptions, Request, RequestHandler, Response } from "express";

import type { Environment } from "../../config/environment.js";

import { parseDto } from "../../middleware/validate.js";

import { requireAuth } from "../../middleware/authorize.js";

import { AppError } from "../../shared/errors/app-error.js";

import { UserRepository } from "../users/user.repository.js";

import { toCurrentUserDto } from "../users/dto/user.dto.js";

import { registerSchema, loginSchema } from "./dto/auth.dto.js";

import { AuthService } from "./auth.service.js";

const REFRESH_COOKIE = "blog_refresh";

export class AuthController {
  private readonly service: AuthService;
  private readonly users = new UserRepository();

  constructor(private readonly config: Environment) {
    this.service = new AuthService(config);
  }

  register: RequestHandler = async (req, res) => {
    const input = parseDto(registerSchema, req.body);

    const result = await this.service.register(input);

    this.setRefreshCookie(res, result.refreshToken, result.expiresAt);

    res.status(201).json({
      data: result.response,
    });
  };

  login: RequestHandler = async (req, res) => {
    const input = parseDto(loginSchema, req.body);

    const result = await this.service.login(input);

    this.setRefreshCookie(res, result.refreshToken, result.expiresAt);

    res.status(200).json({
      data: result.response,
    });
  };

  refresh: RequestHandler = async (req, res) => {
    const refreshToken = this.getRefreshCookie(req);

    const result = await this.service.refresh(refreshToken);

    this.setRefreshCookie(res, result.refreshToken, result.expiresAt);

    res.status(200).json({
      data: result.response,
    });
  };

  logout: RequestHandler = async (req, res) => {
    const token: unknown = req.cookies?.[REFRESH_COOKIE];

    if (typeof token === "string" && /^[a-f0-9]{64}$/.test(token)) {
      await this.service.logout(token);
    }

    res.clearCookie(REFRESH_COOKIE, this.cookieOptions());

    res.status(204).end();
  };

  me: RequestHandler = async (req, res) => {
    const auth = requireAuth(req);

    const user = await this.users.findById(auth.id);

    if (!user || user.banned) {
      throw new AppError(401, "INVALID_SESSION", "Your session is invalid");
    }

    res.status(200).json({
      data: toCurrentUserDto(user),
    });
  };

  private cookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      secure: this.config.NODE_ENV === "production",
      sameSite: "strict",
      path: "/api/v2/auth",
    };
  }

  private setRefreshCookie(
    res: Response,
    token: string,
    expiresAt: Date,
  ): void {
    res.cookie(REFRESH_COOKIE, token, {
      ...this.cookieOptions(),
      expires: expiresAt,
    });
  }

  private getRefreshCookie(req: Request): string {
    const token: unknown = req.cookies?.[REFRESH_COOKIE];

    if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) {
      throw new AppError(
        401,
        "INVALID_SESSION",
        "A valid refresh session is required",
      );
    }

    return token;
  }
}
