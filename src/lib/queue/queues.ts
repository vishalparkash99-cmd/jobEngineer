import { Queue, type JobsOptions } from "bullmq";
import IORedis from "ioredis";
import { env } from "@/lib/env";

export const QUEUE_NAMES = {
  discovery: "discovery",
  normalization: "normalization",
  matching: "matching",
  resume: "resume",
  coverLetter: "cover-letter",
  application: "application",
  followUp: "follow-up",
  scheduler: "scheduler",
} as const;

export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES];

const globalForQueue = globalThis as unknown as {
  jobEngineerRedis?: IORedis;
  jobEngineerQueues?: Map<string, Queue>;
};

export function getRedisConnection() {
  if (!globalForQueue.jobEngineerRedis) {
    const redis = new IORedis(env.redisUrl, {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
      lazyConnect: true,
      retryStrategy: (times) => Math.min(1000 * times, 10_000),
    });
    redis.on("error", (error) => {
      console.error("[redis]", error.message);
    });
    globalForQueue.jobEngineerRedis = redis;
  }
  return globalForQueue.jobEngineerRedis;
}

export function getQueue(name: QueueName): Queue {
  if (!globalForQueue.jobEngineerQueues) globalForQueue.jobEngineerQueues = new Map();
  let queue = globalForQueue.jobEngineerQueues.get(name);
  if (!queue) {
    queue = new Queue(name, { connection: getRedisConnection() });
    globalForQueue.jobEngineerQueues.set(name, queue);
  }
  return queue;
}

const DEFAULT_OPTS: JobsOptions = {
  attempts: 3,
  backoff: { type: "exponential", delay: 2000 },
  removeOnComplete: { count: 1000, age: 60 * 60 * 24 },
  removeOnFail: { count: 2000, age: 60 * 60 * 24 * 7 },
};

export async function enqueue(
  name: QueueName,
  jobName: string,
  data: Record<string, unknown>,
  options: JobsOptions = {},
) {
  const queue = getQueue(name);
  return queue.add(jobName, data, { ...DEFAULT_OPTS, ...options });
}

export async function enqueueDiscovery(userId: string, opts: { includeDemo?: boolean; query?: string; sources?: string[]; manual?: boolean } = {}) {
  return enqueue(
    QUEUE_NAMES.discovery,
    "discover",
    { userId, ...opts },
    { jobId: `discovery:${userId}:${Date.now()}`, priority: opts.manual ? 1 : 5 },
  );
}

export async function enqueueMatching(userId: string, jobIds: string[]) {
  if (jobIds.length === 0) return null;
  return enqueue(QUEUE_NAMES.matching, "match", { userId, jobIds }, { jobId: `match:${userId}:${Date.now()}` });
}

export async function enqueueDocumentGeneration(userId: string, jobId: string) {
  return enqueue(
    QUEUE_NAMES.resume,
    "generate",
    { userId, jobId },
    { jobId: `resume:${userId}:${jobId}` },
  );
}

export async function enqueueApplication(userId: string, applicationId: string, opts: { approved?: boolean; trigger?: "manual" | "automatic" } = {}) {
  return enqueue(
    QUEUE_NAMES.application,
    "submit",
    { userId, applicationId, ...opts },
    { jobId: `apply:${userId}:${applicationId}:${Date.now()}`, priority: opts.trigger === "manual" ? 1 : 5, attempts: 1 },
  );
}

export async function enqueueFollowUp(userId: string) {
  return enqueue(QUEUE_NAMES.followUp, "remind", { userId }, { jobId: `followup:${userId}:${Date.now()}` });
}

export async function queueDepths() {
  const names: QueueName[] = [
    QUEUE_NAMES.discovery,
    QUEUE_NAMES.normalization,
    QUEUE_NAMES.matching,
    QUEUE_NAMES.resume,
    QUEUE_NAMES.coverLetter,
    QUEUE_NAMES.application,
    QUEUE_NAMES.followUp,
  ];
  return Promise.all(
    names.map(async (name) => {
      try {
        const counts = await getQueue(name).getJobCounts("waiting", "active", "failed", "delayed");
        return { name, ...counts };
      } catch {
        return { name, waiting: 0, active: 0, failed: 0, delayed: 0 };
      }
    }),
  );
}
