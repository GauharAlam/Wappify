import { Fragment } from "react";

const LINK = /(https?:\/\/[^\s<>]+[^\s<>.,!?)])/;
// A marker only counts at the edge of a word, the way WhatsApp reads it: 5*4*3 stays as typed.
const STYLES = [
  { pattern: /(?<![\w*])\*(\S(?:[^*\n]*\S)?)\*(?![\w*])/, tag: "strong" },
  { pattern: /(?<![\w_])_(\S(?:[^_\n]*\S)?)_(?![\w_])/, tag: "em" },
  { pattern: /(?<![\w~])~(\S(?:[^~\n]*\S)?)~(?![\w~])/, tag: "s" },
] as const;

function styled(text: string, from = 0): React.ReactNode {
  for (let i = from; i < STYLES.length; i++) {
    const { pattern, tag: Tag } = STYLES[i];
    const match = pattern.exec(text);
    if (!match) continue;
    return (
      <>
        {styled(text.slice(0, match.index), i + 1)}
        <Tag className={Tag === "strong" ? "font-bold" : undefined}>{styled(match[1], i + 1)}</Tag>
        {styled(text.slice(match.index + match[0].length), i)}
      </>
    );
  }
  return text;
}

/** A message the way WhatsApp shows it: *bold*, _italic_, ~struck~, and links. */
export function WhatsAppText({ children, links = true }: { children: string; links?: boolean }) {
  return (
    <span className="whitespace-pre-wrap [overflow-wrap:anywhere]">
      {children.split(LINK).map((part, index) => (
        <Fragment key={index}>
          {index % 2 === 0 ? (
            styled(part)
          ) : links ? (
            <a href={part} target="_blank" rel="noreferrer" className="font-medium underline underline-offset-2">
              {part.replace(/^https?:\/\//, "")}
            </a>
          ) : (
            <span className="underline underline-offset-2">{part.replace(/^https?:\/\//, "")}</span>
          )}
        </Fragment>
      ))}
    </span>
  );
}
