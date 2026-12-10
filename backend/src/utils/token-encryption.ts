
import crypto from "crypto";

const ALGORITHM = "aes-256-gcm";

function getEncryptionKey(): Buffer {
  const key = process.env.SLACK_TOKEN_ENCRYPTION_KEY;

  if (!key) {
    throw new Error("SLACK_TOKEN_ENCRYPTION_KEY is missing from environment");
  }

  const buffer = Buffer.from(key, "base64");

  if (buffer.length !== 32) {
    throw new Error("Slack encryption key must be exactly 32 bytes");
  }

  return buffer;
}

export function encryptSlackToken(token: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(
    ALGORITHM,
    getEncryptionKey(),
    iv
  );

  let encrypted = cipher.update(token, "utf8", "base64");
  encrypted += cipher.final("base64");

  const authTag = cipher.getAuthTag().toString("base64");

  return [
    iv.toString("base64"),
    authTag,
    encrypted
  ].join(":");
}

export function decryptSlackToken(encryptedToken: string): string {
  const parts = encryptedToken.split(":");

  if (parts.length !== 3) {
    throw new Error("Invalid encrypted Slack token format");
  }

  const [ivBase64, authTagBase64, encrypted] = parts;

  const decipher = crypto.createDecipheriv(
    ALGORITHM,
    getEncryptionKey(),
    Buffer.from(ivBase64, "base64")
  );

  decipher.setAuthTag(Buffer.from(authTagBase64, "base64"));

  let decrypted = decipher.update(encrypted, "base64", "utf8");
  decrypted += decipher.final("utf8");

  return decrypted;
}
