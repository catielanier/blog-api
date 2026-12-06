import { z } from "zod";

import {
  emailSchema,
  usernameSchema,
  passwordSchema,
} from "../../users/dto/user.dto.js";

import type { CurrentUserDto } from "../../users/dto/user.dto.js";

export const registerSchema = z.strictObject({
  email: emailSchema,
  username: usernameSchema,
  password: passwordSchema,
});

export const loginSchema = z.strictObject({
  email: emailSchema,

  password: z.string().min(1).max(1024),
});

export type RegisterDto = z.infer<typeof registerSchema>;

export type LoginDto = z.infer<typeof loginSchema>;

export interface AuthResponseDto {
  accessToken: string;
  tokenType: "Bearer";
  expiresIn: number;
  user: CurrentUserDto;
}
