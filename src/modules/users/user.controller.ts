import type { RequestHandler } from "express";

import type { Environment } from "../../config/environment.js";

import { parseDto } from "../../middleware/validate.js";

import { requireAuth } from "../../middleware/authorize.js";

import { createPaginationQuerySchema } from "../../shared/dto/pagination.dto.js";

import {
  userIdParamsSchema,
  updateProfileSchema,
  changeEmailSchema,
  changePasswordSchema,
  updateUserRoleSchema,
  updateUserBanSchema,
} from "./dto/user.dto.js";

import { UserService } from "./user.service.js";

export class UserController {
  private readonly service: UserService;

  constructor(private readonly config: Environment) {
    this.service = new UserService(config);
  }

  getPublicUser: RequestHandler = async (req, res) => {
    const { id } = parseDto(userIdParamsSchema, req.params);

    const user = await this.service.getPublicUser(id);

    res.status(200).json({
      data: user,
    });
  };

  getUsers: RequestHandler = async (req, res) => {
    const schema = createPaginationQuerySchema({
      defaultPageSize: this.config.DEFAULT_PAGE_SIZE,

      maxPageSize: this.config.MAX_PAGE_SIZE,
    });

    const query = parseDto(schema, req.query);

    const result = await this.service.getUsers(query);

    res.status(200).json(result);
  };

  updateProfile: RequestHandler = async (req, res) => {
    const auth = requireAuth(req);

    const input = parseDto(updateProfileSchema, req.body);

    const user = await this.service.updateProfile(auth.id, input);

    res.status(200).json({
      data: user,
    });
  };

  changeEmail: RequestHandler = async (req, res) => {
    const auth = requireAuth(req);

    const input = parseDto(changeEmailSchema, req.body);

    const user = await this.service.changeEmail(auth.id, input);

    res.status(200).json({
      data: user,
    });
  };

  changePassword: RequestHandler = async (req, res) => {
    const auth = requireAuth(req);

    const input = parseDto(changePasswordSchema, req.body);

    await this.service.changePassword(auth.id, input);

    res.status(204).end();
  };

  updateRole: RequestHandler = async (req, res) => {
    const auth = requireAuth(req);

    const { id } = parseDto(userIdParamsSchema, req.params);

    const { role } = parseDto(updateUserRoleSchema, req.body);

    const user = await this.service.updateRole(auth.id, id, role);

    res.status(200).json({
      data: user,
    });
  };

  updateBan: RequestHandler = async (req, res) => {
    const auth = requireAuth(req);

    const { id } = parseDto(userIdParamsSchema, req.params);

    const { banned } = parseDto(updateUserBanSchema, req.body);

    const user = await this.service.updateBan(auth.id, id, banned);

    res.status(200).json({
      data: user,
    });
  };
}
