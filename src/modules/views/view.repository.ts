import type { ClientSession, Types } from "mongoose";

import { Post } from "../posts/post.model.js";

import { publicPostFilter } from "../posts/post.repository.js";

import { View } from "./view.model.js";

interface ViewIdentity {
  postId: Types.ObjectId;
  visitorKey: string;
}

interface ViewRecordInput extends ViewIdentity {
  countedAt: Date;
  expiresAt: Date;
}

export class ViewRepository {
  async findPublicPost(id: string, now: Date, session: ClientSession) {
    return Post.findOne({
      ...publicPostFilter(now),
      _id: id,
    })
      .select({
        _id: 1,
        reads: 1,
      })
      .session(session)
      .exec();
  }

  async findTrackingRecord(identity: ViewIdentity, session: ClientSession) {
    return View.findOne(identity).session(session).exec();
  }

  async createTrackingRecord(input: ViewRecordInput, session: ClientSession) {
    const record = new View(input);

    return record.save({ session });
  }

  async renewTrackingRecord(
    id: Types.ObjectId,
    countedAt: Date,
    expiresAt: Date,
    session: ClientSession,
  ) {
    return View.findByIdAndUpdate(
      id,
      {
        $set: {
          countedAt,
          expiresAt,
        },
      },
      {
        session,
        returnDocument: "after",
      },
    ).exec();
  }

  async incrementPostViews(
    id: Types.ObjectId,
    now: Date,
    session: ClientSession,
  ) {
    return Post.findOneAndUpdate(
      {
        ...publicPostFilter(now),
        _id: id,
      },
      {
        $inc: {
          reads: 1,
        },
      },
      {
        session,
        returnDocument: "after",
        timestamps: false,
      },
    )
      .select({
        _id: 1,
        reads: 1,
      })
      .exec();
  }
}
