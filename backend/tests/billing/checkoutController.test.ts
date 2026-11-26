const prismaMock = {
  organization: {
    findUnique: jest.fn(),
  },
  user: {
    findUnique: jest.fn(),
  },
};

const createCheckoutSessionMock = jest.fn();
const retrieveSubscriptionMock = jest.fn();
const listSubscriptionsMock = jest.fn();

jest.mock("../../src/core/db/prisma", () => ({
  prisma: prismaMock,
}));

jest.mock("../../src/modules/billing/stripe.service", () => ({
  createCheckoutSession: (...args: unknown[]) => createCheckoutSessionMock(...args),
  createCustomerPortalSession: jest.fn(),
  updateSubscriptionPlan: jest.fn(),
  getSubscriptionPrimaryBillingInterval: jest.fn(() => "month"),
  stripe: {
    subscriptions: {
      list: (...args: unknown[]) => listSubscriptionsMock(...args),
      retrieve: (...args: unknown[]) => retrieveSubscriptionMock(...args),
    },
    checkout: {
      sessions: {
        retrieve: jest.fn(),
      },
    },
  },
}));

jest.mock("../../src/modules/billing/stripe.webhook", () => ({
  getOrganizationIdFromMetadata: jest.fn(),
  syncOrganizationFromSubscriptionAfterCheckout: jest.fn(),
}));

import { createCheckoutSessionHandler } from "../../src/modules/billing/billing.controller";

const OLD_ENV = { ...process.env };

function mockReq(overrides: Record<string, unknown> = {}) {
  return {
    organizationId: "org_test",
    role: "owner",
    user: { id: "user_test", email: "owner@test.tuvia.mx" },
    body: { tier: "pro" },
    organizationPlanContext: {
      organizationId: "org_test",
      subscriptionStatus: null,
    },
    ...overrides,
  };
}

function mockRes() {
  return {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  } as unknown as Express.Response & {
    status: jest.Mock;
    json: jest.Mock;
  };
}

describe("createCheckoutSessionHandler", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...OLD_ENV };
    process.env.STRIPE_PRICE_BASIC = "price_basic_month";
    process.env.STRIPE_PRICE_PRO = "price_pro_month";
    process.env.STRIPE_PRICE_ENTERPRISE = "price_ent_month";
    process.env.STRIPE_PRICE_BASIC_YEARLY = "price_basic_year";
    process.env.STRIPE_PRICE_PRO_YEARLY = "price_pro_year";
    process.env.STRIPE_PRICE_ENTERPRISE_YEARLY = "price_ent_year";

    prismaMock.organization.findUnique
      .mockResolvedValueOnce({ stripeSubscriptionId: null })
      .mockResolvedValueOnce({ stripeCustomerId: null });
    listSubscriptionsMock.mockResolvedValue({ data: [] });
    retrieveSubscriptionMock.mockResolvedValue({ status: "canceled" });
    createCheckoutSessionMock.mockResolvedValue("https://checkout.stripe.test/session");
  });

  afterAll(() => {
    process.env = OLD_ENV;
  });

  it("crea checkout anual usando el price yearly del tier solicitado", async () => {
    const req = mockReq({ body: { tier: "pro", billingInterval: "year" } });
    const res = mockRes();

    await createCheckoutSessionHandler(req as never, res as never);

    expect(createCheckoutSessionMock).toHaveBeenCalledWith({
      organizationId: "org_test",
      priceId: "price_pro_year",
      userEmail: "owner@test.tuvia.mx",
      trialDays: undefined,
    });
    expect(res.json).toHaveBeenCalledWith({
      url: "https://checkout.stripe.test/session",
    });
  });

  it("devuelve 503 claro cuando falta el price anual requerido", async () => {
    delete process.env.STRIPE_PRICE_ENTERPRISE_YEARLY;
    const req = mockReq({ body: { tier: "enterprise", billingInterval: "year" } });
    const res = mockRes();

    await createCheckoutSessionHandler(req as never, res as never);

    expect(createCheckoutSessionMock).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: "STRIPE_CONFIG",
        message: "STRIPE_PRICE_ENTERPRISE_YEARLY no está configurado en el servidor",
      })
    );
  });

  it("bloquea checkout si la organización ya tiene suscripción active", async () => {
    const req = mockReq({
      organizationPlanContext: {
        organizationId: "org_test",
        subscriptionStatus: "active",
      },
    });
    const res = mockRes();

    await createCheckoutSessionHandler(req as never, res as never);

    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ code: "ALREADY_SUBSCRIBED" })
    );
  });

  it("bloquea checkout para roles operativos no administradores", async () => {
    const req = mockReq({ role: "residente" });
    const res = mockRes();

    await createCheckoutSessionHandler(req as never, res as never);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(createCheckoutSessionMock).not.toHaveBeenCalled();
  });

  it("valida trialDays antes de crear la sesión", async () => {
    const req = mockReq({ body: { tier: "enterprise", trialDays: 0 } });
    const res = mockRes();

    await createCheckoutSessionHandler(req as never, res as never);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        message: "trialDays debe ser un entero >= 1",
      })
    );
  });
});
