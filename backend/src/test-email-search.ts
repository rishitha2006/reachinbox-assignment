
import "dotenv/config";

import { searchEmails } from "./services/email-search.service";
import { ensureEmailIndex } from "./services/elasticsearch.service";
import { elasticsearchClient } from "./config/elasticsearch";

async function testSearch(): Promise<void> {
  try {
    console.log("Creating/checking Elasticsearch index...");

    await ensureEmailIndex();

    const exists = await elasticsearchClient.indices.exists({
      index: "reachinbox-emails"
    });

    console.log("Index exists:", exists);
    console.log("\nTesting email search...");

    const results = await searchEmails(
      "cmxg32wp60000w5ichyqcsa92",
      "test",
      "SCHEDULED"
    );

    console.log("\nSearch results:", results);
    console.log("SUCCESS: Email search test completed.");
  } catch (error) {
    console.error("\nDETAILED ELASTICSEARCH ERROR:");

    if (
      error &&
      typeof error === "object" &&
      "meta" in error
    ) {
      const elasticError = error as {
        meta?: {
          body?: unknown;
          statusCode?: number;
        };
      };

      console.log("Status:", elasticError.meta?.statusCode);

      console.log(
        "Error details:",
        JSON.stringify(elasticError.meta?.body, null, 2)
      );
    } else {
      console.error(error);
    }
  } finally {
    await elasticsearchClient.close();
  }
}

testSearch().catch(console.error);

