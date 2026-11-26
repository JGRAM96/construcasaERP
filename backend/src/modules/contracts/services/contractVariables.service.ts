/**
 * Contract Variables System
 *
 * 1. Parse contract templates for {{variable}} patterns
 * 2. Build variable map from worker, project, organization
 * 3. Replace variables dynamically
 * 4. Optional fields: if missing → empty string
 */

const VARIABLE_REGEX = /\{\{(.*?)\}\}/g;

/** Worker data for variable mapping */
export interface WorkerVariableSource {
  id?: string;
  name?: string;
  position?: string;
  weeklySalary?: number | string;
  rfc?: string | null;
  curp?: string | null;
  nss?: string | null;
  address?: string | null;
}

/** Project data for variable mapping */
export interface ProjectVariableSource {
  id?: string;
  name?: string;
  clientName?: string;
  location?: string | null;
}

/** Organization data for variable mapping */
export interface OrganizationVariableSource {
  id?: string;
  name?: string;
}

/** Options for building the variable map */
export interface BuildVariableMapOptions {
  worker?: WorkerVariableSource | null;
  project?: ProjectVariableSource | null;
  organization?: OrganizationVariableSource | null;
  /** Additional custom variables (override or extend) */
  custom?: Record<string, string>;
}

/**
 * Parses a contract template and extracts all {{variable}} placeholders.
 * @returns Array of unique variable names (without braces)
 */
export function parseTemplateVariables(template: string): string[] {
  const matches = [...template.matchAll(VARIABLE_REGEX)];
  const vars = matches.map((m) => m[1].trim()).filter(Boolean);
  return [...new Set(vars)];
}

/**
 * Builds a flat variable map from worker, project, organization.
 * All fields are optional; missing values become empty string.
 */
export function buildVariableMap(options: BuildVariableMapOptions): Record<string, string> {
  const map: Record<string, string> = {};

  const get = (val: unknown): string => {
    if (val === undefined || val === null) return '';
    return String(val).trim();
  };

  const { worker, project, organization, custom } = options;

  // Worker variables (flat names for labor contracts)
  if (worker) {
    map.nombre = get(worker.name);
    map.puesto = get(worker.position);
    map.salario = get(worker.weeklySalary);
    map.rfc = get(worker.rfc);
    map.curp = get(worker.curp);
    map.nss = get(worker.nss);
    // Prefixed
    map.worker_nombre = get(worker.name);
    map.worker_puesto = get(worker.position);
    map.worker_salario = get(worker.weeklySalary);
    map.worker_rfc = get(worker.rfc);
    map.worker_curp = get(worker.curp);
    map.worker_nss = get(worker.nss);
    // Labor clause variables (used in clauses)
    map.curp_trabajador = get(worker.curp);
    map.rfc_trabajador = get(worker.rfc);
    map.nss_trabajador = get(worker.nss);
    map.domicilio_trabajador = get(worker.address);
  }

  // Project variables
  if (project) {
    map.nombre_obra = get(project.name);
    map.obra_nombre = get(project.name);
    map.proyecto_nombre = get(project.name);
    map.client_name = get(project.clientName);
    map.nombre_cliente = get(project.clientName);
    map.direccion_obra = get(project.location);
    // Prefixed
    map.project_name = get(project.name);
    map.project_client = get(project.clientName);
    map.project_location = get(project.location);
  }

  // Organization variables
  if (organization) {
    map.nombre_empresa = get(organization.name);
    map.organization_name = get(organization.name);
    map.org_nombre = get(organization.name);
  }

  // Custom overrides
  if (custom) {
    for (const [key, value] of Object.entries(custom)) {
      map[key] = get(value);
    }
  }

  // Custom labor variables
  map.ciudad_contrato = get(custom?.ciudad_contrato);

  return map;
}

/**
 * Replaces all {{variable}} placeholders in a template with values from the map.
 * Missing variables → empty string (optional fields).
 */
export function replaceVariables(
  template: string,
  variableMap: Record<string, string>
): string {
  return template.replace(VARIABLE_REGEX, (_, key) => {
    const k = key.trim();
    const value = variableMap[k];
    return value !== undefined && value !== null ? String(value) : '';
  });
}

/**
 * Parse template, build map from sources, replace variables.
 * One-step convenience function.
 */
export function processTemplate(
  template: string,
  options: BuildVariableMapOptions
): string {
  const map = buildVariableMap(options);
  return replaceVariables(template, map);
}

export const contractVariablesService = {
  parseTemplateVariables,
  buildVariableMap,
  replaceVariables,
  processTemplate,
};
