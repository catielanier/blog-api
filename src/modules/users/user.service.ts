import bcrypt from "bcryptjs";

import type { Environment } from "../../config/environment.js";

import type { UserRole } from "./user.model.js";

import type {
  UpdateProfileDto,
  ChangeEmailDto,
  ChangePasswordDto,
} from "./dto/user.dto.js";

import type { PaginationQueryDto } from "../../shared/dto/pagination.dto.js";

import { createPaginatedResponse } from "../../shared/dto/pagination.dto.js";

import { UserRepository } from "./user.repository.js";

import { AuthSession } from "../auth/session.model.js";

import {
  toPublicUserDto,
  toCurrentUserDto,
  toAdminUserDto,
} from "./dto/user.dto.js";

import { AppError } from "../../shared/errors/app-error.js";

export class UserService {
  private readonly users = new UserRepository();

  constructor(private readonly config: Environment) {}

  async getPublicUser(id: string) {
    const user = await this.users.findById(id);

    if (!user) {
      throw this.userNotFound();
    }

    return toPublicUserDto(user);
  }

  async getUsers(query: PaginationQueryDto) {
    const { users, totalItems } = await this.users.findAll(query);

    return createPaginatedResponse(
      users.map(toAdminUserDto),
      query,
      totalItems,
    );
  }

  async updateProfile(id: string, input: UpdateProfileDto) {
    const data: { username?: string } = {};

    if (input.username !== undefined) {
      data.username = input.username;
    }

    const user = await this.users.updateProfile(id, data);

    if (!user) {
      throw this.userNotFound();
    }

    return toCurrentUserDto(user);
  }

  async changeEmail(id: string, input: ChangeEmailDto) {
    const user = await this.verifyPassword(id, input.currentPassword);

    const updated = await this.users.changeEmail(
      id,
      input.email,
      user.authVersion ?? 0,
    );

    if (!updated) {
      throw this.accountChanged();
    }

    await this.revokeSessions(id);

    return toCurrentUserDto(updated);
  }

  async changePassword(id: string, input: ChangePasswordDto): Promise<void> {
    const user = await this.verifyPassword(id, input.currentPassword);

    const passwordHash = await bcrypt.hash(
      input.newPassword,
      this.config.BCRYPT_ROUNDS,
    );

    const updated = await this.users.changePassword(
      id,
      passwordHash,
      user.authVersion ?? 0,
    );

    if (!updated) {
      throw this.accountChanged();
    }

    await this.revokeSessions(id);
  }

  async updateRole(actingUserId: string, targetUserId: string, role: UserRole) {
    this.preventSelfModification(actingUserId, targetUserId);

    const user = await this.users.updateRole(targetUserId, role);

    if (!user) {
      throw this.userNotFound();
    }

    await this.revokeSessions(targetUserId);

    return toAdminUserDto(user);
  }

  async updateBan(actingUserId: string, targetUserId: string, banned: boolean) {
    this.preventSelfModification(actingUserId, targetUserId);

    const user = await this.users.updateBan(targetUserId, banned);

    if (!user) {
      throw this.userNotFound();
    }

    await this.revokeSessions(targetUserId);

    return toAdminUserDto(user);
  }

  private async verifyPassword(id: string, password: string) {
    const user = await this.users.findByIdWithPassword(id);

    if (
      !user ||
      user.banned ||
      !(await bcrypt.compare(password, user.password))
    ) {
      throw new AppError(
        401,
        "INVALID_CREDENTIALS",
        "The current password is incorrect",
      );
    }

    return user;
  }

  private async revokeSessions(userId: string): Promise<void> {
    await AuthSession.deleteMany({
      userId,
    }).exec();
  }

  private preventSelfModification(
    actingUserId: string,
    targetUserId: string,
  ): void {
    if (actingUserId === targetUserId) {
      throw new AppError(
        403,
        "SELF_MODIFICATION_NOT_ALLOWED",
        "You cannot modify your own role or ban status",
      );
    }
  }

  private userNotFound(): AppError {
    return new AppError(
      404,
      "USER_NOT_FOUND",
      "The requested user does not exist",
    );
  }

  private accountChanged(): AppError {
    return new AppError(
      409,
      "ACCOUNT_CHANGED",
      "Account security settings have changed. Please authenticate again.",
    );
  }
}
