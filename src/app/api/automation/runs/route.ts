import { NextResponse } from "next/server";
import { requireApiUser, jsonError } from "@/lib/auth/guard";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireApiUser();
    const [runs, tasks] = await Promise.all([
      prisma.automationRun.findMany({
        where: { userId: user.id },
        orderBy: { startedAt: "desc" },
        take: 20,
        include: { application: { include: { job: { select: { title: true, company: true } } } } },
      }),
      prisma.taskRun.findMany({
        where: { userId: user.id },
        orderBy: { startedAt: "desc" },
        take: 20,
      }),
    ]);
    return NextResponse.json({ runs, tasks });
  } catch (error) {
    return jsonError(error);
  }
}
