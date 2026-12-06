import type { RequestHandler } from "express";

import type { Environment } from "../../config/environment.js";

import { parseDto } from "../../middleware/validate.js";

import { requireAuth } from "../../middleware/authorize.js";

import { CommentService } from "./comment.service.js";

import {
  commentIdParamsSchema,
  createCommentSchema,
  updateCommentSchema,
  moderateCommentSchema,
  createCommentQuerySchema,
  createOwnCommentQuerySchema,
  createManageCommentQuerySchema,
} from "./dto/comment.dto.js";

export class CommentController {
  private readonly service: CommentService;

  constructor(private readonly config: Environment) {
    this.service = new CommentService(config);
  }

  listPublic: RequestHandler = async (req, res) => {
    const { id } = parseDto(commentIdParamsSchema, req.params);

    const query = parseDto(
      createCommentQuerySchema(
        this.config.DEFAULT_PAGE_SIZE,
        this.config.MAX_PAGE_SIZE,
      ),
      req.query,
    );

    const result = await this.service.listPublic(id, query);

    res.status(200).json(result);
  };

  listOwn: RequestHandler = async (req, res) => {
    const query = parseDto(
      createOwnCommentQuerySchema(
        this.config.DEFAULT_PAGE_SIZE,
        this.config.MAX_PAGE_SIZE,
      ),
      req.query,
    );

    const result = await this.service.listOwn(query, requireAuth(req));

    res.status(200).json(result);
  };

  listManaged: RequestHandler = async (req, res) => {
    const query = parseDto(
      createManageCommentQuerySchema(
        this.config.DEFAULT_PAGE_SIZE,
        this.config.MAX_PAGE_SIZE,
      ),
      req.query,
    );

    const result = await this.service.listManaged(query, requireAuth(req));

    res.status(200).json(result);
  };

  getManaged: RequestHandler = async (req, res) => {
    const { id } = parseDto(commentIdParamsSchema, req.params);

    const result = await this.service.getManaged(id, requireAuth(req));

    res.status(200).json({
      data: result,
    });
  };

  create: RequestHandler = async (req, res) => {
    const { id } = parseDto(commentIdParamsSchema, req.params);

    const input = parseDto(createCommentSchema, req.body);

    const result = await this.service.create(id, input, requireAuth(req));

    res.status(201).json({
      data: result,
    });
  };

  update: RequestHandler = async (req, res) => {
    const { id } = parseDto(commentIdParamsSchema, req.params);

    const input = parseDto(updateCommentSchema, req.body);

    const result = await this.service.update(id, input, requireAuth(req));

    res.status(200).json({
      data: result,
    });
  };

  moderate: RequestHandler = async (req, res) => {
    const { id } = parseDto(commentIdParamsSchema, req.params);

    const input = parseDto(moderateCommentSchema, req.body);

    const result = await this.service.moderate(id, input, requireAuth(req));

    res.status(200).json({
      data: result,
    });
  };

  delete: RequestHandler = async (req, res) => {
    const { id } = parseDto(commentIdParamsSchema, req.params);

    await this.service.delete(id, requireAuth(req));

    res.status(204).end();
  };
}
