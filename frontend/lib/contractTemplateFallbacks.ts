/**
 * Alineado con backend `contractTemplateFallbacks.ts` (vista previa local).
 */

const GENERIC = "__________";

const BY_PATH: Record<string, string> = {
  "worker.name": "NOMBRE DEL TRABAJADOR",
  "worker.position": "PUESTO DEL TRABAJADOR",
  "worker.rfc": "RFC",
  "worker.curp": "CURP",
  "worker.nss": "NSS",
  "project.name": "NOMBRE DE LA OBRA",
  "project.clientName": "NOMBRE DEL CLIENTE",
  "project.location": "UBICACIÓN DE LA OBRA",
  "organization.name": "RAZÓN SOCIAL",
  "salary.daily": "SALARIO DIARIO",
  "salary.weekly": "SALARIO SEMANAL",
  "dates.today": "FECHA",
  "dates.start": "FECHA DE INICIO",
  "dates.end": "FECHA DE TÉRMINO",
  "dates.projectStart": "INICIO DE OBRA",
  "dates.assignmentDate": "FECHA DE ASIGNACIÓN",
  "dates.payrollWeekStart": "INICIO DE SEMANA DE NÓMINA",
  "payroll.weekStart": "INICIO SEMANA NÓMINA",
  "payroll.weekEnd": "FIN SEMANA NÓMINA",
};

const BY_ROOT: Record<string, string> = {
  worker: "DATO DEL TRABAJADOR",
  project: "DATO DE LA OBRA",
  organization: "DATO DE LA EMPRESA",
  salary: "DATO DE SALARIO",
  dates: "FECHA",
  payroll: "DATO DE NÓMINA",
};

export function semanticFallbackLocal(path: string[]): string {
  if (path.length === 0) return GENERIC;
  const key = path.join(".");
  return BY_PATH[key] ?? (path[0] && BY_ROOT[path[0]] ? BY_ROOT[path[0]]! : GENERIC);
}
