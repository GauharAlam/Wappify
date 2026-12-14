import crypto from "node:crypto";

const PREFIX = "enc:v1:";
let warned = false;

function encryptionKey(): Buffer | null {
  const secret = process.env.CREDENTIALS_ENCRYPTION_KEY?.trim();
  return secret ? crypto.createHash("sha256").update(secret).digest() : null;
}

export function encryptSecret(plaintext: string): string {
  if (!plaintext || plaintext.startsWith(PREFIX)) return plaintext;

  const key = encryptionKey();
  if (!key) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("CREDENTIALS_ENCRYPTION_KEY must be set to store payment credentials.");
    }
    if (!warned) {
      warned = true;
      console.warn("[crypto] CREDENTIALS_ENCRYPTION_KEY is not set; secrets are stored in plain text.");
    }
    return plaintext;
  }

  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return `${PREFIX}${iv.toString("base64")}:${cipher.getAuthTag().toString("base64")}:${data.toString("base64")}`;
}

export function decryptSecret(stored: string | null | undefined): string | null {
  if (!stored) return null;
  // Rows written before encryption was enabled.
  if (!stored.startsWith(PREFIX)) return stored;

  const key = encryptionKey();
  if (!key) throw new Error("CREDENTIALS_ENCRYPTION_KEY is required to read stored credentials.");

  const [iv, tag, data] = stored.slice(PREFIX.length).split(":");
  if (!iv || !tag || !data) throw new Error("Malformed encrypted credential.");

  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8");
}

export function safeEqual(a: string, b: string): boolean {
  const left = crypto.createHash("sha256").update(a).digest();
  const right = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(left, right);
}
