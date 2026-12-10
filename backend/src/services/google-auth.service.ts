
import { OAuth2Client } from "google-auth-library";
import crypto from "crypto";
import { redisConnection } from "../config/redis";
import { prisma } from "../config/prisma";

function getGoogleClient(): OAuth2Client {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const callbackUrl = process.env.GOOGLE_CALLBACK_URL;

  if (!clientId || !clientSecret || !callbackUrl) {
    throw new Error("Google OAuth environment variables are missing");
  }

  return new OAuth2Client(clientId, clientSecret, callbackUrl);
}

// Generate and temporarily store OAuth state.
export async function createGoogleAuthUrl(): Promise<string> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const callbackUrl = process.env.GOOGLE_CALLBACK_URL;

  if (!clientId || !callbackUrl || !process.env.GOOGLE_CLIENT_SECRET) {
    throw new Error("Google OAuth configuration is incomplete");
  }

  const state = crypto.randomBytes(32).toString("hex");

  await redisConnection.set(
    `oauth:google:state:${state}`,
    "valid",
    "EX",
    600,
    "NX"
  );

  const client = getGoogleClient();

  return client.generateAuthUrl({
    access_type: "online",
    scope: ["openid", "email", "profile"],
    state,
    prompt: "select_account"
  });
}

// Validate and consume OAuth state exactly once.
export async function consumeGoogleOAuthState(
  state: string
): Promise<boolean> {
  if (!state || !/^[a-f0-9]{64}$/.test(state)) {
    return false;
  }

  const result = await redisConnection.getdel(
    `oauth:google:state:${state}`
  );

  return result === "valid";
}

// Exchange authorization code and verify Google identity.
export async function authenticateGoogleUser(code: string) {
  if (!code) {
    throw new Error("Google authorization code is missing");
  }

  const client = getGoogleClient();

  const { tokens } = await client.getToken(code);

  if (!tokens.id_token) {
    throw new Error("Google did not return an ID token");
  }

  const ticket = await client.verifyIdToken({
    idToken: tokens.id_token,
    audience: process.env.GOOGLE_CLIENT_ID
  });

  const payload = ticket.getPayload();

  if (
    !payload ||
    !payload.sub ||
    !payload.email ||
    payload.email_verified !== true
  ) {
    throw new Error("Google account information is invalid");
  }

  const user = await prisma.user.upsert({
    where: {
      googleId: payload.sub
    },
    update: {
      name: payload.name || payload.email,
      email: payload.email,
      avatar: payload.picture || null
    },
    create: {
      googleId: payload.sub,
      name: payload.name || payload.email,
      email: payload.email,
      avatar: payload.picture || null
    }
  });

  return user;
}
