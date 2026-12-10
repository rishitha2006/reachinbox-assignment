
import { WebClient } from "@slack/web-api";
import { redisConnection } from "../config/redis";
import { prisma } from "../config/prisma";
import { decryptSlackToken } from "../utils/token-encryption";

export async function notifyHourlyLimitReached(
  userId: string,
  senderAccountId: string,
  retryAfterMs: number
): Promise<void> {
  const channelId = process.env.SLACK_NOTIFICATION_CHANNEL_ID;

  if (!channelId) {
    console.warn("Slack notification channel is not configured.");
    return;
  }

  const connection = await prisma.slackConnection.findUnique({
    where: { userId }
  });

  if (!connection) {
    console.log(`Slack is not connected for user ${userId}.`);
    return;
  }

  const hourWindow = Math.floor(Date.now() / 3600000);
  const alertKey = `slack-alert:${senderAccountId}:${hourWindow}`;

  // Send only one hourly-limit notification per sender per hour.
  const claimed = await redisConnection.set(
    alertKey,
    "sent",
    "EX",
    7200,
    "NX"
  );

  if (claimed !== "OK") {
    return;
  }

  try {
    const token = decryptSlackToken(connection.accessToken);
    const slack = new WebClient(token);

    const retryMinutes = Math.ceil(retryAfterMs / 60000);

    const result = await slack.chat.postMessage({
      channel: channelId,
      text:
  `WARNING: *ReachInbox hourly email limit reached*\n` +
  `Sender account: ${senderAccountId}\n` +
  `The queued emails will be retried automatically in approximately ` +
  `${retryMinutes} minute(s).`
    });

    if (!result.ok) {
      throw new Error("Slack did not confirm the notification.");
    }

    console.log(
      `Slack hourly-limit notification sent for sender ${senderAccountId}.`
    );
  } catch (error) {
    // Allow a later job to retry the notification if Slack fails.
    await redisConnection.del(alertKey);

    console.error("Slack notification failed:", error);
  }
}
