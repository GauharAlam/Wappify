import type { Metadata } from "next";
import { AuthPage } from "@/components/auth/sign-in";

export const metadata: Metadata = { title: "Log in" };
export const dynamic = "force-dynamic";

export default function LoginPage() {
  return <AuthPage mode="login" />;
}
