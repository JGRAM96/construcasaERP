/**
 * Exportación de informes (PDF) por organización activa (header X-Organization-Id o primera membresía).
 */

import { Request, Response } from 'express';
import { generateOrganizationPdfBuffer } from '../../services/export/exportPdf.service';

/**
 * GET /export/pdf
 * Content-Type: application/pdf
 */
export async function exportOrganizationPdf(req: Request, res: Response): Promise<void> {
  try {
    const organizationId = req.organizationId;
    if (!organizationId) {
      res.status(400).json({
        error: 'Bad request',
        message: 'No se pudo determinar la organización',
      });
      return;
    }

    const result = await generateOrganizationPdfBuffer(organizationId);
    if (!result) {
      res.status(404).json({ error: 'Not found', message: 'Organización no encontrada' });
      return;
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
    res.setHeader('Content-Length', String(result.buffer.length));
    res.send(result.buffer);
  } catch (error) {
    console.error('[exportOrganizationPdf]', error);
    res.status(500).json({
      error: 'Error al generar PDF',
      message: error instanceof Error ? error.message : 'Error desconocido',
    });
  }
}
