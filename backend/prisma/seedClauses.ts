/**
 * Seed de cláusulas para el Constructor de Contratos de Obra México
 * Cláusulas organizadas por categoría con texto legal mexicano
 */

import type { PrismaClient } from '@prisma/client';

export interface ClauseInput {
  clauseCode: string;
  category: string;
  clauseTitle: string;
  clauseTemplate: string;
  variables: string[];
}

export async function seedClauses(prisma: PrismaClient): Promise<void> {
  const clauses: ClauseInput[] = CLAUSES_DATA;

  for (let i = 0; i < clauses.length; i++) {
    const c = clauses[i];
    await prisma.clause.upsert({
      where: { clauseCode: c.clauseCode },
      update: {
        contractType: 'general',
        clauseOrder: i,
        clauseTitle: c.clauseTitle,
        clauseTemplate: c.clauseTemplate,
      },
      create: {
        clauseCode: c.clauseCode,
        contractType: 'general',
        clauseOrder: i,
        clauseTitle: c.clauseTitle,
        clauseTemplate: c.clauseTemplate,
      },
    });
  }

  console.log(`✅ ${clauses.length} cláusulas insertadas/actualizadas`);
}

const CLAUSES_DATA: ClauseInput[] = [
  // ========== DEC - DECLARACIONES (10) ==========
  {
    clauseCode: 'DEC-001',
    category: 'DEC',
    clauseTitle: 'Declaraciones del cliente y contratista',
    clauseTemplate:
      'I. {{nombre_cliente}}, en lo sucesivo "EL CLIENTE", declara ser propietario o tener facultades para contratar la obra del inmueble ubicado en {{direccion_obra}}.\n\nII. {{nombre_contratista}}, en lo sucesivo "EL CONTRATISTA", declara contar con la capacidad técnica, experiencia y recursos necesarios para la ejecución de la obra objeto del presente contrato.',
    variables: ['nombre_cliente', 'nombre_contratista', 'direccion_obra'],
  },
  {
    clauseCode: 'DEC-002',
    category: 'DEC',
    clauseTitle: 'Declaración de capacidad legal',
    clauseTemplate:
      'Ambas partes declaran tener capacidad legal para obligarse conforme a las leyes de los Estados Unidos Mexicanos y que los datos proporcionados son verídicos.',
    variables: [],
  },
  {
    clauseCode: 'DEC-003',
    category: 'DEC',
    clauseTitle: 'Declaración de domicilio',
    clauseTemplate:
      'Las partes señalan como domicilio para oír y recibir notificaciones el siguiente: EL CLIENTE en {{direccion_obra}}; EL CONTRATISTA en su domicilio fiscal registrado.',
    variables: ['direccion_obra'],
  },
  {
    clauseCode: 'DEC-004',
    category: 'DEC',
    clauseTitle: 'Declaración de inexistencia de impedimentos',
    clauseTemplate:
      'Las partes declaran que no existen impedimentos legales, convencionales ni de hecho que les impidan celebrar el presente contrato.',
    variables: [],
  },
  {
    clauseCode: 'DEC-005',
    category: 'DEC',
    clauseTitle: 'Declaración de conocimiento del alcance',
    clauseTemplate:
      'EL CLIENTE declara haber revisado el presupuesto, especificaciones y alcance de los trabajos de {{descripcion_remodelacion}} en {{direccion_obra}} y aceptarlos en su totalidad.',
    variables: ['descripcion_remodelacion', 'direccion_obra'],
  },
  {
    clauseCode: 'DEC-006',
    category: 'DEC',
    clauseTitle: 'Declaración de recursos',
    clauseTemplate:
      'EL CLIENTE declara contar con los recursos económicos necesarios para cumplir con las obligaciones de pago derivadas del presente contrato.',
    variables: [],
  },
  {
    clauseCode: 'DEC-007',
    category: 'DEC',
    clauseTitle: 'Declaración de experiencia',
    clauseTemplate:
      '{{nombre_contratista}} declara tener experiencia comprobable en obras de construcción y contar con el personal calificado para la ejecución.',
    variables: ['nombre_contratista'],
  },
  {
    clauseCode: 'DEC-008',
    category: 'DEC',
    clauseTitle: 'Declaración de cumplimiento fiscal',
    clauseTemplate:
      'EL CONTRATISTA declara estar al corriente en el cumplimiento de sus obligaciones fiscales ante el Servicio de Administración Tributaria.',
    variables: [],
  },
  {
    clauseCode: 'DEC-009',
    category: 'DEC',
    clauseTitle: 'Declaración de seguro',
    clauseTemplate:
      'EL CONTRATISTA declara contar con póliza de seguro de responsabilidad civil vigente que cubra los riesgos derivados de la obra.',
    variables: [],
  },
  {
    clauseCode: 'DEC-010',
    category: 'DEC',
    clauseTitle: 'Declaración de aceptación de términos',
    clauseTemplate:
      'Las partes declaran haber leído íntegramente el presente contrato, comprender su contenido y aceptar libremente sus términos y condiciones.',
    variables: [],
  },

  // ========== OBJ - OBJETO (15) ==========
  {
    clauseCode: 'OBJ-001',
    category: 'OBJ',
    clauseTitle: 'Objeto del contrato - Obra de construcción',
    clauseTemplate:
      'Por el presente contrato, EL CLIENTE y EL CONTRATISTA convienen en la ejecución de la obra de construcción ubicada en {{direccion_obra}}, por un monto total de ${{monto_contrato}} M.N., con fecha de inicio el {{fecha_inicio}} y fecha de término el {{fecha_termino}}.',
    variables: ['direccion_obra', 'monto_contrato', 'fecha_inicio', 'fecha_termino'],
  },
  {
    clauseCode: 'OBJ-002',
    category: 'OBJ',
    clauseTitle: 'Objeto del contrato - Administración de obra',
    clauseTemplate:
      'Por el presente contrato, {{nombre_cliente}} contrata a {{nombre_contratista}} para la administración y supervisión de la obra ubicada en {{direccion_obra}}, por honorarios del {{honorarios_porcentaje}}% sobre el monto total de la obra.',
    variables: ['nombre_cliente', 'nombre_contratista', 'direccion_obra', 'honorarios_porcentaje'],
  },
  {
    clauseCode: 'OBJ-003',
    category: 'OBJ',
    clauseTitle: 'Objeto - Alcance de los trabajos',
    clauseTemplate:
      'El alcance de los trabajos comprende todo lo indicado en el proyecto, memorias de cálculo, especificaciones técnicas y planos aprobados por las partes.',
    variables: [],
  },
  {
    clauseCode: 'OBJ-004',
    category: 'OBJ',
    clauseTitle: 'Objeto - Modalidad de ejecución',
    clauseTemplate:
      'La obra se ejecutará bajo la modalidad de precio alzado, entendiéndose por tal la cantidad fija pactada que incluye todos los conceptos necesarios para la entrega de la obra terminada.',
    variables: [],
  },
  {
    clauseCode: 'OBJ-005',
    category: 'OBJ',
    clauseTitle: 'Objeto del contrato - Remodelación',
    clauseTemplate:
      'Por el presente contrato, las partes convienen en la ejecución de los trabajos de remodelación en {{direccion_obra}}, consistentes en {{descripcion_remodelacion}}, por un monto de ${{monto_contrato}} M.N., del {{fecha_inicio}} al {{fecha_termino}}.',
    variables: ['direccion_obra', 'descripcion_remodelacion', 'monto_contrato', 'fecha_inicio', 'fecha_termino'],
  },
  {
    clauseCode: 'OBJ-006',
    category: 'OBJ',
    clauseTitle: 'Objeto - Documentos anexos',
    clauseTemplate:
      'Forman parte integrante del presente contrato el presupuesto, planos, especificaciones y cronograma de obra, los cuales fueron revisados y aceptados por las partes.',
    variables: [],
  },
  {
    clauseCode: 'OBJ-007',
    category: 'OBJ',
    clauseTitle: 'Objeto - Exclusiones',
    clauseTemplate:
      'Quedan expresamente excluidos del presente contrato los trabajos no contemplados en el presupuesto aceptado, los cuales podrán ser objeto de contrato adicional.',
    variables: [],
  },
  {
    clauseCode: 'OBJ-008',
    category: 'OBJ',
    clauseTitle: 'Objeto - Ubicación del inmueble',
    clauseTemplate:
      'La obra objeto del presente contrato se ejecutará en el inmueble ubicado en {{direccion_obra}}, del cual EL CLIENTE declara ser propietario o tener facultades para disponer.',
    variables: ['direccion_obra'],
  },
  {
    clauseCode: 'OBJ-009',
    category: 'OBJ',
    clauseTitle: 'Objeto - Coordinación de trabajos',
    clauseTemplate:
      'EL CONTRATISTA se obliga a coordinar sus trabajos con los de otros contratistas o proveedores que intervengan en la obra, cuando así lo requiera EL CLIENTE.',
    variables: [],
  },
  {
    clauseCode: 'OBJ-010',
    category: 'OBJ',
    clauseTitle: 'Objeto - Descripción de la remodelación',
    clauseTemplate:
      'La remodelación comprende los siguientes trabajos: {{descripcion_remodelacion}}, conforme a las especificaciones del presupuesto aceptado por las partes.',
    variables: ['descripcion_remodelacion'],
  },
  {
    clauseCode: 'OBJ-011',
    category: 'OBJ',
    clauseTitle: 'Objeto - Calidad de materiales',
    clauseTemplate:
      'Los materiales a utilizar serán de primera calidad y deberán cumplir con las normas oficiales mexicanas aplicables.',
    variables: [],
  },
  {
    clauseCode: 'OBJ-012',
    category: 'OBJ',
    clauseTitle: 'Objeto - Permisos y licencias',
    clauseTemplate:
      'EL CLIENTE se obliga a obtener los permisos y licencias de construcción que requiera la obra; EL CONTRATISTA colaborará proporcionando la documentación técnica necesaria.',
    variables: [],
  },
  {
    clauseCode: 'OBJ-013',
    category: 'OBJ',
    clauseTitle: 'Objeto - Servicios de obra',
    clauseTemplate:
      'EL CLIENTE proporcionará los servicios de agua y energía eléctrica necesarios para la ejecución de la obra en el sitio.',
    variables: [],
  },
  {
    clauseCode: 'OBJ-014',
    category: 'OBJ',
    clauseTitle: 'Objeto - Acceso al inmueble',
    clauseTemplate:
      'EL CLIENTE garantiza el acceso libre al inmueble en {{direccion_obra}} durante el horario de trabajo para la ejecución de los trabajos.',
    variables: ['direccion_obra'],
  },
  {
    clauseCode: 'OBJ-015',
    category: 'OBJ',
    clauseTitle: 'Objeto - Entrega de documentación',
    clauseTemplate:
      'Al término de la obra, EL CONTRATISTA entregará a EL CLIENTE los planos as-built, manuales de operación y garantías de equipos instalados.',
    variables: [],
  },

  // ========== PAG - PAGOS (12) ==========
  {
    clauseCode: 'PAG-001',
    category: 'PAG',
    clauseTitle: 'Precio del contrato',
    clauseTemplate:
      'El precio total del contrato es de ${{monto_contrato}} M.N. (pesos 00/100 M.N.), cantidad que incluye mano de obra, materiales, equipo, herramientas y todo concepto necesario para la ejecución completa de la obra.',
    variables: ['monto_contrato'],
  },
  {
    clauseCode: 'PAG-002',
    category: 'PAG',
    clauseTitle: 'Honorarios de administración',
    clauseTemplate:
      'EL CLIENTE pagará a EL CONTRATISTA honorarios por administración equivalentes al {{honorarios_porcentaje}}% del monto total de la obra, los cuales se liquidarán conforme al avance de los trabajos.',
    variables: ['honorarios_porcentaje'],
  },
  {
    clauseCode: 'PAG-003',
    category: 'PAG',
    clauseTitle: 'Forma de pago',
    clauseTemplate:
      'Los pagos se realizarán mediante transferencia bancaria o cheque nominativo a nombre de {{nombre_contratista}}, dentro del plazo convenido.',
    variables: ['nombre_contratista'],
  },
  {
    clauseCode: 'PAG-004',
    category: 'PAG',
    clauseTitle: 'Anticipo',
    clauseTemplate:
      'EL CLIENTE entregará a EL CONTRATISTA un anticipo del {{anticipo}}% del monto total (${{monto_contrato}} M.N.) al momento de la firma, destinado a la iniciación de los trabajos. Dicho anticipo será descontado de las estimaciones en forma proporcional.',
    variables: ['anticipo', 'monto_contrato'],
  },
  {
    clauseCode: 'PAG-005',
    category: 'PAG',
    clauseTitle: 'Estimaciones de obra',
    clauseTemplate:
      'EL CONTRATISTA presentará estimaciones de obra durante el periodo del {{fecha_inicio}} al {{fecha_termino}}, las cuales serán revisadas y aprobadas por EL CLIENTE en un plazo no mayor a cinco (5) días hábiles.',
    variables: ['fecha_inicio', 'fecha_termino'],
  },
  {
    clauseCode: 'PAG-006',
    category: 'PAG',
    clauseTitle: 'Plazo de pago',
    clauseTemplate:
      'EL CLIENTE pagará cada estimación aprobada en un plazo no mayor a quince (15) días naturales posteriores a su presentación.',
    variables: [],
  },
  {
    clauseCode: 'PAG-007',
    category: 'PAG',
    clauseTitle: 'Pagos en remodelación',
    clauseTemplate:
      'Para la obra de remodelación por ${{monto_contrato}} M.N., los pagos se realizarán en {{anticipo}}% de anticipo y el resto conforme al avance de los trabajos, con retención del {{porcentaje_retencion}}% hasta la entrega final.',
    variables: ['monto_contrato', 'anticipo', 'porcentaje_retencion'],
  },
  {
    clauseCode: 'PAG-008',
    category: 'PAG',
    clauseTitle: 'Retención por incumplimiento',
    clauseTemplate:
      'EL CLIENTE podrá retener el {{porcentaje_retencion}}% de cada estimación como garantía de cumplimiento, el cual será liberado a la entrega de la obra y firma del acta de entrega-recepción.',
    variables: ['porcentaje_retencion'],
  },
  {
    clauseCode: 'PAG-009',
    category: 'PAG',
    clauseTitle: 'Pago de honorarios mensuales',
    clauseTemplate:
      'Los honorarios de administración del {{honorarios_porcentaje}}% se pagarán mensualmente en proporción al avance de la obra, contra factura y comprobante de actividades realizadas.',
    variables: ['honorarios_porcentaje'],
  },
  {
    clauseCode: 'PAG-010',
    category: 'PAG',
    clauseTitle: 'Liquidación final',
    clauseTemplate:
      'La liquidación final de honorarios se realizará al término de la obra, descontando los anticipos y retenciones aplicables.',
    variables: [],
  },
  {
    clauseCode: 'PAG-011',
    category: 'PAG',
    clauseTitle: 'Actualización de precios',
    clauseTemplate:
      'El precio pactado es fijo y no será susceptible de actualización por inflación, salvo que las partes convengan por escrito una modificación.',
    variables: [],
  },
  {
    clauseCode: 'PAG-012',
    category: 'PAG',
    clauseTitle: 'IVA y facturación',
    clauseTemplate:
      'Los montos pactados no incluyen IVA. EL CONTRATISTA expedirá factura electrónica por cada pago recibido, la cual EL CLIENTE deberá pagar en el momento de la transferencia.',
    variables: [],
  },

  // ========== PLA - PLAZOS (6) ==========
  {
    clauseCode: 'PLA-001',
    category: 'PLA',
    clauseTitle: 'Plazo de ejecución',
    clauseTemplate:
      'La obra se ejecutará en el plazo comprendido entre el {{fecha_inicio}} y el {{fecha_termino}}, salvo prórroga autorizada por escrito por EL CLIENTE.',
    variables: ['fecha_inicio', 'fecha_termino'],
  },
  {
    clauseCode: 'PLA-002',
    category: 'PLA',
    clauseTitle: 'Cronograma de obra',
    clauseTemplate:
      'EL CONTRATISTA presentará un cronograma de obra detallado dentro de los cinco (5) días hábiles posteriores a la firma del contrato, el cual será aprobado por EL CLIENTE.',
    variables: [],
  },
  {
    clauseCode: 'PLA-003',
    category: 'PLA',
    clauseTitle: 'Prórrogas',
    clauseTemplate:
      'Las prórrogas al plazo de ejecución solo serán válidas cuando consten por escrito y sean firmadas por ambas partes, sin que ello implique modificación al precio.',
    variables: [],
  },
  {
    clauseCode: 'PLA-004',
    category: 'PLA',
    clauseTitle: 'Causas de fuerza mayor',
    clauseTemplate:
      'En caso de fuerza mayor o caso fortuito que impida la ejecución de la obra, el plazo se suspenderá por el tiempo que dure el impedimento, previa notificación por escrito.',
    variables: [],
  },
  {
    clauseCode: 'PLA-005',
    category: 'PLA',
    clauseTitle: 'Entrega por etapas',
    clauseTemplate:
      'Cuando la obra se ejecute por etapas, cada una tendrá su plazo específico conforme al cronograma aprobado.',
    variables: [],
  },
  {
    clauseCode: 'PLA-006',
    category: 'PLA',
    clauseTitle: 'Acta de entrega',
    clauseTemplate:
      'Al término del plazo, las partes suscribirán el acta de entrega-recepción de la obra, en la cual se hará constar el estado en que se recibe.',
    variables: [],
  },

  // ========== OBL - OBLIGACIONES (15) ==========
  {
    clauseCode: 'OBL-001',
    category: 'OBL',
    clauseTitle: 'Obligaciones del contratista - Ejecución',
    clauseTemplate:
      'EL CONTRATISTA se obliga a ejecutar la obra con la calidad, especificaciones y plazos convenidos, utilizando materiales de primera y personal calificado.',
    variables: [],
  },
  {
    clauseCode: 'OBL-002',
    category: 'OBL',
    clauseTitle: 'Obligaciones del contratista - Seguridad',
    clauseTemplate:
      'EL CONTRATISTA se obliga a cumplir con las normas de seguridad e higiene en el trabajo, evitando riesgos para el personal y terceros.',
    variables: [],
  },
  {
    clauseCode: 'OBL-003',
    category: 'OBL',
    clauseTitle: 'Obligaciones del contratista - Supervisión',
    clauseTemplate:
      'EL CONTRATISTA designará un responsable de obra que supervisará los trabajos y será el enlace con EL CLIENTE o su representante.',
    variables: [],
  },
  {
    clauseCode: 'OBL-004',
    category: 'OBL',
    clauseTitle: 'Obligaciones del cliente - Pago',
    clauseTemplate:
      'EL CLIENTE se obliga a realizar los pagos en los plazos convenidos, conforme a las estimaciones aprobadas.',
    variables: [],
  },
  {
    clauseCode: 'OBL-005',
    category: 'OBL',
    clauseTitle: 'Obligaciones del cliente - Provisión',
    clauseTemplate:
      'EL CLIENTE se obliga a proporcionar el acceso al inmueble, servicios básicos y la información necesaria para la ejecución de la obra.',
    variables: [],
  },
  {
    clauseCode: 'OBL-006',
    category: 'OBL',
    clauseTitle: 'Obligaciones del administrador',
    clauseTemplate:
      'EL CONTRATISTA en su carácter de administrador coordinará a proveedores y subcontratistas, supervisará el avance y vigilará el cumplimiento del presupuesto y cronograma.',
    variables: [],
  },
  {
    clauseCode: 'OBL-007',
    category: 'OBL',
    clauseTitle: 'Obligación de notificación',
    clauseTemplate:
      'Cualquier incumplimiento o situación que afecte la obra deberá ser notificada por escrito a la otra parte dentro de las cuarenta y ocho (48) horas siguientes.',
    variables: [],
  },
  {
    clauseCode: 'OBL-008',
    category: 'OBL',
    clauseTitle: 'Obligación de corrección',
    clauseTemplate:
      'EL CONTRATISTA corregirá a su costa los defectos o vicios ocultos que se manifiesten dentro del periodo de garantía.',
    variables: [],
  },
  {
    clauseCode: 'OBL-009',
    category: 'OBL',
    clauseTitle: 'Obligación de limpieza',
    clauseTemplate:
      'EL CONTRATISTA mantendrá limpio el área de trabajo y retirará los escombros y materiales sobrantes al término de cada etapa.',
    variables: [],
  },
  {
    clauseCode: 'OBL-010',
    category: 'OBL',
    clauseTitle: 'Obligación de seguros',
    clauseTemplate:
      'EL CONTRATISTA mantendrá vigentes las pólizas de seguro de responsabilidad civil y de obra durante la ejecución del contrato.',
    variables: [],
  },
  {
    clauseCode: 'OBL-011',
    category: 'OBL',
    clauseTitle: 'Obligación de reportes',
    clauseTemplate:
      'EL administrador presentará reportes semanales de avance a EL CLIENTE, incluyendo porcentaje de avance, incidencias y proyección de cumplimiento.',
    variables: [],
  },
  {
    clauseCode: 'OBL-012',
    category: 'OBL',
    clauseTitle: 'Obligación de subcontratos',
    clauseTemplate:
      'Cuando EL CONTRATISTA subcontrate parte de la obra, será responsable solidario del cumplimiento de los subcontratistas.',
    variables: [],
  },
  {
    clauseCode: 'OBL-013',
    category: 'OBL',
    clauseTitle: 'Obligación de permisos',
    clauseTemplate:
      'EL CONTRATISTA obtendrá los permisos que le correspondan conforme a su actividad y colaborará con EL CLIENTE en la obtención de licencias de construcción.',
    variables: [],
  },
  {
    clauseCode: 'OBL-014',
    category: 'OBL',
    clauseTitle: 'Obligaciones en remodelación',
    clauseTemplate:
      'En la remodelación de {{direccion_obra}}, EL CONTRATISTA ejecutará los trabajos de {{descripcion_remodelacion}} conforme a las especificaciones aceptadas, respetando las áreas no afectadas.',
    variables: ['direccion_obra', 'descripcion_remodelacion'],
  },
  {
    clauseCode: 'OBL-015',
    category: 'OBL',
    clauseTitle: 'Obligación de entrega',
    clauseTemplate:
      'EL CONTRATISTA entregará la obra terminada en la fecha pactada, libre de gravámenes y con la documentación que corresponda.',
    variables: [],
  },

  // ========== TAD - TRABAJOS ADICIONALES (5) ==========
  {
    clauseCode: 'TAD-001',
    category: 'TAD',
    clauseTitle: 'Trabajos adicionales',
    clauseTemplate:
      'Cualquier trabajo no contemplado en el presupuesto original será considerado adicional y requerirá autorización previa por escrito de EL CLIENTE, con cotización y plazo definidos.',
    variables: [],
  },
  {
    clauseCode: 'TAD-002',
    category: 'TAD',
    clauseTitle: 'Precio de trabajos adicionales',
    clauseTemplate:
      'Los trabajos adicionales se cotizarán con los mismos criterios del presupuesto original y se pagarán conforme al avance o al término de cada trabajo, según convengan las partes.',
    variables: [],
  },
  {
    clauseCode: 'TAD-003',
    category: 'TAD',
    clauseTitle: 'Órdenes de cambio',
    clauseTemplate:
      'Las órdenes de cambio que modifiquen el alcance de la obra deberán constar por escrito y firmarse por ambas partes antes de su ejecución.',
    variables: [],
  },
  {
    clauseCode: 'TAD-004',
    category: 'TAD',
    clauseTitle: 'Impacto en plazo',
    clauseTemplate:
      'Los trabajos adicionales que impliquen extensión del plazo deberán ser acordados por escrito, indicando la prórroga correspondiente.',
    variables: [],
  },
  {
    clauseCode: 'TAD-005',
    category: 'TAD',
    clauseTitle: 'Trabajos complementarios',
    clauseTemplate:
      'Los trabajos complementarios indispensables para la correcta ejecución de la obra, no previstos por condiciones del sitio, se tratarán como trabajos adicionales.',
    variables: [],
  },

  // ========== RES - RESPONSABILIDAD (6) ==========
  {
    clauseCode: 'RES-001',
    category: 'RES',
    clauseTitle: 'Responsabilidad por daños',
    clauseTemplate:
      'EL CONTRATISTA será responsable de los daños que cause a la obra, al inmueble o a terceros por su actuación o la de su personal, durante la ejecución del contrato.',
    variables: [],
  },
  {
    clauseCode: 'RES-002',
    category: 'RES',
    clauseTitle: 'Responsabilidad del administrador',
    clauseTemplate:
      'EL administrador será responsable de las decisiones técnicas y de coordinación que tome en el ejercicio de sus funciones, dentro del ámbito de su encargo.',
    variables: [],
  },
  {
    clauseCode: 'RES-003',
    category: 'RES',
    clauseTitle: 'Responsabilidad limitada',
    clauseTemplate:
      'La responsabilidad de EL CONTRATISTA se limita al monto del contrato, salvo en casos de dolo o negligencia grave.',
    variables: [],
  },
  {
    clauseCode: 'RES-004',
    category: 'RES',
    clauseTitle: 'Exclusión de responsabilidad',
    clauseTemplate:
      'EL CONTRATISTA no será responsable por daños derivados de fuerza mayor, caso fortuito o por actos u omisiones de EL CLIENTE o terceros ajenos a la obra.',
    variables: [],
  },
  {
    clauseCode: 'RES-005',
    category: 'RES',
    clauseTitle: 'Responsabilidad solidaria',
    clauseTemplate:
      'Cuando intervengan subcontratistas, EL CONTRATISTA responderá solidariamente por el cumplimiento de las obligaciones derivadas del presente contrato.',
    variables: [],
  },
  {
    clauseCode: 'RES-006',
    category: 'RES',
    clauseTitle: 'Indemnización',
    clauseTemplate:
      'La parte que incumpla sus obligaciones indemnizará a la otra por los daños y perjuicios que cause, previa notificación y oportunidad de subsanar.',
    variables: [],
  },

  // ========== GAR - GARANTÍA (6) ==========
  {
    clauseCode: 'GAR-001',
    category: 'GAR',
    clauseTitle: 'Garantía de obra',
    clauseTemplate:
      'EL CONTRATISTA otorga garantía de un (1) año sobre la obra ejecutada, contado a partir de la fecha de entrega-recepción, por vicios o defectos de construcción.',
    variables: [],
  },
  {
    clauseCode: 'GAR-002',
    category: 'GAR',
    clauseTitle: 'Garantía de materiales',
    clauseTemplate:
      'Los materiales e instalaciones quedarán cubiertos por las garantías de sus fabricantes, las cuales EL CONTRATISTA hará efectivas ante el proveedor correspondiente.',
    variables: [],
  },
  {
    clauseCode: 'GAR-003',
    category: 'GAR',
    clauseTitle: 'Garantía de anticipo',
    clauseTemplate:
      'EL CONTRATISTA podrá constituir garantía por el anticipo recibido, en los términos que las partes convengan, la cual se liberará al descontar el anticipo en las estimaciones.',
    variables: [],
  },
  {
    clauseCode: 'GAR-004',
    category: 'GAR',
    clauseTitle: 'Garantía de cumplimiento',
    clauseTemplate:
      'La retención del {{porcentaje_retencion}}% constituye garantía de cumplimiento y se liberará al firmar el acta de entrega-recepción y cumplirse el periodo de garantía.',
    variables: ['porcentaje_retencion'],
  },
  {
    clauseCode: 'GAR-005',
    category: 'GAR',
    clauseTitle: 'Cumplimiento de garantía',
    clauseTemplate:
      'Para hacer efectiva la garantía, EL CLIENTE deberá notificar por escrito los defectos dentro del plazo, y EL CONTRATISTA los corregirá en un plazo razonable.',
    variables: [],
  },
  {
    clauseCode: 'GAR-006',
    category: 'GAR',
    clauseTitle: 'Exclusión de garantía',
    clauseTemplate:
      'Quedan excluidos de la garantía los daños por mal uso, modificaciones no autorizadas, fuerza mayor o desgaste normal por el uso.',
    variables: [],
  },

  // ========== PEN - PENALIZACIONES (6) ==========
  {
    clauseCode: 'PEN-001',
    category: 'PEN',
    clauseTitle: 'Penalización por retraso',
    clauseTemplate:
      'Por cada día de retraso en la entrega de la obra, después del plazo pactado, EL CONTRATISTA pagará a EL CLIENTE una penalización del cero punto cinco por ciento (0.5%) del monto total del contrato, hasta un máximo del diez por ciento (10%).',
    variables: [],
  },
  {
    clauseCode: 'PEN-002',
    category: 'PEN',
    clauseTitle: 'Penalización por incumplimiento de pago',
    clauseTemplate:
      'El retraso en el pago de las estimaciones generará intereses moratorios a la tasa que fije el Banco de México para los créditos comerciales.',
    variables: [],
  },
  {
    clauseCode: 'PEN-003',
    category: 'PEN',
    clauseTitle: 'Rescisión por incumplimiento',
    clauseTemplate:
      'Cualquiera de las partes podrá rescindir el contrato cuando la otra incumpla gravemente sus obligaciones y no subsane dentro del plazo de quince (15) días hábiles de ser requerida.',
    variables: [],
  },
  {
    clauseCode: 'PEN-004',
    category: 'PEN',
    clauseTitle: 'Consecuencias de la rescisión',
    clauseTemplate:
      'En caso de rescisión, las partes liquidarán lo ejecutado hasta la fecha y la parte responsable indemnizará los daños y perjuicios causados.',
    variables: [],
  },
  {
    clauseCode: 'PEN-005',
    category: 'PEN',
    clauseTitle: 'Suspensión de trabajos',
    clauseTemplate:
      'EL CONTRATISTA podrá suspender los trabajos cuando EL CLIENTE no realice los pagos en tiempo, previa notificación de cinco (5) días hábiles, sin que ello implique rescisión automática.',
    variables: [],
  },
  {
    clauseCode: 'PEN-006',
    category: 'PEN',
    clauseTitle: 'Multas administrativas',
    clauseTemplate:
      'Las multas o sanciones que impongan las autoridades por incumplimiento de normas de construcción serán responsabilidad de la parte que haya dado causa a las mismas.',
    variables: [],
  },

  // ========== SYT - SUPERVISIÓN Y TÉCNICA (6) ==========
  {
    clauseCode: 'SYT-001',
    category: 'SYT',
    clauseTitle: 'Supervisión técnica',
    clauseTemplate:
      'EL CLIENTE podrá designar un supervisor o representante técnico que vigilará el cumplimiento del contrato, sin que ello implique responsabilidad directa en la ejecución.',
    variables: [],
  },
  {
    clauseCode: 'SYT-002',
    category: 'SYT',
    clauseTitle: 'Dirección técnica',
    clauseTemplate:
      'Cuando se requiera dirección técnica externa, las partes acordarán su contratación y el alcance de sus facultades.',
    variables: [],
  },
  {
    clauseCode: 'SYT-003',
    category: 'SYT',
    clauseTitle: 'Visitas de inspección',
    clauseTemplate:
      'EL CLIENTE o su representante podrán realizar visitas de inspección al sitio de obra en horario laboral, con previo aviso cuando sea posible.',
    variables: [],
  },
  {
    clauseCode: 'SYT-004',
    category: 'SYT',
    clauseTitle: 'Oficialía de partes',
    clauseTemplate:
      'Las actas de supervisión, estimaciones y recepciones se levantarán en presencia de las partes o sus representantes, firmando quienes intervengan.',
    variables: [],
  },
  {
    clauseCode: 'SYT-005',
    category: 'SYT',
    clauseTitle: 'Pruebas y ensayes',
    clauseTemplate:
      'Cuando las especificaciones lo requieran, EL CONTRATISTA realizará las pruebas y ensayes de laboratorio necesarios, a su costa.',
    variables: [],
  },
  {
    clauseCode: 'SYT-006',
    category: 'SYT',
    clauseTitle: 'Interpretación técnica',
    clauseTemplate:
      'Las dudas sobre la interpretación de planos o especificaciones se resolverán de común acuerdo; en caso de discrepancia, prevalecerá lo más favorable a la calidad de la obra.',
    variables: [],
  },

  // ========== PI - PROPIEDAD INTELECTUAL (6) ==========
  {
    clauseCode: 'PI-001',
    category: 'PI',
    clauseTitle: 'Propiedad de documentos',
    clauseTemplate:
      'Los planos, especificaciones y documentos del proyecto son propiedad de EL CLIENTE. EL CONTRATISTA los utilizará exclusivamente para la ejecución de la obra.',
    variables: [],
  },
  {
    clauseCode: 'PI-002',
    category: 'PI',
    clauseTitle: 'Confidencialidad de información',
    clauseTemplate:
      'La información técnica y comercial que las partes intercambien con motivo del contrato será tratada como confidencial.',
    variables: [],
  },
  {
    clauseCode: 'PI-003',
    category: 'PI',
    clauseTitle: 'Derechos de autor',
    clauseTemplate:
      'Los derechos de autor sobre el proyecto y documentación corresponden a quien los haya desarrollado; su uso para la obra queda autorizado por el presente contrato.',
    variables: [],
  },
  {
    clauseCode: 'PI-004',
    category: 'PI',
    clauseTitle: 'Planos as-built',
    clauseTemplate:
      'Los planos as-built que entregue EL CONTRATISTA serán propiedad de EL CLIENTE y podrán ser utilizados para fines de operación, mantenimiento y futuras modificaciones.',
    variables: [],
  },
  {
    clauseCode: 'PI-005',
    category: 'PI',
    clauseTitle: 'Uso de marcas',
    clauseTemplate:
      'El uso de marcas, logotipos o denominaciones en la obra requerirá autorización previa del titular de los derechos.',
    variables: [],
  },
  {
    clauseCode: 'PI-006',
    category: 'PI',
    clauseTitle: 'Documentación de obra',
    clauseTemplate:
      'Las fotografías, registros y documentación generada durante la obra podrán ser utilizadas por EL CONTRATISTA para su portafolio, salvo que EL CLIENTE lo prohíba por escrito.',
    variables: [],
  },

  // ========== CONF - CONFIDENCIALIDAD (6) ==========
  {
    clauseCode: 'CONF-001',
    category: 'CONF',
    clauseTitle: 'Obligación de confidencialidad',
    clauseTemplate:
      'Las partes se obligan a mantener en estricta confidencialidad la información que reciban con motivo del presente contrato.',
    variables: [],
  },
  {
    clauseCode: 'CONF-002',
    category: 'CONF',
    clauseTitle: 'Información confidencial',
    clauseTemplate:
      'Se considera confidencial la información técnica, comercial y financiera que las partes intercambien, salvo aquella que sea de dominio público.',
    variables: [],
  },
  {
    clauseCode: 'CONF-003',
    category: 'CONF',
    clauseTitle: 'Plazo de confidencialidad',
    clauseTemplate:
      'La obligación de confidencialidad subsistirá durante la vigencia del contrato y por dos (2) años posteriores a su terminación.',
    variables: [],
  },
  {
    clauseCode: 'CONF-004',
    category: 'CONF',
    clauseTitle: 'Excepciones',
    clauseTemplate:
      'No constituye violación a la confidencialidad la divulgación requerida por ley, autoridad competente o con consentimiento previo por escrito de la otra parte.',
    variables: [],
  },
  {
    clauseCode: 'CONF-005',
    category: 'CONF',
    clauseTitle: 'Personal y subcontratistas',
    clauseTemplate:
      'Las partes obligarán a su personal y subcontratistas a respetar la confidencialidad de la información a la que tengan acceso.',
    variables: [],
  },
  {
    clauseCode: 'CONF-006',
    category: 'CONF',
    clauseTitle: 'Remedios por violación',
    clauseTemplate:
      'La violación a la confidencialidad dará derecho a la parte afectada a exigir la cesación del uso indebido y la indemnización por daños y perjuicios.',
    variables: [],
  },

  // ========== SOL - SOLUCIÓN DE CONTROVERSIAS (6) ==========
  {
    clauseCode: 'SOL-001',
    category: 'SOL',
    clauseTitle: 'Solución de controversias',
    clauseTemplate:
      'Las controversias derivadas del presente contrato se resolverán en primera instancia de común acuerdo entre las partes. De no lograrse, se someterán a los tribunales competentes del domicilio de EL CLIENTE.',
    variables: [],
  },
  {
    clauseCode: 'SOL-002',
    category: 'SOL',
    clauseTitle: 'Mediación',
    clauseTemplate:
      'Antes de acudir a la vía jurisdiccional, las partes se comprometen a intentar la solución mediante mediación, en los términos de la ley aplicable.',
    variables: [],
  },
  {
    clauseCode: 'SOL-003',
    category: 'SOL',
    clauseTitle: 'Árbitro',
    clauseTemplate:
      'Las partes podrán convenir someter sus diferencias a arbitraje, designando de común acuerdo al árbitro o institución arbitral.',
    variables: [],
  },
  {
    clauseCode: 'SOL-004',
    category: 'SOL',
    clauseTitle: 'Jurisdicción',
    clauseTemplate:
      'Para todos los efectos legales derivados del presente contrato, las partes se someten a la jurisdicción de los tribunales competentes en la ciudad donde se ubique la obra.',
    variables: [],
  },
  {
    clauseCode: 'SOL-005',
    category: 'SOL',
    clauseTitle: 'Ley aplicable',
    clauseTemplate:
      'El presente contrato se regirá por las leyes de los Estados Unidos Mexicanos y por lo no previsto en él, por el Código Civil y Código de Comercio aplicables.',
    variables: [],
  },
  {
    clauseCode: 'SOL-006',
    category: 'SOL',
    clauseTitle: 'Notificaciones',
    clauseTemplate:
      'Las notificaciones entre las partes se realizarán por escrito al domicilio señalado, y se tendrán por efectuadas al momento de su recepción.',
    variables: [],
  },

  // ========== DIS - DISPOSICIONES (6) ==========
  {
    clauseCode: 'DIS-001',
    category: 'DIS',
    clauseTitle: 'Disposiciones generales',
    clauseTemplate:
      'Lo no previsto en el presente contrato se regirá por las disposiciones del Código Civil Federal y las leyes aplicables en materia de construcción y contratación de obras.',
    variables: [],
  },
  {
    clauseCode: 'DIS-002',
    category: 'DIS',
    clauseTitle: 'Integridad del contrato',
    clauseTemplate:
      'El presente contrato constituye el acuerdo total entre las partes y sustituye cualquier entendimiento o acuerdo previo, verbal o escrito.',
    variables: [],
  },
  {
    clauseCode: 'DIS-003',
    category: 'DIS',
    clauseTitle: 'Modificaciones',
    clauseTemplate:
      'Cualquier modificación al presente contrato deberá constar por escrito y ser firmada por ambas partes para tener validez.',
    variables: [],
  },
  {
    clauseCode: 'DIS-004',
    category: 'DIS',
    clauseTitle: 'Cesión',
    clauseTemplate:
      'Ninguna de las partes podrá ceder sus derechos u obligaciones derivados del presente contrato sin el consentimiento previo por escrito de la otra.',
    variables: [],
  },
  {
    clauseCode: 'DIS-005',
    category: 'DIS',
    clauseTitle: 'Renunciabilidad',
    clauseTemplate:
      'La tolerancia de una parte ante el incumplimiento de la otra no constituirá renuncia a exigir el cumplimiento estricto de las obligaciones.',
    variables: [],
  },
  {
    clauseCode: 'DIS-006',
    category: 'DIS',
    clauseTitle: 'Divisibilidad',
    clauseTemplate:
      'Si alguna cláusula del presente contrato fuera declarada nula o inaplicable, las demás conservarán su plena vigencia y efecto.',
    variables: [],
  },

  // ========== FIR - FIRMAS (3) ==========
  {
    clauseCode: 'FIR-001',
    category: 'FIR',
    clauseTitle: 'Firmas y anexos',
    clauseTemplate:
      'El presente contrato se firma en dos (2) ejemplares de un mismo tenor, en la ciudad y fecha que al calce se indica, quedando un ejemplar en poder de cada parte. Los anexos forman parte integrante del contrato.\n\n_____________________________\n{{nombre_cliente}}\nEL CLIENTE\n\n_____________________________\n{{nombre_contratista}}\nEL CONTRATISTA',
    variables: ['nombre_cliente', 'nombre_contratista'],
  },
  {
    clauseCode: 'FIR-002',
    category: 'FIR',
    clauseTitle: 'Testigos',
    clauseTemplate:
      'En presencia de los testigos que al calce firman, las partes manifiestan su conformidad con el contenido del presente contrato.',
    variables: [],
  },
  {
    clauseCode: 'FIR-003',
    category: 'FIR',
    clauseTitle: 'Ratificación',
    clauseTemplate:
      'Las partes ratifican las declaraciones y obligaciones contenidas en el presente contrato al momento de suscribirlo.',
    variables: [],
  },
];
