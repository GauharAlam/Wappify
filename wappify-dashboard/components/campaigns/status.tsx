import { CalendarClock, Check, CircleSlash, Loader2, PencilLine, type LucideIcon } from "lucide-react";
import { Badge, type Tone } from "@/components/ui/display";
import type { CampaignRow } from "@/lib/queries/campaigns";

const states: Record<CampaignRow["status"], { label: string; tone: Tone; icon: LucideIcon }> = {
  DRAFT: { label: "Draft", tone: "outline", icon: PencilLine },
  SCHEDULED: { label: "Scheduled", tone: "gold", icon: CalendarClock },
  SENDING: { label: "Sending", tone: "leaf", icon: Loader2 },
  COMPLETED: { label: "Sent", tone: "neutral", icon: Check },
  CANCELLED: { label: "Stopped", tone: "neutral", icon: CircleSlash },
};

export function CampaignStatus({ status }: { status: CampaignRow["status"] }) {
  const { label, tone, icon } = states[status];
  return (
    <Badge tone={tone} icon={icon} className={status === "SENDING" ? "[&_svg]:animate-spin" : undefined}>
      {label}
    </Badge>
  );
}

export const share = (part: number, whole: number): number => (whole ? Math.round((part / whole) * 100) : 0);
