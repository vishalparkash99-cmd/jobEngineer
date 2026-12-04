import { prisma } from "@/lib/db";
import type { AiProvider } from "@prisma/client";

type LogInput = {
  userId: string;
  type: string;
  message: string;
  level?: "info" | "warn" | "error" | "success";
  meta?: Record<string, unknown>;
  jobId?: string;
  applicationId?: string;
};

export async function logActivity(input: LogInput) {
  try {
    await prisma.activityLog.create({
      data: {
        userId: input.userId,
        type: input.type,
        message: input.message,
        level: input.level ?? "info",
        meta: input.meta ? (input.meta as object) : undefined,
        jobId: input.jobId,
        applicationId: input.applicationId,
      },
    });
  } catch (error) {
    console.error("[activity] failed to persist log", error);
  }
}

export async function recordAiUsage(input: {
  userId: string;
  provider: AiProvider;
  model: string;
  operation: string;
  inputTokens?: number | null;
  outputTokens?: number | null;
}) {
  const prompt = input.inputTokens ?? 0;
  const completion = input.outputTokens ?? 0;
  try {
    await prisma.aiUsage.create({
      data: {
        userId: input.userId,
        provider: input.provider,
        model: input.model,
        operation: input.operation,
        promptTokens: prompt,
        completionTokens: completion,
        totalTokens: prompt + completion,
      },
    });
  } catch (error) {
    console.error("[ai] failed to record usage", error);
  }
}

export async function recordTaskStart(input: {
  userId?: string | null;
  queue: string;
  taskId?: string;
  meta?: Record<string, unknown>;
}) {
  try {
    return await prisma.taskRun.create({
      data: {
        userId: input.userId ?? undefined,
        queue: input.queue,
        taskId: input.taskId,
        status: "running",
        meta: input.meta ? (input.meta as object) : undefined,
      },
    });
  } catch {
    return null;
  }
}

export async function recordTaskFinish(
  id: string | null,
  status: "completed" | "failed",
  error?: string,
) {
  if (!id) return;
  try {
    await prisma.taskRun.update({
      where: { id },
      data: { status, error, finishedAt: new Date() },
    });
  } catch {
    // best effort
  }
}
