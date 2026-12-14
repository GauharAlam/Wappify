import type { Metadata } from "next";
import { AuthPage } from "@/components/auth/sign-in";

export const metadata: Metadata = { title: "Start free" };
export const dynamic = "force-dynamic";

export default function RegisterPage() {
  return <AuthPage mode="register" />;
}
