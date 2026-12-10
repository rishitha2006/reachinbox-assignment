
import { Router } from "express";

import {
  googleLogin,
  googleCallback,
  getCurrentUser,
  logout
} from "../controllers/auth.controller";

import { requireAuth } from "../middleware/auth.middleware";

const router = Router();

router.get("/google", googleLogin);
router.get("/google/callback", googleCallback);

router.get("/me", requireAuth, getCurrentUser);
router.post("/logout", logout);

export default router;
