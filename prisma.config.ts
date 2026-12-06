import dotenv from "dotenv";
import { defineConfig, env } from "prisma/config";

dotenv.config({ path: [".env.local", ".env"] });

export default defineConfig({
  schema: "prisma/backend/schema.prisma",
  migrations: {
    path: "prisma/backend/migrations",
  },
  datasource: {
    url: env("DATABASE_URL"),
  },
});
