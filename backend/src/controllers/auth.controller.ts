
import { Request, Response } from "express";

import {
  createGoogleAuthUrl,
  consumeGoogleOAuthState,
  authenticateGoogleUser
} from "../services/google-auth.service";

import {
  createSession,
  destroySession
} from "../services/session.service";

const COOKIE_NAME = "reachinbox_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function getCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_TTL_MS
  };
}

function getFrontendUrl(): string {
  return process.env.FRONTEND_URL || "http://localhost:5173";
}

// GET /api/auth/google
export async function googleLogin(
  _req: Request,
  res: Response
): Promise<void> {
  try {
    const authUrl = await createGoogleAuthUrl();
    res.redirect(authUrl);
  } catch (error) {
    console.error("Google login error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to start Google login"
    });
  }
}

// GET /api/auth/google/callback
export async function googleCallback(
  req: Request,
  res: Response
): Promise<void> {
  try {
    if (typeof req.query.error === "string") {
      res.redirect(`${getFrontendUrl()}/login?error=google_login_cancelled`);
      return;
    }

    const code =
      typeof req.query.code === "string" ? req.query.code : "";

    const state =
      typeof req.query.state === "string" ? req.query.state : "";

    if (!code || !state) {
      res.status(400).send("Missing Google OAuth code or state");
      return;
    }

    const validState = await consumeGoogleOAuthState(state);

    if (!validState) {
      res.status(400).send("Invalid or expired OAuth state. Please try again.");
      return;
    }

    const user = await authenticateGoogleUser(code);
    const sessionId = await createSession(user.id);

    res.cookie(COOKIE_NAME, sessionId, getCookieOptions());

    res.redirect(`${getFrontendUrl()}/`);
  } catch (error) {
    console.error("Google OAuth callback error:", error);

    res.redirect(`${getFrontendUrl()}/login?error=google_auth_failed`);
  }
}

// GET /api/auth/me
export async function getCurrentUser(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.user) {
    res.status(401).json({
      success: false,
      message: "Not authenticated"
    });
    return;
  }

  res.status(200).json({
    success: true,
    data: req.user
  });
}

// POST /api/auth/logout
export async function logout(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const sessionId = req.cookies?.[COOKIE_NAME];

    if (sessionId) {
      await destroySession(sessionId);
    }

    res.clearCookie(COOKIE_NAME, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/"
    });

    res.status(200).json({
      success: true,
      message: "Logged out successfully"
    });
  } catch (error) {
    console.error("Logout error:", error);

    res.status(500).json({
      success: false,
      message: "Logout failed"
    });
  }
}
