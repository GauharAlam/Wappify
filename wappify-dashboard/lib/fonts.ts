import { Anek_Latin, Figtree, Spline_Sans_Mono } from "next/font/google";

// latin-ext carries the rupee sign. next/font needs these options written out literally.
const display = Anek_Latin({ subsets: ["latin", "latin-ext"], axes: ["wdth"], variable: "--font-display", display: "swap" });
const sans = Figtree({ subsets: ["latin", "latin-ext"], variable: "--font-sans", display: "swap" });
/** Receipts and payment references only. */
const mono = Spline_Sans_Mono({ subsets: ["latin", "latin-ext"], variable: "--font-mono", display: "swap", preload: false });

export const fontVariables = `${display.variable} ${sans.variable} ${mono.variable}`;
