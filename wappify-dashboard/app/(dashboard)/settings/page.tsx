import type { Metadata } from "next";
import SettingsForm from "@/components/settings/SettingsForm";
import { Settings } from "lucide-react";
import { getRequiredOrg } from "@/lib/auth-utils";
import { maskSecret } from "@/lib/crypto";

export const metadata: Metadata = {
  title: "Settings",
};

export type MerchantSettings = {
  id: string;
  name: string;
  whatsappNumber: string;
  storeCode: string;
  whatsappConnected: boolean;
  razorpayKeyId: string | null;
  razorpayKeySecret: string | null;
  upiId: string | null;
  aiContext: string | null;
  businessHoursSchedule: unknown | null;
};

export default async function SettingsPage() {
  const org = await getRequiredOrg();

  const safeMerchant: MerchantSettings = {
    id: org.id,
    name: org.name,
    whatsappNumber: org.whatsappNumber,
    storeCode: org.storeCode,
    whatsappConnected: org.whatsappConnected,
    razorpayKeyId: org.razorpayKeyId,
    razorpayKeySecret: maskSecret(org.razorpayKeySecret),
    upiId: org.upiId,
    aiContext: org.aiContext,
    businessHoursSchedule: org.businessHoursSchedule,
  };

  const platformWhatsAppNumber = process.env.TWILIO_WHATSAPP_NUMBER || "";

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
          <Settings className="h-5 w-5 text-primary" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
          <p className="text-sm text-muted-foreground">
            Configure your WhatsApp, Razorpay, and AI assistant settings.
          </p>
        </div>
      </div>

      <SettingsForm
        merchant={safeMerchant}
        platformWhatsAppNumber={platformWhatsAppNumber}
      />
    </div>
  );
}
