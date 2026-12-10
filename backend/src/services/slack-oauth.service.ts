
import crypto from "crypto";
import { redisConnection } from "../config/redis";
import { prisma } from "../config/prisma";
import { encryptSlackToken } from "../utils/token-encryption";

const STATE_TTL_SECONDS = 600;

interface SlackOAuthResponse {
  ok: boolean;
  error?: string;
  access_token?: string;
  team?: {
    id: string;
    name: string;
  };
  bot_user_id?: string;
}

function getSlackConfig() {
  const clientId = process.env.SLACK_CLIENT_ID;
  const clientSecret = process.env.SLACK_CLIENT_SECRET;
  const callbackUrl = process.env.SLACK_CALLBACK_URL;

  if (!clientId || !clientSecret || !callbackUrl) {
    throw new Error("Slack OAuth environment variables are missing");
  }

  return { clientId, clientSecret, callbackUrl };
}

export async function createSlackAuthUrl(userId: string): Promise<string> {
  const { clientId, callbackUrl } = getSlackConfig();

  const state = crypto.randomBytes(32).toString("hex");

  await redisConnection.set(
    `oauth:slack:state:${state}`,
    userId,
    "EX",
    STATE_TTL_SECONDS,
    "NX"
  );

  const params = new URLSearchParams({
    client_id: clientId,
    scope: "chat:write,channels:read",
    redirect_uri: callbackUrl,
    state
  });

  return `https://slack.com/oauth/v2/authorize?${params.toString()}`;
}

export async function completeSlackOAuth(
  code: string,
  state: string
): Promise<{ userId: string; teamName: string }> {
  if (!code || !state || !/^[a-f0-9]{64}$/.test(state)) {
    throw new Error("Invalid Slack OAuth callback parameters");
  }

  // Consume the state once to prevent OAuth replay.
  const userId = await redisConnection.getdel(
    `oauth:slack:state:${state}`
  );

  if (!userId) {
    throw new Error("Slack OAuth state is invalid or expired");
  }

  const { clientId, clientSecret, callbackUrl } = getSlackConfig();

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    code,
    redirect_uri: callbackUrl
  });

  const response = await fetch("https://slack.com/api/oauth.v2.access", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body
  });

  if (!response.ok) {
    throw new Error("Slack token exchange request failed");
  }

  const result = (await response.json()) as SlackOAuthResponse;

  if (
    !result.ok ||
    !result.access_token ||
    !result.team?.id
  ) {
    throw new Error(`Slack OAuth failed: ${result.error || "Invalid response"}`);
  }

  await prisma.slackConnection.upsert({
    where: { userId },
    update: {
      teamId: result.team.id,
      teamName: result.team.name || null,
      botUserId: result.bot_user_id || null,
      accessToken: encryptSlackToken(result.access_token)
    },
    create: {
      userId,
      teamId: result.team.id,
      teamName: result.team.name || null,
      botUserId: result.bot_user_id || null,
      accessToken: encryptSlackToken(result.access_token)
    }
  });

  return {
    userId,
    teamName: result.team.name || "Slack workspace"
  };
}

export async function getSlackConnection(userId: string) {
  return prisma.slackConnection.findUnique({
    where: { userId },
    select: {
      id: true,
      teamId: true,
      teamName: true,
      botUserId: true,
      createdAt: true,
      updatedAt: true
    }
  });
}

export async function disconnectSlack(userId: string): Promise<void> {
  await prisma.slackConnection.deleteMany({
    where: { userId }
  });
}
