/**
 * Constructor de Contratos de Obra México
 * Aplicación principal - Express Server
 */

import "dotenv/config";

import { createApp } from "./createApp";
import { prisma } from "./core/db/prisma";
import {
  runSystemRawQueryAsync,
} from "./core/db/rawSqlScope";
import { bootstrapSystem } from "./system/bootstrapSystem";
import { logAppError, logStartupInfo } from "./core/logging/logger";

const app = createApp();
const PORT = Number(process.env.PORT) || 10000;

async function startServer() {
  try {
    await bootstrapSystem();
  } catch (err) {
    logAppError("startup.bootstrap", err);
  }

  app.listen(PORT, "0.0.0.0", async () => {
    logStartupInfo(`listening on 0.0.0.0:${PORT}`);

    async function testDatabase() {
      try {
        await runSystemRawQueryAsync(async () => {
          await prisma.$queryRawUnsafe("SELECT 1");
        });
        logStartupInfo("database connection ok");
      } catch (error) {
        logAppError("startup.database", error);
      }
    }
    await testDatabase();
  });
}

startServer();

export default app;
