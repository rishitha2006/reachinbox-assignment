import "dotenv/config";

import { checkAndConsumeRateLimit } from "./services/rate-limit.service";
import { redisConnection } from "./config/redis";

async function testRateLimit() {
  const senderAccountId = `rate-limit-test-${Date.now()}`;
  const hourlyLimit = 2;
  const minDelayMs = 1000;

  const hourWindow = Math.floor(Date.now() / 3600000);
  const windowKey = `rate-limit:${senderAccountId}:${hourWindow}`;
  const delayKey = `rate-delay:${senderAccountId}`;

  try {
    console.log("\nTest 1: First email");
    const first = await checkAndConsumeRateLimit(
      senderAccountId,
      hourlyLimit,
      minDelayMs
    );
    console.log(first);

    console.log("\nTest 2: Immediate second email");
    const second = await checkAndConsumeRateLimit(
      senderAccountId,
      hourlyLimit,
      minDelayMs
    );
    console.log(second);

    if (second.allowed) {
      throw new Error("FAIL: Minimum delay was not enforced.");
    }

    console.log("\nWaiting for the minimum delay...");
    await new Promise((resolve) =>
      setTimeout(resolve, second.retryAfterMs + 100)
    );

    console.log("\nTest 3: Second email after waiting");
    const third = await checkAndConsumeRateLimit(
      senderAccountId,
      hourlyLimit,
      minDelayMs
    );
    console.log(third);

    console.log("\nTest 4: Third email after hourly limit reached");
    const fourth = await checkAndConsumeRateLimit(
      senderAccountId,
      hourlyLimit,
      minDelayMs
    );
    console.log(fourth);

    if (!first.allowed || !third.allowed || fourth.allowed) {
      throw new Error("FAIL: Hourly rate-limit test did not behave as expected.");
    }

    console.log("\nSUCCESS: Minimum delay and hourly limit tests passed.");
  } finally {
    await redisConnection.del(windowKey, delayKey);
    await redisConnection.quit();
  }
}

testRateLimit().catch((error) => {
  console.error("Rate-limit test failed:", error);
  process.exitCode = 1;
});