"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  Loader2,
  MessageSquare,
  PanelRight,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  CustomerInspector,
  ConversationTagLink,
  CustomerStats,
  InboxContact,
  InboxOrder,
  InboxProduct,
  InboxTag,
} from "@/components/inbox/CustomerInspector";
import { cn } from "@/lib/utils";

interface AssignedTo {
  id: string;
  email: string;
  role: string;
  user: { name: string | null; image: string | null } | null;
}

interface ConversationSummary {
  id: string;
  status: string;
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
  unreadCount: number;
  isEscalated: boolean;
  contact: InboxContact;
  assignedTo: AssignedTo | null;
  tags: ConversationTagLink[];
}

interface ChatMessage {
  id: string;
  direction: "INBOUND" | "OUTBOUND";
  content: string;
  type: string;
  createdAt: string;
  senderMember: AssignedTo | null;
}

interface TeamMember {
  id: string;
  email: string;
  role: string;
  user: { name: string | null; image: string | null } | null;
}

const STATUS_STYLES: Record<string, { label: string; badgeClass: string }> = {
  OPEN: {
    label: "Open",
    badgeClass:
      "bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:text-emerald-400",
  },
  ASSIGNED: {
    label: "Assigned",
    badgeClass:
      "bg-indigo-500/10 text-indigo-700 border-indigo-500/20 dark:text-indigo-400",
  },
  RESOLVED: {
    label: "Resolved",
    badgeClass:
      "bg-slate-500/10 text-slate-600 border-slate-500/20 dark:text-slate-300",
  },
  CLOSED: {
    label: "Closed",
    badgeClass:
      "bg-zinc-500/10 text-zinc-600 border-zinc-500/20 dark:text-zinc-400",
  },
};

const FILTER_TABS = [
  { key: "all", label: "All" },
  { key: "OPEN", label: "Open" },
  { key: "ASSIGNED", label: "Assigned" },
  { key: "ESCALATED", label: "Escalated" },
  { key: "RESOLVED", label: "Resolved" },
];

function InboxWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlConvoId = searchParams.get("c");

  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [selectedConvoId, setSelectedConvoId] = useState<string | null>(urlConvoId);
  const [selectedConvo, setSelectedConvo] = useState<ConversationSummary | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [customerStats, setCustomerStats] = useState<CustomerStats>({
    ltv: 0,
    paidOrderCount: 0,
  });
  const [customerOrders, setCustomerOrders] = useState<InboxOrder[]>([]);
  const [orgTags, setOrgTags] = useState<InboxTag[]>([]);
  const [availableProducts, setAvailableProducts] = useState<InboxProduct[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);

  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState("all");
  const [newMessage, setNewMessage] = useState("");
  const [isAiDraft, setIsAiDraft] = useState(false);

  const [loadingList, setLoadingList] = useState(true);
  const [loadingThread, setLoadingThread] = useState(false);
  const [sending, setSending] = useState(false);
  const [draftLoading, setDraftLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [showMobileInspector, setShowMobileInspector] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (urlConvoId && urlConvoId !== selectedConvoId) {
      setSelectedConvoId(urlConvoId);
    }
  }, [urlConvoId, selectedConvoId]);

  const selectConversation = useCallback(
    (id: string | null) => {
      setSelectedConvoId(id);
      setShowMobileInspector(false);
      if (id) {
        router.replace(`/inbox?c=${encodeURIComponent(id)}`, { scroll: false });
      } else {
        router.replace("/inbox", { scroll: false });
      }
    },
    [router],
  );

  const fetchConversations = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (activeFilter === "ESCALATED") {
        params.set("escalated", "true");
      } else if (activeFilter !== "all") {
        params.set("status", activeFilter);
      }
      if (search.trim()) params.set("search", search.trim());

      const res = await fetch(`/api/inbox?${params.toString()}`);
      const json = (await res.json()) as {
        success?: boolean;
        data?: ConversationSummary[];
      };
      if (json.success && json.data) {
        setConversations(json.data);
      }
    } catch (err) {
      console.error("Failed to fetch conversations:", err);
    } finally {
      setLoadingList(false);
    }
  }, [activeFilter, search]);

  const fetchThread = useCallback(async (convoId: string, showSpinner = true) => {
    if (showSpinner) setLoadingThread(true);
    try {
      const res = await fetch(`/api/inbox/${convoId}`);
      const json = (await res.json()) as {
        success?: boolean;
        data?: {
          conversation: ConversationSummary;
          messages: ChatMessage[];
          customerStats: CustomerStats;
          orders: InboxOrder[];
          orgTags: InboxTag[];
          availableProducts: InboxProduct[];
          teamMembers: TeamMember[];
        };
      };
      if (json.success && json.data) {
        setSelectedConvo(json.data.conversation);
        setMessages(json.data.messages);
        setCustomerStats(json.data.customerStats);
        setCustomerOrders(json.data.orders);
        setOrgTags(json.data.orgTags);
        setAvailableProducts(json.data.availableProducts);
        setTeamMembers(json.data.teamMembers);
        setConversations((prev) =>
          prev.map((c) => (c.id === convoId ? { ...c, unreadCount: 0 } : c)),
        );
      }
    } catch (err) {
      console.error("Failed to fetch conversation detail:", err);
    } finally {
      if (showSpinner) setLoadingThread(false);
    }
  }, []);

  useEffect(() => {
    void fetchConversations();
  }, [fetchConversations]);

  useEffect(() => {
    if (selectedConvoId) {
      setActionError(null);
      void fetchThread(selectedConvoId, true);
    } else {
      setSelectedConvo(null);
      setMessages([]);
    }
  }, [selectedConvoId, fetchThread]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, selectedConvoId]);

  useEffect(() => {
    const interval = setInterval(() => {
      void fetchConversations();
      if (selectedConvoId) void fetchThread(selectedConvoId, false);
    }, 6000);
    return () => clearInterval(interval);
  }, [fetchConversations, fetchThread, selectedConvoId]);

  const handleSend = async () => {
    const content = newMessage.trim();
    if (!content || !selectedConvoId || sending) return;

    setSending(true);
    setActionError(null);
    try {
      const res = await fetch("/api/inbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId: selectedConvoId, content }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        message?: string;
        data?: ChatMessage;
      };
      if (json.success && json.data) {
        setMessages((prev) => [...prev, json.data!]);
        setNewMessage("");
        setIsAiDraft(false);
        setConversations((prev) =>
          prev.map((c) =>
            c.id === selectedConvoId
              ? {
                  ...c,
                  lastMessagePreview: content.slice(0, 100),
                  lastMessageAt: new Date().toISOString(),
                }
              : c,
          ),
        );
      } else {
        setActionError(json.message || "Failed to send WhatsApp message.");
      }
    } catch {
      setActionError("Network error while sending WhatsApp message.");
    } finally {
      setSending(false);
    }
  };

  const handleGenerateDraft = async () => {
    if (!selectedConvoId || draftLoading) return;
    setDraftLoading(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/inbox/${selectedConvoId}/draft`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const json = (await res.json()) as {
        success?: boolean;
        message?: string;
        data?: { draft: string };
      };
      if (json.success && json.data?.draft) {
        setNewMessage(json.data.draft);
        setIsAiDraft(true);
      } else {
        setActionError(json.message || "Failed to generate AI draft.");
      }
    } catch {
      setActionError("Network error while generating AI draft.");
    } finally {
      setDraftLoading(false);
    }
  };

  const patchConversation = async (payload: {
    status?: string;
    assignedToId?: string | null;
    isEscalated?: boolean;
  }) => {
    if (!selectedConvoId) return;
    setActionError(null);
    try {
      const res = await fetch(`/api/inbox/${selectedConvoId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        success?: boolean;
        message?: string;
        data?: ConversationSummary;
      };
      if (json.success && json.data) {
        setSelectedConvo(json.data);
        void fetchConversations();
      } else {
        setActionError(json.message || "Failed to update conversation.");
      }
    } catch {
      setActionError("Network error while updating conversation.");
    }
  };

  return (
    <div className="relative flex h-[calc(100vh-5.5rem)] rounded-2xl border bg-card shadow-sm overflow-hidden">
      {/* Column 1: Queue */}
      <aside
        className={cn(
          "w-full md:w-[310px] xl:w-[330px] shrink-0 flex flex-col border-r bg-card",
          selectedConvoId && "hidden md:flex",
        )}
      >
        <div className="p-3.5 border-b space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-sm font-semibold text-foreground">
                Live Inbox
              </h2>
              <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[11px] font-medium text-muted-foreground">
                {conversations.length}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void fetchConversations()}
              className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
              title="Refresh queue"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="Search contact or number..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 h-8.5 rounded-lg text-xs"
            />
          </div>

          <div className="flex flex-wrap gap-1">
            {FILTER_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveFilter(tab.key)}
                className={cn(
                  "px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all",
                  activeFilter === tab.key
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {loadingList ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : conversations.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
              <MessageSquare className="h-9 w-9 text-muted-foreground/30 mb-2.5" />
              <p className="text-sm font-medium text-foreground">No conversations found</p>
              <p className="text-xs text-muted-foreground mt-1">
                Try clearing filters or wait for incoming WhatsApp messages.
              </p>
            </div>
          ) : (
            conversations.map((convo) => {
              const statusMeta = STATUS_STYLES[convo.status];
              const isSelected = selectedConvoId === convo.id;
              return (
                <button
                  key={convo.id}
                  type="button"
                  onClick={() => selectConversation(convo.id)}
                  className={cn(
                    "w-full flex items-start gap-3 px-3.5 py-3 text-left border-b transition-colors hover:bg-muted/50",
                    isSelected &&
                      "bg-accent/70 border-l-2 border-l-primary hover:bg-accent/80",
                  )}
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary font-display font-semibold text-xs uppercase">
                    {convo.contact.name?.[0] || convo.contact.waId.slice(-2)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-foreground truncate">
                        {convo.contact.name || `+${convo.contact.waId}`}
                      </span>
                      {convo.lastMessageAt && (
                        <span className="text-[10px] text-muted-foreground shrink-0">
                          {formatDistanceToNow(new Date(convo.lastMessageAt), {
                            addSuffix: false,
                          })}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground truncate mt-0.5">
                      {convo.lastMessagePreview || "No messages yet"}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                      {statusMeta && (
                        <span
                          className={cn(
                            "text-[10px] font-medium px-1.5 py-0.5 rounded-full border",
                            statusMeta.badgeClass,
                          )}
                        >
                          {statusMeta.label}
                        </span>
                      )}
                      {convo.isEscalated && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400">
                          <AlertTriangle className="h-2.5 w-2.5" />
                          Escalated
                        </span>
                      )}
                      {convo.tags.slice(0, 2).map((link) => (
                        <span
                          key={link.tagId}
                          className="text-[10px] px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground"
                        >
                          {link.tag.name}
                        </span>
                      ))}
                      {convo.unreadCount > 0 && (
                        <span className="ml-auto flex h-4 min-w-[16px] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                          {convo.unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Column 2: Chat Stream & AI Composer */}
      <main
        className={cn(
          "flex-1 min-w-0 flex flex-col bg-background/40",
          !selectedConvoId && "hidden md:flex",
        )}
      >
        {!selectedConvoId ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary mb-4">
              <MessageSquare className="h-7 w-7" />
            </div>
            <h3 className="font-display text-lg font-semibold text-foreground">
              Select a conversation
            </h3>
            <p className="text-sm text-muted-foreground mt-1 max-w-sm">
              Review AI-assisted shopping conversations, draft replies with Gemini, or send instant checkout links right inside the chat.
            </p>
          </div>
        ) : (
          <>
            {/* Thread Header */}
            <header className="flex flex-wrap items-center justify-between gap-2 border-b bg-card px-4 py-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => selectConversation(null)}
                  className="md:hidden rounded-lg p-1.5 hover:bg-muted"
                  aria-label="Back to queue"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                {selectedConvo && (
                  <>
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary font-display font-semibold text-xs uppercase">
                      {selectedConvo.contact.name?.[0] ||
                        selectedConvo.contact.waId.slice(-2)}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display text-sm font-semibold truncate text-foreground">
                        {selectedConvo.contact.name || "WhatsApp Customer"}
                      </h3>
                      <p className="text-[11px] font-mono text-muted-foreground">
                        +{selectedConvo.contact.waId}
                      </p>
                    </div>
                  </>
                )}
              </div>

              {selectedConvo && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    value={selectedConvo.status}
                    onChange={(e) => void patchConversation({ status: e.target.value })}
                    className="h-8 text-xs font-medium rounded-lg border bg-background px-2.5 focus:outline-none focus:ring-2 focus:ring-ring"
                  >
                    <option value="OPEN">Open</option>
                    <option value="ASSIGNED">Assigned</option>
                    <option value="RESOLVED">Resolved</option>
                    <option value="CLOSED">Closed</option>
                  </select>

                  <select
                    value={selectedConvo.assignedTo?.id || ""}
                    onChange={(e) =>
                      void patchConversation({ assignedToId: e.target.value || null })
                    }
                    className="h-8 text-xs font-medium rounded-lg border bg-background px-2.5 focus:outline-none focus:ring-2 focus:ring-ring max-w-[140px]"
                  >
                    <option value="">Unassigned</option>
                    {teamMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.user?.name || m.email}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() =>
                      void patchConversation({ isEscalated: !selectedConvo.isEscalated })
                    }
                    className={cn(
                      "inline-flex items-center gap-1 h-8 rounded-lg border px-2.5 text-xs font-medium transition-colors",
                      selectedConvo.isEscalated
                        ? "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400"
                        : "bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    <AlertTriangle className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">
                      {selectedConvo.isEscalated ? "Escalated" : "Escalate"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowMobileInspector((prev) => !prev)}
                    className="xl:hidden inline-flex items-center gap-1 h-8 rounded-lg border bg-background px-2.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                    title="Toggle Customer Context"
                  >
                    <PanelRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </header>

            {/* Message Feed */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
              {loadingThread ? (
                <div className="flex items-center justify-center py-20">
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                </div>
              ) : messages.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 text-center">
                  <p className="text-sm text-muted-foreground">
                    No messages in this thread yet.
                  </p>
                </div>
              ) : (
                messages.map((msg) => {
                  const isInbound = msg.direction === "INBOUND";
                  const isAiOutbound = !isInbound && !msg.senderMember;
                  return (
                    <div
                      key={msg.id}
                      className={cn("flex", isInbound ? "justify-start" : "justify-end")}
                    >
                      <div
                        className={cn(
                          "max-w-[82%] sm:max-w-[74%] rounded-2xl px-4 py-2.5 text-sm shadow-xs",
                          isInbound
                            ? "bg-card border text-foreground rounded-bl-sm"
                            : isAiOutbound
                              ? "bg-ai/10 border border-ai/25 text-foreground rounded-br-sm"
                              : "bg-primary text-primary-foreground rounded-br-sm",
                        )}
                      >
                        {!isInbound && (
                          <div className="mb-1 flex items-center gap-1.5 text-[10px] font-medium opacity-80">
                            {isAiOutbound ? (
                              <>
                                <Bot className="h-3 w-3 text-ai" />
                                <span className="text-ai">AI Concierge</span>
                              </>
                            ) : (
                              <>
                                <UserCheck className="h-3 w-3" />
                                <span>
                                  {msg.senderMember?.user?.name || msg.senderMember?.email}
                                </span>
                              </>
                            )}
                          </div>
                        )}
                        <p className="whitespace-pre-wrap break-words leading-relaxed">
                          {msg.content}
                        </p>
                        <p
                          className={cn(
                            "text-[10px] mt-1 text-right",
                            isInbound || isAiOutbound
                              ? "text-muted-foreground"
                              : "text-primary-foreground/70",
                          )}
                        >
                          {new Date(msg.createdAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Composer */}
            <footer className="border-t bg-card p-3.5 space-y-2.5">
              {actionError && (
                <div className="flex items-center justify-between rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-1.5 text-xs text-destructive">
                  <span>{actionError}</span>
                  <button
                    type="button"
                    onClick={() => setActionError(null)}
                    className="ml-2 underline"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleGenerateDraft()}
                    disabled={draftLoading || !selectedConvo}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-ai/25 bg-ai/10 px-2.5 py-1 text-xs font-medium text-ai hover:bg-ai/20 disabled:opacity-50 transition-colors"
                  >
                    {draftLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    {draftLoading ? "Drafting..." : "AI Draft Reply"}
                  </button>
                  {isAiDraft && (
                    <span className="text-[11px] font-medium text-ai">
                      AI draft inserted — review before sending
                    </span>
                  )}
                </div>
                <span className="hidden sm:inline text-[11px] text-muted-foreground">
                  Enter to send · Shift+Enter for new line
                </span>
              </div>

              <div className="flex items-end gap-2">
                <textarea
                  rows={2}
                  value={newMessage}
                  onChange={(e) => {
                    setNewMessage(e.target.value);
                    if (isAiDraft && !e.target.value) setIsAiDraft(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void handleSend();
                    }
                  }}
                  placeholder="Write a WhatsApp reply..."
                  disabled={sending}
                  className={cn(
                    "flex-1 resize-none rounded-xl border bg-background px-3.5 py-2.5 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring",
                    isAiDraft && "border-ai/40 ring-1 ring-ai/20",
                  )}
                />
                <Button
                  type="button"
                  onClick={() => void handleSend()}
                  disabled={!newMessage.trim() || sending}
                  className="h-11 px-4 rounded-xl shrink-0"
                >
                  {sending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      <Send className="h-4 w-4 sm:mr-1.5" />
                      <span className="hidden sm:inline">Send</span>
                    </>
                  )}
                </Button>
              </div>
            </footer>
          </>
        )}
      </main>

      {/* Column 3: Contextual Customer Inspector (Desktop fixed, <xl slide-over drawer) */}
      {selectedConvo && (
        <aside
          className={cn(
            "w-[320px] xl:w-[340px] shrink-0 border-l bg-card",
            showMobileInspector
              ? "fixed inset-y-0 right-0 z-40 flex shadow-2xl xl:static xl:shadow-none"
              : "hidden xl:flex",
          )}
        >
          <div className="w-full h-full">
            <CustomerInspector
              conversationId={selectedConvo.id}
              contact={selectedConvo.contact}
              customerStats={customerStats}
              tags={selectedConvo.tags}
              orgTags={orgTags}
              orders={customerOrders}
              availableProducts={availableProducts}
              onTagsUpdated={(nextTags, nextOrgTags) => {
                setSelectedConvo((prev) => (prev ? { ...prev, tags: nextTags } : prev));
                setOrgTags(nextOrgTags);
                setConversations((prev) =>
                  prev.map((c) =>
                    c.id === selectedConvo.id ? { ...c, tags: nextTags } : c,
                  ),
                );
              }}
              onCheckoutSent={async () => {
                await fetchThread(selectedConvo.id, false);
                await fetchConversations();
              }}
              onCloseMobile={() => setShowMobileInspector(false)}
            />
          </div>
        </aside>
      )}
    </div>
  );
}

export default function InboxPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-[calc(100vh-5.5rem)] items-center justify-center rounded-2xl border bg-card">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <InboxWorkspace />
    </Suspense>
  );
}
