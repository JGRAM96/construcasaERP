/**
 * Extracción y clasificación de placeholders {{...}} (alineado con backend).
 */

/** Misma lógica que `templateVariableSanitize.ts` en el backend. */
export function sanitizeTemplateVariable(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/\u00a0/g, " ")
    .replace(/\s*\.\s*/g, ".")
    .trim();
}

export function extractTemplateVariableKeysFromHtml(html: string): string[] {
  const matches = [...html.matchAll(/\{\{(.*?)\}\}/g)];
  const vars = matches
    .map((m) => sanitizeTemplateVariable(m[1] ?? ""))
    .filter(Boolean);
  return [...new Set(vars)];
}

export type VariableClassification = {
  valid: string[];
  unknown: string[];
};

export function classifyExtractedVariables(
  extracted: string[],
  canonicalKeys: Set<string>,
  acceptedAliasKeys: Set<string>
): VariableClassification {
  const valid: string[] = [];
  const unknown: string[] = [];
  for (const raw of extracted) {
    const key = raw.trim();
    if (!key) continue;
    if (canonicalKeys.has(key) || acceptedAliasKeys.has(key)) {
      valid.push(key);
    } else {
      unknown.push(key);
    }
  }
  return {
    valid: [...new Set(valid)].sort(),
    unknown: [...new Set(unknown)].sort(),
  };
}
