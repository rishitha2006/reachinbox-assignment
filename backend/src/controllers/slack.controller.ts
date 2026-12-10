
import { Request, Response } from "express";
import {
  createSlackAuthUrl,
  completeSlackOAuth,
  getSlackConnection,
  disconnectSlack
} from "../services/slack-oauth.service";

const frontendUrl =
  process.env.FRONTEND_URL || "http://localhost:5173";

// GET /api/slack/connect
export async function connectSlack(
  req: Request,
  res: Response
): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: "Authentication required"
      });
      return;
    }

    const authUrl = await createSlackAuthUrl(req.user.id);
    res.redirect(authUrl);
  } catch (error) {
    console.error("Slack connect error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to start Slack connection"
    });
  }
}

// GET /api/slack/callback
export async function slackCallback(
  req: Request,
  res: Response
): Promise<void> {
  try {
    if (typeof req.query.error === "string") {
      res.redirect(`${frontendUrl}/settings?slack=cancelled`);
      return;
    }

    const code =
      typeof req.query.code === "string" ? req.query.code : "";

    const state =
      typeof req.query.state === "string" ? req.query.state : "";

    if (!code || !state) {
      res.redirect(`${frontendUrl}/settings?slack=failed`);
      return;
    }

    await completeSlackOAuth(code, state);

    res.redirect(`${frontendUrl}/settings?slack=connected`);
  } catch (error) {
    console.error("Slack callback error:", error);
    res.redirect(`${frontendUrl}/settings?slack=failed`);
  }
}

// GET /api/slack/status
export async function slackStatus(
  req: Request,
  res: Response
): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: "Authentication required"
      });
      return;
    }

    const connection = await getSlackConnection(req.user.id);

    res.status(200).json({
      success: true,
      connected: Boolean(connection),
      data: connection
    });
  } catch (error) {
    console.error("Slack status error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to retrieve Slack connection"
    });
  }
}

// DELETE /api/slack/disconnect
export async function slackDisconnect(
  req: Request,
  res: Response
): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: "Authentication required"
      });
      return;
    }

    await disconnectSlack(req.user.id);

    res.status(200).json({
      success: true,
      message: "Slack disconnected successfully"
    });
  } catch (error) {
    console.error("Slack disconnect error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to disconnect Slack"
    });
  }
}
