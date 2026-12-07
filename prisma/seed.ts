import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/auth/password";

const prisma = new PrismaClient();

async function main() {
  const email = (process.env.SEED_ADMIN_EMAIL || "admin@job-engineer.local").toLowerCase().trim();
  const password = process.env.SEED_ADMIN_PASSWORD || "ChangeMe123!";
  const name = "Job Engineer Admin";

  const existing = await prisma.user.findUnique({ where: { email } });
  const passwordHash = await hashPassword(password);

  const user = existing
    ? await prisma.user.update({
        where: { id: existing.id },
        data: { name: existing.name || name, role: "ADMIN" },
      })
    : await prisma.user.create({
        data: { email, name, passwordHash, role: "ADMIN" },
      });

  await prisma.appSettings.upsert({
    where: { userId: user.id },
    create: { userId: user.id },
    update: {},
  });

  await prisma.candidateProfile.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      fullName: name,
      email,
      skills: [],
      employmentTypes: [],
      preferredLocations: ["Mohali", "Remote"],
    },
    update: {},
  });

  console.log(`Seeded admin user: ${email}`);
  console.log(existing ? "Existing user kept; password was NOT changed." : `Temporary password: ${password}`);
  if (existing && process.env.SEED_ADMIN_PASSWORD) {
    console.log("To reset the password, delete the user or update it in the database.");
  }
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
