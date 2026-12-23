import { Router } from "express";
import { prisma } from "../db/prisma";
import { asyncHandler } from "../http/errorMiddleware";
import { authenticateUser } from "./auth.middleware";

export const authRouter = Router();

/** GET /auth/me — quién soy. 401 sin identidad, 403 USER_NOT_ALLOWED sin permiso. */
authRouter.get(
  "/me",
  authenticateUser,
  asyncHandler(async (req, res) => {
    const { id, email } = req.user!;
    const row = await prisma.user.findUnique({
      where: { id },
      select: { name: true },
    });
    res.setHeader("Cache-Control", "private, no-store");
    res.json({ user: { id, email, name: row?.name ?? null } });
  })
);
