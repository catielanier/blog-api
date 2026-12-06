import { Schema, model } from "mongoose";
import type { HydratedDocument, Types } from "mongoose";

export interface IView {
  postId: Types.ObjectId;
  visitorKey: string;
  countedAt: Date;
  expiresAt: Date;
}

export type ViewDocument = HydratedDocument<IView>;

const viewSchema = new Schema<IView>(
  {
    postId: {
      type: Schema.Types.ObjectId,
      ref: "Post",
      required: true,
    },

    visitorKey: {
      type: String,
      required: true,
      minlength: 64,
      maxlength: 64,
      match: /^[a-f0-9]{64}$/,
    },

    countedAt: {
      type: Date,
      required: true,
    },

    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    collection: "post_views",
    versionKey: false,
    strict: "throw",
    autoIndex: false,
    autoCreate: false,
  },
);

viewSchema.index(
  {
    postId: 1,
    visitorKey: 1,
  },
  {
    unique: true,
    name: "unique_post_visitor",
  },
);

viewSchema.index(
  {
    expiresAt: 1,
  },
  {
    expireAfterSeconds: 0,
    name: "view_expiration",
  },
);

export const View = model<IView>("View", viewSchema);
