import { prisma } from "@/lib/db";
import { requireApiUser, jsonError } from "@/lib/auth/guard";
import { applicationUpdateSchema } from "@/lib/validation";
import { updateApplicationStatus } from "@/lib/applications/service";

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireApiUser();
    const { id } = await ctx.params;
    const body = await request.json().catch(() => null);
    const parsed = applicationUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: "Invalid status update.", details: parsed.error.flatten() }, { status: 400 });
    }

    if (parsed.data.recruiterEmail !== undefined) {
      await prisma.application.updateMany({
        where: { id, userId: user.id },
        data: { recruiterEmail: parsed.data.recruiterEmail || null },
      });
    }

    const updated = await updateApplicationStatus({
      userId: user.id,
      applicationId: id,
      status: parsed.data.status,
      notes: parsed.data.notes,
      followUpAt: parsed.data.followUpAt ? new Date(parsed.data.followUpAt) : parsed.data.followUpAt === null ? null : undefined,
    });
    return Response.json({ application: updated });
  } catch (error) {
    return jsonError(error);
  }
}
