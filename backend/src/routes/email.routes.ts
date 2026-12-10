import { Router } from "express";

import {
  scheduleEmail,
  scheduleBulkEmails,
  getScheduledEmails,
  getSentEmails,
  getEmailById,
  downloadEmailAttachment,
  cancelEmail
} from "../controllers/email.controller";

import { requireAuth } from "../middleware/auth.middleware";
import { uploadAttachments } from "../middleware/upload.middleware";

const router = Router();

// All email endpoints require Google authentication.
router.use(requireAuth);

router.post("/schedule", scheduleEmail);
router.post(
  "/schedule-bulk",
  uploadAttachments,
  scheduleBulkEmails
);

router.get("/scheduled", getScheduledEmails);
router.get("/sent", getSentEmails);
router.get("/:id/attachments/:index", downloadEmailAttachment);
router.get("/:id", getEmailById);
router.delete("/:id", cancelEmail);

export default router;

