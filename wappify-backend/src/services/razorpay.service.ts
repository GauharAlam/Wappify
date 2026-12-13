import axios from "axios";

export interface CreatePaymentLinkParams {
  amountInRupees: number;
  currency?: string;
  orderId: string;
  customerPhone: string;
  customerName?: string;
  description: string;
  keyId?: string;
  keySecret?: string;
}

export interface RazorpayPaymentLink {
  id: string;
  short_url: string;
  amount: number;
  currency: string;
  status: string;
  reference_id: string;
  description: string;
  expire_by: number;
  created_at: number;
}

const getRazorpayCredentials = (
  overrideKeyId?: string,
  overrideKeySecret?: string,
): { keyId: string; keySecret: string } => {
  const keyId = overrideKeyId?.trim() || process.env.RAZORPAY_KEY_ID;
  const keySecret = overrideKeySecret?.trim() || process.env.RAZORPAY_KEY_SECRET;

  if (!keyId || !keySecret) {
    throw new Error(
      "Razorpay credentials are not configured for this organization or environment.",
    );
  }

  return { keyId, keySecret };
};

const rupeesToPaise = (rupees: number): number => Math.round(rupees * 100);

const getExpiryTimestamp = (hoursFromNow = 24): number =>
  Math.floor(Date.now() / 1000) + hoursFromNow * 60 * 60;

const formatCustomerPhone = (rawPhone: string): string => {
  const digits = rawPhone.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length === 10) return `+91${digits}`;
  return `+${digits}`;
};

export const createPaymentLink = async (
  params: CreatePaymentLinkParams,
): Promise<RazorpayPaymentLink> => {
  const { keyId, keySecret } = getRazorpayCredentials(params.keyId, params.keySecret);
  const baseUrl = process.env.BASE_URL;

  const amountInPaise = rupeesToPaise(params.amountInRupees);
  const formattedPhone = formatCustomerPhone(params.customerPhone);

  const payload: Record<string, unknown> = {
    amount: amountInPaise,
    currency: params.currency || "INR",
    description: params.description,
    reference_id: params.orderId,
    customer: {
      ...(formattedPhone ? { contact: formattedPhone } : {}),
      name: params.customerName || "Customer",
    },
    notify: {
      sms: false,
      email: false,
    },
    reminder_enable: false,
    expire_by: getExpiryTimestamp(24),
  };

  if (baseUrl) {
    payload.callback_url = `${baseUrl.replace(/\/$/, "")}/api/webhooks/razorpay`;
    payload.callback_method = "get";
  }

  try {
    const response = await axios.post<RazorpayPaymentLink>(
      "https://api.razorpay.com/v1/payment_links",
      payload,
      {
        auth: {
          username: keyId,
          password: keySecret,
        },
        headers: {
          "Content-Type": "application/json",
        },
        timeout: 15000,
      },
    );

    return response.data;
  } catch (error: any) {
    const errData = error?.response?.data || error?.message || error;
    console.error("[RAZORPAY ERROR] Failed to create payment link:", errData);
    throw new Error(`Razorpay payment link creation failed: ${JSON.stringify(errData)}`);
  }
};

export const fetchPaymentLink = async (
  paymentLinkId: string,
  credentials?: { keyId?: string; keySecret?: string },
): Promise<RazorpayPaymentLink> => {
  const { keyId, keySecret } = getRazorpayCredentials(
    credentials?.keyId,
    credentials?.keySecret,
  );

  try {
    const response = await axios.get<RazorpayPaymentLink>(
      `https://api.razorpay.com/v1/payment_links/${paymentLinkId}`,
      {
        auth: {
          username: keyId,
          password: keySecret,
        },
        timeout: 15000,
      },
    );

    return response.data;
  } catch (error: any) {
    const errData = error?.response?.data || error?.message || error;
    console.error("[RAZORPAY ERROR] Failed to fetch payment link:", errData);
    throw new Error(`Razorpay fetch failed: ${JSON.stringify(errData)}`);
  }
};
