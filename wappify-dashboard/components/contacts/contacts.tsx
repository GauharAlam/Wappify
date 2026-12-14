"use client";

import { useState } from "react";
import Link from "next/link";
import { BellOff, MessageCircle, Trash2, UserPlus, Users } from "lucide-react";
import { formatINR } from "@wappify/core";
import { Page } from "@/components/app/page";
import { useLive } from "@/components/app/pulse";
import { Time, useStore } from "@/components/app/store-context";
import { TagChip, useTags } from "@/components/app/tags";
import { CustomerPanel } from "@/components/inbox/customer-panel";
import { Button } from "@/components/ui/button";
import { Avatar, Badge, EmptyState, PageHeader, Skeleton, ViewTabs } from "@/components/ui/display";
import { Field, Input, SearchInput, Select, Textarea } from "@/components/ui/form";
import { ConfirmDialog, Dialog, DialogContent, DialogTrigger, SheetContent } from "@/components/ui/overlay";
import { check, send, useAction, useAddress } from "@/lib/client";
import type { ContactDetail, ContactList, ContactRow, ContactView } from "@/lib/queries/contacts";
import { contactSchema, phoneSchema } from "@/lib/schemas";
import { plural } from "@/lib/utils";

const views: { value: ContactView; label: string }[] = [
  { value: "all", label: "Everyone" },
  { value: "buyers", label: "Have bought" },
  { value: "leads", label: "Haven't yet" },
  { value: "lapsed", label: "Not in 60 days" },
  { value: "opted-out", label: "No campaigns" },
];

const PAGE = 50;
const key = (view: string, { search = "", tag = "", take = PAGE } = {}) =>
  `/api/contacts?${new URLSearchParams({ view, ...(search ? { search } : {}), ...(tag ? { tag } : {}), ...(take > PAGE ? { take: String(take) } : {}) })}`;

export function Contacts({ initial }: { initial: ContactList }) {
  const address = useAddress();
  const view = views.find((v) => v.value === address.get("view"))?.value ?? "all";
  const opened = address.get("customer");
  const [search, setSearch] = useState("");
  const [tag, setTag] = useState("");
  const [take, setTake] = useState(PAGE);
  const { data: tags } = useTags();
  const { data, mutate } = useLive<ContactList>(key(view, { search, tag, take }), { key: key("all"), data: initial });

  return (
    <Page>
      <PageHeader title="Customers" description="Everyone who has messaged your store, and what they've bought.">
        <SearchInput placeholder="Name, number or email" onSearch={setSearch} className="w-full sm:w-60" />
        <AddCustomer
          onAdded={(contact) => {
            void mutate();
            address.set({ customer: contact.id });
          }}
        />
      </PageHeader>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <ViewTabs
          label="Which customers to show"
          value={view}
          onChange={(next) => {
            setTake(PAGE);
            address.set({ view: next === "all" ? null : next });
          }}
          views={views.map((v) => ({ ...v, count: data?.counts[v.value] }))}
        />
        {Boolean(tags?.length) && (
          <Select value={tag} onChange={(event) => setTag(event.target.value)} aria-label="Filter by tag" className="w-40 [&_select]:h-8 [&_select]:text-xs [&_svg]:top-2">
            <option value="">Any tag</option>
            {tags?.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>
        )}
      </div>

      {!data ? (
        <Skeleton className="h-96" />
      ) : data.contacts.length === 0 ? (
        <EmptyState icon={Users} title={search || tag || view !== "all" ? "Nobody matches" : "No customers yet"}>
          {search || tag || view !== "all" ? "Try another list, tag or name." : "Share your WhatsApp link, and whoever writes in is added here."}
        </EmptyState>
      ) : (
        <>
          <ContactTable contacts={data.contacts} onOpen={(id) => address.set({ customer: id })} />
          {data.hasMore && (
            <div className="pt-4 text-center">
              <Button variant="secondary" size="sm" onClick={() => setTake(take + PAGE)}>
                Show more
              </Button>
            </div>
          )}
        </>
      )}

      <Dialog open={Boolean(opened)} onOpenChange={(open) => !open && address.set({ customer: null })}>
        {opened && <ContactSheet key={opened} id={opened} known={data?.contacts.find((c) => c.id === opened)} onChanged={() => void mutate()} onRemoved={() => address.set({ customer: null })} />}
      </Dialog>
    </Page>
  );
}

function ContactTable({ contacts, onOpen }: { contacts: ContactRow[]; onOpen: (id: string) => void }) {
  return (
    <div className="overflow-hidden rounded-xl border border-line">
      <table className="w-full text-left">
        <thead className="border-b border-line bg-canvas/60 text-xs text-soft max-md:sr-only">
          <tr>
            <th className="py-2.5 pl-4 font-semibold">Customer</th>
            <th className="py-2.5 font-semibold">Tags</th>
            <th className="py-2.5 font-semibold">Last wrote</th>
            <th className="py-2.5 text-right font-semibold">Orders</th>
            <th className="py-2.5 pr-4 text-right font-semibold">Spent</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {contacts.map((contact) => (
            <tr key={contact.id} onClick={() => onOpen(contact.id)} className="cursor-pointer transition-colors hover:bg-canvas/60 max-md:flex max-md:items-center max-md:p-3">
              <td className="max-md:min-w-0 max-md:flex-1 md:py-2.5 md:pl-4">
                <span className="flex items-center gap-3">
                  <Avatar name={contact.name} />
                  <span className="min-w-0">
                    <button type="button" className="block max-w-full truncate text-left font-semibold hover:underline" onClick={() => onOpen(contact.id)}>
                      {contact.name}
                    </button>
                    <span className="num block text-xs text-soft">{contact.phone}</span>
                  </span>
                </span>
              </td>
              <td className="max-md:hidden">
                <span className="flex flex-wrap gap-1.5">
                  {contact.tags.map((tag) => (
                    <TagChip key={tag.id} tag={tag} />
                  ))}
                  {contact.optedOut && <Badge icon={BellOff}>No campaigns</Badge>}
                </span>
              </td>
              <td className="text-soft max-md:hidden">{contact.lastSeenAt ? <Time at={contact.lastSeenAt} /> : "Never"}</td>
              <td className="num text-right text-soft max-md:hidden">{contact.orders || "–"}</td>
              <td className="num text-right font-semibold md:pr-4">
                {contact.spent ? formatINR(contact.spent) : <span className="font-normal text-faint">–</span>}
                <span className="block text-xs font-normal text-soft md:hidden">{contact.orders ? plural(contact.orders, "order") : ""}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ContactSheet({ id, known, onChanged, onRemoved }: { id: string; known?: ContactRow; onChanged: () => void; onRemoved: () => void }) {
  const { isManager } = useStore();
  const { run } = useAction();
  const { data: contact = known } = useLive<ContactRow>(`/api/contacts/${id}`);
  return (
    <SheetContent
      title="Customer"
      footer={
        <>
          {isManager && contact && !contact.orders && (
            <ConfirmDialog
              trigger={
                <Button variant="ghost" className="mr-auto text-danger-ink hover:bg-danger-tint hover:text-danger-ink">
                  <Trash2 /> Delete
                </Button>
              }
              title={`Delete ${contact.name}?`}
              description="Their details and the whole conversation are deleted for good."
              action="Delete customer"
              onConfirm={async () => {
                const done = await run(() => send("DELETE", `/api/contacts/${id}`), "Customer deleted");
                if (done) {
                  onRemoved();
                  onChanged();
                }
                return Boolean(done);
              }}
            />
          )}
          {contact?.conversationId && (
            <Button asChild>
              <Link href={`/inbox?chat=${contact.conversationId}`}>
                <MessageCircle /> Open chat
              </Link>
            </Button>
          )}
        </>
      }
    >
      <CustomerPanel contactId={id} onChanged={onChanged} />
    </SheetContent>
  );
}

const newContactSchema = contactSchema.extend({ phone: phoneSchema });

function AddCustomer({ onAdded }: { onAdded: (contact: ContactDetail) => void }) {
  const { pending, run } = useAction();
  const [open, setOpen] = useState(false);
  const blank = { name: "", phone: "", email: "", notes: "" };
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const add = async () => {
    const result = check(newContactSchema, form);
    if ("errors" in result) return setErrors(result.errors);
    setErrors({});
    // As typed: once the "+" is gone, a short foreign number looks like an Indian one.
    const saved = await run(() => send<ContactDetail>("POST", "/api/contacts", { ...result.data, phone: form.phone }), "Customer added");
    if (!saved) return;
    setOpen(false);
    setForm(blank);
    onAdded(saved.value);
  };
  const field = (name: keyof typeof blank) => ({
    value: form[name],
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [name]: event.target.value }),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="secondary" className="max-sm:w-full">
          <UserPlus /> Add customer
        </Button>
      </DialogTrigger>
      <DialogContent
        title="Add a customer"
        description="Nothing is sent to them. They can chat as soon as they write to your store."
        footer={
          <Button onClick={add} loading={pending}>
            Add customer
          </Button>
        }
      >
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void add();
          }}
        >
          <Field label="WhatsApp number" error={errors.phone}>
            {(control) => <Input {...control} {...field("phone")} type="tel" inputMode="tel" placeholder="98200 12345" />}
          </Field>
          <Field label="Name" error={errors.name}>
            {(control) => <Input {...control} {...field("name")} maxLength={120} />}
          </Field>
          <Field label="Email" hint="Optional" error={errors.email}>
            {(control) => <Input {...control} {...field("email")} type="email" />}
          </Field>
          <Field label="Notes" hint="Only your team sees these." error={errors.notes}>
            {(control) => <Textarea {...control} {...field("notes")} maxLength={2000} />}
          </Field>
          <button type="submit" className="hidden" />
        </form>
      </DialogContent>
    </Dialog>
  );
}
