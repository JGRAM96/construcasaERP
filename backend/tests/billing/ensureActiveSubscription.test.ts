import { ensureActiveSubscription, hasSubscriptionAccess } from "../../src/core/plans/ensureActiveSubscription";

type MockReq = {
  method: string;
  originalUrl: string;
  organizationPlanContext?: NonNullable<Express.Request["organizationPlanContext"]>;
};

function baseContext(
  overrides: Partial<NonNullable<Express.Request["organizationPlanContext"]>> = {}
): NonNullable<Express.Request["organizationPlanContext"]> {
  return {
    organizationId: "org_test",
    planType: "BASIC" as NonNullable<Express.Request["organizationPlanContext"]>["planType"],
    billingPlanType: "BASIC" as NonNullable<Express.Request["organizationPlanContext"]>["billingPlanType"],
    definition: {
      maxProjects: 2,
      maxWorkers: 20,
      maxUsers: 2,
      maxOwnedOrganizations: 1,
      financialAccess: false,
      subcontractAccess: true,
      globalDashboard: false,
      contractGeneration: false,
      alerts: false,
    },
    usage: {
      projectCount: 0,
      payrollCount: 0,
      workerCount: 0,
      memberCount: 1,
      users: 1,
    },
    subscriptionStatus: null,
    stripeSubscriptionId: null,
    currentPeriodEnd: null,
    trialEndsAt: null,
    ...overrides,
  };
}

function runGate(req: MockReq) {
  const status = jest.fn().mockReturnThis();
  const json = jest.fn().mockReturnThis();
  const next = jest.fn();

  ensureActiveSubscription(
    req as never,
    { status, json } as never,
    next
  );

  return { status, json, next };
}

describe("ensureActiveSubscription", () => {
  it("permite escritura con suscripción Stripe active", () => {
    const ctx = baseContext({
      stripeSubscriptionId: "sub_test",
      subscriptionStatus: "active",
      trialEndsAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
    });

    expect(hasSubscriptionAccess(ctx)).toBe(true);

    const res = runGate({
      method: "POST",
      originalUrl: "/projects",
      organizationPlanContext: ctx,
    });

    expect(res.next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
  });

  it("bloquea escritura cuando hay suscripción vinculada pero status past_due", () => {
    const ctx = baseContext({
      stripeSubscriptionId: "sub_test",
      subscriptionStatus: "past_due",
      trialEndsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    expect(hasSubscriptionAccess(ctx)).toBe(false);

    const res = runGate({
      method: "POST",
      originalUrl: "/projects",
      organizationPlanContext: ctx,
    });

    expect(res.next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(402);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: "SUBSCRIPTION_REQUIRED",
        currentStatus: "past_due",
        readOnly: true,
      })
    );
  });

  it("permite escritura durante trial interno si no hay suscripción Stripe vinculada", () => {
    const ctx = baseContext({
      stripeSubscriptionId: null,
      subscriptionStatus: null,
      trialEndsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    expect(hasSubscriptionAccess(ctx)).toBe(true);

    const res = runGate({
      method: "PATCH",
      originalUrl: "/projects/proj_test",
      organizationPlanContext: ctx,
    });

    expect(res.next).toHaveBeenCalledTimes(1);
  });

  it("permite GET de lectura normal sin acceso activo", () => {
    const res = runGate({
      method: "GET",
      originalUrl: "/projects",
      organizationPlanContext: baseContext(),
    });

    expect(res.next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
  });

  it("bloquea GET de alto valor sin acceso activo", () => {
    const res = runGate({
      method: "GET",
      originalUrl: "/projects/proj_test/export-summary",
      organizationPlanContext: baseContext(),
    });

    expect(res.next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(402);
  });

  it("permite rutas de billing aunque no haya suscripción activa", () => {
    const res = runGate({
      method: "POST",
      originalUrl: "/billing/create-checkout-session",
      organizationPlanContext: baseContext(),
    });

    expect(res.next).toHaveBeenCalledTimes(1);
  });

  it("falla con 500 si falta ensureOrganizationPlan antes del gate", () => {
    const res = runGate({
      method: "POST",
      originalUrl: "/projects",
    });

    expect(res.next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ error: "Configuration error" })
    );
  });
});
