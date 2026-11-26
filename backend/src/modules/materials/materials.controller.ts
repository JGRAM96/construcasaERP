/**
 * Materials Catalog Controller
 * GET /materials/search?q=...
 */

import { Request, Response } from 'express';
import { searchMaterials } from './materials.service';
import { listMaterialOrderLinesOverview } from './materialsOverview.service';

export async function searchMaterialsHandler(
  req: Request,
  res: Response
): Promise<void> {
  const q = (req.query.q as string) ?? '';
  const materials = await searchMaterials(q, 10);
  res.json(materials);
}

export async function materialsOverviewHandler(
  req: Request,
  res: Response
): Promise<void> {
  const organizationId = req.organizationId;
  if (!organizationId) {
    res.status(403).json({
      error: 'Forbidden',
      message:
        'Debes pertenecer a una organización. Envía X-Organization-Id o únete a una organización.',
    });
    return;
  }
  const data = await listMaterialOrderLinesOverview(organizationId);
  res.json(data);
}
