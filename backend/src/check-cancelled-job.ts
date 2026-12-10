import "dotenv/config";
import { emailQueue } from "./queues/email.queue";
import { redisConnection } from "./config/redis";

async function checkCancelledJob() {
  const emailId = "cmxg8x6420001w5u4pdqiuvqa";
  const jobId = `email-${emailId}`;

  try {
    const job = await emailQueue.getJob(jobId);

    if (job) {
      console.log("Queue job still exists.");
      console.log("Job state:", await job.getState());
    } else {
      console.log("SUCCESS: BullMQ job was removed.");
    }
  } catch (error) {
    console.error("Verification error:", error);
  } finally {
    await emailQueue.close();
    await redisConnection.quit();
  }
}

checkCancelledJob();