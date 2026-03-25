import { execSync } from "node:child_process";
import path from "node:path";

process.env.NODE_ENV = "test";
process.env.DATABASE_URL ??= "postgresql://sofram@localhost:55432/sofram?schema=public";
process.env.JWT_ACCESS_SECRET ??= "test-access-secret-123456";
process.env.JWT_REFRESH_SECRET ??= "test-refresh-secret-123456";
process.env.CLIENT_BASE_URL ??= "http://localhost:5173";

const serverRoot = path.resolve(__dirname, "../..");

beforeAll(async () => {
  execSync("npx prisma migrate reset --force --skip-generate --skip-seed --schema prisma/schema.prisma", {
    cwd: serverRoot,
    env: process.env,
    stdio: "ignore"
  });

  execSync("npx tsx prisma/seed.ts", {
    cwd: serverRoot,
    env: process.env,
    stdio: "ignore"
  });
});

afterAll(async () => {
  const { prisma } = await import("../../src/prisma");
  await prisma.$disconnect();
});
