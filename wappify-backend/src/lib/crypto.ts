import crypto from "crypto";

const ENCRYPTED_PREFIX = "enc:v1:";

function getEncryptionKey(): Buffer | null {
  const secret = process.env.CREDENTIALS_ENCRYPTION_KEY;
  if (!secret || !secret.trim()) {
    return null;
  }
  return crypto.createHash("sha256").update(secret.trim()).digest();
}

export function decryptSecret(stored: string | null | undefined): string | null {
  if (!stored) return null;
  if (!stored.startsWith(ENCRYPTED_PREFIX)) {
    return stored;
  }

  const key = getEncryptionKey();
  if (!key) {
    throw new Error("CREDENTIALS_ENCRYPTION_KEY is required to decrypt stored merchant credentials.");
  }

  const parts = stored.slice(ENCRYPTED_PREFIX.length).split(":");
  if (parts.length !== 3) {
    throw new Error("Malformed encrypted credential format.");
  }

  const [ivB64, tagB64, dataB64] = parts;
  const iv = Buffer.from(ivB64, "base64");
  const authTag = Buffer.from(tagB64, "base64");
  const ciphertext = Buffer.from(dataB64, "base64");

  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);

  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}
