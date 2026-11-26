export type ContractFromTemplatePayload =
  | {
      ok: true;
      templateId: string;
      workerId: string;
      projectId: string;
    }
  | {
      ok: false;
      message: string;
    };

const MAX_ID_LENGTH = 120;

function readRequiredId(
  body: Record<string, unknown>,
  field: 'templateId' | 'workerId' | 'projectId'
): string | null {
  const value = body[field];
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_ID_LENGTH) return null;
  return trimmed;
}

export function validateContractFromTemplatePayload(
  rawBody: unknown
): ContractFromTemplatePayload {
  const body =
    rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)
      ? (rawBody as Record<string, unknown>)
      : null;

  if (!body) {
    return {
      ok: false,
      message: 'Payload inválido. Se requieren templateId, workerId y projectId.',
    };
  }

  const templateId = readRequiredId(body, 'templateId');
  const workerId = readRequiredId(body, 'workerId');
  const projectId = readRequiredId(body, 'projectId');

  if (!templateId || !workerId || !projectId) {
    return {
      ok: false,
      message: 'Se requieren templateId, workerId y projectId como texto no vacío.',
    };
  }

  return {
    ok: true,
    templateId,
    workerId,
    projectId,
  };
}
