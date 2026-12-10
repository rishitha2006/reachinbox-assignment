
import { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../config/prisma";

function getAuthenticatedUserId(req: Request): string | null {
  return req.user?.id ?? null;
}

const createSenderSchema = z.object({
  email: z.string().email(),
  displayName: z.string().max(100).optional(),
  hourlyLimit: z.number().int().min(1).max(10000).optional(),
  minDelayMs: z.number().int().min(0).max(3600000).optional()
});

const updateSenderSchema = z.object({
  email: z.string().email().optional(),
  displayName: z.string().max(100).nullable().optional(),
  hourlyLimit: z.number().int().min(1).max(10000).optional(),
  minDelayMs: z.number().int().min(0).max(3600000).optional(),
  isActive: z.boolean().optional()
}).refine(data => Object.keys(data).length > 0, {
  message: "At least one field must be provided"
});

// Create sender account
export async function createSenderAccount(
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

    const validation = createSenderSchema.safeParse(req.body);

    if (!validation.success) {
      res.status(400).json({
        success: false,
        message: "Invalid sender account data",
        errors: validation.error.issues
      });
      return;
    }

    const sender = await prisma.senderAccount.create({
      data: {
        userId,
        ...validation.data
      }
    });

    res.status(201).json({
      success: true,
      message: "Sender account created successfully",
      data: sender
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      res.status(409).json({
        success: false,
        message: "This sender email is already registered"
      });
      return;
    }

    console.error("Create sender account error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to create sender account"
    });
  }
}

// List the authenticated user's sender accounts
export async function getSenderAccounts(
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

    const senders = await prisma.senderAccount.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" }
    });

    res.status(200).json({
      success: true,
      data: senders
    });
  } catch (error) {
    console.error("Get sender accounts error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to retrieve sender accounts"
    });
  }
}

// Update a sender account owned by the authenticated user
export async function updateSenderAccount(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const userId = getAuthenticatedUserId(req);
    const id = req.params.id;

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required"
      });
      return;
    }

    if (typeof id !== "string" || !id) {
      res.status(400).json({
        success: false,
        message: "Valid sender account ID is required"
      });
      return;
    }

    const validation = updateSenderSchema.safeParse(req.body);

    if (!validation.success) {
      res.status(400).json({
        success: false,
        message: "Invalid sender account update",
        errors: validation.error.issues
      });
      return;
    }

    const existingSender = await prisma.senderAccount.findFirst({
      where: { id, userId }
    });

    if (!existingSender) {
      res.status(404).json({
        success: false,
        message: "Sender account not found"
      });
      return;
    }

    const sender = await prisma.senderAccount.update({
      where: { id },
      data: validation.data
    });

    res.status(200).json({
      success: true,
      message: "Sender account updated successfully",
      data: sender
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      res.status(409).json({
        success: false,
        message: "This sender email is already registered"
      });
      return;
    }

    console.error("Update sender account error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to update sender account"
    });
  }
}
