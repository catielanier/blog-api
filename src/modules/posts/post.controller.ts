import type { RequestHandler } from "express";

import type { Environment } from "../../config/environment.js";

import { parseDto } from "../../middleware/validate.js";

import { requireAuth } from "../../middleware/authorize.js";

import {
  createPostSchema,
  updatePostSchema,
  createPostQuerySchema,
  createManagePostQuerySchema,
  postIdParamsSchema,
  postSlugParamsSchema,
} from "./dto/post.dto.js";

import { PostService } from "./post.service.js";

export class PostController {
  private readonly service = new PostService();

  constructor(private readonly config: Environment) {}

  listPublic: RequestHandler = async (req, res) => {
    const schema = createPostQuerySchema(
      this.config.DEFAULT_PAGE_SIZE,
      this.config.MAX_PAGE_SIZE,
    );

    const query = parseDto(schema, req.query);

    const result = await this.service.listPublic(query);

    res.status(200).json(result);
  };

  getPublic: RequestHandler = async (req, res) => {
    const { slug } = parseDto(postSlugParamsSchema, req.params);

    const result = await this.service.getPublic(slug);

    res.status(200).json({
      data: result,
    });
  };

  getPublicById: RequestHandler = async (req, res) => {
    const { id } = parseDto(postIdParamsSchema, req.params);

    const result = await this.service.getPublicById(id);

    res.status(200).json({
      data: result,
    });
  };

  listManaged: RequestHandler = async (req, res) => {
    const schema = createManagePostQuerySchema(
      this.config.DEFAULT_PAGE_SIZE,
      this.config.MAX_PAGE_SIZE,
    );

    const query = parseDto(schema, req.query);

    const result = await this.service.listManaged(query, requireAuth(req));

    res.status(200).json(result);
  };

  getManaged: RequestHandler = async (req, res) => {
    const { id } = parseDto(postIdParamsSchema, req.params);

    const result = await this.service.getManaged(id, requireAuth(req));

    res.status(200).json({
      data: result,
    });
  };

  create: RequestHandler = async (req, res) => {
    const input = parseDto(createPostSchema, req.body);

    const result = await this.service.create(input, requireAuth(req));

    res.status(201).json({
      data: result,
    });
  };

  update: RequestHandler = async (req, res) => {
    const { id } = parseDto(postIdParamsSchema, req.params);

    const input = parseDto(updatePostSchema, req.body);

    const result = await this.service.update(id, input, requireAuth(req));

    res.status(200).json({
      data: result,
    });
  };

  delete: RequestHandler = async (req, res) => {
    const { id } = parseDto(postIdParamsSchema, req.params);

    await this.service.delete(id, requireAuth(req));

    res.status(204).end();
  };
}
