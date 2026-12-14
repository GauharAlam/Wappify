import { prisma } from "@wappify/db";
import { z } from "zod";
import { userApi } from "@/lib/api";
import { upiIdSchema } from "@/lib/schemas";

export const PATCH = userApi({ platformAdmin: true, body: z.object({ adminUpiId: upiIdSchema }) }, ({ body }) =>
  prisma.platformSettings.upsert({ where: { id: "global" }, update: body, create: { id: "global", ...body } }),
);
