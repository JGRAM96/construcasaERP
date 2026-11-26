/**
 * Texto de relleno cuando un token {{a.b.c}} no tiene valor en el contexto.
 * Prioridad: coincidencia exacta por ruta → placeholder genérico.
 */

const GENERIC_GAP = "__________";

const BY_PATH_KEY: Record<string, string> = {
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
  "payroll.status": "ESTADO NÓMINA",
};

/** Primer segmento → etiqueta genérica si no hay clave exacta */
const BY_ROOT: Record<string, string> = {
  worker: "DATO DEL TRABAJADOR",
  project: "DATO DE LA OBRA",
  organization: "DATO DE LA EMPRESA",
  salary: "DATO DE SALARIO",
  dates: "FECHA",
  payroll: "DATO DE NÓMINA",
};

export function semanticFallbackForTemplatePath(path: string[]): string {
  if (path.length === 0) return GENERIC_GAP;
  const key = path.join(".");
  const exact = BY_PATH_KEY[key];
  if (exact) return exact;
  const root = path[0];
  if (root && BY_ROOT[root]) return BY_ROOT[root];
  return GENERIC_GAP;
}
