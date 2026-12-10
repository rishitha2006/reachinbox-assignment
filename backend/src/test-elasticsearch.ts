
import "dotenv/config";
import {
  elasticsearchClient,
  checkElasticsearchConnection
} from "./config/elasticsearch";

async function testElasticsearch() {
  try {
    const connected = await checkElasticsearchConnection();

    if (!connected) {
      throw new Error("Elasticsearch is not reachable.");
    }

    const info = await elasticsearchClient.info();

    console.log("Elasticsearch version:", info.version.number);
    console.log("SUCCESS: Elasticsearch connection test passed.");
  } finally {
    await elasticsearchClient.close();
  }
}

testElasticsearch().catch((error) => {
  console.error("Test failed:", error);
  process.exitCode = 1;
});
