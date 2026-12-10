
import { Request, Response, NextFunction } from "express";
import { getSessionUser } from "../services/session.service";
import { prisma } from "../config/prisma";

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        name: string;
        email: string;
        avatar: string | null;
      };
    }
  }
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const sessionId = req.cookies?.reachinbox_session;

    if (!sessionId) {
      res.status(401).json({
        success: false,
        message: "Authentication required"
      });
      return;
    }

    const userId = await getSessionUser(sessionId);

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Session expired. Please log in again."
      });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        avatar: true
      }
    });

    if (!user) {
      res.status(401).json({
        success: false,
        message: "User account not found"
      });
      return;
    }

    req.user = user;
    next();
  } catch (error) {
    console.error("Authentication middleware error:", error);

    res.status(500).json({
      success: false,
      message: "Authentication check failed"
    });
  }
}
