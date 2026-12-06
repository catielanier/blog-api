import { Schema, model } from "mongoose";

import type { HydratedDocument, Types } from "mongoose";

export const COMMENT_STATUSES = ["pending", "approved", "rejected"] as const;

export type CommentStatus = (typeof COMMENT_STATUSES)[number];

export interface IComment {
  postId: Types.ObjectId;
  user: Types.ObjectId;
  body: string;
  commentDate: Date;
  editedAt: Date | null;
  status: CommentStatus;
  moderatedAt: Date | null;
  moderatedBy: Types.ObjectId | null;
  moderationReason: string | null;
  deletedAt: Date | null;
  revision: number;
  createdAt: Date;
  updatedAt: Date;
}

export type CommentDocument = HydratedDocument<IComment>;

const commentSchema = new Schema<IComment>(
  {
    postId: {
      type: Schema.Types.ObjectId,
      ref: "Post",
      required: true,
      immutable: true,
    },

    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },

    body: {
      type: String,
      required: true,
      trim: true,
      maxlength: 5000,
    },

    commentDate: {
      type: Date,
      default: Date.now,
      required: true,
      immutable: true,
    },

    editedAt: {
      type: Date,
      default: null,
    },

    status: {
      type: String,
      enum: COMMENT_STATUSES,
      default: "pending",
      required: true,
    },

    moderatedAt: {
      type: Date,
      default: null,
    },

    moderatedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    moderationReason: {
      type: String,
      maxlength: 500,
      default: null,
    },

    deletedAt: {
      type: Date,
      default: null,
    },

    revision: {
      type: Number,
      default: 0,
    },
  },
  {
    collection: "comments",
    timestamps: true,
    versionKey: false,
    strict: "throw",
    autoIndex: false,
    autoCreate: false,
  },
);

commentSchema.index({
  postId: 1,
  status: 1,
  deletedAt: 1,
  commentDate: -1,
  _id: -1,
});

commentSchema.index({
  user: 1,
  deletedAt: 1,
  commentDate: -1,
  _id: -1,
});

commentSchema.index({
  status: 1,
  deletedAt: 1,
  commentDate: -1,
  _id: -1,
});

commentSchema.index({
  deletedAt: 1,
  commentDate: -1,
  _id: -1,
});

export const Comment = model<IComment>("Comment", commentSchema);
