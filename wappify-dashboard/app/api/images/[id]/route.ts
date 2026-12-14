import { prisma } from "@wappify/db";

/** Public, because customers see these on their bill. A photo never changes once it has an address. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const image = await prisma.image.findUnique({ where: { id: (await params).id } });
  if (!image) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(image.data), {
    headers: { "content-type": image.contentType, "cache-control": "public, max-age=31536000, immutable" },
  });
}
