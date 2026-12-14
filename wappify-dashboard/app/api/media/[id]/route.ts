import { api } from "@/lib/api";
import { backend } from "@/lib/backend";

/** Customer photos and files. Types a browser could execute are only ever downloaded. */
export const GET = api({}, async ({ session, params }) => {
  const media = await backend.media(session.org.id, params.id);
  const type = media.headers.get("content-type") ?? "application/octet-stream";
  const viewable = /^(image\/(jpeg|png|webp|gif)|video\/|audio\/)/.test(type);
  return new Response(media.body, {
    headers: {
      "content-type": type,
      "cache-control": "private, max-age=86400",
      ...(viewable ? {} : { "content-disposition": "attachment" }),
    },
  });
});
