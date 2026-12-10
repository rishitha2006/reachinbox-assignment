import "dotenv/config";

import { emailQueue } from "./queues/email.queue";
import { redisConnection } from "./config/redis";

async function testQueue(): Promise<void> {
  try {
    const job = await emailQueue.add(
      "queue-test",
      {
        emailId: "test-email-001",
        userId: "test-user-001",
        senderAccountId: "test-sender-001"
      },
      {
        jobId: "reachinbox-queue-test-001",
        removeOnComplete: true
      }
    );

    console.log("Test job added successfully!");
    console.log("Job ID:", job.id);
  } finally {
    await emailQueue.close();
    await redisConnection.quit();
  }
}

testQueue().catch((error) => {
  console.error("Queue test failed:", error);
  process.exitCode = 1;
});