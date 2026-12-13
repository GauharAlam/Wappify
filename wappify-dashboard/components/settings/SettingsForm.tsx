"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Loader2,
  Save,
  MessageSquare,
  CreditCard,
  Bot,
  Eye,
  EyeOff,
  CheckCircle2,
  Copy,
  ExternalLink,
  Smartphone,
  ShieldCheck,
  KeyRound,
  RotateCcw,
  Edit3,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import type { MerchantSettings } from "@/app/(dashboard)/settings/page";
import { Clock } from "lucide-react";

interface BusinessHoursDay {
  start: string;
  end: string;
  closed: boolean;
}

interface BusinessHoursScheduleConfig {
  enabled: boolean;
  schedule: Record<string, BusinessHoursDay>;
  outOfOfficeMessage: string;
}

// ─────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────

interface SettingsFormProps {
  merchant: MerchantSettings | null;
  platformWhatsAppNumber?: string;
}

interface FormState {
  // Merchant
  name: string;
  whatsappNumber: string;
  // Razorpay
  razorpayKeyId: string;
  razorpayKeySecret: string;
  // UPI Direct
  upiId: string;
  // AI
  aiContext: string;
  // Business Hours
  businessHoursSchedule: BusinessHoursScheduleConfig;
}

type SectionStatus = "idle" | "saving" | "saved" | "error";

interface SectionState {
  status: SectionStatus;
  message: string | null;
}

// ─────────────────────────────────────────────
// Field component
// ─────────────────────────────────────────────

interface FieldProps {
  id: string;
  label: string;
  hint?: React.ReactNode;
  required?: boolean;
  children: React.ReactNode;
}

function Field({ id, label, hint, required, children }: FieldProps) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id} className="text-sm font-medium">
        {label}
        {required && (
          <span className="ml-0.5 text-destructive" aria-hidden>
            *
          </span>
        )}
      </Label>
      {children}
      {hint && (
        <p className="text-xs text-muted-foreground leading-relaxed">{hint}</p>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────
// Secret Input — toggles visibility
// ─────────────────────────────────────────────

interface SecretInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  id: string;
}

function SecretInput({ id, className, ...props }: SecretInputProps) {
  const [visible, setVisible] = React.useState(false);

  return (
    <div className="relative">
      <Input
        id={id}
        type={visible ? "text" : "password"}
        className={cn("pr-10 font-mono text-sm", className)}
        autoComplete="off"
        spellCheck={false}
        {...props}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
        aria-label={visible ? "Hide value" : "Show value"}
        tabIndex={-1}
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

// ─────────────────────────────────────────────
// Section feedback banner
// ─────────────────────────────────────────────

function SectionFeedback({
  status,
  message,
}: {
  status: SectionStatus;
  message: string | null;
}) {
  if (status === "idle" || !message) return null;

  if (status === "saved") {
    return (
      <div
        role="status"
        className="flex items-center gap-2 rounded-md border border-green-200 bg-green-50 px-3 py-2 text-xs font-medium text-green-700"
      >
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        {message}
      </div>
    );
  }

  if (status === "error") {
    return (
      <div
        role="alert"
        className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs font-medium text-destructive"
      >
        ⚠️ {message}
      </div>
    );
  }

  return null;
}

// ─────────────────────────────────────────────
// Section header with icon
// ─────────────────────────────────────────────

interface SectionHeaderProps {
  icon: React.ElementType;
  iconClass: string;
  bgClass: string;
  title: string;
  description: string;
}

function SectionHeader({
  icon: Icon,
  iconClass,
  bgClass,
  title,
  description,
}: SectionHeaderProps) {
  return (
    <CardHeader className="pb-4">
      <div className="flex items-start gap-3">
        <div
          className={cn(
            "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
            bgClass,
          )}
        >
          <Icon className={cn("h-4.5 w-4.5", iconClass)} />
        </div>
        <div>
          <CardTitle className="text-base font-semibold">{title}</CardTitle>
          <CardDescription className="mt-0.5 text-xs leading-relaxed">
            {description}
          </CardDescription>
        </div>
      </div>
    </CardHeader>
  );
}

// ─────────────────────────────────────────────
// Save Section Button
// ─────────────────────────────────────────────

function SaveButton({ status }: { status: SectionStatus }) {
  const isSaving = status === "saving";

  return (
    <Button
      type="submit"
      size="sm"
      disabled={isSaving}
      className="min-w-[100px]"
    >
      {isSaving ? (
        <>
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Saving…
        </>
      ) : (
        <>
          <Save className="h-3.5 w-3.5" />
          Save Changes
        </>
      )}
    </Button>
  );
}

// ─────────────────────────────────────────────
// Copy button helper
// ─────────────────────────────────────────────

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for older browsers
      const el = document.createElement("textarea");
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={handleCopy}
      className="h-8 gap-1.5 text-xs"
    >
      {copied ? (
        <>
          <CheckCircle2 className="h-3.5 w-3.5 text-green-600" />
          Copied!
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5" />
          Copy
        </>
      )}
    </Button>
  );
}

// ─────────────────────────────────────────────
// Main Component
// ─────────────────────────────────────────────

export default function SettingsForm({ merchant, platformWhatsAppNumber }: SettingsFormProps) {
  const router = useRouter();

  // ── Form state ─────────────────────────────
  const [form, setForm] = React.useState<FormState>({
    name: merchant?.name ?? "",
    whatsappNumber: merchant?.whatsappNumber ?? "",
    razorpayKeyId: merchant?.razorpayKeyId ?? "",
    razorpayKeySecret: merchant?.razorpayKeySecret ?? "",
    upiId: merchant?.upiId ?? "",
    aiContext: merchant?.aiContext ?? "",
    businessHoursSchedule: (merchant?.businessHoursSchedule as BusinessHoursScheduleConfig | null) ?? {
      enabled: false,
      schedule: {
        mon: { start: "09:00", end: "18:00", closed: false },
        tue: { start: "09:00", end: "18:00", closed: false },
        wed: { start: "09:00", end: "18:00", closed: false },
        thu: { start: "09:00", end: "18:00", closed: false },
        fri: { start: "09:00", end: "18:00", closed: false },
        sat: { start: "09:00", end: "18:00", closed: true },
        sun: { start: "09:00", end: "18:00", closed: true }
      },
      outOfOfficeMessage: "We are currently out of office. We will get back to you during business hours."
    },
  });

  // ── WhatsApp Verification state ─────────────
  const [isVerified, setIsVerified] = React.useState<boolean>(
    Boolean(merchant?.whatsappConnected)
  );
  const [isEditingNumber, setIsEditingNumber] = React.useState<boolean>(
    !merchant?.whatsappConnected
  );
  const [otpState, setOtpState] = React.useState<{
    step: "idle" | "sending" | "otp_sent" | "verifying";
    otp: string;
    error: string | null;
    success: string | null;
    countdown: number;
  }>({
    step: "idle",
    otp: "",
    error: null,
    success: null,
    countdown: 0,
  });

  // Countdown timer for OTP resend
  React.useEffect(() => {
    if (otpState.countdown <= 0) return;
    const timer = setTimeout(() => {
      setOtpState((prev) => ({ ...prev, countdown: prev.countdown - 1 }));
    }, 1000);
    return () => clearTimeout(timer);
  }, [otpState.countdown]);

  const handleSendOtp = async () => {
    const rawNumber = form.whatsappNumber.trim();
    if (!rawNumber) {
      setOtpState((prev) => ({
        ...prev,
        error: "Please enter your WhatsApp business number first.",
      }));
      return;
    }

    setOtpState((prev) => ({ ...prev, step: "sending", error: null, success: null }));

    try {
      const response = await fetch("/api/settings/whatsapp/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ whatsappNumber: rawNumber }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.message || "Failed to send verification code.");
      }

      setOtpState({
        step: "otp_sent",
        otp: "",
        error: null,
        success: "Verification code sent to your WhatsApp!",
        countdown: 60,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to send code.";
      setOtpState((prev) => ({
        ...prev,
        step: "idle",
        error: message,
      }));
    }
  };

  const handleVerifyOtp = async () => {
    const rawOtp = otpState.otp.trim();
    if (!rawOtp || rawOtp.length !== 6) {
      setOtpState((prev) => ({
        ...prev,
        error: "Please enter the complete 6-digit verification code.",
      }));
      return;
    }

    setOtpState((prev) => ({ ...prev, step: "verifying", error: null }));

    try {
      const response = await fetch("/api/settings/whatsapp/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          whatsappNumber: form.whatsappNumber.trim(),
          otp: rawOtp,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.message || "Verification failed. Please check the code.");
      }

      setIsVerified(true);
      setIsEditingNumber(false);
      setOtpState({
        step: "idle",
        otp: "",
        error: null,
        success: "WhatsApp number verified successfully! 🎉",
        countdown: 0,
      });

      router.refresh();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Verification failed.";
      setOtpState((prev) => ({
        ...prev,
        step: "otp_sent",
        error: message,
      }));
    }
  };

  // ── Per-section save status ─────────────────
  const [whatsappStatus, setWhatsappStatus] = React.useState<SectionState>({
    status: "idle",
    message: null,
  });
  const [razorpayStatus, setRazorpayStatus] = React.useState<SectionState>({
    status: "idle",
    message: null,
  });
  const [aiStatus, setAiStatus] = React.useState<SectionState>({
    status: "idle",
    message: null,
  });
  const [hoursStatus, setHoursStatus] = React.useState<SectionState>({
    status: "idle",
    message: null,
  });

  // ── Shared change handler ───────────────────
  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  // ── Shared PATCH helper ─────────────────────
  const patchSettings = async (
    payload: Partial<FormState>,
    setStatus: React.Dispatch<React.SetStateAction<SectionState>>,
    successMsg: string,
  ) => {
    setStatus({ status: "saving", message: null });

    try {
      const response = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(
          data?.message ??
            `Server error (${response.status}). Please try again.`,
        );
      }

      setStatus({ status: "saved", message: successMsg });
      router.refresh();

      // Auto-reset after 4 seconds
      setTimeout(() => {
        setStatus({ status: "idle", message: null });
      }, 4000);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Something went wrong.";
      console.error("[SettingsForm] PATCH error:", message);
      setStatus({ status: "error", message });
    }
  };

  // ── Section submit handlers ─────────────────

  const handleWhatsAppSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    patchSettings(
      {
        name: form.name.trim(),
        whatsappNumber: form.whatsappNumber.trim(),
      },
      setWhatsappStatus,
      "WhatsApp settings saved successfully!",
    );
  };

  const handleRazorpaySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    patchSettings(
      {
        razorpayKeyId: form.razorpayKeyId,
        ...(form.razorpayKeySecret.trim() && !form.razorpayKeySecret.includes("•")
          ? { razorpayKeySecret: form.razorpayKeySecret }
          : {}),
        upiId: form.upiId,
      },
      setRazorpayStatus,
      "Payment settings saved successfully!",
    );
  };

  const handleAiSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    patchSettings(
      { aiContext: form.aiContext },
      setAiStatus,
      "AI system prompt saved successfully!",
    );
  };

  const handleHoursSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    patchSettings(
      { businessHoursSchedule: form.businessHoursSchedule },
      setHoursStatus,
      "Business hours saved successfully!",
    );
  };

  // Build the shareable WhatsApp link targeting the shared platform sender when configured
  const storeCode = merchant?.storeCode || "";
  const targetWaNumber = (platformWhatsAppNumber || form.whatsappNumber).replace(/\D/g, "");
  const shareableLink = storeCode && targetWaNumber
    ? `https://wa.me/${targetWaNumber}?text=STORE-${storeCode}`
    : "";

  // ─────────────────────────────────────────────
  // Render
  // ─────────────────────────────────────────────

  return (
    <div className="space-y-6">
      {/* ══════════════════════════════════════ */}
      {/* Section 1: WhatsApp Connection         */}
      {/* ══════════════════════════════════════ */}

      <Card>
        <SectionHeader
          icon={MessageSquare}
          iconClass="text-green-600"
          bgClass="bg-green-100"
          title="WhatsApp Connection"
          description="Your WhatsApp Business number is connected via Wappify's platform. No API keys needed!"
        />

        <Separator />

        <CardContent className="pt-5">
          <form onSubmit={handleWhatsAppSubmit} className="space-y-4">
            {/* Business Name */}
            <Field
              id="name"
              label="Business Name"
              required
              hint="This name appears in customer-facing messages."
            >
              <Input
                id="name"
                name="name"
                placeholder="e.g. StyleHouse India"
                value={form.name}
                onChange={handleChange}
                disabled={whatsappStatus.status === "saving"}
                maxLength={100}
              />
            </Field>

            {/* WhatsApp Business Number */}
            <div className="space-y-3">
              <Field
                id="whatsappNumber"
                label="WhatsApp Business Number"
                required
                hint="Your business phone number that customers know. Format: country code + number (e.g. 919876543210)."
              >
                {isVerified && !isEditingNumber ? (
                  <div className="flex items-center gap-3">
                    <div className="flex-1 rounded-md border border-green-200 bg-green-50/70 px-3 py-2 text-sm font-mono font-medium text-green-900 flex items-center justify-between">
                      <span>+{form.whatsappNumber}</span>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-green-700 bg-green-100 px-2 py-0.5 rounded-full">
                        <CheckCircle2 className="h-3.5 w-3.5 text-green-600" />
                        Verified & Connected
                      </span>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setIsEditingNumber(true)}
                      className="gap-1.5 text-xs h-9"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Change Number
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <Input
                        id="whatsappNumber"
                        name="whatsappNumber"
                        placeholder="919876543210"
                        value={form.whatsappNumber}
                        onChange={handleChange}
                        disabled={otpState.step === "sending" || otpState.step === "verifying"}
                        maxLength={20}
                        className="font-mono text-sm"
                      />
                      {otpState.step !== "otp_sent" && (
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={handleSendOtp}
                          disabled={otpState.step === "sending" || !form.whatsappNumber.trim()}
                          className="shrink-0 gap-1.5 text-xs h-9"
                        >
                          {otpState.step === "sending" ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              Sending…
                            </>
                          ) : (
                            <>
                              <ShieldCheck className="h-4 w-4 text-primary" />
                              Verify via WhatsApp
                            </>
                          )}
                        </Button>
                      )}
                    </div>

                    {isVerified && isEditingNumber && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            setForm((prev) => ({ ...prev, whatsappNumber: merchant?.whatsappNumber ?? "" }));
                            setIsEditingNumber(false);
                            setOtpState((prev) => ({ ...prev, step: "idle", error: null }));
                          }}
                          className="text-xs text-muted-foreground hover:text-foreground underline transition-colors"
                        >
                          Cancel changing number
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </Field>

              {/* OTP Verification Box */}
              {(otpState.step === "otp_sent" || otpState.step === "verifying") && (
                <div className="rounded-lg border-2 border-primary/30 bg-primary/5 p-4 space-y-3 animate-in fade-in-50">
                  <div className="flex items-center gap-2">
                    <KeyRound className="h-4.5 w-4.5 text-primary" />
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        Enter 6-Digit WhatsApp Verification Code
                      </p>
                      <p className="text-xs text-muted-foreground">
                        We sent a 6-digit code to <strong>+{form.whatsappNumber}</strong> on WhatsApp.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Input
                      type="text"
                      inputMode="numeric"
                      placeholder="• • • • • •"
                      maxLength={6}
                      value={otpState.otp}
                      onChange={(e) =>
                        setOtpState((prev) => ({
                          ...prev,
                          otp: e.target.value.replace(/\D/g, ""),
                          error: null,
                        }))
                      }
                      className="max-w-[180px] font-mono text-center tracking-widest text-lg font-bold bg-white"
                      autoFocus
                    />
                    <Button
                      type="button"
                      onClick={handleVerifyOtp}
                      disabled={otpState.step === "verifying" || otpState.otp.length !== 6}
                      className="gap-1.5 text-xs h-10 px-4"
                    >
                      {otpState.step === "verifying" ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Verifying…
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Verify & Connect
                        </>
                      )}
                    </Button>
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1">
                    {otpState.countdown > 0 ? (
                      <span className="text-muted-foreground">
                        Resend code in <strong className="font-mono text-foreground">{otpState.countdown}s</strong>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={handleSendOtp}
                        disabled={otpState.step === "verifying"}
                        className="text-primary hover:underline font-medium inline-flex items-center gap-1"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Resend code
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setOtpState((prev) => ({ ...prev, step: "idle", error: null }))}
                      className="text-muted-foreground hover:text-foreground underline"
                    >
                      Change number
                    </button>
                  </div>
                </div>
              )}

              {/* OTP Error / Success Feedback */}
              {otpState.error && (
                <div className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs font-medium text-destructive">
                  ⚠️ {otpState.error}
                </div>
              )}
              {otpState.success && (
                <div className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-xs font-medium text-green-700 flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  {otpState.success}
                </div>
              )}
            </div>

            {/* Connection status badge */}
            <div className="flex items-center gap-2 rounded-md border border-green-200 bg-green-50 px-3 py-2.5">
              <div
                className={cn(
                  "h-2.5 w-2.5 rounded-full",
                  isVerified ? "bg-green-500 animate-pulse" : "bg-neutral-300"
                )}
              />
              <span className="text-sm font-medium text-green-800">
                {isVerified ? "WhatsApp Verified & Connected" : "WhatsApp Not Connected (Verification Required)"}
              </span>
              <span className="text-xs text-green-600 ml-auto">
                Powered by Twilio ✨
              </span>
            </div>

            {/* Shareable WhatsApp Link */}
            {shareableLink && (
              <div className="rounded-lg border-2 border-green-300 bg-green-50/50 p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Smartphone className="h-4 w-4 text-green-700" />
                  <p className="text-sm font-semibold text-green-900">Your Store&apos;s WhatsApp Link</p>
                </div>
                <p className="text-xs text-green-700">
                  Share this link with customers — they&apos;ll be automatically connected to your store&apos;s AI assistant.
                </p>
                <div className="flex items-center gap-2 rounded-md bg-white border border-green-200 px-3 py-2">
                  <code className="flex-1 text-xs font-mono text-green-800 truncate">
                    {shareableLink}
                  </code>
                  <CopyButton text={shareableLink} />
                  <a
                    href={shareableLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-green-700 hover:text-green-900 transition-colors"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
                <p className="text-xs text-green-600">
                  Store Code: <code className="font-mono font-bold">STORE-{storeCode}</code>
                </p>
              </div>
            )}

            <SectionFeedback
              status={whatsappStatus.status}
              message={whatsappStatus.message}
            />

            <div className="flex justify-end border-t pt-3">
              <SaveButton status={whatsappStatus.status} />
            </div>
          </form>
        </CardContent>
      </Card>

      {/* ══════════════════════════════════════ */}
      {/* Section 2: Razorpay                   */}
      {/* ══════════════════════════════════════ */}

      <Card>
        <SectionHeader
          icon={CreditCard}
          iconClass="text-blue-600"
          bgClass="bg-blue-100"
          title="Payment Configuration"
          description="Accept payments via Razorpay (cards, UPI, netbanking) or use your personal UPI ID for direct zero-cost payments."
        />

        <Separator />

        <CardContent className="pt-5">
          <form onSubmit={handleRazorpaySubmit} className="space-y-4">

            {/* ── UPI Direct Section ────────────── */}
            <div className="rounded-lg border border-green-200 bg-green-50/50 p-4 space-y-3">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-md bg-green-100">
                  <span className="text-sm">₹</span>
                </div>
                <div>
                  <p className="text-sm font-semibold text-green-900">UPI Direct — Zero Cost</p>
                  <p className="text-xs text-green-700">Accept payments via any UPI app with no gateway fees.</p>
                </div>
              </div>

              <Field
                id="upiId"
                label="Your UPI ID"
                hint="Your personal or business UPI ID (e.g. yourname@upi, business@paytm). Customers will pay directly to this."
              >
                <Input
                  id="upiId"
                  name="upiId"
                  placeholder="merchant@upi"
                  value={form.upiId}
                  onChange={handleChange}
                  disabled={razorpayStatus.status === "saving"}
                  className="font-mono text-sm bg-white"
                  maxLength={80}
                />
              </Field>
            </div>

            {/* ── Divider ─────────────────────── */}
            <div className="relative py-2">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-card px-2 text-muted-foreground">
                  or use Razorpay Gateway
                </span>
              </div>
            </div>

            {/* ── Razorpay Section ─────────────── */}
            <div className="grid gap-4 sm:grid-cols-2">
              {/* Key ID */}
              <Field
                id="razorpayKeyId"
                label="Key ID"
                hint={
                  <>
                    Starts with{" "}
                    <code className="rounded bg-muted px-1 font-mono text-[10px]">
                      rzp_live_
                    </code>{" "}
                    or{" "}
                    <code className="rounded bg-muted px-1 font-mono text-[10px]">
                      rzp_test_
                    </code>
                    . Safe to expose.
                  </>
                }
              >
                <Input
                  id="razorpayKeyId"
                  name="razorpayKeyId"
                  placeholder="rzp_live_xxxxxxxxxxxx"
                  value={form.razorpayKeyId}
                  onChange={handleChange}
                  disabled={razorpayStatus.status === "saving"}
                  className="font-mono text-sm"
                />
              </Field>

              {/* Key Secret */}
              <Field
                id="razorpayKeySecret"
                label="Key Secret"
                hint={
                  merchant?.razorpayKeyId
                    ? "A secret is already saved. Paste a new one only to replace it."
                    : "Keep this private. Never share or expose in client-side code."
                }
              >
                <SecretInput
                  id="razorpayKeySecret"
                  name="razorpayKeySecret"
                  placeholder={
                    merchant?.razorpayKeyId
                      ? "Leave blank to keep current secret"
                      : "Enter your Razorpay Key Secret"
                  }
                  value={form.razorpayKeySecret}
                  onChange={handleChange}
                  disabled={razorpayStatus.status === "saving"}
                />
              </Field>
            </div>

            {/* Payment method info banner */}
            <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
              <strong className="font-semibold">How it works:</strong>{" "}
              If Razorpay keys are configured, payment links are auto-generated via Razorpay.
              If only UPI ID is set, customers get a direct UPI payment link instead (zero fees).
              Razorpay takes <strong>priority</strong> when both are configured.
            </div>

            <SectionFeedback
              status={razorpayStatus.status}
              message={razorpayStatus.message}
            />

            <div className="flex justify-end border-t pt-3">
              <SaveButton status={razorpayStatus.status} />
            </div>
          </form>
        </CardContent>
      </Card>

      {/* ══════════════════════════════════════ */}
      {/* Section 3: AI Context / System Prompt */}
      {/* ══════════════════════════════════════ */}

      <Card>
        <SectionHeader
          icon={Bot}
          iconClass="text-purple-600"
          bgClass="bg-purple-100"
          title="AI Assistant Configuration"
          description="Customize the Gemini AI system prompt. This context is injected into every AI conversation, teaching it about your brand, products, tone, and policies."
        />

        <Separator />

        <CardContent className="pt-5">
          <form onSubmit={handleAiSubmit} className="space-y-4">
            {/* AI Context */}
            <Field
              id="aiContext"
              label="System Prompt / AI Context"
              hint="Describe your brand, communication style, store policies, and any specific instructions for the AI. Changes take effect on the next customer message."
            >
              <Textarea
                id="aiContext"
                name="aiContext"
                placeholder={`You are a helpful shopping assistant for [Your Brand Name].
Reply in friendly Hinglish (Hindi + English mix).
Only answer questions about our products and store policies.
Always guide customers toward making a purchase.

Store policies:
- Free shipping above ₹999
- 7-day returns
- No COD, payments via UPI/Razorpay only`}
                value={form.aiContext}
                onChange={handleChange}
                disabled={aiStatus.status === "saving"}
                rows={10}
                className="resize-y font-mono text-xs leading-relaxed"
                maxLength={5000}
              />
            </Field>

            {/* Character counter */}
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Tip: Be specific about tone, language (English / Hinglish), and
                what topics to avoid.
              </span>
              <span
                className={cn(
                  "tabular-nums font-mono",
                  form.aiContext.length > 4500 &&
                    "text-orange-600 font-semibold",
                )}
              >
                {form.aiContext.length} / 5000
              </span>
            </div>

            <SectionFeedback
              status={aiStatus.status}
              message={aiStatus.message}
            />

            <div className="flex justify-end border-t pt-3">
              <SaveButton status={aiStatus.status} />
            </div>
          </form>
        </CardContent>
      </Card>

      {/* ══════════════════════════════════════ */}
      {/* Section 4: Business Hours             */}
      {/* ══════════════════════════════════════ */}

      <Card>
        <SectionHeader
          icon={Clock}
          iconClass="text-amber-600"
          bgClass="bg-amber-100"
          title="Business Hours"
          description="Configure your working hours. The 'OUTSIDE_HOURS' automation trigger uses this schedule."
        />

        <Separator />

        <CardContent className="pt-5">
          <form onSubmit={handleHoursSubmit} className="space-y-6">
            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                id="hoursEnabled"
                checked={form.businessHoursSchedule?.enabled}
                onChange={(e) => setForm({
                  ...form,
                  businessHoursSchedule: { ...form.businessHoursSchedule, enabled: e.target.checked }
                })}
                className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
              />
              <label htmlFor="hoursEnabled" className="text-sm font-medium">
                Enable Business Hours
              </label>
            </div>

            {form.businessHoursSchedule?.enabled && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((day) => {
                    const dayCfg = form.businessHoursSchedule?.schedule?.[day] ?? {
                      start: "09:00",
                      end: "18:00",
                      closed: false,
                    };
                    return (
                    <div key={day} className="flex items-center gap-3 border rounded-lg p-3 bg-muted/20">
                      <div className="w-16 font-semibold text-sm uppercase tracking-wider">{day}</div>
                      <div className="flex items-center gap-2 flex-1">
                        <input
                          type="checkbox"
                          checked={!dayCfg.closed}
                          onChange={(e) => {
                            const prevSched = form.businessHoursSchedule?.schedule ?? {};
                            setForm({
                              ...form,
                              businessHoursSchedule: {
                                ...form.businessHoursSchedule,
                                schedule: {
                                  ...prevSched,
                                  [day]: { ...dayCfg, closed: !e.target.checked },
                                },
                              },
                            });
                          }}
                          className="h-4 w-4"
                        />
                        <span className="text-xs">Open</span>
                      </div>
                      
                      {!dayCfg.closed && (
                        <div className="flex items-center gap-2">
                          <Input
                            type="time"
                            value={dayCfg.start || "09:00"}
                            onChange={(e) => {
                              const prevSched = form.businessHoursSchedule?.schedule ?? {};
                              setForm({
                                ...form,
                                businessHoursSchedule: {
                                  ...form.businessHoursSchedule,
                                  schedule: {
                                    ...prevSched,
                                    [day]: { ...dayCfg, start: e.target.value },
                                  },
                                },
                              });
                            }}
                            className="h-8 text-xs w-24"
                          />
                          <span className="text-xs text-muted-foreground">to</span>
                          <Input
                            type="time"
                            value={dayCfg.end || "18:00"}
                            onChange={(e) => {
                              const prevSched = form.businessHoursSchedule?.schedule ?? {};
                              setForm({
                                ...form,
                                businessHoursSchedule: {
                                  ...form.businessHoursSchedule,
                                  schedule: {
                                    ...prevSched,
                                    [day]: { ...dayCfg, end: e.target.value },
                                  },
                                },
                              });
                            }}
                            className="h-8 text-xs w-24"
                          />
                        </div>
                      )}
                    </div>
                  );})}
                </div>

                <Field
                  id="outOfOfficeMessage"
                  label="Out of Office Message (Fallback)"
                  hint="This message can be used by automation rules or sent automatically if no rule is configured."
                >
                  <Textarea
                    id="outOfOfficeMessage"
                    value={form.businessHoursSchedule?.outOfOfficeMessage || ""}
                    onChange={(e) => setForm({
                      ...form,
                      businessHoursSchedule: { ...form.businessHoursSchedule, outOfOfficeMessage: e.target.value }
                    })}
                    rows={3}
                    className="resize-y"
                  />
                </Field>
              </div>
            )}

            <SectionFeedback
              status={hoursStatus.status}
              message={hoursStatus.message}
            />

            <div className="flex justify-end border-t pt-3">
              <SaveButton status={hoursStatus.status} />
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
