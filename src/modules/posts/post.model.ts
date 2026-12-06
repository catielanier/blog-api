import { Schema, model } from "mongoose";

import type { HydratedDocument, Types } from "mongoose";

export const POST_STATUSES = ["draft", "published"] as const;

export type PostStatus = (typeof POST_STATUSES)[number];

export interface IPost {
  title: string;
  body: string;
  bodyPreview: string;
  excerptMode: "auto" | "manual";
  slug: string;
  user: Types.ObjectId;
  headerImage: string | null;
  postDate: Date;
  status: PostStatus;
  reads: number;
  tags: Types.ObjectId[];
  deletedAt: Date | null;
  revision: number;
  commentsEnabled: boolean;
  commentWriteVersion: number;
  createdAt: Date;
  updatedAt: Date;
}

export type PostDocument = HydratedDocument<IPost>;

const postSchema = new Schema<IPost>(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },

    body: {
      type: String,
      required: true,
    },

    bodyPreview: {
      type: String,
      default: "",
      maxlength: 500,
    },

    excerptMode: {
      type: String,
      enum: ["auto", "manual"],
      default: "auto",
    },

    slug: {
      type: String,
      required: true,
    },

    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    headerImage: {
      type: String,
      default: null,
    },

    postDate: {
      type: Date,
      default: Date.now,
      required: true,
    },

    commentsEnabled: {
      type: Boolean,
      default: true,
      required: true,
    },

    commentWriteVersion: {
      type: Number,
      default: 0,
    },

    status: {
      type: String,
      enum: POST_STATUSES,
      default: "draft",
      required: true,
    },

    reads: {
      type: Number,
      default: 0,
      min: 0,
    },

    tags: [
      {
        type: Schema.Types.ObjectId,
        ref: "Tag",
      },
    ],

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
    collection: "posts",
    timestamps: true,
    versionKey: false,
    strict: "throw",
    autoIndex: false,
    autoCreate: false,
  },
);

postSchema.index({ slug: 1 }, { unique: true });

postSchema.index({
  status: 1,
  deletedAt: 1,
  postDate: -1,
  _id: -1,
});

postSchema.index({
  user: 1,
  deletedAt: 1,
  postDate: -1,
  _id: -1,
});

postSchema.index({
  tags: 1,
  status: 1,
  deletedAt: 1,
  postDate: -1,
});

postSchema.index({
  status: 1,
  deletedAt: 1,
  reads: -1,
  postDate: -1,
  _id: -1,
});

postSchema.index(
  {
    title: "text",
    body: "text",
  },
  {
    weights: {
      title: 5,
      body: 1,
    },
    name: "post_search",
  },
);

export const Post = model<IPost>("Post", postSchema);
