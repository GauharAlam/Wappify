export interface RuleInput {
  trigger: "KEYWORD" | "FIRST_MESSAGE" | "OUTSIDE_HOURS" | "MEDIA_RECEIVED" | "ALL_MESSAGES";
  keywords: string[];
  matchMode: "EXACT" | "CONTAINS" | "STARTS_WITH";
}

export interface MessageFacts {
  text: string;
  isFirstMessage: boolean;
  isOutsideHours: boolean;
  isMedia: boolean;
}

const normalise = (text: string) => text.toLowerCase().replace(/\s+/g, " ").trim();

export function ruleMatches(rule: RuleInput, facts: MessageFacts): boolean {
  switch (rule.trigger) {
    case "ALL_MESSAGES":
      return true;
    case "FIRST_MESSAGE":
      return facts.isFirstMessage;
    case "OUTSIDE_HOURS":
      return facts.isOutsideHours;
    case "MEDIA_RECEIVED":
      return facts.isMedia;
    case "KEYWORD": {
      const text = normalise(facts.text);
      if (!text) return false;
      return rule.keywords.some((raw) => {
        const keyword = normalise(raw);
        if (!keyword) return false;
        if (rule.matchMode === "EXACT") return text === keyword;
        if (rule.matchMode === "STARTS_WITH") return text.startsWith(keyword);
        return text.includes(keyword);
      });
    }
  }
}

/**
 * Rules run top to bottom and the first one that answers wins. A rule that only adds a tag does so
 * and lets the message carry on, so tagging never leaves a customer without a reply.
 */
export function planRules<T extends RuleInput & { action: string; responseText: string | null }>(
  rules: T[],
  facts: MessageFacts,
): { tagging: T[]; answering: T | null } {
  const tagging: T[] = [];
  for (const rule of rules) {
    if (!ruleMatches(rule, facts)) continue;
    if (rule.action !== "SET_TAG" || rule.responseText?.trim()) return { tagging, answering: rule };
    tagging.push(rule);
  }
  return { tagging, answering: null };
}

export function optOutIntent(text: string): "stop" | "start" | null {
  const word = normalise(text).replace(/[.!]+$/, "");
  if (["stop", "unsubscribe", "opt out", "stop promotions"].includes(word)) return "stop";
  if (["start", "subscribe", "opt in"].includes(word)) return "start";
  return null;
}
