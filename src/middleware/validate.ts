import type { RequestHandler } from "express";
import type { z } from "zod";

import { AppError } from "../shared/errors/app-error.js";

type ValidationSource = "body" | "query" | "params";

export function parseDto<T extends z.ZodType>(
  schema: T,
  input: unknown,
): z.output<T> {
  const result = schema.safeParse(input);

  if (!result.success) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Request validation failed",
      result.error.issues.map((issue) => ({
        field: issue.path.map(String).join("."),
        message: issue.message,
      })),
    );
  }

  return result.data;
}

export function validate(
  schema: z.ZodType,
  source: ValidationSource = "body",
): RequestHandler {
  return (req, res, next) => {
    try {
      res.locals[source] = parseDto(schema, req[source]);

      next();
    } catch (error) {
      next(error);
    }
  };
}
