import { OrganizationPlanType } from "@prisma/client";

const prismaMock = {
  organization: {
    findUnique: jest.fn(),
    update: jest.fn(),
  },
};

jest.mock("../../src/core/db/prisma", () => ({
  prisma: prismaMock,
}));

jest.mock("../../src/core/alerts/adminAlert", () => ({
  sendAdminAlert: jest.fn(),
}));

jest.mock("../../src/core/email/email.service", () => ({
  sendEmail: jest.fn(),
  escapeHtml: (v: string) => v,
  normalizeFrontendBaseUrl: () => "https://test.tuvia.mx",
}));

import {
  mapPriceIdToPlanType,
  syncOrganizationFromSubscriptionAfterCheckout,
} from "../../src/modules/billing/stripe.webhook";

const ENV_KEYS = [
  "STRIPE_PRICE_BASIC",
  "STRIPE_PRICE_BASIC_YEARLY",
  "STRIPE_PRICE_PRO",
  "STRIPE_PRICE_PRO_YEARLY",
  "STRIPE_PRICE_ENTERPRISE",
  "STRIPE_PRICE_ENTERPRISE_YEARLY",
  "STRIPE_SET_PENDING_REVIEW_ON_UNKNOWN_PRICE",
] as const;

const OLD_ENV = { ...process.env };

function resetStripePriceEnv() {
  for (const key of ENV_KEYS) {
    delete process.env[key];
  }
  process.env.STRIPE_PRICE_BASIC = "price_basic_month";
  process.env.STRIPE_PRICE_BASIC_YEARLY = "price_basic_year";
  process.env.STRIPE_PRICE_PRO = "price_pro_month";
  process.env.STRIPE_PRICE_PRO_YEARLY = "price_pro_year";
  process.env.STRIPE_PRICE_ENTERPRISE = "price_ent_month";
  process.env.STRIPE_PRICE_ENTERPRISE_YEARLY = "price_ent_year";
}

function subscription(priceId: string, status = "active") {
  return {
    id: "sub_test",
    status,
    customer: "cus_test",
    items: {
      data: [
        {
          id: "si_test",
          current_period_end: 1_800_000_000,
          price: {
            id: priceId,
            type: "recurring",
            recurring: { interval: "year" },
          },
        },
      ],
    },
  };
}

describe("Stripe price mapping and organization sync", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...OLD_ENV };
    resetStripePriceEnv();
    prismaMock.organization.findUnique.mockResolvedValue({
      subscriptionStatus: "canceled",
      stripePriceId: null,
      stripeSubscriptionId: null,
    });
  });

  afterAll(() => {
    process.env = OLD_ENV;
  });

  it.each([
    ["price_basic_month", OrganizationPlanType.BASIC],
    ["price_basic_year", OrganizationPlanType.BASIC],
    ["price_pro_month", OrganizationPlanType.PRO],
    ["price_pro_year", OrganizationPlanType.PRO],
    ["price_ent_month", OrganizationPlanType.ENTERPRISE],
    ["price_ent_year", OrganizationPlanType.ENTERPRISE],
  ])("mapea %s al plan %s", (priceId, expectedPlan) => {
    expect(mapPriceIdToPlanType(priceId)).toEqual({
      ok: true,
      planType: expectedPlan,
    });
  });

  it("reporta price desconocido sin caer en un plan por defecto", () => {
    expect(mapPriceIdToPlanType("price_unknown")).toEqual({
      ok: false,
      reason: "unknown_price",
      priceId: "price_unknown",
    });
  });

  it("sincroniza una suscripción anual PRO en Organization", async () => {
    await syncOrganizationFromSubscriptionAfterCheckout(
      { stripeEventId: "evt_test", stripeEventType: "checkout.session.completed" },
      {
        organizationId: "org_test",
        customerId: "cus_test",
        subscription: subscription("price_pro_year") as never,
      }
    );

    expect(prismaMock.organization.update).toHaveBeenCalledWith({
      where: { id: "org_test" },
      data: expect.objectContaining({
        planType: OrganizationPlanType.PRO,
        billingPendingReview: false,
        isTrial: false,
        trialEndsAt: null,
        stripeCustomerId: "cus_test",
        stripeSubscriptionId: "sub_test",
        stripePriceId: "price_pro_year",
        subscriptionStatus: "active",
        currentPeriodEnd: new Date(1_800_000_000 * 1000),
      }),
    });
  });

  it("marca billingPendingReview cuando Stripe paga un price no configurado", async () => {
    await syncOrganizationFromSubscriptionAfterCheckout(
      { stripeEventId: "evt_unknown", stripeEventType: "invoice.paid" },
      {
        organizationId: "org_test",
        customerId: "cus_test",
        subscription: subscription("price_not_in_env") as never,
      }
    );

    expect(prismaMock.organization.update).toHaveBeenCalledWith({
      where: { id: "org_test" },
      data: expect.objectContaining({
        billingPendingReview: true,
        stripeCustomerId: "cus_test",
        stripeSubscriptionId: "sub_test",
        stripePriceId: "price_not_in_env",
        subscriptionStatus: "active",
      }),
    });
    expect(prismaMock.organization.update.mock.calls[0][0].data.planType).toBeUndefined();
  });

  it("no reescribe Organization cuando el estado Stripe ya está sincronizado", async () => {
    prismaMock.organization.findUnique.mockResolvedValue({
      subscriptionStatus: "active",
      stripePriceId: "price_pro_year",
      stripeSubscriptionId: "sub_test",
    });

    await syncOrganizationFromSubscriptionAfterCheckout(
      { stripeEventId: "evt_noop", stripeEventType: "customer.subscription.updated" },
      {
        organizationId: "org_test",
        customerId: "cus_test",
        subscription: subscription("price_pro_year") as never,
      }
    );

    expect(prismaMock.organization.update).not.toHaveBeenCalled();
  });
});
