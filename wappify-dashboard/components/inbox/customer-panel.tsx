"use client";

import { useState } from "react";
import Link from "next/link";
import { BellOff, ChevronRight } from "lucide-react";
import { formatINR } from "@wappify/core";
import { useLive } from "@/components/app/pulse";
import { Time } from "@/components/app/store-context";
import { OrderStatus } from "@/components/orders/status";
import { Avatar, Badge, Skeleton } from "@/components/ui/display";
import { Field, Input, Textarea } from "@/components/ui/form";
import { send, useAction } from "@/lib/client";
import type { ContactDetail } from "@/lib/queries/contacts";
import { plural } from "@/lib/utils";

/** Everything worth knowing about a customer. Edits save when you leave the field. */
export function CustomerPanel({ contactId, onChanged }: { contactId: string; onChanged?: () => void }) {
  const { data: contact, mutate } = useLive<ContactDetail>(`/api/contacts/${contactId}`);
  if (!contact || contact.id !== contactId) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-12" />
        <Skeleton className="h-20" />
        <Skeleton className="h-32" />
      </div>
    );
  }
  const saved = (next: ContactDetail) => {
    void mutate(next, { revalidate: false });
    onChanged?.();
  };
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Avatar name={contact.name} className="size-12 text-sm" />
        <div className="min-w-0">
          <p className="truncate text-base font-bold leading-tight">{contact.name}</p>
          <p className="num mt-0.5 text-soft">{contact.phone}</p>
        </div>
      </div>
      {contact.optedOut && (
        <p className="flex gap-2 rounded-lg bg-sunken px-3 py-2.5 text-xs text-soft">
          <BellOff className="mt-px size-3.5 shrink-0" aria-hidden /> Asked not to get campaigns. You can still reply when they write.
        </p>
      )}
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line">
        <div className="bg-surface px-3.5 py-3">
          <dt className="text-xs text-soft">Spent</dt>
          <dd className="num mt-0.5 text-base font-bold">{formatINR(contact.spent)}</dd>
        </div>
        <div className="bg-surface px-3.5 py-3">
          <dt className="text-xs text-soft">{contact.orders ? "Bought" : "Customer since"}</dt>
          <dd className="num mt-0.5 text-base font-bold">{contact.orders ? plural(contact.orders, "time") : <Time at={contact.since} as="date" />}</dd>
        </div>
      </dl>

      <ContactFields key={contact.id} contact={contact} onSaved={saved} />

      <section>
        <h3 className="text-sm font-semibold">Orders</h3>
        {contact.recentOrders.length === 0 ? (
          <p className="mt-1.5 text-soft">None yet.</p>
        ) : (
          <ul className="-mx-2 mt-1">
            {contact.recentOrders.map((order) => (
              <li key={order.id}>
                <Link href={`/orders?order=${order.id}`} className="flex items-center gap-2 rounded-lg px-2 py-2 hover:bg-sunken">
                  <span className="min-w-0 flex-1">
                    <span className="num block font-semibold">{formatINR(order.total)}</span>
                    <span className="block truncate text-xs text-soft">
                      <Time at={order.createdAt} as="date" /> · {order.items.map((item) => item.name).join(", ")}
                    </span>
                  </span>
                  <OrderStatus order={order} />
                  <ChevronRight className="size-4 shrink-0 text-faint" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      {contact.isTest && <Badge>Test chat, not a real customer</Badge>}
    </div>
  );
}

function ContactFields({ contact, onSaved }: { contact: ContactDetail; onSaved: (next: ContactDetail) => void }) {
  const { run } = useAction();
  const [name, setName] = useState(contact.rawName ?? "");
  const [email, setEmail] = useState(contact.email ?? "");
  const [notes, setNotes] = useState(contact.notes ?? "");

  const save = async (changes: { name?: string; email?: string; notes?: string }) => {
    const [[field, value]] = Object.entries(changes);
    const before = { name: contact.rawName, email: contact.email, notes: contact.notes }[field] ?? "";
    if (value.trim() === before) return;
    const result = await run(() => send<ContactDetail>("PATCH", `/api/contacts/${contact.id}`, changes), "Saved");
    if (result) onSaved(result.value);
  };
  return (
    <div className="space-y-4">
      <Field label="Notes for your team">
        {(control) => (
          <Textarea
            {...control}
            value={notes}
            maxLength={2000}
            onChange={(event) => setNotes(event.target.value)}
            onBlur={() => save({ notes })}
            placeholder="Likes indigo. Ask about the wedding order in January."
          />
        )}
      </Field>
      <Field label="Name">
        {(control) => <Input {...control} value={name} maxLength={120} onChange={(event) => setName(event.target.value)} onBlur={() => save({ name })} />}
      </Field>
      <Field label="Email">
        {(control) => (
          <Input {...control} type="email" value={email} onChange={(event) => setEmail(event.target.value)} onBlur={() => save({ email })} placeholder="Optional" />
        )}
      </Field>
    </div>
  );
}
