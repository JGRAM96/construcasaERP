/**
 * Servicio de plantillas de contrato
 * Busca plantillas por tipo de contrato (construcción o laboral)
 */

import { prisma } from '../../../core/db/prisma';

function isLaborContractType(contractType: string): boolean {
  return contractType.startsWith('laboral_');
}

/**
 * Busca una plantilla de contrato por su contractType
 * Usa ContractTemplate para construcción, ContractTemplateLaboral para laboral
 * @param contractType - Tipo de contrato (precio_alzado, administracion, laboral_indefinido, etc.)
 * @returns La plantilla encontrada o null si no existe
 */
export async function getTemplateByContractType(
  contractType: string
): Promise<{ id: string; templateName: string; contractType: string; clauseCodes: string[] } | null> {
  if (isLaborContractType(contractType)) {
    const template = await prisma.contractTemplateLaboral.findUnique({
      where: { contractType },
    });
    return template;
  }
  const template = await prisma.contractTemplate.findUnique({
    where: { contractType },
  });
  return template;
}

export const templateService = {
  getTemplateByContractType,
};
