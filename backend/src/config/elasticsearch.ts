
import "dotenv/config";
import { Client } from "@elastic/elasticsearch";

const node = process.env.ELASTICSEARCH_NODE || "http://localhost:9200";

export const elasticsearchClient = new Client({
  node
});

export async function checkElasticsearchConnection(): Promise<boolean> {
  try {
    const health = await elasticsearchClient.cluster.health();

    console.log("Elasticsearch connected successfully.");
    console.log("Cluster status:", health.status);

    return true;
  } catch (error) {
    console.error("Elasticsearch connection failed:", error);
    return false;
  }
}
