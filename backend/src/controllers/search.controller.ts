import { Request, Response } from "express";
import { z } from "zod";
import { searchEmails } from "../services/email-search.service";

const searchSchema = z.object({
  q: z.string().trim().min(1).max(200),
  status: z.enum(["SCHEDULED", "SENT"])
});

export async function searchEmailsController(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const userId = req.user?.id;

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required"
      });
      return;
    }

    const validation = searchSchema.safeParse({
      q: req.query.q,
      status: req.query.status
    });

    if (!validation.success) {
      res.status(400).json({
        success: false,
        message: "A valid search query and status are required",
        errors: validation.error.issues
      });
      return;
    }

    const { q, status } = validation.data;
    const emails = await searchEmails(userId, q, status);

    res.status(200).json({
      success: true,
      count: emails.length,
      data: emails
    });
  } catch (error) {
    console.error("Email search error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to search emails"
    });
  }
}
