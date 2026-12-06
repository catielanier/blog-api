import type { ErrorRequestHandler } from "express";

import mongoose from "mongoose";

import { AppError } from "../shared/errors/app-error.js";

import type { ErrorResponseDto } from "../shared/dto/error.dto.js";

export const errorHandler: ErrorRequestHandler = (
  error: unknown,
  req,
  res,
  next,
) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  let statusCode = 500;
  let code = "INTERNAL_SERVER_ERROR";
  let message = "An unexpected error occurred";

  if (error instanceof AppError) {
    statusCode = error.statusCode;
    code = error.code;
    message = error.message;
  } else if (error instanceof mongoose.Error.CastError) {
    statusCode = 400;
    code = "INVALID_IDENTIFIER";
    message = "Invalid resource identifier";
  } else if (error instanceof mongoose.Error.ValidationError) {
    statusCode = 400;
    code = "VALIDATION_ERROR";
    message = "Invalid resource data";
  } else if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  ) {
    statusCode = 409;
    code = "RESOURCE_CONFLICT";
    message = "The resource already exists";
  } else if (typeof error === "object" && error !== null && "type" in error) {
    if (error.type === "entity.parse.failed") {
      statusCode = 400;
      code = "INVALID_JSON";
      message = "Invalid JSON request body";
    } else if (error.type === "entity.too.large") {
      statusCode = 413;
      code = "PAYLOAD_TOO_LARGE";
      message = "Request body exceeds the size limit";
    }
  }

  if (statusCode >= 500) {
    req.log.error(
      {
        requestId: req.id,
        errorName: error instanceof Error ? error.name : "UnknownError",
      },
      "Request failed",
    );
  }

  const response: ErrorResponseDto = {
    error: {
      code,
      message,
      requestId: String(req.id),

      ...(error instanceof AppError && error.details
        ? { details: error.details }
        : {}),
    },
  };

  res.status(statusCode).json(response);
};
