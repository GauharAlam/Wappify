"use client";

import { useState } from "react";
import { Copy, UserPlus } from "lucide-react";
import { useLive } from "@/components/app/pulse";
import { useStore } from "@/components/app/store-context";
import { copy } from "@/components/app/store-link";
import { Button } from "@/components/ui/button";
import { Avatar, Badge } from "@/components/ui/display";
import { Field, Input, Select } from "@/components/ui/form";
import { ConfirmDialog, Dialog, DialogContent } from "@/components/ui/overlay";
import { check, send, useAction } from "@/lib/client";
import type { TeamMember } from "@/lib/queries/team";
import { inviteSchema } from "@/lib/schemas";
import { Section } from "./section";

const KEY = "/api/team";
const roles = {
  OWNER: { label: "Owner", can: "Everything, including admins" },
  ADMIN: { label: "Admin", can: "Products, campaigns, settings and the team" },
  AGENT: { label: "Agent", can: "Chats, orders and customers" },
};

export function Team({ initial }: { initial: TeamMember[] }) {
  const { member: me } = useStore();
  const { data: team = initial, mutate } = useLive<TeamMember[]>(KEY, { key: KEY, data: initial });
  const { run } = useAction();
  const [adding, setAdding] = useState(false);
  const isOwner = me.role === "OWNER";
  const update = (next: { value: TeamMember[] } | null) => {
    if (next) void mutate(next.value, { revalidate: false });
    return Boolean(next);
  };

  return (
    <Section title="Team" description="Everyone here can open the inbox, take over a chat from the assistant and hand it back.">
      <ul className="divide-y divide-line rounded-xl border border-line">
        {team.map((person) => {
          const editable = person.id !== me.id && person.role !== "OWNER" && (isOwner || person.role === "AGENT");
          return (
            <li key={person.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
              <Avatar name={person.name} image={person.image} />
              <div className="min-w-40 flex-1">
                <p className="font-semibold">
                  {person.name}
                  {person.id === me.id && <span className="ml-1.5 font-normal text-soft">(you)</span>}
                </p>
                {person.name !== person.email && <p className="truncate text-soft">{person.email}</p>}
              </div>
              {!person.joined && <Badge tone="gold">Hasn&rsquo;t joined yet</Badge>}
              {editable && isOwner ? (
                <Select
                  className="w-28"
                  value={person.role}
                  aria-label={`What ${person.name} can do`}
                  onChange={(event) => void run(() => send<TeamMember[]>("PATCH", `${KEY}/${person.id}`, { role: event.target.value }), "Saved").then(update)}
                >
                  <option value="ADMIN">Admin</option>
                  <option value="AGENT">Agent</option>
                </Select>
              ) : (
                <span className="text-soft">{roles[person.role].label}</span>
              )}
              {editable && (
                <ConfirmDialog
                  trigger={
                    <Button variant="ghost" size="sm">
                      Remove
                    </Button>
                  }
                  title={`Remove ${person.name}?`}
                  description="They lose access straight away. Chats they had open go back to the rest of the team."
                  action="Remove"
                  onConfirm={async () => update(await run(() => send<TeamMember[]>("DELETE", `${KEY}/${person.id}`), `${person.name} removed`))}
                />
              )}
            </li>
          );
        })}
      </ul>
      <Button className="mt-4" onClick={() => setAdding(true)}>
        <UserPlus /> Add someone
      </Button>
      <dl className="mt-8 grid gap-x-6 gap-y-3 sm:grid-cols-3">
        {Object.values(roles).map((role) => (
          <div key={role.label}>
            <dt className="font-semibold">{role.label}</dt>
            <dd className="text-soft">{role.can}</dd>
          </div>
        ))}
      </dl>
      <Dialog open={adding} onOpenChange={setAdding}>
        {adding && <Invite canAddAdmins={isOwner} onAdded={(next) => void mutate(next, { revalidate: false })} onDone={() => setAdding(false)} />}
      </Dialog>
    </Section>
  );
}

function Invite({ canAddAdmins, onAdded, onDone }: { canAddAdmins: boolean; onAdded: (team: TeamMember[]) => void; onDone: () => void }) {
  const { org } = useStore();
  const { pending, run } = useAction();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"ADMIN" | "AGENT">("AGENT");
  const [error, setError] = useState<string>();
  const [waiting, setWaiting] = useState<string | null>(null);

  const add = async () => {
    const result = check(inviteSchema, { email: email.trim(), role });
    if ("errors" in result) return setError(result.errors.email);
    setError(undefined);
    const added = await run(() => send<TeamMember[]>("POST", KEY, result.data));
    if (!added) return;
    onAdded(added.value);
    if (added.value.find((person) => person.email === result.data.email)?.joined) onDone();
    else setWaiting(result.data.email);
  };

  if (waiting) {
    const link = `${window.location.origin}/register`;
    const message = `I've added you to ${org.name} on Wappify. Sign up with ${waiting} here: ${link}`;
    return (
      <DialogContent title="One more step" footer={<Button onClick={onDone}>Done</Button>}>
        <p>
          We don&rsquo;t email invitations. Send this to them yourself, and they&rsquo;ll land in {org.name} as soon as they sign up with{" "}
          <b className="font-semibold">{waiting}</b>.
        </p>
        <p className="mt-4 rounded-xl bg-canvas p-4 [overflow-wrap:anywhere]">{message}</p>
        <Button variant="secondary" className="mt-3" onClick={() => void copy(message, "Message copied")}>
          <Copy /> Copy message
        </Button>
      </DialogContent>
    );
  }
  return (
    <DialogContent
      title="Add someone to your team"
      footer={
        <Button onClick={add} loading={pending}>
          Add to team
        </Button>
      }
    >
      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          void add();
        }}
      >
        <Field label="Their email" hint="They need to sign in with this address." error={error}>
          {(control) => <Input {...control} type="email" inputMode="email" autoComplete="off" value={email} onChange={(event) => setEmail(event.target.value)} />}
        </Field>
        <Field label="What they can do" hint={roles[role].can}>
          {(control) => (
            <Select {...control} value={role} onChange={(event) => setRole(event.target.value as typeof role)}>
              <option value="AGENT">Agent</option>
              {canAddAdmins && <option value="ADMIN">Admin</option>}
            </Select>
          )}
        </Field>
      </form>
    </DialogContent>
  );
}
