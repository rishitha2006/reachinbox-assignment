import "dotenv/config";

import { prisma } from "./config/prisma";
import { emailQueue } from "./queues/email.queue";
import { redisConnection } from "./config/redis";

async function checkStatus() {
  const emailId = "cmxg6c4760001w5ig13qs81dv";
  const jobId = `email-${emailId}`;

  try {
    const email = await prisma.email.findUnique({
      where: { id: emailId }
    });

    const job = await emailQueue.getJob(jobId);

    console.log("\nDATABASE EMAIL RECORD:");
    console.log(email);

    console.log("\nBULLMQ JOB DETAILS:");

    if (job) {
      console.log({
        id: job.id,
        state: await job.getState(),
        attemptsMade: job.attemptsMade,
        processedOn: job.processedOn,
        finishedOn: job.finishedOn,
        returnValue: job.returnvalue,
        failedReason: job.failedReason
      });
    } else {
      console.log("Job not found");
    }
  } finally {
    await emailQueue.close();
    await redisConnection.quit();
    await prisma.$disconnect();
  }
}

checkStatus().catch(console.error);