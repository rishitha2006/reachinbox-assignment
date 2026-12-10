
import { Router } from "express";
import { searchEmailsController } from "../controllers/search.controller";
import { requireAuth } from "../middleware/auth.middleware";

const router = Router();

router.get("/", requireAuth, searchEmailsController);

export default router;
