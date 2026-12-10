import "dotenv/config";

import { sendEmail } from "./services/email.service";

async function testEmail(): Promise<void> {
  try {
    const result = await sendEmail(
      "test@example.com",
      "ReachInbox SMTP Test",
      "Hello! This is a test email from ReachInbox using Nodemailer and Ethereal SMTP."
    );

    console.log("\nEmail accepted by Ethereal!");
    console.log("Message ID:", result.messageId);
    console.log("Preview URL:", result.previewUrl);
  } catch (error) {
    console.error("Email sending failed:", error);
  }
}

testEmail();