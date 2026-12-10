
import "dotenv/config";

import { prisma } from "../config/prisma";
import {
  ensureEmailIndex,
  indexEmail,
  EmailIndexDocument
} from "../services/elasticsearch.service";

async function backfillEmails(): Promise<void> {
  let totalIndexed = 0;
  let totalFailed = 0;
  const batchSize = 500;
  let skip = 0;

  try {
    console.log("Starting PostgreSQL to Elasticsearch backfill...");

    // Make sure the Elasticsearch index exists.
    await ensureEmailIndex();

    while (true) {
      // Fetch emails in batches to avoid loading everything at once.
      const emails = await prisma.email.findMany({
        orderBy: { id: "asc" },
        skip,
        take: batchSize
      });

      if (emails.length === 0) {
        break;
      }

      console.log(`Processing ${emails.length} emails...`);

      for (const email of emails) {
        const document: EmailIndexDocument = {
          id: email.id,
          userId: email.userId,
          senderAccountId: email.senderAccountId,
          toEmail: email.toEmail,
          subject: email.subject,
          body: email.body,
          status: email.status,
          scheduledAt: email.scheduledAt,
          sentAt: email.sentAt,
          createdAt: email.createdAt
        };

        try {
          // Using the PostgreSQL email ID prevents duplicate documents.
          await indexEmail(document);
          totalIndexed++;
        } catch (error) {
          totalFailed++;
          console.error(`Failed to index email ${email.id}:`, error);
        }
      }

      skip += emails.length;
    }

    console.log("\n========== BACKFILL SUMMARY ==========");
    console.log("Successfully indexed:", totalIndexed);
    console.log("Failed:", totalFailed);
    console.log("Total processed:", totalIndexed + totalFailed);
    console.log("======================================");
  } catch (error) {
    console.error("Backfill failed:", error);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

backfillEmails().catch(console.error);
