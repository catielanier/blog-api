import mongoose from "mongoose";

import type { ClientSession, QueryFilter, Types } from "mongoose";

import type { Environment } from "../../config/environment.js";

import type { AuthenticatedUser } from "../../middleware/authenticate.js";

import { requireOwnerOrAdmin } from "../../middleware/authorize.js";

import { AppError } from "../../shared/errors/app-error.js";

import { createPaginatedResponse } from "../../shared/dto/pagination.dto.js";

import { CommentRepository } from "./comment.repository.js";

import type { IComment, CommentStatus } from "./comment.model.js";

import {
  toCommentDto,
  toOwnCommentDto,
  toManagedCommentDto,
} from "./dto/comment.dto.js";

import type {
  CommentQueryDto,
  ManageCommentQueryDto,
  OwnCommentQueryDto,
  CreateCommentDto,
  UpdateCommentDto,
  ModerateCommentDto,
} from "./dto/comment.dto.js";

export function initialCommentStatus(
  role: AuthenticatedUser["role"],
  moderationEnabled: boolean,
): CommentStatus {
  return role === "Admin" || !moderationEnabled ? "approved" : "pending";
}

export function editedCommentStatus(
  _current: CommentStatus,
  _role: AuthenticatedUser["role"],
  _moderationEnabled: boolean,
): CommentStatus {
  return "pending";
}

export class CommentService {
  private readonly comments = new CommentRepository();

  constructor(private readonly config: Environment) {}

  async listPublic(postId: string, query: CommentQueryDto) {
    return mongoose.connection.transaction(
      async (session) => {
        const post = await this.comments.findPublicPostInSession(
          postId,
          session,
        );

        if (!post) {
          throw this.postNotFound();
        }

        const result = await this.comments.findPublicPage(
          postId,
          query,
          session,
        );

        return createPaginatedResponse(
          result.comments.map(toCommentDto),
          query,
          result.totalItems,
        );
      },
      {
        readConcern: {
          level: "snapshot",
        },
      },
    );
  }

  async listOwn(query: OwnCommentQueryDto, auth: AuthenticatedUser) {
    const filter: QueryFilter<IComment> = {
      user: auth.id,
      deletedAt: null,
    };

    if (query.status) {
      filter.status = query.status;
    }

    if (query.postId) {
      filter.postId = query.postId;
    }

    const result = await this.comments.findAll(filter, query);

    return createPaginatedResponse(
      result.comments.map(toOwnCommentDto),
      query,
      result.totalItems,
    );
  }

  async listManaged(query: ManageCommentQueryDto, auth: AuthenticatedUser) {
    this.requireAdmin(auth);

    const filter: QueryFilter<IComment> = {
      deletedAt: null,
    };

    if (query.status) {
      filter.status = query.status;
    }

    if (query.postId) {
      filter.postId = query.postId;
    }

    if (query.author) {
      filter.user = query.author;
    }

    const result = await this.comments.findAll(filter, query);

    return createPaginatedResponse(
      result.comments.map(toManagedCommentDto),
      query,
      result.totalItems,
    );
  }

  async getManaged(id: string, auth: AuthenticatedUser) {
    this.requireAdmin(auth);

    const comment = await this.comments.findDetail({
      _id: id,
      deletedAt: null,
    });

    if (!comment) {
      throw this.commentNotFound();
    }

    return toManagedCommentDto(comment);
  }

  async create(
    postId: string,
    input: CreateCommentDto,
    auth: AuthenticatedUser,
  ) {
    const id = await mongoose.connection.transaction(async (session) => {
      const post = await this.requireCommentablePost(postId, session);

      const now = new Date();

      const status = initialCommentStatus(
        auth.role,
        this.config.COMMENT_MODERATION_ENABLED,
      );

      const adminApproved = auth.role === "Admin" && status === "approved";

      const comment = await this.comments.create(
        {
          postId: post._id,

          user: new mongoose.Types.ObjectId(auth.id),

          body: input.body,
          commentDate: now,
          status,

          moderatedAt: adminApproved ? now : null,

          moderatedBy: adminApproved
            ? new mongoose.Types.ObjectId(auth.id)
            : null,
        },
        session,
      );

      return comment._id.toString();
    });

    return this.getOwn(id, auth);
  }

  async update(id: string, input: UpdateCommentDto, auth: AuthenticatedUser) {
    await mongoose.connection.transaction(async (session) => {
      const comment = await this.comments.findForMutation(id, session);

      if (!comment) {
        throw this.commentNotFound();
      }

      // Admins cannot rewrite another
      // user's comment.
      if (comment.user.toString() !== auth.id) {
        throw new AppError(
          403,
          "INSUFFICIENT_PERMISSIONS",
          "You can only edit your own comments",
        );
      }

      await this.requireCommentablePost(comment.postId, session);

      // Do not invalidate moderation
      // for an unchanged comment.
      if (comment.body === input.body) {
        return;
      }

      const now = new Date();

      const status = editedCommentStatus(
        comment.status,
        auth.role,
        this.config.COMMENT_MODERATION_ENABLED,
      );

      const adminApproved = status === "approved" && auth.role === "Admin";

      const updated = await this.comments.update(
        comment._id,
        comment.revision,
        {
          body: input.body,
          editedAt: now,
          status,

          moderatedAt: adminApproved ? now : null,

          moderatedBy: adminApproved
            ? new mongoose.Types.ObjectId(auth.id)
            : null,

          moderationReason: null,
        },
        session,
      );

      if (!updated) {
        throw this.conflict();
      }
    });

    return this.getOwn(id, auth);
  }

  async moderate(
    id: string,
    input: ModerateCommentDto,
    auth: AuthenticatedUser,
  ) {
    this.requireAdmin(auth);

    await mongoose.connection.transaction(async (session) => {
      const comment = await this.comments.findForMutation(id, session);

      if (!comment) {
        throw this.commentNotFound();
      }

      const now = new Date();

      const updated = await this.comments.update(
        comment._id,
        comment.revision,
        {
          status: input.status,

          moderatedAt: input.status === "pending" ? null : now,

          moderatedBy:
            input.status === "pending"
              ? null
              : new mongoose.Types.ObjectId(auth.id),

          moderationReason:
            input.status === "pending" ? null : (input.reason ?? null),
        },
        session,
      );

      if (!updated) {
        throw this.conflict();
      }
    });

    return this.getManaged(id, auth);
  }

  async delete(id: string, auth: AuthenticatedUser): Promise<void> {
    await mongoose.connection.transaction(async (session) => {
      const comment = await this.comments.findForMutation(id, session);

      if (!comment) {
        throw this.commentNotFound();
      }

      requireOwnerOrAdmin(auth, comment.user.toString());

      const deleted = await this.comments.softDelete(
        comment._id,
        comment.revision,
        session,
      );

      if (!deleted) {
        throw this.conflict();
      }
    });
  }

  private async getOwn(id: string, auth: AuthenticatedUser) {
    const comment = await this.comments.findDetail({
      _id: id,
      user: auth.id,
      deletedAt: null,
    });

    if (!comment) {
      throw this.commentNotFound();
    }

    return toOwnCommentDto(comment);
  }

  private async requireCommentablePost(
    postId: Types.ObjectId | string,
    session: ClientSession,
  ) {
    const post = await this.comments.lockCommentablePost(postId, session);

    if (post) {
      return post;
    }

    const existing = await this.comments.findPublicPostInSession(
      postId,
      session,
    );

    if (!existing) {
      throw this.postNotFound();
    }

    throw new AppError(
      403,
      "COMMENTS_DISABLED",
      "Comments are disabled for this article",
    );
  }

  private requireAdmin(auth: AuthenticatedUser): void {
    if (auth.role !== "Admin") {
      throw new AppError(
        403,
        "INSUFFICIENT_PERMISSIONS",
        "You do not have permission to moderate comments",
      );
    }
  }

  private commentNotFound(): AppError {
    return new AppError(
      404,
      "COMMENT_NOT_FOUND",
      "The requested comment does not exist",
    );
  }

  private postNotFound(): AppError {
    return new AppError(
      404,
      "POST_NOT_FOUND",
      "The requested article does not exist",
    );
  }

  private conflict(): AppError {
    return new AppError(
      409,
      "COMMENT_CHANGED",
      "The comment has changed. Please reload it and try again.",
    );
  }
}
