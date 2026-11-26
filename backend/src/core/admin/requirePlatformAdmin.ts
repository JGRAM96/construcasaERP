import { Request, Response, NextFunction } from "express";
import { prisma } from "../db/prisma";
import { logAppError } from "../logging/logger";

/**
 * Requiere JWT válido (authenticateUser) y `User.isPlatformAdmin === true` en BD.
 */
export async function requirePlatformAdmin(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const userId = req.user?.id;
  if (!userId) {
    res.status(401).json({
      error: "No autorizado",
      message: "Se requiere autenticación",
    });
    return;
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { isPlatformAdmin: true },
    });
    if (!user || user.isPlatformAdmin !== true) {
      res.status(403).json({
        error: "Forbidden",
        message: "Se requieren permisos de administrador de plataforma",
      });
      return;
    }
    next();
  } catch (e) {
    logAppError("requirePlatformAdmin", e, { userId });
    res.status(500).json({
      error: "Error interno",
      message: "No se pudo verificar el acceso de administrador",
    });
  }
}
