import { prisma } from "@wappify/db";
import { z } from "zod";
import { api, ApiError, MANAGERS } from "@/lib/api";
import { audit } from "@/lib/audit";
import { backend } from "@/lib/backend";
import { getCampaign } from "@/lib/queries/campaigns";
import { campaignSchema } from "@/lib/schemas";

export const GET = api({}, ({ session, params }) => getCampaign(session.org.id, params.id));

const change = z.discriminatedUnion("action", [
  z.object({ action: z.literal("save"), campaign: campaignSchema }),
  /** A null time means now. */
  z.object({ action: z.literal("launch"), at: z.iso.datetime({ offset: true }).nullable() }),
  z.object({ action: z.literal("unschedule") }),
  z.object({ action: z.literal("stop") }),
]);

export const PATCH = api({ roles: MANAGERS, body: change }, async ({ session, params, body }) => {
  const where = { id: params.id, orgId: session.org.id };
  // Conditional updates, because the worker may pick the campaign up at any moment.
  const move = async (from: "DRAFT" | "SCHEDULED" | "SENDING", data: object, refusal: string) => {
    const moved = await prisma.campaign.updateMany({ where: { ...where, status: from }, data });
    if (moved.count === 0) throw new ApiError(409, refusal);
  };

  switch (body.action) {
    case "save":
      await move("DRAFT", body.campaign, "This campaign has already been sent or scheduled.");
      break;
    case "launch":
      await move("DRAFT", { status: "SCHEDULED", scheduledAt: body.at ? new Date(body.at) : new Date() }, "This campaign has already been sent or scheduled.");
      // Only saves a few seconds: the worker also looks for due campaigns on its own.
      if (!body.at) await backend.wakeCampaigns().catch(() => null);
      break;
    case "unschedule":
      await move("SCHEDULED", { status: "DRAFT", scheduledAt: null }, "This campaign has already started.");
      break;
    case "stop":
      await move("SENDING", { status: "CANCELLED", completedAt: new Date() }, "This campaign isn't sending.");
      await prisma.campaignRecipient.updateMany({
        where: { campaignId: params.id, status: "PENDING" },
        data: { status: "SKIPPED", reason: "Campaign was stopped" },
      });
  }
  if (body.action !== "save") await audit(session, `CAMPAIGN_${body.action.toUpperCase()}`, "Campaign", params.id);
  return getCampaign(session.org.id, params.id);
});

export const DELETE = api({ roles: MANAGERS }, async ({ session, params }) => {
  const deleted = await prisma.campaign.deleteMany({ where: { id: params.id, orgId: session.org.id, status: "DRAFT" } });
  if (deleted.count === 0) throw new ApiError(409, "Only drafts can be deleted. Sent campaigns stay for your records.");
});
