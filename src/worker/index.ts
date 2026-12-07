import "dotenv/config";
import { Worker, type Job } from "bullmq";
import { QUEUE_NAMES, getQueue, getRedisConnection } from "@/lib/queue/queues";
import {
  handleApplication,
  handleCoverLetter,
  handleDiscovery,
  handleFollowUp,
  handleMatching,
  handleNormalization,
  handleResumeGeneration,
  handleScheduler,
} from "@/lib/queue/handlers";

const connection = getRedisConnection();

const workers: Worker[] = [];

function createWorker(
  name: string,
  handler: (job: Job) => Promise<unknown>,
  concurrency = 1,
) {
  const worker = new Worker(name, handler, {
    connection,
    concurrency,
    lockDuration: 120_000,
  });
  worker.on("completed", (job) => {
    console.log(`[worker:${name}] completed ${job.id} (${job.name})`);
  });
  worker.on("failed", (job, error) => {
    console.error(`[worker:${name}] failed ${job?.id} (${job?.name}): ${error.message}`);
  });
  worker.on("error", (error) => {
    console.error(`[worker:${name}] error: ${error.message}`);
  });
  workers.push(worker);
  return worker;
}

createWorker(QUEUE_NAMES.discovery, handleDiscovery, 1);
createWorker(QUEUE_NAMES.normalization, handleNormalization, 2);
createWorker(QUEUE_NAMES.matching, handleMatching, 2);
createWorker(QUEUE_NAMES.resume, handleResumeGeneration, 1);
createWorker(QUEUE_NAMES.coverLetter, handleCoverLetter, 2);
createWorker(QUEUE_NAMES.application, handleApplication, 1);
createWorker(QUEUE_NAMES.followUp, handleFollowUp, 1);
createWorker(QUEUE_NAMES.scheduler, handleScheduler, 1);

async function registerSchedules() {
  if (process.env.DISABLE_SCHEDULER === "true") {
    console.log("[worker] scheduler disabled via DISABLE_SCHEDULER");
    return;
  }
  try {
    const scheduler = getQueue(QUEUE_NAMES.scheduler);
    await scheduler.upsertJobScheduler(
      "job-engineer-hourly-tick",
      { every: 60 * 60 * 1000 },
      { name: "tick", data: {}, opts: { removeOnComplete: { count: 50 } } },
    );
    console.log("[worker] hourly scheduler registered");
  } catch (error) {
    console.error("[worker] could not register scheduler", error);
  }
}

let shuttingDown = false;
async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[worker] ${signal} received, closing workers...`);
  await Promise.all(workers.map((worker) => worker.close().catch(() => undefined)));
  await connection.quit().catch(() => undefined);
  console.log("[worker] shutdown complete");
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

console.log("[worker] Job Engineer workers started");
void registerSchedules();
