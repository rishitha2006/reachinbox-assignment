import multer from "multer";
import path from "path";
import fs from "fs";
import { randomUUID } from "crypto";

const uploadDirectory = path.resolve(process.cwd(), "uploads");

if (!fs.existsSync(uploadDirectory)) {
  fs.mkdirSync(uploadDirectory, { recursive: true });
}

const allowedExtensions = [
  ".pdf", ".doc", ".docx", ".xls", ".xlsx",
  ".csv", ".txt", ".png", ".jpg", ".jpeg"
];

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadDirectory);
  },
  filename: (_req, file, cb) => {
    const extension = path.extname(file.originalname).toLowerCase();
    cb(null, `${randomUUID()}${extension}`);
  }
});

export const uploadAttachments = multer({
  storage,
  limits: {
    files: 10,
    fileSize: 10 * 1024 * 1024
  },
  fileFilter: (_req, file, cb) => {
    const extension = path.extname(file.originalname).toLowerCase();

    if (!allowedExtensions.includes(extension)) {
      cb(new Error(`Unsupported attachment type: ${extension}`));
      return;
    }

    cb(null, true);
  }
}).array("attachments", 10);
