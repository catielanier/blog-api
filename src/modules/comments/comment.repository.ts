import type { ClientSession, QueryFilter, Types } from "mongoose";

import { Comment } from "./comment.model.js";

import type { IComment } from "./comment.model.js";

import { Post } from "../posts/post.model.js";

import { publicPostFilter } from "../posts/post.repository.js";

import { getPaginationOffset } from "../../shared/dto/pagination.dto.js";

import type { CommentQueryDto, CommentSource } from "./dto/comment.dto.js";

export type CreateCommentInput = Pick<
  IComment,
  | "postId"
  | "user"
  | "body"
  | "status"
  | "commentDate"
  | "moderatedAt"
  | "moderatedBy"
>;

export type UpdateCommentInput = Partial<
  Pick<
    IComment,
    | "body"
    | "editedAt"
    | "status"
    | "moderatedAt"
    | "moderatedBy"
    | "moderationReason"
    | "deletedAt"
  >
>;

export function commentSort(
  sort: CommentQueryDto["sort"],
): Record<string, 1 | -1> {
  const direction = sort === "oldest" ? 1 : -1;

  return {
    commentDate: direction,
    _id: direction,
  };
}

export function publicCommentFilter(
  postId: Types.ObjectId | string,
): QueryFilter<IComment> {
  return {
    postId,
    status: "approved",
    deletedAt: null,
  };
}

export class CommentRepository {
  async findPublicPost(id: string) {
    return Post.findOne({
      ...publicPostFilter(),
      _id: id,
    })
      .select({
        _id: 1,
        commentsEnabled: 1,
      })
      .exec();
  }

  async lockCommentablePost(
    id: Types.ObjectId | string,
    session: ClientSession,
  ) {
    return Post.findOneAndUpdate(
      {
        ...publicPostFilter(),
        _id: id,
        commentsEnabled: true,
      },
      {
        $inc: {
          commentWriteVersion: 1,
        },
      },
      {
        session,
        timestamps: false,
        returnDocument: "after",
      },
    )
      .select({ _id: 1 })
      .exec();
  }

  async findPublicPostInSession(
    id: Types.ObjectId | string,
    session: ClientSession,
  ) {
    return Post.findOne({
      ...publicPostFilter(),
      _id: id,
    })
      .select({
        _id: 1,
        commentsEnabled: 1,
      })
      .session(session)
      .exec();
  }

  async findAll(filter: QueryFilter<IComment>, query: CommentQueryDto) {
    const [comments, totalItems] = await Promise.all([
      Comment.find(filter)
        .sort(commentSort(query.sort))
        .skip(getPaginationOffset(query))
        .limit(query.perPage)
        .populate("user", "_id username")
        .lean<CommentSource[]>()
        .exec(),

      Comment.countDocuments(filter).exec(),
    ]);

    return {
      comments,
      totalItems,
    };
  }

  async findPublicPage(
    postId: string,
    query: CommentQueryDto,
    session: ClientSession,
  ) {
    const filter = publicCommentFilter(postId);

    // MongoDB transactions do not support
    // parallel operations on one session.
    const comments = await Comment.find(filter)
      .sort(commentSort(query.sort))
      .skip(getPaginationOffset(query))
      .limit(query.perPage)
      .populate("user", "_id username")
      .session(session)
      .lean<CommentSource[]>()
      .exec();

    const totalItems = await Comment.countDocuments(filter)
      .session(session)
      .exec();

    return {
      comments,
      totalItems,
    };
  }

  async findDetail(filter: QueryFilter<IComment>) {
    return Comment.findOne(filter)
      .populate("user", "_id username")
      .lean<CommentSource>()
      .exec();
  }

  async findForMutation(id: string, session: ClientSession) {
    return Comment.findOne({
      _id: id,
      deletedAt: null,
    })
      .session(session)
      .exec();
  }

  async create(input: CreateCommentInput, session: ClientSession) {
    const comment = new Comment({
      ...input,
      editedAt: null,
      moderationReason: null,
      deletedAt: null,
      revision: 0,
    });

    return comment.save({ session });
  }

  async update(
    id: Types.ObjectId,
    revision: number,
    data: UpdateCommentInput,
    session: ClientSession,
  ) {
    return Comment.findOneAndUpdate(
      {
        _id: id,
        revision,
        deletedAt: null,
      },
      {
        $set: data,

        $inc: {
          revision: 1,
        },
      },
      {
        session,
        returnDocument: "after",
        runValidators: true,
      },
    ).exec();
  }

  async softDelete(
    id: Types.ObjectId,
    revision: number,
    session: ClientSession,
  ) {
    return this.update(
      id,
      revision,
      {
        deletedAt: new Date(),
      },
      session,
    );
  }
}
