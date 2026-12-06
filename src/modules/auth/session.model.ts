import { Schema, model, Types } from "mongoose";

export interface IAuthSession {
  userId: Types.ObjectId;
  tokenHash: string;
  authVersion: number;
  createdAt: Date;
  expiresAt: Date;
}

const sessionSchema = new Schema<IAuthSession>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    tokenHash: {
      type: String,
      required: true,
    },

    authVersion: {
      type: Number,
      required: true,
    },

    createdAt: {
      type: Date,
      default: Date.now,
      required: true,
    },

    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    collection: "auth_sessions",
    versionKey: false,
    strict: "throw",
    autoIndex: false,
    autoCreate: false,
  },
);

sessionSchema.index({ tokenHash: 1 }, { unique: true });

sessionSchema.index({
  userId: 1,
});

sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const AuthSession = model<IAuthSession>("AuthSession", sessionSchema);
