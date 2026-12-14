import { SignIn, SignUp } from "@clerk/nextjs";
import { redirect } from "next/navigation";
import { prisma } from "@wappify/db";
import { AuthProvider } from "@/components/app/auth-provider";
import { getSession } from "@/lib/auth";
import { isDemo } from "@/lib/demo";
import { AuthFrame } from "./frame";
import { Personas } from "./personas";

const appearance = {
  variables: { colorPrimary: "#0B6B3F", colorForeground: "#14211B", borderRadius: "0.5rem", fontFamily: "var(--font-sans)" },
  elements: {
    rootBox: { width: "100%" },
    cardBox: { width: "100%", boxShadow: "none", border: "0" },
    card: { padding: "0", boxShadow: "none" },
    header: { display: "none" },
    footer: { background: "none" },
  },
};

export async function AuthPage({ mode }: { mode: "login" | "register" }) {
  if (isDemo) return <DemoLogin />;
  if (await getSession()) redirect("/dashboard");
  return (
    <AuthFrame title={mode === "login" ? "Welcome back" : "Open your store on WhatsApp"}>
      <AuthProvider>
        {mode === "login" ? <SignIn path="/login" signUpUrl="/register" appearance={appearance} /> : <SignUp path="/register" signInUrl="/login" appearance={appearance} />}
      </AuthProvider>
    </AuthFrame>
  );
}

async function DemoLogin() {
  const users = await prisma.user.findMany({
    where: { email: { endsWith: "@demo.wappify.local" } },
    include: { memberships: { where: { isActive: true }, include: { org: { select: { name: true } } }, take: 1 } },
  });
  const order = ["OWNER", "ADMIN", "AGENT"];
  const people = users
    .map((user) => {
      const [membership] = user.memberships;
      const name = user.name ?? user.email ?? "Someone";
      if (user.role === "ADMIN") return { id: user.id, name, role: "Runs Wappify itself", href: "/admin", rank: 4 };
      if (!membership) return { id: user.id, name, role: "New here. Sets up a store from scratch", href: "/onboarding", rank: 3 };
      const role = { OWNER: "Owns", ADMIN: "Helps run", AGENT: "Answers chats at" }[membership.role];
      return { id: user.id, name, role: `${role} ${membership.org.name}`, href: "/dashboard", rank: order.indexOf(membership.role) };
    })
    .sort((a, b) => a.rank - b.rank);
  return (
    <AuthFrame title="Who would you like to be?">
      <Personas people={people} />
    </AuthFrame>
  );
}
