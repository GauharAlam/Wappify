import { prisma } from "@wappify/db";
import { api, ApiError, MANAGERS } from "@/lib/api";
import { imagePath } from "@/lib/images";

const MAX_BYTES = 1024 * 1024;

/** Goes by the file's own bytes; a declared type can say anything. */
function imageType(data: Buffer): string | null {
  if (data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "image/jpeg";
  if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (data.subarray(0, 4).toString("latin1") === "RIFF" && data.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  return null;
}

/** Takes the file itself as the body. The browser has already shrunk it (components/app/image-input.tsx). */
export const POST = api({ roles: MANAGERS }, async ({ session, request }) => {
  const tooBig = new ApiError(413, "That photo is too large. Try a smaller one.");
  if (Number(request.headers.get("content-length")) > MAX_BYTES) throw tooBig;
  const data = Buffer.from(await request.arrayBuffer());
  if (data.length > MAX_BYTES) throw tooBig;
  const contentType = imageType(data);
  if (!contentType) throw new ApiError(400, "Use a JPG, PNG or WebP photo.");

  const { id } = await prisma.image.create({ data: { orgId: session.org.id, contentType, data }, select: { id: true } });
  return { url: imagePath(id) };
});
