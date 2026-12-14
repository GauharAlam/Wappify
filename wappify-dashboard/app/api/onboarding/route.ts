import crypto from "node:crypto";
import { prisma } from "@wappify/db";
import { z } from "zod";
import { ApiError, userApi } from "@/lib/api";
import { isManager } from "@/lib/auth";
import { productSchema, upiIdSchema } from "@/lib/schemas";
import { composeGuidance, TEMPLATES } from "@/lib/templates";

const body = z.object({
  name: z.string().trim().min(2, "What's your store called?").max(100, "Keep the name under 100 characters."),
  templateId: z.enum(TEMPLATES.map((t) => t.id) as [string, ...string[]]),
  answers: z.array(z.string().max(1000, "Keep each answer under 1,000 characters.")).max(5),
  products: z.array(productSchema.pick({ name: true, price: true, stock: true })).max(20),
  upiId: upiIdSchema,
});

/** "Gulmohar Prints" becomes GULMOHAR, with a suffix when that's taken. */
async function newStoreCode(name: string): Promise<string> {
  const base = name.normalize("NFKD").toUpperCase().replace(/[^A-Z0-9 ]/g, "").trim().split(/\s+/)[0].slice(0, 12) || "STORE";
  const suffix = () => crypto.randomBytes(2).toString("hex").toUpperCase();
  let code = base.length >= 4 ? base : `${base}-${suffix()}`;
  while (await prisma.organization.findFirst({ where: { OR: [{ storeCode: code }, { slug: code.toLowerCase() }] } })) {
    code = `${base}-${suffix()}`;
  }
  return code;
}

export const POST = userApi({ body }, async ({ session, body }) => {
  if (session.org?.onboardingCompleted) return { orgId: session.org.id };
  if (session.member && !isManager(session.member.role)) throw new ApiError(403, "Ask your store's owner to finish setting it up.");
  const template = TEMPLATES.find((t) => t.id === body.templateId)!;
  const details = {
    name: body.name,
    aiContext: composeGuidance(template, body.answers) || null,
    upiId: body.upiId,
    selectedTemplate: template.id,
    onboardingCompleted: true,
  };
  const storeCode = await newStoreCode(body.name);

  return prisma.$transaction(async (tx) => {
    const org = session.org
      ? await tx.organization.update({ where: { id: session.org.id }, data: details })
      : await tx.organization.create({
          data: {
            ...details,
            storeCode,
            slug: storeCode.toLowerCase(),
            members: {
              create: { userId: session.user.id, email: session.user.email ?? "", role: "OWNER", joinedAt: new Date() },
            },
          },
        });
    const orgId = org.id;

    await tx.tag.createMany({ data: template.tags.map((tag) => ({ ...tag, orgId })), skipDuplicates: true });
    const tags = await tx.tag.findMany({ where: { orgId } });
    await tx.automationRule.createMany({
      data: template.rules.map(({ tag, ...rule }, priority) => ({
        ...rule,
        orgId,
        priority,
        tagId: tags.find((t) => t.name === tag)?.id,
        source: "template",
        templateId: template.id,
      })),
      skipDuplicates: true,
    });
    await tx.product.createMany({ data: body.products.map((product) => ({ ...product, orgId })) });
    return { orgId };
  });
});
