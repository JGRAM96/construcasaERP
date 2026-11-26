/**
 * Unidad: membresía explícita usuario ↔ organización (base del header X-Organization-Id).
 */

const findFirst = jest.fn();

jest.mock("../../src/core/db/prisma", () => ({
  prisma: {
    organizationUser: { findFirst },
  },
}));

import { assertOrganizationAccess } from "../../src/core/organizations/organizationAccess";

describe("assertOrganizationAccess", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("devuelve null si no hay fila de membresía", async () => {
    findFirst.mockResolvedValue(null);
    await expect(
      assertOrganizationAccess("user-uuid", "org-uuid")
    ).resolves.toBeNull();
  });

  it("devuelve organizationId y role cuando existe membresía", async () => {
    findFirst.mockResolvedValue({
      organizationId: "org-uuid",
      role: "admin",
    });
    await expect(
      assertOrganizationAccess("user-uuid", "org-uuid")
    ).resolves.toEqual({
      organizationId: "org-uuid",
      role: "admin",
    });
  });
});
