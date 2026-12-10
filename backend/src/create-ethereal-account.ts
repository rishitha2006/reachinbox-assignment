import nodemailer from "nodemailer";

async function createAccount(): Promise<void> {
  const account = await nodemailer.createTestAccount();

  console.log("\nEthereal account created successfully!");
  console.log("SMTP_HOST:", account.smtp.host);
  console.log("SMTP_PORT:", account.smtp.port);
  console.log("SMTP_USER:", account.user);
  console.log("SMTP_PASSWORD:", account.pass);
}

createAccount().catch((error) => {
  console.error("Could not create Ethereal account:", error);
  process.exitCode = 1;
});