import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  // Optional so `prisma generate` works without a database configured.
  datasource: process.env["DATABASE_URL"] ? { url: process.env["DATABASE_URL"] } : {},
});
