
import { redisConnection } from "../config/redis";

export interface RateLimitResult {
  allowed: boolean;
  retryAfterMs: number;
  remaining: number;
  reason: "hourly_limit" | "minimum_delay" | null;
}

export async function checkAndConsumeRateLimit(
  senderAccountId: string,
  hourlyLimit: number,
  minDelayMs: number
): Promise<RateLimitResult> {
  const now = Date.now();
  const hourWindow = Math.floor(now / 3600000);
  const windowKey = `rate-limit:${senderAccountId}:${hourWindow}`;
  const delayKey = `rate-delay:${senderAccountId}`;

  const script = `
    local windowKey = KEYS[1]
    local delayKey = KEYS[2]

    local now = tonumber(ARGV[1])
    local hourlyLimit = tonumber(ARGV[2])
    local minDelayMs = tonumber(ARGV[3])

    local count = tonumber(redis.call("GET", windowKey) or "0")
    local lastSent = tonumber(redis.call("GET", delayKey) or "0")

    if count >= hourlyLimit then
      local retryAfter = 3600000 - (now % 3600000)
      return {0, retryAfter, 0, 1}
    end

    local nextAllowed = lastSent + minDelayMs

    if lastSent > 0 and now < nextAllowed then
      return {0, nextAllowed - now, hourlyLimit - count, 2}
    end

    redis.call("INCR", windowKey)
    redis.call("EXPIRE", windowKey, 7200)
    redis.call("SET", delayKey, now, "PX", 7200000)

    return {1, 0, hourlyLimit - count - 1, 0}
  `;

  const result = (await redisConnection.eval(
    script,
    2,
    windowKey,
    delayKey,
    now,
    hourlyLimit,
    minDelayMs
  )) as [number, number, number, number];

  const reason =
    result[3] === 1
      ? "hourly_limit"
      : result[3] === 2
        ? "minimum_delay"
        : null;

  return {
    allowed: result[0] === 1,
    retryAfterMs: result[1],
    remaining: result[2],
    reason
  };
}
