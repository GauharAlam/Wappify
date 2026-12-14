"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, ListChecks, MoreHorizontal, Pencil, Plus, Sparkles, Trash2, UserRound, X } from "lucide-react";
import Link from "next/link";
import { planRules } from "@wappify/core";
import { useLive } from "@/components/app/pulse";
import { useStore } from "@/components/app/store-context";
import { NewTag, TagChip, useTags } from "@/components/app/tags";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/display";
import { Field, Input, Select, Switch, Textarea } from "@/components/ui/form";
import { Dialog, DialogContent, Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/ui/overlay";
import { check, send, useAction } from "@/lib/client";
import type { Rule } from "@/lib/queries/rules";
import { ruleSchema } from "@/lib/schemas";
import { cn } from "@/lib/utils";

const KEY = "/api/automation";

/** One choice in the form covers what the database keeps as a trigger and a match mode. */
const whens = [
  { value: "KEYWORD:CONTAINS", label: "The message contains", sentence: "contains" },
  { value: "KEYWORD:EXACT", label: "The message is exactly", sentence: "is exactly" },
  { value: "KEYWORD:STARTS_WITH", label: "The message starts with", sentence: "starts with" },
  { value: "FIRST_MESSAGE:CONTAINS", label: "It's their first message", sentence: "someone writes for the first time" },
  { value: "MEDIA_RECEIVED:CONTAINS", label: "They send a photo or file", sentence: "someone sends a photo or file" },
  { value: "OUTSIDE_HOURS:CONTAINS", label: "You're closed", sentence: "someone writes while you're closed" },
  { value: "ALL_MESSAGES:CONTAINS", label: "Any message arrives", sentence: "any message arrives" },
] as const;

const thens: Record<Rule["action"], { label: string; sentence: string; by: "leaf" | "rani" | "none" }> = {
  SEND_TEXT: { label: "Send a reply", sentence: "reply", by: "leaf" },
  ESCALATE_TO_HUMAN: { label: "Hand the chat to a person", sentence: "hand the chat to a person", by: "rani" },
  SEND_CATALOG: { label: "Send what's in stock", sentence: "send what's in stock", by: "leaf" },
  SEND_GREETING: { label: "Send a welcome", sentence: "send a welcome", by: "leaf" },
  FORWARD_TO_AI: { label: "Let the assistant answer", sentence: "let the assistant answer", by: "leaf" },
  SET_TAG: { label: "Only add a tag", sentence: "add a tag and carry on", by: "none" },
};

const whenOf = (rule: Pick<Rule, "trigger" | "matchMode">) =>
  whens.find((when) => when.value === `${rule.trigger}:${rule.matchMode}`) ?? whens.find((when) => when.value.startsWith(rule.trigger))!;

export function Rules({ initial, hasHours }: { initial: Rule[]; hasHours: boolean }) {
  const { isManager } = useStore();
  const { data: rules = initial, mutate } = useLive<Rule[]>(KEY, { key: KEY, data: initial });
  const { pending, run } = useAction();
  const [editing, setEditing] = useState<Rule | "new" | null>(null);
  const [trial, setTrial] = useState("");

  const plan = trial.trim()
    ? planRules(rules.filter((rule) => rule.isActive), { text: trial, isFirstMessage: false, isOutsideHours: false, isMedia: false })
    : null;

  const change = async (next: Rule[], save: () => Promise<Rule[]>, done?: string) => {
    void mutate(next, { revalidate: false });
    const saved = await run(save, done);
    void mutate(saved?.value ?? rules, { revalidate: false });
  };
  const toggle = (rule: Rule) =>
    change(
      rules.map((r) => (r.id === rule.id ? { ...r, isActive: !r.isActive } : r)),
      () => send("PATCH", `${KEY}/${rule.id}`, { isActive: !rule.isActive }),
    );
  const move = (index: number, by: -1 | 1) => {
    const next = [...rules];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    return change(next, () => send("PUT", KEY, { ids: next.map((rule) => rule.id) }));
  };
  const remove = (rule: Rule) =>
    change(
      rules.filter((r) => r.id !== rule.id),
      () => send("DELETE", `${KEY}/${rule.id}`),
      `"${rule.name}" deleted`,
    );

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-md">
          <h2 className="text-base font-bold">For the moments you don&rsquo;t leave to judgement</h2>
          <p className="mt-1 text-soft">Rules are tried from the top, and the first match answers. If none match, the assistant does.</p>
        </div>
        {isManager && (
          <Button onClick={() => setEditing("new")} className="max-sm:w-full">
            <Plus /> New rule
          </Button>
        )}
      </div>

      {rules.length === 0 ? (
        <EmptyState icon={ListChecks} title="No rules, and that's fine" className="mt-6 rounded-xl border border-line">
          The assistant answers every message by itself until you add one.
        </EmptyState>
      ) : (
        <>
          <div className="mt-6 rounded-xl bg-canvas p-3">
            <Input
              value={trial}
              onChange={(event) => setTrial(event.target.value)}
              placeholder="Type a customer's message to see which rule picks it up"
              aria-label="Check a message against your rules"
            />
            <p className="px-1 pt-2 text-xs text-soft" role="status">
              {!plan ? (
                "Nothing is sent. This only checks the words."
              ) : plan.answering && plan.answering.action !== "FORWARD_TO_AI" ? (
                <>
                  <b className="font-semibold text-ink">{plan.answering.name}</b> would answer this.
                </>
              ) : (
                <span className="inline-flex items-center gap-1 font-semibold text-leaf-ink">
                  <Sparkles className="size-3" aria-hidden /> {plan.answering ? "The assistant would answer." : "No rule matches, so the assistant would answer."}
                </span>
              )}
              {plan && plan.tagging.length > 0 && <> Tagged by {plan.tagging.map((rule) => rule.name).join(", ")}.</>}
            </p>
          </div>
          <ol className="mt-3 divide-y divide-line rounded-xl border border-line">
            {rules.map((rule, index) => {
              const hit = plan?.answering?.id === rule.id || plan?.tagging.some((r) => r.id === rule.id);
              return (
                <li
                  key={rule.id}
                  className={cn(
                    "flex gap-3 px-4 py-4 transition-colors first:rounded-t-xl last:rounded-b-xl",
                    hit && "bg-leaf-tint",
                    plan && !hit && "opacity-50",
                  )}
                >
                  <div className={cn("min-w-0 flex-1", !rule.isActive && "opacity-60")}>
                    <p className="font-semibold">
                      {rule.name}
                      {!rule.isActive && <span className="ml-2 text-xs font-medium text-soft">Off</span>}
                    </p>
                    <Sentence rule={rule} />
                    {rule.responseText && <p className="mt-2 line-clamp-2 border-l-2 border-line-strong pl-3 text-soft">{rule.responseText}</p>}
                    {rule.trigger === "OUTSIDE_HOURS" && !hasHours && (
                      <p className="mt-2 text-xs text-gold-ink">
                        Won&rsquo;t run until you <Link href="/settings/hours" className="font-semibold underline underline-offset-2">set your hours</Link>.
                      </p>
                    )}
                  </div>
                  {isManager && (
                    <div className="flex shrink-0 items-center gap-2 self-start">
                      <Switch checked={rule.isActive} onCheckedChange={() => void toggle(rule)} aria-label={`${rule.name} is on`} />
                      <Menu>
                        <MenuTrigger asChild>
                          <Button variant="ghost" size="icon-sm" aria-label={`More for ${rule.name}`} disabled={pending}>
                            <MoreHorizontal />
                          </Button>
                        </MenuTrigger>
                        <MenuContent align="end">
                          <MenuItem onSelect={() => setEditing(rule)}>
                            <Pencil /> Edit
                          </MenuItem>
                          <MenuItem disabled={index === 0} onSelect={() => void move(index, -1)}>
                            <ArrowUp /> Move up
                          </MenuItem>
                          <MenuItem disabled={index === rules.length - 1} onSelect={() => void move(index, 1)}>
                            <ArrowDown /> Move down
                          </MenuItem>
                          <MenuItem danger onSelect={() => void remove(rule)}>
                            <Trash2 /> Delete
                          </MenuItem>
                        </MenuContent>
                      </Menu>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </>
      )}

      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        {editing && (
          <RuleForm
            key={editing === "new" ? "new" : editing.id}
            rule={editing === "new" ? null : editing}
            onSaved={(next) => {
              void mutate(next, { revalidate: false });
              setEditing(null);
            }}
          />
        )}
      </Dialog>
    </div>
  );
}

/** "When a message contains refund or damaged, hand the chat to a person and tag it Order issue." */
function Sentence({ rule }: { rule: Rule }) {
  const when = whenOf(rule);
  const then = thens[rule.action];
  const shown = rule.keywords.slice(0, 5);
  return (
    <p className="mt-1 leading-relaxed text-soft">
      When{" "}
      {rule.trigger === "KEYWORD" ? (
        <>
          a message {when.sentence}{" "}
          {shown.map((word, index) => (
            <span key={word}>
              {index > 0 && (index === rule.keywords.length - 1 ? " or " : ", ")}
              <b className="font-semibold text-ink">{word}</b>
            </span>
          ))}
          {rule.keywords.length > shown.length && ` or ${rule.keywords.length - shown.length} more`}
        </>
      ) : (
        when.sentence
      )}
      ,{" "}
      <b className={cn("font-semibold", then.by === "rani" ? "text-rani-ink" : then.by === "leaf" ? "text-leaf-ink" : "text-ink")}>
        {then.by === "rani" && <UserRound className="-mt-0.5 mr-0.5 inline size-3.5" aria-hidden />}
        {then.sentence}
      </b>
      .
      {rule.tag && <TagChip tag={rule.tag} className="ml-2 align-middle" />}
    </p>
  );
}

const replyField: Partial<Record<Rule["action"], { label: string; hint?: string; placeholder: string }>> = {
  SEND_TEXT: { label: "Reply", placeholder: "We're at 14 Hill Road, Bandra, open 11 to 8." },
  SEND_GREETING: { label: "Welcome message", hint: "Leave it empty for our usual welcome with a short menu.", placeholder: "Namaste! What are you looking for today?" },
  ESCALATE_TO_HUMAN: { label: "What to tell them first", hint: "Leave it empty and we'll say someone will reply shortly.", placeholder: "Sorry about that. I've passed this to our team." },
};

function RuleForm({ rule, onSaved }: { rule: Rule | null; onSaved: (rules: Rule[]) => void }) {
  const { pending, run } = useAction();
  const { data: tags = [] } = useTags();
  const [form, setForm] = useState({
    name: rule?.name ?? "",
    when: (rule ? whenOf(rule) : whens[0]).value as string,
    keywords: rule?.keywords ?? [],
    action: rule?.action ?? ("SEND_TEXT" as Rule["action"]),
    responseText: rule?.responseText ?? "",
    tagId: rule?.tagId ?? null,
  });
  const [word, setWord] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (changes: Partial<typeof form>) => setForm((now) => ({ ...now, ...changes }));

  const isKeyword = form.when.startsWith("KEYWORD");
  const reply = replyField[form.action];
  const withWord = (text: string) => {
    const added = text.split(",").map((w) => w.trim()).filter((w) => w && !form.keywords.includes(w));
    return [...form.keywords, ...added].slice(0, 30);
  };
  const addWord = () => {
    set({ keywords: withWord(word) });
    setWord("");
  };

  const save = async () => {
    const [trigger, matchMode] = form.when.split(":");
    const result = check(ruleSchema, {
      name: form.name,
      trigger,
      matchMode,
      // A word typed but not yet added still counts.
      keywords: isKeyword ? withWord(word) : [],
      action: form.action,
      responseText: reply ? form.responseText : null,
      tagId: form.tagId,
      isActive: rule?.isActive ?? true,
    });
    if ("errors" in result) return setErrors(result.errors);
    setErrors({});
    const saved = await run(
      () => (rule ? send<Rule[]>("PATCH", `${KEY}/${rule.id}`, result.data) : send<Rule[]>("POST", KEY, result.data)),
      rule ? "Rule saved" : "Rule added",
    );
    if (saved) onSaved(saved.value);
  };

  return (
    <DialogContent
      title={rule ? "Edit rule" : "New rule"}
      footer={
        <Button onClick={save} loading={pending}>
          {rule ? "Save rule" : "Add rule"}
        </Button>
      }
    >
      <div className="space-y-5">
        <Field label="When" error={errors.trigger}>
          {(control) => (
            <Select {...control} value={form.when} onChange={(event) => set({ when: event.target.value })}>
              {whens.map((when) => (
                <option key={when.value} value={when.value}>
                  {when.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {isKeyword && (
          <Field label="Any of these words" hint="Press Enter after each one. Capitals don't matter." error={errors.keywords}>
            {(control) => (
              <div className="flex flex-wrap gap-1.5 rounded-lg border border-line-strong bg-surface p-1.5 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary">
                {form.keywords.map((keyword) => (
                  <span key={keyword} className="inline-flex items-center gap-1 rounded-md bg-sunken py-1 pl-2.5 pr-1 font-medium">
                    {keyword}
                    <button
                      type="button"
                      onClick={() => set({ keywords: form.keywords.filter((k) => k !== keyword) })}
                      aria-label={`Remove ${keyword}`}
                      className="rounded p-0.5 text-faint hover:text-ink"
                    >
                      <X className="size-3.5" />
                    </button>
                  </span>
                ))}
                <input
                  {...control}
                  value={word}
                  maxLength={60}
                  onChange={(event) => setWord(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === ",") {
                      event.preventDefault();
                      addWord();
                    } else if (event.key === "Backspace" && !word && form.keywords.length) {
                      set({ keywords: form.keywords.slice(0, -1) });
                    }
                  }}
                  onBlur={addWord}
                  placeholder={form.keywords.length ? "" : "refund, damaged, wrong item"}
                  className="h-7 min-w-32 flex-1 bg-transparent px-1.5 text-sm outline-none placeholder:text-faint focus-visible:ring-0 focus-visible:ring-offset-0"
                />
              </div>
            )}
          </Field>
        )}
        <Field label="Then" error={errors.action}>
          {(control) => (
            <Select {...control} value={form.action} onChange={(event) => set({ action: event.target.value as Rule["action"] })}>
              {Object.entries(thens).map(([value, then]) => (
                <option key={value} value={value}>
                  {then.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {reply && (
          <Field label={reply.label} hint={reply.hint} error={errors.responseText}>
            {(control) => (
              <Textarea {...control} value={form.responseText} maxLength={1500} placeholder={reply.placeholder} onChange={(event) => set({ responseText: event.target.value })} />
            )}
          </Field>
        )}
        <Field label={form.action === "SET_TAG" ? "Tag to add" : "Also tag the chat"} error={errors.tagId}>
          {(control) => (
            <div className="flex gap-2">
              <Select {...control} className="flex-1" value={form.tagId ?? ""} onChange={(event) => set({ tagId: event.target.value || null })}>
                <option value="">No tag</option>
                {tags.map((tag) => (
                  <option key={tag.id} value={tag.id}>
                    {tag.name}
                  </option>
                ))}
              </Select>
              <div className="w-40 [&_input]:h-10 [&_button]:size-10">
                <NewTag onCreated={(tag) => set({ tagId: tag.id })} />
              </div>
            </div>
          )}
        </Field>
        <Field label="Name" hint="Your team sees this when the rule hands over a chat." error={errors.name}>
          {(control) => <Input {...control} value={form.name} maxLength={80} placeholder="Something went wrong" onChange={(event) => set({ name: event.target.value })} />}
        </Field>
      </div>
    </DialogContent>
  );
}
