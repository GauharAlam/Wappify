import type { Metadata } from "next";
import { Contacts } from "@/components/contacts/contacts";
import { requireStore } from "@/lib/auth";
import { listContacts } from "@/lib/queries/contacts";

export const metadata: Metadata = { title: "Customers" };

export default async function ContactsPage() {
  const { org } = await requireStore();
  return <Contacts initial={await listContacts(org.id, { view: "all" })} />;
}
