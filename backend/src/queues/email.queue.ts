import { Queue } from "bullmq";
import { redisConnection } from "../config/redis";

export interface EmailJobData {
  emailId: string;
  userId: string;
  senderAccountId: string;
}

export const emailQueue = new Queue<EmailJobData>("email-queue", {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: "exponential",
      delay: 5000
    },
    removeOnComplete: {
      age: 86400,
      count: 10000
    },
    removeOnFail: false
  }
});