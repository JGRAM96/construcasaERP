"use strict";
/**
 * Seed de cláusulas para el Constructor de Contratos de Obra México
 * Inserta cláusulas base para cada tipo de contrato
 */
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const prisma = new client_1.PrismaClient();
const CLAUSES = [
    // Precio alzado
    {
        clauseCode: 'PA-001',
        contractType: 'precio_alzado',
        clauseOrder: 1,
        clauseTitle: 'Objeto del contrato',
        clauseTemplate: 'Por el presente contrato, {{nombre_cliente}} (en adelante "EL CLIENTE") y {{nombre_contratista}} (en adelante "EL CONTRATISTA") convienen en la ejecución de la obra ubicada en {{direccion_obra}}, por un monto total de ${{monto_contrato}} M.N. (precio alzado), con fecha de inicio {{fecha_inicio}} y fecha de término {{fecha_termino}}.',
    },
    {
        clauseCode: 'PA-002',
        contractType: 'precio_alzado',
        clauseOrder: 2,
        clauseTitle: 'Obligaciones del contratista',
        clauseTemplate: 'EL CONTRATISTA se obliga a ejecutar la obra conforme al proyecto y especificaciones acordadas, asumiendo la responsabilidad por los materiales y mano de obra. El monto pactado de ${{monto_contrato}} M.N. es fijo y no sujeto a modificación salvo acuerdo por escrito.',
    },
    {
        clauseCode: 'PA-003',
        contractType: 'precio_alzado',
        clauseOrder: 3,
        clauseTitle: 'Plazo de ejecución',
        clauseTemplate: 'La obra se ejecutará en el plazo comprendido entre el {{fecha_inicio}} y el {{fecha_termino}}. Cualquier retraso no imputable a EL CLIENTE podrá dar lugar a penalizaciones conforme a la ley aplicable.',
    },
    // Administración
    {
        clauseCode: 'AD-001',
        contractType: 'administracion',
        clauseOrder: 1,
        clauseTitle: 'Objeto del contrato',
        clauseTemplate: '{{nombre_cliente}} (EL CLIENTE) contrata a {{nombre_contratista}} (EL CONTRATISTA) para la administración y supervisión de la obra ubicada en {{direccion_obra}}, con un presupuesto estimado de ${{monto_contrato}} M.N., durante el periodo del {{fecha_inicio}} al {{fecha_termino}}.',
    },
    {
        clauseCode: 'AD-002',
        contractType: 'administracion',
        clauseOrder: 2,
        clauseTitle: 'Funciones del administrador',
        clauseTemplate: 'EL CONTRATISTA administrará la obra coordinando a los proveedores y subcontratistas, supervisando el avance, y rindiendo informes periódicos a EL CLIENTE. Los costos reales podrán variar respecto al monto estimado de ${{monto_contrato}} M.N. según la ejecución.',
    },
    {
        clauseCode: 'AD-003',
        contractType: 'administracion',
        clauseOrder: 3,
        clauseTitle: 'Vigencia',
        clauseTemplate: 'El presente contrato de administración tendrá vigencia desde el {{fecha_inicio}} hasta el {{fecha_termino}}, pudiendo prorrogarse de mutuo acuerdo entre las partes.',
    },
    // Remodelación
    {
        clauseCode: 'RE-001',
        contractType: 'remodelacion',
        clauseOrder: 1,
        clauseTitle: 'Objeto del contrato',
        clauseTemplate: 'Entre {{nombre_cliente}} (EL CLIENTE) y {{nombre_contratista}} (EL CONTRATISTA) se celebra el presente contrato para la remodelación del inmueble ubicado en {{direccion_obra}}, por un monto de ${{monto_contrato}} M.N., con inicio el {{fecha_inicio}} y término el {{fecha_termino}}.',
    },
    {
        clauseCode: 'RE-002',
        contractType: 'remodelacion',
        clauseOrder: 2,
        clauseTitle: 'Alcance de la remodelación',
        clauseTemplate: 'La remodelación comprende los trabajos descritos en el presupuesto aceptado. EL CONTRATISTA se obliga a ejecutar los trabajos con materiales de primera calidad. El monto total de ${{monto_contrato}} M.N. incluye mano de obra y materiales salvo indicación contraria.',
    },
    {
        clauseCode: 'RE-003',
        contractType: 'remodelacion',
        clauseOrder: 3,
        clauseTitle: 'Plazo y entrega',
        clauseTemplate: 'Los trabajos de remodelación se realizarán entre el {{fecha_inicio}} y el {{fecha_termino}}. La entrega se hará con el inmueble en condiciones habitables y limpio, con documentación de garantías de los materiales instalados.',
    },
];
async function main() {
    console.log('🌱 Ejecutando seed de cláusulas...');
    for (const clause of CLAUSES) {
        await prisma.clause.upsert({
            where: { clauseCode: clause.clauseCode },
            update: clause,
            create: clause,
        });
    }
    console.log(`✅ ${CLAUSES.length} cláusulas insertadas/actualizadas`);
}
main()
    .catch((e) => {
    console.error('❌ Error en seed:', e);
    process.exit(1);
})
    .finally(async () => {
    await prisma.$disconnect();
});
//# sourceMappingURL=seed.js.map