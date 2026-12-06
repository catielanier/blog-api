import bcrypt from "bcryptjs";
import mongoose from "mongoose";

import type { Environment } from "../../config/environment.js";

import type { UserDocument } from "../users/user.model.js";

import type { RegisterDto, LoginDto, AuthResponseDto } from "./dto/auth.dto.js";

import { toCurrentUserDto } from "../users/dto/user.dto.js";

import { UserRepository } from "../users/user.repository.js";

import { AuthSession } from "./session.model.js";

import { TokenService } from "./token.service.js";

import { AppError } from "../../shared/errors/app-error.js";

interface AuthResult {
  response: AuthResponseDto;
  refreshToken: string;
  expiresAt: Date;
}

export class AuthService {
  private readonly tokens: TokenService;

  private readonly dummyHash: Promise<string>;

  constructor(
    private readonly config: Environment,

    private readonly users = new UserRepository(),
  ) {
    this.tokens = new TokenService(config);

    this.dummyHash = bcrypt.hash(
      "invalid-login-placeholder",
      config.BCRYPT_ROUNDS,
    );
  }

  async register(input: RegisterDto): Promise<AuthResult> {
    if (!this.config.REGISTRATION_ENABLED) {
      throw new AppError(
        403,
        "REGISTRATION_DISABLED",
        "Public registration is currently disabled",
      );
    }

    const passwordHash = await bcrypt.hash(
      input.password,
      this.config.BCRYPT_ROUNDS,
    );

    const user = await this.users.create({
      email: input.email,
      username: input.username,
      passwordHash,
    });

    return this.createSession(user);
  }

  async login(input: LoginDto): Promise<AuthResult> {
    const user = await this.users.findByEmailWithPassword(input.email);

    const hash = user?.password ?? (await this.dummyHash);

    const validPassword = await bcrypt.compare(input.password, hash);

    if (!user || !validPassword || user.banned) {
      throw new AppError(
        401,
        "INVALID_CREDENTIALS",
        "Invalid email or password",
      );
    }

    return this.createSession(user);
  }

  async refresh(refreshToken: string): Promise<AuthResult> {
    const tokenHash = this.tokens.hashRefreshToken(refreshToken);

    const nextToken = this.tokens.generateRefreshToken();

    const nextHash = this.tokens.hashRefreshToken(nextToken);

    const session = await AuthSession.findOneAndUpdate(
      {
        tokenHash,

        expiresAt: mongoose.trusted({
          $gt: new Date(),
        }),
      },
      {
        $set: {
          tokenHash: nextHash,
        },
      },
      {
        returnDocument: "after",
      },
    ).exec();

    if (!session) {
      throw this.invalidSession();
    }

    const user = await this.users.findById(session.userId.toString());

    if (
      !user ||
      user.banned ||
      session.authVersion !== (user.authVersion ?? 0)
    ) {
      await AuthSession.deleteOne({
        _id: session._id,
      });

      throw this.invalidSession();
    }

    return this.buildAuthResult(
      user,
      session._id.toString(),
      nextToken,
      session.expiresAt,
    );
  }

  async logout(refreshToken: string): Promise<void> {
    await AuthSession.deleteOne({
      tokenHash: this.tokens.hashRefreshToken(refreshToken),
    }).exec();
  }

  private async createSession(user: UserDocument): Promise<AuthResult> {
    const refreshToken = this.tokens.generateRefreshToken();

    const expiresAt = this.tokens.getRefreshExpiration();

    const session = await AuthSession.create({
      userId: user._id,

      tokenHash: this.tokens.hashRefreshToken(refreshToken),

      authVersion: user.authVersion ?? 0,

      expiresAt,
    });

    return this.buildAuthResult(
      user,
      session._id.toString(),
      refreshToken,
      expiresAt,
    );
  }

  private buildAuthResult(
    user: UserDocument,
    sessionId: string,
    refreshToken: string,
    expiresAt: Date,
  ): AuthResult {
    return {
      response: {
        accessToken: this.tokens.issueAccessToken(user, sessionId),

        tokenType: "Bearer",

        expiresIn: this.config.ACCESS_TOKEN_TTL_SECONDS,

        user: toCurrentUserDto(user),
      },

      refreshToken,
      expiresAt,
    };
  }

  private invalidSession(): AppError {
    return new AppError(
      401,
      "INVALID_SESSION",
      "Your session is invalid or expired",
    );
  }
}
