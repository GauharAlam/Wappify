import { SignIn, SignUp } from "@clerk/nextjs";
import { redirect } from "next/navigation";
import { prisma } from "@wappify/db";
import { AuthProvider } from "@/components/app/auth-provider";
import { getSession, isUnverified } from "@/lib/auth";
import { hasClerkKeys } from "@/lib/clerk";
import { isDemo } from "@/lib/demo";
import { AuthFrame } from "./frame";
import { Personas } from "./personas";
import { VerifyEmail } from "./verify-email";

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
  if (!hasClerkKeys) return <NoKeys />;
  if (await getSession()) redirect("/dashboard");
  if (await isUnverified()) {
    return (
      <AuthFrame title="Verify your email first">
        <AuthProvider>
          <VerifyEmail />
        </AuthProvider>
      </AuthFrame>
    );
  }
  return (
    <AuthFrame title={mode === "login" ? "Welcome back" : "Open your store on WhatsApp"}>
      <AuthProvider>
        {mode === "login" ? <SignIn path="/login" signUpUrl="/register" appearance={appearance} /> : <SignUp path="/register" signInUrl="/login" appearance={appearance} />}
      </AuthProvider>
    </AuthFrame>
  );
}

/** Names the missing settings for whoever is setting this up, and only while developing. */
function NoKeys() {
  return (
    <AuthFrame title="Sign-in isn't set up yet">
      {process.env.NODE_ENV === "production" ? (
        <p className="text-base text-soft">We can&rsquo;t sign anyone in right now. Please try again later.</p>
      ) : (
        <div className="space-y-4 text-base text-soft">
          <p>
            Copy your two keys from <b className="font-semibold text-ink">API keys</b> in the Clerk dashboard into{" "}
            <code className="font-mono text-sm text-ink">wappify-dashboard/.env</code>, then restart.
          </p>
          <pre className="overflow-x-auto rounded-xl bg-canvas p-4 font-mono text-xs leading-relaxed text-ink">
            {"NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_…\nCLERK_SECRET_KEY=sk_…"}
          </pre>
          <p>
            To look around without Clerk, run <code className="font-mono text-sm text-ink">npm run demo</code>.
          </p>
        </div>
      )}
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
