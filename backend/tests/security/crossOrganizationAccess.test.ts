/**
 * IDOR / multi-tenant: no acceso cruzado entre organizaciones.
 * Mocks: Prisma, auth JWT, plan/subscription/RBAC (solo probamos aislamiento por org).
 */

import request from "supertest";
import { testAuth } from "../testAuthState";

const prismaMock: Record<string, unknown> = {
  organizationUser: { findFirst: jest.fn(), findMany: jest.fn() },
  organization: { findUnique: jest.fn(), create: jest.fn() },
  user: { findUnique: jest.fn(), create: jest.fn() },
  project: { findFirst: jest.fn(), findMany: jest.fn(), count: jest.fn() },
  worker: { findFirst: jest.fn() },
  contract: { findMany: jest.fn(), findFirst: jest.fn() },
  financialMovement: { findMany: jest.fn() },
};

(prismaMock as { $transaction: jest.Mock }).$transaction = jest.fn(
  async (fn: (tx: typeof prismaMock) => Promise<unknown>) =>
    fn(prismaMock as typeof prismaMock)
);

jest.mock("../../src/core/db/prisma", () => ({
  prisma: prismaMock,
}));

jest.mock("../../src/core/auth/auth.middleware", () => ({
  authenticateUser: (req: any, _res: any, next: any) => {
    const { testAuth: ta } = require("../testAuthState") as typeof import("../testAuthState");
    req.user = { id: ta.userId, email: "qa-security@example.com" };
    next();
  },
}));

jest.mock("../../src/core/plans/ensureUserPlan", () => {
  const { OrganizationPlanType: Opt } = require("@prisma/client");
  const definition = {
    maxProjects: 10,
    maxWorkers: 200,
    maxUsers: 10,
    maxOwnedOrganizations: 999,
    financialAccess: true,
    subcontractAccess: true,
    globalDashboard: true,
    contractGeneration: true,
    alerts: true,
  };
  const fn = (req: any, res: any, next: any) => {
    const organizationId = req.organizationId;
    if (!organizationId) {
      res.status(400).json({
        error: "Validation error",
        message:
          "Se requiere organización. Envía X-Organization-Id o selecciona una organización.",
      });
      return;
    }
    req.organizationPlanContext = {
      organizationId,
      planType: Opt.PRO,
      billingPlanType: Opt.PRO,
      definition,
      usage: {
        projectCount: 0,
        payrollCount: 0,
        workerCount: 0,
        memberCount: 1,
        users: 1,
      },
      subscriptionStatus: "active",
      stripeSubscriptionId: "sub_test",
      currentPeriodEnd: null,
      trialEndsAt: null,
    };
    next();
  };
  return { ensureOrganizationPlan: fn, ensureUserPlan: fn };
});

jest.mock("../../src/core/plans/ensureActiveSubscription", () => ({
  ensureActiveSubscription: (_req: any, _res: any, next: any) => next(),
}));

jest.mock("../../src/core/middleware/requirePermission", () => ({
  requirePermission: () => (_req: any, _res: any, next: any) => next(),
  hasPermission: async () => true,
}));

jest.mock("../../src/core/plans/planGuard", () => {
  const pass = (_req: unknown, _res: unknown, next: any) => next();
  const passAsync = async (_req: unknown, _res: unknown, next: any) => next();
  return {
    planGuardContracts: passAsync,
    planGuardQuickContract: passAsync,
    planGuardProjectCapacity: pass,
    planGuardWorkerCapacity: pass,
    planGuardUserCapacity: pass,
    planGuardMemberCapacity: pass,
    planGuardFinancialAccess: pass,
    planGuardSubcontractAccess: pass,
    planGuardGlobalDashboard: pass,
  };
});

import { createApp } from "../../src/createApp";

const USER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORG_A = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const ORG_B = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const PROJECT_B = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const WORKER_B = "ffffffff-ffff-4fff-8fff-ffffffffffff";
const CONTRACT_B = "99999999-9999-4999-8999-999999999999";

function orgHeader(orgId: string) {
  return { "X-Organization-Id": orgId, Authorization: "Bearer test-token" };
}

describe("Cross-organization access (IDOR)", () => {
  const app = createApp();

  const pu = prismaMock.organizationUser as {
    findFirst: jest.Mock;
    findMany: jest.Mock;
  };
  const pp = prismaMock.project as { findFirst: jest.Mock };
  const pw = prismaMock.worker as { findFirst: jest.Mock };
  const pc = prismaMock.contract as { findFirst: jest.Mock; findMany: jest.Mock };
  const pfm = prismaMock.financialMovement as { findMany: jest.Mock };

  beforeEach(() => {
    jest.clearAllMocks();
    testAuth.userId = USER_A;

    pu.findFirst.mockImplementation(async (args: { where?: Record<string, string> }) => {
      const w = args?.where ?? {};
      if (w.userId === USER_A && w.organizationId === ORG_A) {
        return { organizationId: ORG_A, role: "admin" };
      }
      if (w.userId === USER_A && w.organizationId === ORG_B) {
        return null;
      }
      return null;
    });

    pu.findMany.mockResolvedValue([
      { organizationId: ORG_A, role: "admin", createdAt: new Date() },
    ]);

    pp.findFirst.mockResolvedValue(null);
    pw.findFirst.mockResolvedValue(null);
    pc.findFirst.mockResolvedValue(null);
    pc.findMany.mockResolvedValue([]);
    pfm.findMany.mockResolvedValue([]);
  });

  describe("X-Organization-Id / membresía", () => {
    it("403 cuando el usuario no pertenece a la organización del header", async () => {
      const res = await request(app)
        .get("/projects")
        .set(orgHeader(ORG_B));

      expect(res.status).toBe(403);
      expect(res.body.code).toBe("FORBIDDEN");
    });

    it("400 ORG_HEADER_REQUIRED cuando hay varias orgs y falta header explícito", async () => {
      pu.findMany.mockResolvedValueOnce([
        { organizationId: ORG_A, role: "admin", createdAt: new Date() },
        { organizationId: ORG_B, role: "member", createdAt: new Date() },
      ]);

      const res = await request(app)
        .get("/projects")
        .set({ Authorization: "Bearer test-token" });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe("ORG_HEADER_REQUIRED");
    });
  });

  describe("Recursos de otra organización (IDs válidos, distinto tenant)", () => {
    beforeEach(() => {
      pu.findMany.mockResolvedValue([
        { organizationId: ORG_A, role: "admin", createdAt: new Date() },
      ]);
    });

    it("404 GET /projects/:id si el proyecto no pertenece a la org activa", async () => {
      pp.findFirst.mockResolvedValue(null);

      const res = await request(app)
        .get(`/projects/${PROJECT_B}`)
        .set(orgHeader(ORG_A));

      expect(res.status).toBe(404);
      expect(pp.findFirst).toHaveBeenCalled();
    });

    it("404 GET /projects/:projectId/financial-movements si el proyecto no es de la org", async () => {
      pp.findFirst.mockResolvedValue(null);

      const res = await request(app)
        .get(`/projects/${PROJECT_B}/financial-movements`)
        .set(orgHeader(ORG_A));

      expect(res.status).toBe(404);
      expect(pfm.findMany).not.toHaveBeenCalled();
    });

    it("404 GET /workers/:id si el trabajador no pertenece a la org", async () => {
      const res = await request(app)
        .get(`/workers/${WORKER_B}`)
        .set(orgHeader(ORG_A));

      expect(res.status).toBe(404);
      expect(pw.findFirst).toHaveBeenCalled();
    });

    it("404 GET /contracts/:id/download si el contrato no pertenece a la org (y worker)", async () => {
      const res = await request(app)
        .get(`/contracts/${CONTRACT_B}/download`)
        .query({ workerId: WORKER_B })
        .set(orgHeader(ORG_A));

      expect(res.status).toBe(404);
      expect(pc.findFirst).toHaveBeenCalled();
    });

    it("listado de contratos filtra por organizationId de la petición", async () => {
      await request(app).get("/contracts").set(orgHeader(ORG_A));

      expect(pc.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ organizationId: ORG_A }),
        })
      );
    });
  });
});
