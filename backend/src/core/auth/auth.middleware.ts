/**
 * Middleware de autenticación Supabase
 * Valida el JWT del header Authorization y obtiene el usuario
 */

import { Request, Response, NextFunction } from 'express';
import { supabase } from '../supabase/client';

const BEARER_PREFIX = 'Bearer ';

export async function authenticateUser(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith(BEARER_PREFIX)) {
    res.status(401).json({
      error: 'No autorizado',
      message: 'Se requiere header Authorization: Bearer <token>',
    });
    return;
  }

  const token = authHeader.slice(BEARER_PREFIX.length).trim();
  if (!token) {
    res.status(401).json({
      error: 'No autorizado',
      message: 'Token inválido o vacío',
    });
    return;
  }

  try {
    const { data, error } = await supabase.auth.getUser(token);

    if (error) {
      console.warn('[Auth] Error validando token:', error.message);
      res.status(401).json({
        error: 'No autorizado',
        message: 'Token inválido o expirado',
      });
      return;
    }

    if (!data?.user) {
      res.status(401).json({
        error: 'No autorizado',
        message: 'Usuario no encontrado',
      });
      return;
    }

    req.user = data.user;
    next();
  } catch (err) {
    console.error('[Auth] Error inesperado:', err);
    res.status(401).json({
      error: 'No autorizado',
      message: 'Error al validar autenticación',
    });
  }
}
