import type { Config } from "tailwindcss";
import animate from "tailwindcss-animate";

const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const config: Config = {
  darkMode: "class",
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      fontSize: {
        "2xs": ["0.6875rem", "1rem"],
        xs: ["0.75rem", "1.125rem"],
        sm: ["0.875rem", "1.3125rem"],
      },
      colors: {
        canvas: token("canvas"),
        surface: token("surface"),
        sunken: token("sunken"),
        ink: token("ink"),
        soft: token("soft"),
        faint: token("faint"),
        line: { DEFAULT: token("line"), strong: token("line-strong") },
        primary: { DEFAULT: token("primary"), hover: token("primary-hover"), on: token("on-primary") },
        leaf: { DEFAULT: token("leaf"), ink: token("leaf-ink"), tint: token("leaf-tint") },
        rani: { DEFAULT: token("rani"), solid: token("rani-solid"), on: token("on-rani"), ink: token("rani-ink"), tint: token("rani-tint") },
        gold: { DEFAULT: token("gold"), ink: token("gold-ink"), tint: token("gold-tint") },
        danger: { DEFAULT: token("danger"), on: token("on-danger"), ink: token("danger-ink"), tint: token("danger-tint") },
        // Brand fields, the same in both themes.
        marigold: "#FFB81F",
        forest: { DEFAULT: "#0E2A1D", soft: "#A9C2B3" },
        paper: "#FFFDF6",
      },
      boxShadow: {
        card: "0 1px 2px rgb(var(--shadow) / 0.04)",
        pop: "0 1px 2px rgb(var(--shadow) / 0.06), 0 12px 32px -8px rgb(var(--shadow) / 0.2)",
      },
      keyframes: {
        rise: { from: { opacity: "0", transform: "translateY(6px)" }, to: { opacity: "1", transform: "none" } },
        // Paper feeding out of the printer, and the stamp landing on it.
        print: { from: { gridTemplateRows: "0fr", opacity: "0" }, to: { gridTemplateRows: "1fr", opacity: "1" } },
        stamp: { from: { opacity: "0", transform: "rotate(-12deg) scale(2.2)" }, to: { opacity: "0.9", transform: "rotate(-12deg) scale(1)" } },
        blink: { "0%, 60%, 100%": { opacity: "0.25" }, "30%": { opacity: "1" } },
      },
      animation: { rise: "rise 0.25s ease-out both", blink: "blink 1.2s infinite", print: "print 0.45s steps(6) both", stamp: "stamp 0.22s cubic-bezier(0.2, 0, 0.2, 1) both" },
    },
  },
  plugins: [animate],
};

export default config;
