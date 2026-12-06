import mongoose from "mongoose";

import type { ClientSession, Types, QueryFilter } from "mongoose";

import { Post } from "./post.model.js";

import type { IPost } from "./post.model.js";

import type {
  PostQueryDto,
  PostSummarySource,
  PostDetailSource,
} from "./dto/post.dto.js";

import { getPaginationOffset } from "../../shared/dto/pagination.dto.js";

export const POST_SUMMARY_FIELDS = {
  _id: 1,
  title: 1,
  slug: 1,
  bodyPreview: 1,
  excerptMode: 1,
  headerImage: 1,
  postDate: 1,
  reads: 1,
  user: 1,
  tags: 1,
  status: 1,
  deletedAt: 1,
  revision: 1,
  createdAt: 1,
  updatedAt: 1,
} as const;

export function publicPostFilter(now = new Date()): QueryFilter<IPost> {
  return {
    deletedAt: null,
    status: "published",

    postDate: mongoose.trusted({
      $lte: now,
    }),
  };
}

export function postSort(sort: PostQueryDto["sort"]): Record<string, 1 | -1> {
  switch (sort) {
    case "oldest":
      return {
        postDate: 1,
        _id: 1,
      };

    case "popular":
      return {
        reads: -1,
        postDate: -1,
        _id: -1,
      };

    default:
      return {
        postDate: -1,
        _id: -1,
      };
  }
}

export type CreatePostInput = Pick<
  IPost,
  | "title"
  | "body"
  | "bodyPreview"
  | "excerptMode"
  | "slug"
  | "user"
  | "headerImage"
  | "postDate"
  | "status"
  | "tags"
  | "commentsEnabled"
>;

export type UpdatePostInput = Partial<
  Pick<
    IPost,
    | "title"
    | "body"
    | "bodyPreview"
    | "excerptMode"
    | "headerImage"
    | "postDate"
    | "status"
    | "tags"
    | "commentsEnabled"
  >
>;

export class PostRepository {
  async findAll(filter: QueryFilter<IPost>, query: PostQueryDto) {
    const [posts, totalItems] = await Promise.all([
      Post.find(filter)
        .select(POST_SUMMARY_FIELDS)
        .sort(postSort(query.sort))
        .skip(getPaginationOffset(query))
        .limit(query.perPage)
        .populate("user", "_id username")
        .populate("tags", "_id name slug")
        .lean<PostSummarySource[]>()
        .exec(),

      Post.countDocuments(filter).exec(),
    ]);

    return {
      posts,
      totalItems,
    };
  }

  async findDetail(filter: QueryFilter<IPost>) {
    return Post.findOne(filter)
      .select({
        ...POST_SUMMARY_FIELDS,
        body: 1,
        commentsEnabled: 1,
      })
      .populate("user", "_id username")
      .populate("tags", "_id name slug")
      .lean<PostDetailSource>()
      .exec();
  }

  async findForMutation(id: string, session: ClientSession) {
    return Post.findOne({
      _id: id,
      deletedAt: null,
    })
      .session(session)
      .exec();
  }

  async create(input: CreatePostInput, session: ClientSession) {
    const post = new Post({
      ...input,
      reads: 0,
      deletedAt: null,
      commentWriteVersion: 0,
      revision: 0,
    });

    return post.save({ session });
  }

  async update(
    id: Types.ObjectId,
    revision: number,
    data: UpdatePostInput,
    session: ClientSession,
  ) {
    return Post.findOneAndUpdate(
      {
        _id: id,
        revision,
        deletedAt: null,
      },
      {
        $set: data,
        $inc: { revision: 1 },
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
    return Post.findOneAndUpdate(
      {
        _id: id,
        revision,
        deletedAt: null,
      },
      {
        $set: {
          deletedAt: new Date(),
        },
        $inc: {
          revision: 1,
        },
      },
      {
        session,
        returnDocument: "after",
      },
    ).exec();
  }
}
