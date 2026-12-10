
import crypto from "crypto";
import { redisConnection } from "../config/redis";

const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

function hashSessionId(sessionId: string): string {
  return crypto
    .createHash("sha256")
    .update(sessionId)
    .digest("hex");
}

// Create a secure, random login session.
export async function createSession(userId: string): Promise<string> {
  const sessionId = crypto.randomBytes(32).toString("hex");
  const sessionKey = `session:${hashSessionId(sessionId)}`;

  await redisConnection.set(
    sessionKey,
    userId,
    "EX",
    SESSION_TTL_SECONDS
  );

  return sessionId;
}

// Retrieve the user associated with a session.
export async function getSessionUser(
  sessionId: string
): Promise<string | null> {
  if (!sessionId || !/^[a-f0-9]{64}$/.test(sessionId)) {
    return null;
  }

  return redisConnection.get(
    `session:${hashSessionId(sessionId)}`
  );
}

// Delete a login session.
export async function destroySession(
  sessionId: string
): Promise<void> {
  if (!sessionId || !/^[a-f0-9]{64}$/.test(sessionId)) {
    return;
  }

  await redisConnection.del(
    `session:${hashSessionId(sessionId)}`
  );
}
