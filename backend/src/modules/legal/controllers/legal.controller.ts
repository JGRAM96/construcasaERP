/**
 * Controlador para el motor legal de cláusulas dinámicas
 */

import { Request, Response } from 'express';
import {
  getAvailableClauses,
  extractVariables,
  ContractType,
  ClientType,
} from '../services/legalEngine.service';
import { devVerbose, logAppError } from '../../../core/logging/logger';

function getReadableErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return 'Error desconocido';
}

const VALID_CONTRACT_TYPES: ContractType[] = [
  'precio_alzado',
  'administracion',
  'remodelacion',
  'obra_parcial',
  'servicios_tecnicos',
  'laboral_indefinido',
  'laboral_capacitacion',
  'laboral_determinado',
  'laboral_prueba',
  'laboral_temporada',
  'laboral_obra',
];

const VALID_CLIENT_TYPES: (ClientType | string)[] = [
  'persona_fisica',
  'persona_moral',
  '',
];

/**
 * GET /legal/options
 * Query: contractType, clientType
 * Retorna lista de cláusulas disponibles con estado (OBL, REC, COND, OPC)
 */
export async function getLegalOptions(req: Request, res: Response): Promise<void> {
  try {
    const contractType = (req.query.contractType as string)?.trim();
    const clientTypeRaw = (req.query.clientType as string)?.trim();

    if (!contractType) {
      res.status(400).json({
        error: 'Missing required parameter',
        message: 'contractType is required',
      });
      return;
    }

    if (!VALID_CONTRACT_TYPES.includes(contractType as ContractType)) {
      res.status(400).json({
        error: 'Invalid contractType',
        validValues: VALID_CONTRACT_TYPES,
      });
      return;
    }

    const clientType: ClientType =
      clientTypeRaw && VALID_CLIENT_TYPES.includes(clientTypeRaw)
        ? (clientTypeRaw as ClientType)
        : null;

    devVerbose('LEGAL OPTIONS REQUEST:', {
      contractType,
      clientType,
    });

    const options = await getAvailableClauses(
      contractType as ContractType,
      clientType
    );

    res.json(options);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    logAppError('LegalController.getLegalOptions', error);
    res.status(500).json({
      error: 'Error al obtener opciones legales',
      message,
    });
  }
}

/**
 * GET /legal/variables
 * Query: clauseCode
 * Retorna variables detectadas en el texto de la cláusula
 */
export async function getLegalVariables(req: Request, res: Response): Promise<void> {
  try {
    const clauseCode = (req.query.clauseCode as string)?.trim();

    if (!clauseCode) {
      res.status(400).json({
        error: 'Missing required parameter',
        message: 'clauseCode is required',
      });
      return;
    }

    const { prisma } = await import('../../../core/db/prisma');
    const clause = await prisma.clause.findUnique({
      where: { clauseCode },
    });

    if (!clause) {
      res.status(404).json({
        error: 'Clause not found',
        clauseCode,
      });
      return;
    }

    const variables = await extractVariables(clause.clauseText);

    res.json({ variables });
  } catch (error) {
    const message = getReadableErrorMessage(error);
    logAppError('LegalController.getLegalVariables', error);
    res.status(500).json({
      error: 'Error al obtener variables',
      message,
    });
  }
}
