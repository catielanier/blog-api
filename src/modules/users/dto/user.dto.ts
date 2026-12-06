import { z } from "zod";

import { USER_ROLES } from "../user.model.js";

import type { UserDocument, UserRole } from "../user.model.js";

export const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/);

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email());

export const usernameSchema = z
  .string()
  .trim()
  .min(3)
  .max(40)
  .regex(/^[a-zA-Z0-9_.-]+$/, "Username contains unsupported characters");

export const passwordSchema = z
  .string()
  .min(12)
  .refine(
    (password) => Buffer.byteLength(password, "utf8") <= 72,
    "Password must not exceed 72 UTF-8 bytes",
  );

export const userIdParamsSchema = z.strictObject({
  id: objectIdSchema,
});

export const updateProfileSchema = z
  .strictObject({
    username: usernameSchema.optional(),
  })
  .refine(
    (data) => Object.keys(data).length > 0,
    "At least one field is required",
  );

export const changeEmailSchema = z.strictObject({
  email: emailSchema,
  currentPassword: z.string().min(1).max(1024),
});

export const changePasswordSchema = z.strictObject({
  currentPassword: z.string().min(1).max(1024),
  newPassword: passwordSchema,
});

export const updateUserRoleSchema = z.strictObject({
  role: z.enum(USER_ROLES),
});

export const updateUserBanSchema = z.strictObject({
  banned: z.boolean(),
});

export type UpdateProfileDto = z.infer<typeof updateProfileSchema>;

export type ChangeEmailDto = z.infer<typeof changeEmailSchema>;

export type ChangePasswordDto = z.infer<typeof changePasswordSchema>;

export interface PublicUserDto {
  id: string;
  username: string;
  joinDate: string;
}

export interface CurrentUserDto extends PublicUserDto {
  email: string;
  role: UserRole;
}

export interface AdminUserDto extends CurrentUserDto {
  banned: boolean;
}

export function toPublicUserDto(user: UserDocument): PublicUserDto {
  return {
    id: user._id.toString(),
    username: user.username,
    joinDate: user.joinDate.toISOString(),
  };
}

export function toCurrentUserDto(user: UserDocument): CurrentUserDto {
  return {
    ...toPublicUserDto(user),
    email: user.email,
    role: user.role,
  };
}

export function toAdminUserDto(user: UserDocument): AdminUserDto {
  return {
    ...toCurrentUserDto(user),
    banned: user.banned,
  };
}
