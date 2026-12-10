
import "dotenv/config";

import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import cookieParser from "cookie-parser";

import { createBullBoard } from "@bull-board/api";
import { BullMQAdapter } from "@bull-board/api/bullMQAdapter";
import { ExpressAdapter } from "@bull-board/express";

import { emailQueue } from "./queues/email.queue";
import emailRoutes from "./routes/email.routes";
import searchRoutes from "./routes/search.routes";
import authRoutes from "./routes/auth.routes";
import slackRoutes from "./routes/slack.routes";
import senderRoutes from "./routes/sender.routes";

const app = express();

// Bull Board configuration
const serverAdapter = new ExpressAdapter();

serverAdapter.setBasePath("/admin/queues");

createBullBoard({
  queues: [new BullMQAdapter(emailQueue)],
  serverAdapter
});

// Security middleware
app.use(helmet());

// Cross-Origin Resource Sharing
app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:5173",
    credentials: true
  })
);

// Request parsing
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

// Cookie parsing for authentication sessions
app.use(cookieParser());

// HTTP request logging
app.use(morgan("dev"));

// Bull Board dashboard (development only)
app.use("/api/slack", slackRoutes);
app.use(
  "/admin/queues",
  (req, res, next) => {
    if (process.env.NODE_ENV === "production") {
      res.status(404).json({
        success: false,
        message: "Queue dashboard is disabled"
      });
      return;
    }

    next();
  },
  serverAdapter.getRouter()
);

// Google authentication routes
app.use("/api/auth", authRoutes);

// Email scheduling routes
app.use("/api/emails", emailRoutes);

// Email search routes
app.use("/api/search", searchRoutes);

// Sender account management routes
app.use("/api/senders", senderRoutes);

// API health check
app.get("/api/health", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "ReachInbox API is running",
    timestamp: new Date().toISOString()
  });
});

// Handle unknown routes
app.use((_req, res) => {
  res.status(404).json({
    success: false,
    message: "API route not found"
  });
});


export default app;
