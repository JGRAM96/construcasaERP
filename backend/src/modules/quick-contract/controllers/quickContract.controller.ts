/**
 * Controlador para Contrato Rápido (Modo 1)
 * Sistema independiente basado en plantillas.
 * NO modifica el motor dinámico (/legal, /contracts).
 */

import { Request, Response } from 'express';
import { prisma } from '../../../core/db/prisma';
import { quickContractService } from '../services/quickContract.service';
import { pdfService } from '../../pdf/services/pdf.service';
import { saveContractWithFolio } from '../../contracts/services/contracts.service';
import { devVerbose, logAppError } from '../../../core/logging/logger';

function getReadableErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return 'Error desconocido';
}

function buildQuickComparableData(formData: Record<string, string>): string {
  return JSON.stringify(formData);
}

/**
 * GET /quick-contract/form
 * Devuelve campos del formulario ordenados por step.
 */
export async function getQuickContractForm(
  _req: Request,
  res: Response
): Promise<void> {
  try {
    const form = await quickContractService.getQuickContractForm();
    res.json(form);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    logAppError('QuickContract.getForm', error);
    res.status(500).json({
      error: 'Error al obtener el formulario',
      message,
    });
  }
}

/**
 * POST /quick-contract/preview
 * Body: { data: Record<string, string> }
 * Devuelve contractText.
 */
export async function previewQuickContract(
  req: Request,
  res: Response
): Promise<void> {
  try {
    devVerbose('CONTROLLER EXECUTED', req.originalUrl);
    devVerbose('REQUEST BODY', req.body);
    const data = (req.body.data ?? req.body) as Record<string, string>;
    const { contractText } = await quickContractService.assembleQuickContract(
      data ?? {}
    );
    res.json({ contractText });
  } catch (error) {
    const message = getReadableErrorMessage(error);
    logAppError('QuickContract.preview', error);
    res.status(500).json({
      error: 'Error al generar la vista previa',
      message,
    });
  }
}

/**
 * POST /quick-contract/generate
 * Body: { data: Record<string, string> }
 * Genera PDF usando el mismo motor actual.
 */
export async function generateQuickContract(
  req: Request,
  res: Response
): Promise<void> {
  try {
    devVerbose('CONTROLLER EXECUTED', req.originalUrl);
    devVerbose('REQUEST BODY', req.body);
    const data = (req.body.data ?? req.body) as Record<string, string>;

    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'No autorizado', message: 'Usuario no autenticado' });
      return;
    }

    const organizationId = req.organizationId;
    if (!organizationId) {
      res.status(400).json({
        error: 'Validation error',
        message:
          'Se requiere organización activa. Envía X-Organization-Id o selecciona una organización.',
      });
      return;
    }

    const quickData = data ?? {};
    const latest = await prisma.contract.findFirst({
      where: {
        organizationId,
        contractType: 'quick_contract',
      },
      orderBy: { createdAt: 'desc' },
    });
    if (latest?.formData) {
      const fd = latest.formData;
      if (typeof fd === 'object' && fd !== null && !Array.isArray(fd)) {
        const prev = buildQuickComparableData(fd as Record<string, string>);
        const next = buildQuickComparableData(quickData);
        if (prev === next) {
          console.log('QUICK IDEMPOTENCY HIT', {
            contractId: latest.contractId,
            organizationId,
          });
          res.json({
            success: true,
            contract: latest,
            reused: true,
          });
          return;
        }
      }
    }

    const { contractText } = await quickContractService.assembleQuickContract(
      quickData
    );

    const pdfBuffer = await pdfService.generateFromHtml(contractText);

    await prisma.user.upsert({
      where: { id: userId },
      create: {
        id: userId,
        email: req.user!.email ?? '',
      },
      update: { email: req.user!.email ?? '' },
    });

    const { contractId } = await saveContractWithFolio({
      organizationId,
      pathPrefix: organizationId,
      pdfBuffer,
      persist: (contractId, storageUrl) =>
        prisma.contract.create({
          data: {
            contractId,
            contractType: 'quick_contract',
            formData: quickData as object,
            contractText,
            pdfPath: storageUrl,
            userId,
            organizationId,
          },
        }),
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${contractId}.pdf"`
    );
    res.setHeader('X-Contract-Id', contractId);
    res.send(pdfBuffer);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    logAppError('QuickContract.generate', error);
    res.status(500).json({
      error: 'Error al generar el PDF',
      message,
    });
  }
}
