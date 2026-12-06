import type { RequestHandler } from "express";

import type { Environment } from "../../config/environment.js";

import { parseDto } from "../../middleware/validate.js";

import { requireAuth } from "../../middleware/authorize.js";

import {
  createTagQuerySchema,
  createTagSchema,
  updateTagSchema,
  tagIdParamsSchema,
  tagSlugParamsSchema,
} from "./dto/tag.dto.js";

import { TagService } from "./tag.service.js";

export class TagController {
  private readonly service = new TagService();

  constructor(private readonly config: Environment) {}

  private querySchema() {
    return createTagQuerySchema(
      this.config.DEFAULT_PAGE_SIZE,
      this.config.MAX_PAGE_SIZE,
    );
  }

  listPublic: RequestHandler = async (req, res) => {
    const query = parseDto(this.querySchema(), req.query);

    const result = await this.service.listPublic(query);

    res.status(200).json(result);
  };

  listManaged: RequestHandler = async (req, res) => {
    const query = parseDto(this.querySchema(), req.query);

    const result = await this.service.listManaged(query, requireAuth(req));

    res.status(200).json(result);
  };

  getPublic: RequestHandler = async (req, res) => {
    const { slug } = parseDto(tagSlugParamsSchema, req.params);

    const result = await this.service.getPublic(slug);

    res.status(200).json({
      data: result,
    });
  };

  create: RequestHandler = async (req, res) => {
    const input = parseDto(createTagSchema, req.body);

    const result = await this.service.create(input);

    res.status(201).json({
      data: result,
    });
  };

  update: RequestHandler = async (req, res) => {
    const { id } = parseDto(tagIdParamsSchema, req.params);

    const input = parseDto(updateTagSchema, req.body);

    const result = await this.service.update(id, input);

    res.status(200).json({
      data: result,
    });
  };

  delete: RequestHandler = async (req, res) => {
    const { id } = parseDto(tagIdParamsSchema, req.params);

    await this.service.delete(id);

    res.status(204).end();
  };
}
