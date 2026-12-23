/**
 * Constructor de Contratos de Obra México
 * Aplicación principal - Express Server
 */

import "dotenv/config";
import "./core/auth/checkEnvOnBoot";

import { createApp } from "./createApp";
import { prisma } from "./core/db/prisma";
import {
  runSystemRawQueryAsync,
} from "./core/db/rawSqlScope";
import { bootstrapSystem } from "./system/bootstrapSystem";
import { readAuthConfig } from "./core/auth/authConfig";
import { logAppError, logStartupInfo } from "./core/logging/logger";

const app = createApp();
const PORT = Number(process.env.PORT) || 10000;
/** En modo dev no hay identificación: solo se atiende a esta misma computadora. */
const HOST = readAuthConfig().config?.mode === "dev" ? "127.0.0.1" : "0.0.0.0";

async function startServer() {
  try {
    await bootstrapSystem();
  } catch (err) {
    logAppError("startup.bootstrap", err);
    /** Sin base o catálogos completos no se atiende: Docker reinicia y vuelve a intentar. */
    process.exit(1);
  }

  app.listen(PORT, HOST, async () => {
    logStartupInfo(`listening on ${HOST}:${PORT}`);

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
