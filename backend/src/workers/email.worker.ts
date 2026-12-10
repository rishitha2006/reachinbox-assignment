
import "dotenv/config";

import { Worker, Job, DelayedError } from "bullmq";
import { redisConnection } from "../config/redis";
import { prisma } from "../config/prisma";
import { EmailJobData } from "../queues/email.queue";
import { sendEmail } from "../services/email.service";
import { checkAndConsumeRateLimit } from "../services/rate-limit.service";
import { notifyHourlyLimitReached } from "../services/slack-notification.service";
import { indexEmailSafely } from "../services/elasticsearch.service";

type StoredAttachment = {
  filename: string;
  originalName: string;
  path: string;
  mimetype: string;
  size: number;
};

const concurrency = Number(process.env.WORKER_CONCURRENCY) || 5;

const emailWorker = new Worker<EmailJobData>(
  "email-queue",
  async (job: Job<EmailJobData>, token?: string) => {
    console.log(`Processing email job: ${job.id}`);

    // 1. Retrieve email and sender details.
    const email = await prisma.email.findUnique({
      where: {
        id: job.data.emailId
      },
      include: {
        senderAccount: true
      }
    });

    if (!email) {
      throw new Error(`Email ${job.data.emailId} not found.`);
    }

    // 2. Skip emails that must not be sent.
    if (
      email.status === "SENT" ||
      email.status === "CANCELLED" ||
      email.status === "FAILED"
    ) {
      console.log(
        `Email ${email.id} is already ${email.status}. Skipping.`
      );
      return;
    }

    // 3. Atomically claim the email.
    const claimedEmail = await prisma.email.updateMany({
      where: {
        id: email.id,
        status: {
          in: ["SCHEDULED", "PROCESSING"]
        }
      },
      data: {
        status: "PROCESSING"
      }
    });

    if (claimedEmail.count === 0) {
      console.log(
        `Email ${email.id} was cancelled or already processed. Skipping.`
      );
      return;
    }

    // 4. Check Redis rate limits before sending.
    const rateLimit = await checkAndConsumeRateLimit(
      email.senderAccountId,
      email.senderAccount.hourlyLimit,
      email.senderAccount.minDelayMs
    );

    // 5. Reschedule instead of failing when a limit is reached.
    if (!rateLimit.allowed) {
      if (rateLimit.reason === "hourly_limit") {
        try {
          await notifyHourlyLimitReached(
            email.userId,
            email.senderAccountId,
            rateLimit.retryAfterMs
          );
        } catch (notificationError) {
          console.error(
            "Slack notification failed:",
            notificationError
          );
        }
      }

      console.log(
        `Rate limit reached for sender ${email.senderAccountId}. ` +
        `Retrying in ${rateLimit.retryAfterMs}ms`
      );

      await prisma.email.updateMany({
        where: {
          id: email.id,
          status: "PROCESSING"
        },
        data: {
          status: "SCHEDULED"
        }
      });

      if (!token) {
        throw new Error("BullMQ job token is missing.");
      }

      await job.moveToDelayed(
        Date.now() + rateLimit.retryAfterMs,
        token
      );

      throw new DelayedError();
    }

    // 6. Send email with all stored attachments.
    try {
      const storedAttachments: StoredAttachment[] =
        Array.isArray(email.attachments)
          ? (email.attachments as unknown as StoredAttachment[])
          : [];

      const nodemailerAttachments = storedAttachments.map(
        attachment => ({
          filename: attachment.originalName,
          path: attachment.path,
          contentType: attachment.mimetype
        })
      );

      const result = await sendEmail(
        email.toEmail,
        email.subject,
        email.body,
        email.senderAccount.email,
        nodemailerAttachments
      );

      // 7. Update database after successful sending.
      const sentAt = new Date();

      await prisma.email.update({
        where: {
          id: email.id
        },
        data: {
          status: "SENT",
          sentAt,
          attempts: {
            increment: 1
          },
          failureReason: null
        }
      });

      // 8. Update Elasticsearch.
      await indexEmailSafely({
        id: email.id,
        userId: email.userId,
        senderAccountId: email.senderAccountId,
        toEmail: email.toEmail,
        subject: email.subject,
        body: email.body,
        status: "SENT",
        scheduledAt: email.scheduledAt,
        sentAt,
        createdAt: email.createdAt
      });

      console.log(`Email sent successfully: ${email.id}`);
      console.log("Ethereal preview:", result.previewUrl);

    } catch (error) {
      // 9. Handle actual sending failures.
      const isFinalAttempt =
        job.attemptsMade + 1 >= (job.opts.attempts ?? 1);

      await prisma.email.updateMany({
        where: {
          id: email.id,
          status: "PROCESSING"
        },
        data: {
          status: isFinalAttempt ? "FAILED" : "PROCESSING",
          attempts: {
            increment: 1
          },
          failureReason:
            error instanceof Error
              ? error.message
              : "Unknown email error"
        }
      });

      throw error;
    }
  },
  {
    connection: redisConnection,
    concurrency
  }
);

// Worker event listeners.
emailWorker.on("completed", (job) => {
  console.log(`Job ${job.id} completed.`);
});

emailWorker.on("failed", (job, error) => {
  console.error(`Job ${job?.id} failed:`, error.message);
});

emailWorker.on("error", (error) => {
  console.error("Worker error:", error);
});

console.log(
  `Email worker started with concurrency: ${concurrency}`
);
