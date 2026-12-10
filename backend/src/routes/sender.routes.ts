import { Router } from "express";

import {
  createSenderAccount,
  getSenderAccounts,
  updateSenderAccount
} from "../controllers/sender.controller";

import { requireAuth } from "../middleware/auth.middleware";

const router = Router();

// All sender-account endpoints require Google authentication.
router.use(requireAuth);

router.post("/", createSenderAccount);
router.get("/", getSenderAccounts);
router.patch("/:id", updateSenderAccount);

export default router;