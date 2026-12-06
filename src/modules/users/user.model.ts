import { Schema, model } from "mongoose";

import type { HydratedDocument } from "mongoose";

export const USER_ROLES = ["User", "Author", "Admin"] as const;

export type UserRole = (typeof USER_ROLES)[number];

export interface IUser {
  email: string;
  username: string;
  password: string;
  role: UserRole;
  banned: boolean;
  joinDate: Date;
  authVersion: number;
}

export type UserDocument = HydratedDocument<IUser>;

const userSchema = new Schema<IUser>(
  {
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },

    username: {
      type: String,
      required: true,
      trim: true,
    },

    password: {
      type: String,
      required: true,
      select: false,
    },

    role: {
      type: String,
      enum: USER_ROLES,
      default: "User",
      required: true,
    },

    banned: {
      type: Boolean,
      default: false,
      required: true,
    },

    joinDate: {
      type: Date,
      default: Date.now,
      required: true,
    },

    authVersion: {
      type: Number,
      default: 0,
      required: true,
    },
  },
  {
    collection: "users",
    versionKey: false,
    strict: "throw",
    autoIndex: false,
    autoCreate: false,
  },
);

userSchema.index({ email: 1 }, { unique: true });

userSchema.index({ username: 1 }, { unique: true });

export const User = model<IUser>("User", userSchema);
