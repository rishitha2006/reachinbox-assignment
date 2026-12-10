
import { Request, Response } from "express";
import fs from "fs";
import path from "path";
import { Prisma, EmailStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../config/prisma";
import { emailQueue } from "../queues/email.queue";
import {
  indexEmailSafely,
  deleteEmailFromIndex
} from "../services/elasticsearch.service";

// Get authenticated user ID from session.
function getAuthenticatedUserId(req: Request): string | null {
  return req.user?.id ?? null;
}

// Single email validation.
const scheduleEmailSchema = z.object({
  senderAccountId: z.string().min(1),
  toEmail: z.string().email(),
  subject: z.string().min(1).max(500),
  body: z.string().min(1),
  scheduledAt: z.string().datetime({ offset: true })
});

// Bulk email validation.
const scheduleBulkEmailsSchema = z.object({
  senderAccountId: z.string().min(1),
  recipients: z.array(z.string().trim().email()).min(1).max(500),
  subject: z.string().min(1).max(500),
  body: z.string().min(1),
  scheduledAt: z.string().datetime({ offset: true }),
  sendNow: z.boolean().optional().default(false),
  hourlyLimit: z.number().int().min(1).max(10000).optional(),
  minDelayMs: z.number().int().min(0).max(3600000).optional()
}).refine(
  data =>
    new Set(data.recipients.map(email => email.toLowerCase())).size ===
    data.recipients.length,
  {
    message: "Duplicate recipient email addresses are not allowed",
    path: ["recipients"]
  }
);

// 1. Schedule a single email.
export async function scheduleEmail(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const userId = getAuthenticatedUserId(req);

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required"
      });
      return;
    }

    const validation = scheduleEmailSchema.safeParse(req.body);

    if (!validation.success) {
      res.status(400).json({
        success: false,
        message: "Invalid email data",
        errors: validation.error.issues
      });
      return;
    }

    const {
      senderAccountId,
      toEmail,
      subject,
      body,
      scheduledAt
    } = validation.data;

    const scheduledDate = new Date(scheduledAt);

    if (scheduledDate.getTime() <= Date.now()) {
      res.status(400).json({
        success: false,
        message: "Scheduled time must be in the future"
      });
      return;
    }

    const senderAccount = await prisma.senderAccount.findFirst({
      where: {
        id: senderAccountId,
        userId,
        isActive: true
      }
    });

    if (!senderAccount) {
      res.status(404).json({
        success: false,
        message: "Active sender account not found"
      });
      return;
    }

    const email = await prisma.email.create({
      data: {
        userId,
        senderAccountId,
        toEmail,
        subject,
        body,
        scheduledAt: scheduledDate,
        status: "SCHEDULED"
      }
    });

    try {
      const job = await emailQueue.add(
        "send-email",
        {
          emailId: email.id,
          userId,
          senderAccountId
        },
        {
          jobId: `email-${email.id}`,
          delay: Math.max(
            0,
            scheduledDate.getTime() - Date.now()
          )
        }
      );

      const updatedEmail = await prisma.email.update({
        where: { id: email.id },
        data: {
          queueJobId: String(job.id)
        }
      });

      await indexEmailSafely({
        id: updatedEmail.id,
        userId: updatedEmail.userId,
        senderAccountId: updatedEmail.senderAccountId,
        toEmail: updatedEmail.toEmail,
        subject: updatedEmail.subject,
        body: updatedEmail.body,
        status: updatedEmail.status,
        scheduledAt: updatedEmail.scheduledAt,
        sentAt: updatedEmail.sentAt,
        createdAt: updatedEmail.createdAt
      });

      res.status(201).json({
        success: true,
        message: "Email scheduled successfully",
        data: updatedEmail
      });
    } catch (queueError) {
      await prisma.email.update({
        where: { id: email.id },
        data: {
          status: "FAILED",
          failureReason:
            queueError instanceof Error
              ? queueError.message
              : "Failed to add email to queue"
        }
      });

      throw queueError;
    }
  } catch (error) {
    console.error("Schedule email error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to schedule email"
    });
  }
}

// 2. Schedule emails for multiple recipients.
export async function scheduleBulkEmails(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const userId = getAuthenticatedUserId(req);

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required"
      });
      return;
    }

    // Normalize multipart/form-data values before Zod validation.
    const normalizedBody: Record<string, unknown> = {
      ...req.body
    };

    if (typeof normalizedBody.recipients === "string") {
      try {
        normalizedBody.recipients = JSON.parse(
          normalizedBody.recipients
        );
      } catch {
        // Zod will return a validation error for invalid JSON.
      }
    }

    if (normalizedBody.sendNow === "true") normalizedBody.sendNow = true;
    if (normalizedBody.sendNow === "false") normalizedBody.sendNow = false;

    for (const field of ["hourlyLimit", "minDelayMs"] as const) {
      if (
        typeof normalizedBody[field] === "string" &&
        normalizedBody[field].trim() !== ""
      ) {
        normalizedBody[field] = Number(normalizedBody[field]);
      }
    }

    const validation =
      scheduleBulkEmailsSchema.safeParse(normalizedBody);

    if (!validation.success) {
      res.status(400).json({
        success: false,
        message: "Invalid bulk email data",
        errors: validation.error.issues
      });
      return;
    }

    const {
      senderAccountId,
      recipients,
      subject,
      body,
      scheduledAt,
      hourlyLimit,
      minDelayMs,
      sendNow
    } = validation.data;

    const scheduledDate = new Date(scheduledAt);

    if (!sendNow && scheduledDate.getTime() <= Date.now()) {
      res.status(400).json({
        success: false,
        message: "Scheduled time must be in the future"
      });
      return;
    }

    const senderAccount = await prisma.senderAccount.findFirst({
      where: {
        id: senderAccountId,
        userId,
        isActive: true
      }
    });

    if (!senderAccount) {
      res.status(404).json({
        success: false,
        message: "Active sender account not found"
      });
      return;
    }

    // Read uploaded attachments.
    const uploadedAttachments = (
      (req.files as Express.Multer.File[] | undefined) ?? []
    ).map(file => ({
      filename: file.filename,
      originalName: file.originalname,
      path: file.path,
      mimetype: file.mimetype,
      size: file.size
    }));

    // Update account-level sending limits if supplied.
    if (
      hourlyLimit !== undefined ||
      minDelayMs !== undefined
    ) {
      await prisma.senderAccount.update({
        where: {
          id: senderAccountId
        },
        data: {
          ...(hourlyLimit !== undefined ? { hourlyLimit } : {}),
          ...(minDelayMs !== undefined ? { minDelayMs } : {})
        }
      });
    }

    const results: Array<{
      toEmail: string;
      status: "SCHEDULED" | "FAILED";
      emailId?: string;
      error?: string;
    }> = [];

    for (const recipient of recipients) {
      let emailId: string | undefined;

      try {
        // Create an independent email record with attachments.
        const email = await prisma.email.create({
          data: {
            userId,
            senderAccountId,
            toEmail: recipient,
            subject,
            body,
            attachments:
              uploadedAttachments as Prisma.InputJsonArray,
            scheduledAt: scheduledDate,
            status: "SCHEDULED"
          }
        });

        emailId = email.id;

        // Create an independent BullMQ job.
        const job = await emailQueue.add(
          "send-email",
          {
            emailId: email.id,
            userId,
            senderAccountId
          },
          {
            jobId: `email-${email.id}`,
            delay: sendNow
              ? 0
              : Math.max(0, scheduledDate.getTime() - Date.now())
          }
        );

        // Save the queue job ID.
        const updatedEmail = await prisma.email.update({
          where: {
            id: email.id
          },
          data: {
            queueJobId: String(job.id)
          }
        });

        // Index the scheduled email.
        await indexEmailSafely({
          id: updatedEmail.id,
          userId: updatedEmail.userId,
          senderAccountId: updatedEmail.senderAccountId,
          toEmail: updatedEmail.toEmail,
          subject: updatedEmail.subject,
          body: updatedEmail.body,
          status: updatedEmail.status,
          scheduledAt: updatedEmail.scheduledAt,
          sentAt: updatedEmail.sentAt,
          createdAt: updatedEmail.createdAt
        });

        results.push({
          toEmail: recipient,
          status: "SCHEDULED",
          emailId: email.id
        });
      } catch (recipientError) {
        const errorMessage =
          recipientError instanceof Error
            ? recipientError.message
            : "Failed to schedule email";

        if (emailId) {
          await prisma.email.update({
            where: {
              id: emailId
            },
            data: {
              status: "FAILED",
              failureReason: errorMessage
            }
          }).catch(updateError => {
            console.error(
              "Could not mark email as failed:",
              updateError
            );
          });
        }

        results.push({
          toEmail: recipient,
          status: "FAILED",
          ...(emailId ? { emailId } : {}),
          error: errorMessage
        });
      }
    }

    const scheduledCount = results.filter(
      result => result.status === "SCHEDULED"
    ).length;

    const failedCount = results.length - scheduledCount;

    res.status(201).json({
      success: failedCount === 0,
      message: `${scheduledCount} emails scheduled and ${failedCount} failed`,
      data: {
        total: recipients.length,
        scheduled: scheduledCount,
        failed: failedCount,
        results
      }
    });
  } catch (error) {
    console.error("Bulk schedule emails error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to schedule bulk emails"
    });
  }
}

// 3. Retrieve scheduled emails.
export async function getScheduledEmails(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const userId = getAuthenticatedUserId(req);

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required"
      });
      return;
    }

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(
      100,
      Math.max(1, Number(req.query.limit) || 20)
    );

    const where: Prisma.EmailWhereInput = {
      userId,
      status: EmailStatus.SCHEDULED
    };

    const [emails, total] = await Promise.all([
      prisma.email.findMany({
        where,
        include: {
          senderAccount: true
        },
        orderBy: {
          scheduledAt: "asc"
        },
        skip: (page - 1) * limit,
        take: limit
      }),
      prisma.email.count({ where })
    ]);

    res.status(200).json({
      success: true,
      data: emails,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error("Get scheduled emails error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to retrieve scheduled emails"
    });
  }
}

// 4. Retrieve sent and failed emails.
export async function getSentEmails(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const userId = getAuthenticatedUserId(req);

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required"
      });
      return;
    }

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(
      100,
      Math.max(1, Number(req.query.limit) || 20)
    );

    const where: Prisma.EmailWhereInput = {
      userId,
      status: {
        in: [EmailStatus.SENT, EmailStatus.FAILED]
      }
    };

    const [emails, total] = await Promise.all([
      prisma.email.findMany({
        where,
        include: {
          senderAccount: true
        },
        orderBy: {
          createdAt: "desc"
        },
        skip: (page - 1) * limit,
        take: limit
      }),
      prisma.email.count({ where })
    ]);

    res.status(200).json({
      success: true,
      data: emails,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error("Get sent emails error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to retrieve sent emails"
    });
  }
}

// 5. Retrieve individual email details.
export async function getEmailById(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const userId = getAuthenticatedUserId(req);
    const id = typeof req.params.id === "string" ? req.params.id : "";

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required"
      });
      return;
    }

    if (!id) {
      res.status(400).json({
        success: false,
        message: "Valid email ID is required"
      });
      return;
    }

    const email = await prisma.email.findFirst({
      where: {
        id,
        userId
      },
      include: {
        senderAccount: true
      }
    });

    if (!email) {
      res.status(404).json({
        success: false,
        message: "Email not found"
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: email
    });
  } catch (error) {
    console.error("Get email details error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to retrieve email details"
    });
  }
}

// Download an attachment belonging to the authenticated user.
export async function downloadEmailAttachment(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const userId = getAuthenticatedUserId(req);
    const id = typeof req.params.id === "string" ? req.params.id : "";
    const index = Number(req.params.index);

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required"
      });
      return;
    }

    if (!id || !Number.isInteger(index) || index < 0) {
      res.status(400).json({
        success: false,
        message: "Invalid attachment request"
      });
      return;
    }

    const email = await prisma.email.findFirst({
      where: {
        id,
        userId
      }
    });

    if (!email) {
      res.status(404).json({
        success: false,
        message: "Email not found"
      });
      return;
    }

    const attachments = Array.isArray(email.attachments)
      ? email.attachments as Array<{
          filename: string;
          originalName: string;
          path: string;
          mimetype: string;
          size: number;
        }>
      : [];

    const attachment = attachments[index];

    if (!attachment) {
      res.status(404).json({
        success: false,
        message: "Attachment not found"
      });
      return;
    }

    const uploadDirectory = path.resolve(process.cwd(), "uploads");
    const filePath = path.resolve(attachment.path);
    const relativePath = path.relative(uploadDirectory, filePath);

    if (
      relativePath.startsWith("..") ||
      path.isAbsolute(relativePath) ||
      !fs.existsSync(filePath)
    ) {
      res.status(404).json({
        success: false,
        message: "Attachment file not found"
      });
      return;
    }

    res.download(
      filePath,
      path.basename(attachment.originalName),
      error => {
        if (error && !res.headersSent) {
          console.error("Attachment download error:", error);
          res.status(500).json({
            success: false,
            message: "Could not download attachment"
          });
        }
      }
    );
  } catch (error) {
    console.error("Download attachment error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to download attachment"
    });
  }
}

// 6. Cancel a scheduled email.
export async function cancelEmail(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const userId = getAuthenticatedUserId(req);
    const id = typeof req.params.id === "string" ? req.params.id : "";

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required"
      });
      return;
    }

    if (!id) {
      res.status(400).json({
        success: false,
        message: "Valid email ID is required"
      });
      return;
    }

    const email = await prisma.email.findFirst({
      where: {
        id,
        userId
      }
    });

    if (!email) {
      res.status(404).json({
        success: false,
        message: "Email not found"
      });
      return;
    }

    if (!email.queueJobId) {
      res.status(409).json({
        success: false,
        message: "Email has no associated queue job"
      });
      return;
    }

    // Atomically claim cancellation only if still scheduled.
    const cancelled = await prisma.email.updateMany({
      where: {
        id,
        userId,
        status: EmailStatus.SCHEDULED
      },
      data: {
        status: "CANCELLED"
      }
    });

    if (cancelled.count === 0) {
      res.status(409).json({
        success: false,
        message: "Email is already processing or cannot be cancelled"
      });
      return;
    }

    const job = await emailQueue.getJob(email.queueJobId);

    if (job) {
      const state = await job.getState();

      if (
        state === "delayed" ||
        state === "waiting" ||
        state === "waiting-children"
      ) {
        try {
          await job.remove();
        } catch (removeError) {
          console.warn(
            `Could not remove queue job ${email.queueJobId}:`,
            removeError
          );
        }
      }
    }

    res.status(200).json({
      success: true,
      message: "Email cancelled successfully"
    });
  } catch (error) {
    console.error("Cancel email error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to cancel email"
    });
  }
}
