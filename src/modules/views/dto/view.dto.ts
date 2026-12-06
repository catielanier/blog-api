import { z } from "zod";

import { objectIdSchema } from "../../users/dto/user.dto.js";

export const registerViewParamsSchema = z.strictObject({
  id: objectIdSchema,
});

export const registerViewBodySchema = z.strictObject({});

export interface ViewResponseDto {
  counted: boolean;
  viewCount: number;
}
