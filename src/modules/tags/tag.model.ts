import { Schema, model } from "mongoose";

import type { HydratedDocument } from "mongoose";

export interface ITag {
  name: string;
  normalizedName: string;
  slug: string;
  createdAt: Date;
  updatedAt: Date;
  referenceVersion: number;
}

export type TagDocument = HydratedDocument<ITag>;

const tagSchema = new Schema<ITag>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },

    normalizedName: {
      type: String,
      required: true,
    },

    slug: {
      type: String,
      required: true,
    },

    referenceVersion: {
      type: Number,
      default: 0,
    },
  },
  {
    collection: "tags",
    timestamps: true,
    versionKey: false,
    strict: "throw",
    autoIndex: false,
    autoCreate: false,
  },
);

tagSchema.index({ normalizedName: 1 }, { unique: true });

tagSchema.index({ slug: 1 }, { unique: true });

export const Tag = model<ITag>("Tag", tagSchema);
