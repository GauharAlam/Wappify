import { Content } from "@google/genai";
import { redis } from "../lib/redis";

const MAX_MESSAGES_PER_CONVERSATION = 12;
const CONVERSATION_TTL_SECONDS = 60 * 60; // 1 hour
const CONVERSATION_TTL_MS = CONVERSATION_TTL_SECONDS * 1000;
const CLEANUP_INTERVAL_MS = 10 * 60 * 1000;

interface ConversationEntry {
  history: Content[];
  lastActivityAt: number;
}

const fallbackStore = new Map<string, ConversationEntry>();

const buildKey = (orgId: string, waId: string): string => `conv:${orgId}:${waId}`;

setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of fallbackStore.entries()) {
    if (now - entry.lastActivityAt > CONVERSATION_TTL_MS) {
      fallbackStore.delete(key);
    }
  }
}, CLEANUP_INTERVAL_MS);

export const getConversationHistory = async (
  orgId: string,
  waId: string,
): Promise<Content[]> => {
  const key = buildKey(orgId, waId);

  try {
    const raw = await redis.get(key);
    if (raw) {
      const parsed = JSON.parse(raw) as Content[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.warn("[CONVERSATION STORE] Redis read failed, using memory fallback:", err);
  }

  const entry = fallbackStore.get(key);
  return entry ? [...entry.history] : [];
};

export const addToConversation = async (
  orgId: string,
  waId: string,
  role: "user" | "model",
  text: string,
): Promise<void> => {
  const key = buildKey(orgId, waId);
  const current = await getConversationHistory(orgId, waId);
  const next: Content[] = [...current, { role, parts: [{ text }] }].slice(
    -MAX_MESSAGES_PER_CONVERSATION,
  );

  fallbackStore.set(key, { history: next, lastActivityAt: Date.now() });

  try {
    await redis.setex(key, CONVERSATION_TTL_SECONDS, JSON.stringify(next));
  } catch (err) {
    console.warn("[CONVERSATION STORE] Redis write failed, kept in memory fallback:", err);
  }
};

export const clearConversation = async (orgId: string, waId: string): Promise<void> => {
  const key = buildKey(orgId, waId);
  fallbackStore.delete(key);

  try {
    await redis.del(key);
  } catch (err) {
    console.warn("[CONVERSATION STORE] Redis delete failed:", err);
  }
};

export const getActiveConversationCount = (): number => fallbackStore.size;
