import "server-only";
import { displayPhone } from "@wappify/core";

/** What to call someone whose name we may not know. */
export const contactName = (contact: { name: string | null; waId: string; isTest?: boolean }): string =>
  contact.name?.trim() || (contact.isTest ? "Test customer" : displayPhone(contact.waId));

export const memberName = (member: { email: string; user: { name: string | null } | null }): string =>
  member.user?.name?.trim() || member.email.split("@")[0];

export const memberSelect = { id: true, email: true, user: { select: { name: true, image: true } } } as const;
