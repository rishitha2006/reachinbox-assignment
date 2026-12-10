import "dotenv/config";

import { emailQueue } from "./queues/email.queue";
import { redisConnection } from "./config/redis";

async function inspectQueue() {
  try {
    const counts = await emailQueue.getJobCounts(
  "wait",
  "active",
  "delayed",
  "failed",
  "completed"
);

    console.log("Queue job counts:");
    console.log(counts);

    const job = await emailQueue.getJob(
      "email-cmxg32ws00004w5icfuw2g8ys"
    );

    if (job) {
      console.log("\nTest job found!");
      console.log("Job ID:", job.id);
      console.log("Job state:", await job.getState());
      console.log("Attempts made:", job.attemptsMade);
      console.log("Job data:", job.data);
    } else {
      console.log("\nTest job not found in the queue.");
    }
  } catch (error) {
    console.error("Queue inspection failed:", error);
  } finally {
    await emailQueue.close();
    await redisConnection.quit();
  }
}

inspectQueue();