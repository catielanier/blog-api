import { z } from "zod";

const integer = (min: number, max: number) =>
  z.coerce.number().int().min(min).max(max);

const originSchema = z.url().refine((value) => {
  const url = new URL(value);

  return ["http:", "https:"].includes(url.protocol) && value === url.origin;
}, "Expected an HTTP or HTTPS origin without a path");

const environmentSchema = z
  .object({
    REGISTRATION_ENABLED: z
      .enum(["true", "false"])
      .default("true")
      .transform((value) => value === "true"),

    ACCESS_TOKEN_TTL_SECONDS: integer(60, 3600).default(900),

    REFRESH_TOKEN_TTL_DAYS: integer(1, 90).default(30),

    BCRYPT_ROUNDS: integer(10, 14).default(12),

    AUTH_RATE_LIMIT_WINDOW_MS: integer(1000, 3600000).default(900000),

    AUTH_RATE_LIMIT_MAX: integer(1, 100).default(10),

    JWT_ISSUER: z.string().min(1).default("blog-api"),

    JWT_AUDIENCE: z.string().min(1).default("blog-frontend"),

    VIEW_RATE_LIMIT_WINDOW_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(60000),

    VIEW_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(30),

    VIEW_VISITOR_COOKIE_TTL_DAYS: z.coerce
      .number()
      .int()
      .min(1)
      .max(365)
      .default(30),

    NODE_ENV: z
      .enum(["development", "production", "test"])
      .default("development"),

    PORT: integer(1, 65535).default(4000),

    MONGODB_URI: z
      .string()
      .min(1)
      .regex(/^mongodb(\+srv)?:\/\//),

    SECRET: z.string().min(64),

    CORS_ORIGINS: z
      .string()
      .min(1)
      .transform((value) =>
        [...new Set(value.split(",").map((origin) => origin.trim()))].filter(
          Boolean,
        ),
      )
      .pipe(z.array(originSchema).min(1)),

    TRUST_PROXY: integer(0, 10).default(0),

    LOG_LEVEL: z
      .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
      .default("info"),

    RATE_LIMIT_WINDOW_MS: integer(1000, 3600000).default(900000),

    RATE_LIMIT_MAX: integer(1, 100000).default(300),

    DEFAULT_PAGE_SIZE: integer(1, 100).default(10),

    MAX_PAGE_SIZE: integer(1, 100).default(100),

    VIEW_COOLDOWN_MINUTES: integer(1, 1440).default(30),

    COMMENT_MODERATION_ENABLED: z
      .enum(["true", "false"])
      .default("true")
      .transform((value) => value === "true"),

    COMMENT_RATE_LIMIT_WINDOW_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(900000),

    COMMENT_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),
  })
  .refine((config) => config.DEFAULT_PAGE_SIZE <= config.MAX_PAGE_SIZE, {
    path: ["DEFAULT_PAGE_SIZE"],
    message: "Default page size exceeds maximum page size",
  });

export type Environment = z.infer<typeof environmentSchema>;

export function loadEnvironment(
  source: NodeJS.ProcessEnv = process.env,
): Environment {
  const result = environmentSchema.safeParse(source);

  if (!result.success) {
    const invalidFields = result.error.issues
      .map((issue) => issue.path.join("."))
      .join(", ");

    throw new Error(`Invalid environment configuration: ${invalidFields}`);
  }

  return result.data;
}
