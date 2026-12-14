import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Without this, tailwind-merge reads `text-2xs` as a colour and drops it next to `text-soft`.
const twMerge = extendTailwindMerge({ extend: { classGroups: { "font-size": [{ text: ["2xs"] }] } } });

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

/** Next gives repeated search parameters as arrays; we only ever want one. */
export const one = (value: string | string[] | undefined): string | undefined => (Array.isArray(value) ? value[0] : value);

export const plural = (count: number, word: string, many = `${word}s`): string => `${count.toLocaleString("en-IN")} ${count === 1 ? word : many}`;
