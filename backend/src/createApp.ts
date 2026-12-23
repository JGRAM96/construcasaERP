/**
 * Aplicación Express sin escuchar puerto (tests, scripts).
 */

import "express-async-errors"; // un error en un controlador async responde 500 en vez de tumbar el proceso
import cors from "cors";
import express from "express";
import { buildCorsOptions } from "./core/http/corsOptions";
import { requireSameOrigin } from "./core/http/csrf";
import { idempotency } from "./core/http/idempotency";
import { apiErrorHandler } from "./core/http/errorMiddleware";
import { authRouter } from "./core/auth/auth.routes";
import { contractRoutes } from "./modules/contracts/routes/contract.routes";
import { legalRoutes } from "./modules/legal/routes/legal.routes";
import { quickContractRoutes } from "./modules/quick-contract/routes/quickContract.routes";
import userRoutes from "./modules/user/routes/user.routes";
import { projectsRoutes } from "./modules/construction/projects/projects.routes";
import {
  projectOrdersRouter,
  ordersRouter,
} from "./modules/construction/material-orders/orders.routes";
import {
  projectWorkersRouter,
  workersRouter,
} from "./modules/construction/workers/workers.routes";
import { projectAttendanceRouter } from "./modules/construction/attendance/attendance.routes";
import {
  projectPayrollRouter,
  payrollRouter,
} from "./modules/construction/payroll/payroll.routes";
import { reportsRoutes } from "./modules/construction/reports/reports.routes";
import { organizationRoutes } from "./modules/organizations/routes/organizations.routes";
import { organizationByIdRoutes } from "./modules/organizations/routes/organizationById.routes";
import { organizationUsersRouter } from "./modules/organization/users/organization.users.routes";
import { invitationsRouter } from "./modules/organization/invitations/invitations.routes";
import { materialsRoutes } from "./modules/materials/materials.routes";
import { permissionsRouter } from "./modules/permissions/permissions.routes";
import { estimationsRouter } from "./modules/construction/estimations/estimations.routes";
import { residentRouter } from "./modules/construction/resident/resident.routes";
import {
  projectSubcontractsRouter,
  subcontractsRouter,
} from "./modules/construction/subcontracts/subcontracts.routes";
import { suppliersRouter } from "./modules/suppliers/suppliers.routes";
import { supplierPaymentsRouter } from "./modules/suppliers/supplierPayments.routes";
import { storageRouter } from "./modules/storage/storage.routes";
import { filesRouter } from "./modules/storage/files.routes";
import { exportRoutes } from "./modules/export/export.routes";
import { feedbackRoutes } from "./modules/feedback/feedback.routes";
import { PAYROLL_ENABLED } from "./core/config/internalMode";
import { authenticateUser } from "./core/auth/auth.middleware";
import { requirePlatformAdmin } from "./core/admin/requirePlatformAdmin";
import { adminRoutes } from "./modules/admin/admin.routes";

export function createApp(): express.Application {
  const app = express();
  const corsOptions = buildCorsOptions();

  /**
   * Preflight global antes de body parsers y routers (auth/RBAC viven en rutas).
   * `app.options("*")` no coincide con rutas como `/materials/overview`.
   */
  app.use((req, res, next) => {
    if (req.method !== "OPTIONS") {
      return next();
    }
    cors(corsOptions)(req, res, (err?: unknown) => {
      if (err) {
        if (!res.headersSent) {
          res.status(200).end();
        }
        return;
      }
      if (!res.headersSent) {
        next();
      }
    });
  });

  app.use(cors(corsOptions));
  app.options("*", cors(corsOptions));

  app.use(requireSameOrigin());

  // Solo JSON: un formulario de otra página no puede producir un cuerpo válido.
  // Un archivo de 10 MB en base64 ocupa ~13.4 MB.
  app.use(express.json({ limit: "15mb" }));
  app.use(idempotency());

  app.get("/health", (_req, res) => {
    res.json({ status: "ok", service: "construcasa-erp" });
  });

  app.use("/auth", authRouter);
  app.use("/contracts", contractRoutes);
  app.use("/legal", legalRoutes);
  app.use("/quick-contract", quickContractRoutes);
  app.use("/user", userRoutes);
  app.use("/projects", estimationsRouter);
  app.use("/projects", residentRouter);
  app.use("/projects", projectsRoutes);
  app.use("/projects", projectWorkersRouter);
  app.use("/projects", projectOrdersRouter);
  app.use("/projects", projectAttendanceRouter);
  if (PAYROLL_ENABLED) app.use("/projects", projectPayrollRouter);
  app.use("/projects", projectSubcontractsRouter);
  app.use("/subcontracts", subcontractsRouter);
  app.use("/workers", workersRouter);
  app.use("/orders", ordersRouter);
  if (PAYROLL_ENABLED) app.use("/payroll", payrollRouter);
  app.use("/reports", reportsRoutes);
  app.use("/organizations", organizationRoutes);
  app.use("/organization", invitationsRouter);
  app.use("/organization", organizationUsersRouter);
  app.use("/organization", organizationByIdRoutes);
  app.use("/materials", materialsRoutes);
  app.use("/permissions", permissionsRouter);
  app.use("/suppliers", suppliersRouter);
  app.use("/supplier-payments", supplierPaymentsRouter);
  app.use("/storage", storageRouter);
  app.use("/files", filesRouter);
  app.use("/export", exportRoutes);
  app.use("/admin", authenticateUser, requirePlatformAdmin, adminRoutes);
  app.use("/feedback", feedbackRoutes);

  app.use(apiErrorHandler);

  return app;
}
