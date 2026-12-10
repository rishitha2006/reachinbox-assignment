import { elasticsearchClient } from "../config/elasticsearch";
import { prisma } from "../config/prisma";

const EMAIL_INDEX = "reachinbox-emails";

interface EmailSearchDocument {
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

export async function searchEmails(
  userId: string,
  searchText: string,
  status: "SCHEDULED" | "SENT"
) {
  const result = await elasticsearchClient.search<EmailSearchDocument>({
    index: EMAIL_INDEX,
    size: 100,
    query: {
      bool: {
        filter: [
          { term: { userId } },
          { term: { status } }
        ],
        should: [
          {
            multi_match: {
              query: searchText,
              fields: ["subject", "body"],
              fuzziness: "AUTO"
            }
          },
          {
            match_phrase_prefix: {
              subject: searchText
            }
          },
          {
            match_phrase_prefix: {
              body: searchText
            }
          },
          {
            wildcard: {
              "subject.keyword": {
                value: `*${searchText}*`,
                case_insensitive: true
              }
            }
          },
          {
            wildcard: {
              toEmail: {
                value: `*${searchText}*`,
                case_insensitive: true
              }
            }
          }
        ],
        minimum_should_match: 1
      }
    },
    sort: [{ createdAt: { order: "desc" } }]
  });

  const hits = result.hits.hits.filter((hit): hit is typeof hit & { _id: string; _source: EmailSearchDocument } => Boolean(hit._id && hit._source));

  if (hits.length === 0) {
    return [];
  }

  // Verify status against the database to exclude stale Elasticsearch documents.
  const validEmails = await prisma.email.findMany({
    where: {
      id: { in: hits.map(hit => hit._id) },
      userId,
      status
    },
    select: {
      id: true
    }
  });

  const validIds = new Set(validEmails.map(email => email.id));

  return hits
    .filter(hit => validIds.has(hit._id))
    .map(hit => ({
      ...hit._source
    }));
}



