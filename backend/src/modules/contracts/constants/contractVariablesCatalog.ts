/**
 * Fuente única de verdad para variables de plantillas de contrato (notación con puntos).
 * Los alias legados solo existen en runtime (buildVariableMap); no se exponen en la API de catálogo.
 */

export type ContractVariableDefinition = {
  key: string;
  label: string;
  category: string;
  example: string;
};

/**
 * Lista canónica para UI y validación (GET /contracts/variables).
 */
export const CONTRACT_VARIABLE_DEFINITIONS: ContractVariableDefinition[] = [
  // Trabajador
  {
    key: "worker.name",
    label: "Nombre del trabajador",
    category: "Trabajador",
    example: "Juan Pérez García",
  },
  {
    key: "worker.position",
    label: "Puesto o cargo",
    category: "Trabajador",
    example: "Oficial de albañilería",
  },
  {
    key: "worker.rfc",
    label: "RFC",
    category: "Trabajador",
    example: "XAXX010101000",
  },
  {
    key: "worker.curp",
    label: "CURP",
    category: "Trabajador",
    example: "XAXX010101HDFXXX01",
  },
  {
    key: "worker.nss",
    label: "NSS",
    category: "Trabajador",
    example: "12345678901",
  },
  // Obra
  {
    key: "project.name",
    label: "Nombre de la obra",
    category: "Obra",
    example: "Residencial Los Pinos",
  },
  {
    key: "project.clientName",
    label: "Nombre del cliente de la obra",
    category: "Obra",
    example: "Cliente S.A.",
  },
  {
    key: "project.location",
    label: "Ubicación / dirección de la obra",
    category: "Obra",
    example: "León, Gto.",
  },
  // Empresa
  {
    key: "organization.name",
    label: "Razón social de la empresa",
    category: "Empresa",
    example: "Constructora Demo S.A. de C.V.",
  },
  // Salario
  {
    key: "salary.daily",
    label: "Salario diario",
    category: "Salario",
    example: "571.43",
  },
  {
    key: "salary.weekly",
    label: "Salario semanal",
    category: "Salario",
    example: "4000",
  },
  // Fechas (el motor ya devuelve texto largo en español en PDF)
  {
    key: "dates.today",
    label: "Fecha de hoy",
    category: "Fechas",
    example: "17 de abril de 2026",
  },
  {
    key: "dates.start",
    label: "Fecha de inicio contractual",
    category: "Fechas",
    example: "15 de enero de 2025",
  },
  {
    key: "dates.end",
    label: "Fecha de término (fin de semana de nómina)",
    category: "Fechas",
    example: "19 de abril de 2026",
  },
  {
    key: "dates.projectStart",
    label: "Inicio de obra",
    category: "Fechas",
    example: "1 de enero de 2025",
  },
  {
    key: "dates.assignmentDate",
    label: "Fecha de asignación a la obra",
    category: "Fechas",
    example: "10 de enero de 2025",
  },
  {
    key: "dates.payrollWeekStart",
    label: "Inicio de semana de nómina",
    category: "Fechas",
    example: "14 de abril de 2026",
  },
  // Nómina
  {
    key: "payroll.weekStart",
    label: "Inicio de semana (nómina)",
    category: "Nómina",
    example: "14 de abril de 2026",
  },
  {
    key: "payroll.weekEnd",
    label: "Fin de semana (nómina)",
    category: "Nómina",
    example: "19 de abril de 2026",
  },
  {
    key: "payroll.status",
    label: "Estado de la nómina",
    category: "Nómina",
    example: "closed",
  },
  {
    key: "payroll.item.daysWorked",
    label: "Días trabajados (ítem)",
    category: "Nómina",
    example: "6",
  },
  {
    key: "payroll.item.amount",
    label: "Importe del ítem",
    category: "Nómina",
    example: "2400.00",
  },
  // Formulario / overrides
  {
    key: "fecha_inicio",
    label: "Fecha de inicio (override)",
    category: "Formulario",
    example: "15 de enero de 2025",
  },
  {
    key: "fecha_termino",
    label: "Fecha de término (override)",
    category: "Formulario",
    example: "15 de julio de 2026",
  },
  {
    key: "duracion_prueba",
    label: "Duración periodo de prueba",
    category: "Formulario",
    example: "30 días",
  },
  {
    key: "duracion_capacitacion",
    label: "Duración capacitación",
    category: "Formulario",
    example: "3 meses",
  },
  {
    key: "ciudad_contrato",
    label: "Ciudad donde se firma",
    category: "Formulario",
    example: "León, Gto.",
  },
];

/** Conjunto de claves canónicas (incluye rutas con puntos). */
export const CANONICAL_VARIABLE_KEYS = new Set(
  CONTRACT_VARIABLE_DEFINITIONS.map((d) => d.key)
);

/**
 * Alias legados → resolución en buildVariableMap (no exponer en catálogo UI).
 */
export const CONTRACT_VARIABLE_ALIASES: Record<string, string> = {
  nombre: "worker.name",
  nombre_trabajador: "worker.name",
  puesto: "worker.position",
  salario: "salary.weekly",
  rfc: "worker.rfc",
  curp: "worker.curp",
  nss: "worker.nss",
  nombre_obra: "project.name",
  obra_nombre: "project.name",
  proyecto_nombre: "project.name",
  nombre_cliente: "project.clientName",
  client_name: "project.clientName",
  direccion_obra: "project.location",
  nombre_empresa: "organization.name",
  organization_name: "organization.name",
  fecha_inicio: "dates.start",
  worker_nombre: "worker.name",
  worker_puesto: "worker.position",
  rfc_trabajador: "worker.rfc",
  curp_trabajador: "worker.curp",
  nss_trabajador: "worker.nss",
};
