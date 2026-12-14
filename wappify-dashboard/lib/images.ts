import "server-only";
import { prisma } from "@wappify/db";

const PATH = "/api/images/";

export const imagePath = (id: string): string => `${PATH}${id}`;

/** Deletes an uploaded photo once nothing shows it. Links to other sites are left alone. */
export async function forgetImage(orgId: string, url: string | null): Promise<void> {
  if (url?.startsWith(PATH)) await prisma.image.deleteMany({ where: { id: url.slice(PATH.length), orgId } });
}
