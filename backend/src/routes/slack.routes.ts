
import { Router } from "express";
import {
  connectSlack,
  slackCallback,
  slackStatus,
  slackDisconnect
} from "../controllers/slack.controller";
import { requireAuth } from "../middleware/auth.middleware";

const router = Router();

// OAuth callback is validated using its one-time Redis state.
router.get("/callback", slackCallback);

// All other Slack operations require Google authentication.
router.use(requireAuth);

router.get("/connect", connectSlack);
router.get("/status", slackStatus);
router.delete("/disconnect", slackDisconnect);

export default router;
