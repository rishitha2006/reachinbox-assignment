
import { elasticsearchClient } from "../config/elasticsearch";

const EMAIL_INDEX = "reachinbox-emails";

export interface EmailIndexDocument {
  id: string;
  userId: string;
  senderAccountId: string;
  toEmail: string;
  subject: string;
  body: string;
  status: string;
  scheduledAt: Date;
  sentAt: Date | null;
  createdAt: Date;
}

export async function ensureEmailIndex(): Promise<void> {
  const exists = await elasticsearchClient.indices.exists({
    index: EMAIL_INDEX
  });

  if (!exists) {
    await elasticsearchClient.indices.create({
      index: EMAIL_INDEX,
      mappings: {
        properties: {
          id: { type: "keyword" },
          userId: { type: "keyword" },
          senderAccountId: { type: "keyword" },
          toEmail: { type: "keyword" },
          subject: {
            type: "text",
            fields: {
              keyword: { type: "keyword" }
            }
          },
          body: { type: "text" },
          status: { type: "keyword" },
          scheduledAt: { type: "date" },
          sentAt: { type: "date" },
          createdAt: { type: "date" }
        }
      }
    });

    console.log("Created Elasticsearch email index.");
  }
}

export async function indexEmail(
  email: EmailIndexDocument
): Promise<void> {
  await ensureEmailIndex();

  await elasticsearchClient.index({
    index: EMAIL_INDEX,
    id: email.id,
    document: email
  });

  console.log(`Email indexed successfully: ${email.id}`);
}

export async function deleteEmailFromIndex(
  emailId: string
): Promise<void> {
  await elasticsearchClient.delete({
    index: EMAIL_INDEX,
    id: emailId
  });
}

export async function indexEmailSafely(
  email: EmailIndexDocument
): Promise<void> {
  try {
    await indexEmail(email);
  } catch (error) {
    console.error(
      `Elasticsearch indexing failed for email ${email.id}:`,
      error
    );
  }
}

