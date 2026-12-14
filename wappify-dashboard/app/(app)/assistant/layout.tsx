import { prisma } from "@wappify/db";
import { AssistantFrame } from "@/components/assistant/frame";
import { requireStore } from "@/lib/auth";
import { isDemo } from "@/lib/demo";
import { TEMPLATES } from "@/lib/templates";

export default async function AssistantLayout({ children }: { children: React.ReactNode }) {
  const { org } = await requireStore();
  const product = await prisma.product.findFirst({
    where: { orgId: org.id, isActive: true, stock: { gt: 0 } },
    orderBy: { createdAt: "asc" },
    select: { name: true },
  });
  const template = TEMPLATES.find((t) => t.id === org.selectedTemplate) ?? TEMPLATES[0];
  const samples = [
    "What do you have?",
    template.sampleQuestion,
    product && `How much is the ${product.name}?`,
    "I want to talk to a person",
  ].filter((sample) => sample !== null);

  return (
    <AssistantFrame samples={samples} offline={isDemo && !process.env.OPENROUTER_API_KEY}>
      {children}
    </AssistantFrame>
  );
}
