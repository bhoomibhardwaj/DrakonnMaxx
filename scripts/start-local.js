const hasDbConfig = Boolean(
  process.env.MYSQLHOST || process.env.DB_HOST || process.env.DATABASE_HOST,
);

if (!process.env.SKIP_DB && !hasDbConfig) {
  process.env.SKIP_DB = "true";
}

if (!process.env.PORT) {
  process.env.PORT = "3000";
}

await import("../src/server.js");
