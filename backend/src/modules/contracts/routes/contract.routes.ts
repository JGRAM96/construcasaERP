/**
 * Contract Routes
 * Define los endpoints de la API de contratos
 */

import { Router } from 'express';
import {
  generateContract,
  generateContractFromTemplate,
  generateBulkContracts,
  getContractVariablesCatalog,
  listContracts,
  previewContract,
  downloadContractPdf,
  regenerateContract,
} from '../controllers/contract.controller';
import { templateUploadRoutes } from './templateUpload.routes';
import { authenticateUser } from '../../../core/auth/auth.middleware';
import { attachOrganizationId } from '../../../core/organizations/organization.middleware';
import { requirePermission } from '../../../core/middleware/requirePermission';
import { ensureOrganizationPlan } from '../../../core/plans/ensureUserPlan';
import { ensureActiveSubscription } from '../../../core/plans/ensureActiveSubscription';
import { planGuardContracts } from '../../../core/plans/planGuard';

const router = Router();

if (typeof listContracts !== 'function') {
  throw new Error(
    'listContracts is not a function. Check that it is exported from contract.controller.ts'
  );
}
if (typeof previewContract !== 'function') {
  throw new Error(
    'previewContract is not a function. Check that it is exported from contract.controller.ts'
  );
}
if (typeof generateContract !== 'function') {
  throw new Error(
    'generateContract is not a function. Check that it is exported from contract.controller.ts'
  );
}

/**
 * Templates personalizados: upload DOCX, guardar, listar
 * POST /contracts/templates/upload - Subir DOCX, retorna { html, variables }
 * POST /contracts/templates - Guardar plantilla
 * GET /contracts/templates - Listar plantillas de la organización
 */
router.use('/templates', templateUploadRoutes);

/**
 * GET /contracts/variables
 * Catálogo de variables para plantillas (worker, project, salary, dates).
 */
router.get(
  '/variables',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('contracts', 'canView'),
  getContractVariablesCatalog
);

/**
 * GET /contracts/:id/download?workerId=
 * Descarga / redirección al PDF (valida organización y trabajador).
 */
router.get(
  '/:id/download',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('contracts', 'canView'),
  downloadContractPdf
);

/**
 * GET /contracts
 * Lista los contratos de la organización (multi-tenant; requiere X-Organization-Id o membresía).
 */
router.get(
  '/',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('contracts', 'canView'),
  listContracts
);

/**
 * POST /contracts/preview
 * Retorna el texto del contrato como JSON (sin generar PDF).
 *
 * - Plantilla laboral/HTML: `{ template: string, workerId, projectId }` (org desde header).
 * - Ensamblado por tipo: mismo body que /generate (`contract_type`, `data`, …).
 * Response: { contractText: string }
 */
router.post(
  '/preview',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  planGuardContracts,
  requirePermission('contracts', 'canCreate'),
  previewContract
);

/**
 * POST /contracts/generate
 * Genera un contrato en PDF
 *
 * Body:
 * {
 *   contract_type: "precio_alzado" | "administracion" | "remodelacion",
 *   data: {
 *     nombre_cliente: string,
 *     nombre_contratista: string,
 *     direccion_obra: string,
 *     monto_contrato: string,
 *     fecha_inicio: string,
 *     fecha_termino: string
 *   }
 * }
 *
 * Response: PDF file
 */
router.post(
  '/generate',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  planGuardContracts,
  requirePermission('contracts', 'canCreate'),
  generateContract
);

/**
 * POST /contracts/generate-from-template
 * Plantilla custom (contract) + trabajador + obra asignada → PDF + registro (custom_template).
 */
router.post(
  '/generate-from-template',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  planGuardContracts,
  requirePermission('contracts', 'canCreate'),
  generateContractFromTemplate
);

/**
 * POST /contracts/bulk
 * Genera un PDF por trabajador; almacenamiento `contracts/{orgId}/{workerId}/{contractId}.pdf`.
 * Varios contratos: respuesta ZIP por defecto; `?zip=false` = solo primer PDF + cabecera `X-Contracts-Json`.
 * Body: { payrollId, workers[] | workerIds[], contractType?, templateId? }
 */
router.post(
  '/bulk',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  planGuardContracts,
  requirePermission('contracts', 'canCreate'),
  generateBulkContracts
);

/**
 * POST /contracts/regenerate/:id
 * Crea un NUEVO contrato (nuevo id, contractId, PDF) a partir de uno existente.
 * Body opcional: { formData?: object, selected_clause_codes?: string[] }
 * No modifica el registro ni el PDF originales.
 */
router.post(
  '/regenerate/:id',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  planGuardContracts,
  requirePermission('contracts', 'canCreate'),
  regenerateContract
);

export const contractRoutes = router;
