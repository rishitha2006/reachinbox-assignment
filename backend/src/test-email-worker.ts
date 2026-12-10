
import "dotenv/config";
import { prisma } from "./config/prisma";
import { redisConnection } from "./config/redis";
import { emailQueue } from "./queues/email.queue";

async function testEmailWorker(): Promise<void> {
  try {
    const smtpUser = process.env.SMTP_USER;

    if (!smtpUser) {
      throw new Error("SMTP_USER is missing from .env");
    }

    const user = await prisma.user.upsert({
      where: { googleId: "reachinbox-test-google-id" },
      update: {},
      create: {
        googleId: "reachinbox-test-google-id",
        name: "ReachInbox Test User",
        email: "reachinbox-test@example.com"
      }
    });

    const sender = await prisma.senderAccount.upsert({
      where: {
        userId_email: {
          userId: user.id,
          email: smtpUser
        }
      },
      update: {},
      create: {
        userId: user.id,
        email: smtpUser,
        displayName: "ReachInbox Test Sender"
      }
    });

    const email = await prisma.email.create({
      data: {
        userId: user.id,
        senderAccountId: sender.id,
        toEmail: "test@example.com",
        subject: "ReachInbox Fresh Worker Test",
        body: "This is a fresh test through PostgreSQL, BullMQ, Redis and Ethereal SMTP.",
        scheduledAt: new Date(),
        idempotencyKey: `fresh-worker-test-${Date.now()}`
      }
    });

    const jobId = `email-${email.id}`;

    const job = await emailQueue.add(
      "send-email",
      {
        emailId: email.id,
        userId: user.id,
        senderAccountId: sender.id
      },
      { jobId }
    );

    await prisma.email.update({
      where: { id: email.id },
      data: { queueJobId: jobId }
    });

    console.log("\nFresh test email created!");
    console.log("Database Email ID:", email.id);
    console.log("Queue Job ID:", job.id);
    console.log("Recipient:", email.toEmail);
    console.log("Initial Status:", email.status);
  } finally {
    await emailQueue.close();
    await redisConnection.quit();
    await prisma.$disconnect();
  }
}

testEmailWorker().catch((error) => {
  console.error("Integration test failed:", error);
  process.exitCode = 1;
});
