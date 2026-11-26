import { PrismaClient } from "@prisma/client";
import { registerOrganizationScopeMiddleware } from "./prismaOrganizationMiddleware";
import { registerRawQueryGuard } from "./prismaRawQueryGuard";

const globalForPrisma = global as unknown as { prisma: PrismaClient };

export const prisma =
  globalForPrisma.prisma ||
  new PrismaClient({
    log: ["error"],
  });

registerOrganizationScopeMiddleware(prisma);
registerRawQueryGuard(prisma);

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
