import type { RequestHandler } from "express";

import type { Environment } from "../../config/environment.js";

import { parseDto } from "../../middleware/validate.js";

import { AppError } from "../../shared/errors/app-error.js";

import {
  registerViewParamsSchema,
  registerViewBodySchema,
} from "./dto/view.dto.js";

import {
  VISITOR_COOKIE_NAME,
  createVisitorCookie,
  verifyVisitorCookie,
  createVisitorKey,
} from "./visitor.js";

import { ViewService } from "./view.service.js";

export class ViewController {
  private readonly service: ViewService;

  constructor(private readonly config: Environment) {
    this.service = new ViewService(config);
  }

  register: RequestHandler = async (req, res) => {
    const { id } = parseDto(registerViewParamsSchema, req.params);

    parseDto(registerViewBodySchema, req.body === undefined ? {} : req.body);

    // Only accept requests originating from
    // approved frontend origins.
    const origin = req.get("Origin");

    if (!origin || !this.config.CORS_ORIGINS.includes(origin)) {
      throw new AppError(
        403,
        "ORIGIN_NOT_ALLOWED",
        "Request origin is not permitted",
      );
    }

    let visitorKey: string;
    let newCookie: string | null = null;

    if (req.auth) {
      visitorKey = createVisitorKey(
        "authenticated",
        req.auth.id,
        this.config.SECRET,
      );
    } else {
      let visitorId = verifyVisitorCookie(
        req.cookies?.[VISITOR_COOKIE_NAME],
        this.config.SECRET,
      );

      if (!visitorId) {
        const visitor = createVisitorCookie(this.config.SECRET);

        visitorId = visitor.visitorId;
        newCookie = visitor.cookie;
      }

      visitorKey = createVisitorKey("anonymous", visitorId, this.config.SECRET);
    }

    const result = await this.service.register(id, visitorKey);

    if (newCookie) {
      res.cookie(VISITOR_COOKIE_NAME, newCookie, {
        httpOnly: true,

        secure: this.config.NODE_ENV === "production",

        sameSite: "strict",

        path: "/api/v2/posts",

        maxAge: this.config.VIEW_VISITOR_COOKIE_TTL_DAYS * 24 * 60 * 60 * 1000,
      });
    }

    res.setHeader("Cache-Control", "no-store");

    res.status(200).json({
      data: result,
    });
  };
}
