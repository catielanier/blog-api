import mongoose from "mongoose";

import type { Environment } from "../../config/environment.js";

import { AppError } from "../../shared/errors/app-error.js";

import type { ViewResponseDto } from "./dto/view.dto.js";

import { getCooldownExpiry, isWithinCooldown } from "./visitor.js";

import { ViewRepository } from "./view.repository.js";

const MAX_COLLISION_ATTEMPTS = 5;

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}

export class ViewService {
  private readonly views = new ViewRepository();

  constructor(private readonly config: Environment) {}

  async register(postId: string, visitorKey: string): Promise<ViewResponseDto> {
    for (let attempt = 0; attempt < MAX_COLLISION_ATTEMPTS; attempt++) {
      try {
        return await mongoose.connection.transaction(async (session) => {
          const now = new Date();

          const post = await this.views.findPublicPost(postId, now, session);

          if (!post) {
            throw this.notFound();
          }

          const identity = {
            postId: post._id,
            visitorKey,
          };

          const existing = await this.views.findTrackingRecord(
            identity,
            session,
          );

          if (existing && isWithinCooldown(existing.expiresAt, now)) {
            return {
              counted: false,
              viewCount: post.reads ?? 0,
            };
          }

          const expiresAt = getCooldownExpiry(
            now,
            this.config.VIEW_COOLDOWN_MINUTES,
          );

          if (existing) {
            const renewed = await this.views.renewTrackingRecord(
              existing._id,
              now,
              expiresAt,
              session,
            );

            if (!renewed) {
              throw new AppError(
                409,
                "VIEW_CONFLICT",
                "View tracking record changed",
              );
            }
          } else {
            await this.views.createTrackingRecord(
              {
                ...identity,
                countedAt: now,
                expiresAt,
              },
              session,
            );
          }

          const updated = await this.views.incrementPostViews(
            post._id,
            now,
            session,
          );

          if (!updated) {
            throw this.notFound();
          }

          return {
            counted: true,
            viewCount: updated.reads,
          };
        });
      } catch (error) {
        if (isDuplicateKeyError(error)) {
          continue;
        }

        throw error;
      }
    }

    throw new AppError(
      503,
      "VIEW_TRACKING_BUSY",
      "Could not register the view. Please try again.",
    );
  }

  private notFound(): AppError {
    return new AppError(
      404,
      "POST_NOT_FOUND",
      "The requested article does not exist",
    );
  }
}
