# Tuvia — Documento de Análisis de Producto y UX

**Objetivo:** Este documento describe el sistema Tuvia desde perspectiva técnica, funcional y visual para que Claude pueda evaluar UX, valor comercial y proponer mejoras concretas.

---

## 1. DESCRIPCIÓN DEL SISTEMA

### Qué es Tuvia

Tuvia es un **SaaS de gestión de obra** para constructoras pequeñas y medianas en México. Centraliza la operación de obra (personal, nómina, materiales, contratos, subcontratos) y calcula **costos e ingresos reales por proyecto en tiempo real**.

### A quién va dirigido

- **Constructoras pequeñas y medianas** en México
- **Residentes de obra** que necesitan controlar personal, asistencia y nómina
- **Administradores** que quieren saber cuánto cuesta y cuánto ingresa cada obra
- **Empresas** que trabajan por contrato (precio alzado, administración, remodelación) y cobran por anticipo + estimaciones

### Problema que resuelve

El problema principal es que **las constructoras no saben cuánto están ganando realmente en obra**.

- Los costos se dispersan: nómina en Excel, materiales en facturas sueltas, subcontratos en papeles
- Los ingresos (anticipo, estimaciones cobradas) no se registran de forma centralizada
- No hay forma sencilla de ver: *"Esta obra me costó X, ingresó Y, mi utilidad real es Z"*
- La obra es caótica: cambios de personal, ajustes de nómina, materiales que llegan sin factura a tiempo

Tuvia resuelve esto con un **ledger financiero unificado** que registra todo el dinero que entra y sale por obra, y calcula la **utilidad real** (ingresos − costos) sin depender de catálogos de precios ni sistemas contables complejos.

### Qué NO es Tuvia

- **No es un sistema de costos tipo Neodata** — No usa precios de catálogo, no hace estimaciones de costo por partida. Trabaja con dinero real (lo que se paga y lo que se cobra).
- **No es un ERP contable** — No sustituye a Contpaq, SAP ni sistemas de contabilidad. Es una herramienta operativa de obra.
- **No es un CRM de ventas** — El foco está en la ejecución de obra, no en prospección o pipeline comercial.

---

## 2. MÓDULOS ACTUALES

### Proyectos (Obras)

Cada obra es un proyecto con:
- Nombre, cliente, ubicación
- Presupuesto (monto del contrato)
- Ampliación de contrato (monto y días adicionales)
- Fechas de inicio y fin
- Estado (activo, finalizado, etc.)

Desde la página de proyecto se accede a: trabajadores, nómina, materiales, subcontratos, estimaciones, ingresos y resumen financiero.

### Nómina (tipo spreadsheet)

- **Generación:** A partir de asistencia semanal (lun–sáb). Regla del 7º día mexicana: 6 días trabajados = 7 días pagados.
- **Edición:** Grid editable tipo Excel/AppSheet con columnas:
  - Trabajador, documentos (indicador), contrato (link)
  - Días, Base (calculado), Bono, Descuento, INFONAVIT, IMSS, Total (calculado)
- **Cálculo automático:** Base = sueldo diario × días pagados; Total = Base + Bono − Desc. − INFON. − IMSS
- **Guardado automático:** Debounce 600 ms, highlight en celdas modificadas
- **Total en tiempo real:** Barra fija inferior con total general
- Estados: draft, closed

### Trabajadores (edit grid)

- Grid editable inline: nombre, puesto, salario, NSS
- Guardado automático con debounce
- Indicador visual de documentos (RFC, CURP, NSS)
- Link a contratos del trabajador
- Asignación/desasignación a obra
- Eliminación con confirmación

### Contratos

- Generación de contratos laborales en PDF a partir de plantillas y cláusulas
- Variables dinámicas (nombre, salario, fechas, etc.)
- Almacenamiento de PDFs (Supabase Storage)
- Generación masiva desde nómina (seleccionar trabajadores y generar contratos)
- Tipos: precio_alzado, administracion, remodelacion, destajista, subcontratista, etc.

### Subcontratos

- Registro de subcontratos por obra (ej. "Instalación eléctrica")
- Monto total y pagos (anticipo, avance, finiquito)
- Los pagos se suman a `paidAmount` y se incluyen en costos del proyecto

### Pedidos (Materiales)

- Pedidos multi-ítem por obra
- Estados: pending → approved → purchased → invoiced
- Al marcar como purchased: se registra monto total y factura
- Se crea `FinancialMovement` tipo `material` automáticamente

### Sistema financiero

- **Costos:** materiales (FinancialMovement tipo material), nómina (tipo payroll), subcontratos (paidAmount), otros (expense, adjustment)
- **Ingresos:** tipo `income` con subtipo `anticipo` o `estimacion`
  - Anticipo: ingreso inicial del contrato
  - Estimación: cobros por avance de obra (se marcan estimaciones subidas como cobradas)
- **Utilidad real:** `profit = income − totalCost`
- **Ledger unificado:** `FinancialMovement` con projectId, type, subtype, amount, concept, referenceId

---

## 3. FLUJO REAL DE USO

1. **Crear obra** — Nombre, cliente, presupuesto, fechas, ampliación si aplica.
2. **Agregar trabajadores** — Crear nuevos o asignar existentes. Editar nombre, puesto, salario, NSS en el grid.
3. **Registrar asistencia** — Marcar días trabajados por semana (lun–sáb).
4. **Generar nómina** — Desde asistencia. Editar días, bonos, descuentos, INFONAVIT, IMSS en el grid. Se guarda automáticamente.
5. **Registrar materiales** — Crear pedido, aprobar, compras registra compra con monto y factura. Se genera movimiento financiero.
6. **Registrar anticipo** — En la página de proyecto, botón "Registrar ingreso" → monto, tipo anticipo, concepto.
7. **Subir estimaciones** — Cargar estimaciones (avances de obra) con monto.
8. **Marcar estimaciones como cobradas** — Cuando el cliente paga, marcar la estimación como cobrada con el monto real.
9. **Ver dashboard** — Tarjetas de costo real, ingresos, utilidad. Gráficas doughnut. Desglose de costos e ingresos. Movimientos recientes.

---

## 4. ESTADO ACTUAL (IMPORTANTE)

### Backend

- **Sistema financiero completo:** FinancialMovement con tipos payroll, material, income (subtype: anticipo, estimacion), expense, adjustment
- **Ledger unificado:** Todos los movimientos por proyecto y organización
- **Relaciones completas:** Proyecto → trabajadores, nómina, pedidos, subcontratos, estimaciones, movimientos
- **Endpoints:** income, mark-paid estimaciones, financial-summary con incomeBreakdown, costBreakdown, profit
- **RBAC:** admin, compras, residente con permisos por recurso

### Frontend

- **Dashboard funcional pero básico:** Tarjetas (costo, ingresos, utilidad), gráficas doughnut (presupuesto, tiempo, estimaciones), desglose con "Ver detalle", movimientos recientes
- **Grid editable trabajadores:** Inline, autosave, documentos, contratos
- **Nómina tipo spreadsheet:** Grid editable, cálculo automático, autosave, total en tiempo real, documentos y contrato por fila
- **UI de ingresos:** Recién implementada — botón "Registrar ingreso", modal para anticipo/estimación; lista de estimaciones con "Marcar como cobrada"
- **Página de proyecto:** Barra de presupuesto, utilidad real, tarjetas financieras

---

## 5. PROBLEMAS DETECTADOS

- **Dashboard poco atractivo visualmente** — Tarjetas y gráficas funcionales pero genéricas; no transmite sensación de producto premium
- **Falta de claridad en jerarquía visual** — Difícil distinguir qué es más importante (utilidad vs. costos vs. ingresos)
- **UX aún no optimizada para obra real** — Uso en tablet o móvil en obra no está priorizado; flujos podrían ser más rápidos
- **Falta sensación de "sistema profesional"** — Apariencia de herramienta interna más que de SaaS comercial
- **Algunas inconsistencias frontend/backend ya resueltas** — Ingresos y estimaciones cobradas tienen UI; utilidad real se muestra correctamente

---

## 6. ELEMENTOS CLAVE DEL SISTEMA

### Utilidad real = ingresos − costos

- No es margen presupuestario (presupuesto − costos)
- Es dinero que realmente entró (anticipo + estimaciones cobradas) menos lo que realmente salió (nómina, materiales, subcontratos)

### No depende de precios de catálogo

- No usa partidas ni precios unitarios de catálogo
- Todo se basa en montos reales registrados (lo que se pagó, lo que se cobró)

### Basado en dinero real (flujo de caja práctico)

- Adaptado a la realidad de obra: facturas que llegan tarde, pagos parciales, ajustes de nómina
- El usuario registra lo que pasa; el sistema suma y calcula

### Adaptado a obra caótica

- Nómina editable hasta el último momento
- Ingresos manuales (anticipo, estimación cobrada) sin depender de integraciones
- Documentos por trabajador (RFC, CURP, NSS) para contratos y trámites

---

## 7. UX ACTUAL

### Nómina

- Grid editable con inputs inline
- Cálculo automático de Base y Total
- Autosave con debounce (600 ms)
- Highlight (borde ámbar) en celdas modificadas
- Indicador de documentos (FileCheck/FileText) por trabajador
- Link a contrato por trabajador
- Total en tiempo real en barra fija inferior
- Columnas: Trabajador, Docs, Contr., Días, Base, Bono, Desc., INFON., IMSS, Total

### Trabajadores

- Edit grid inline (nombre, puesto, salario, NSS)
- Autosave con debounce
- Indicador visual de documentos (RFC, CURP, NSS)
- Link a contratos

### Dashboard

- Tarjetas: Costo real, Ingresos, Utilidad
- Desglose con "Ver detalle" (costos: materiales, mano de obra, subcontratos; ingresos: anticipo, estimación)
- Gráficas doughnut: presupuesto vs. costo, tiempo transcurrido, estimaciones cobradas vs. pendientes
- Movimientos recientes (lista de FinancialMovement)
- Vista por proyecto (expandir/colapsar)

---

## 8. OBJETIVO DEL ANÁLISIS

Claude debe:

- **Evaluar UX** — Qué funciona bien, qué confunde, qué falta
- **Mejorar claridad visual** — Jerarquía, contraste, legibilidad
- **Mejorar percepción de valor** — Cómo hacer que el usuario sienta que está usando una herramienta profesional
- **Hacer el sistema más vendible** — Qué elementos refuerzan el pitch comercial
- **Proponer mejoras reales** — Concretas, aplicables, no genéricas

---

## 9. INSTRUCCIONES PARA CLAUDE

Analiza este sistema como producto SaaS para constructoras en México.

Responde:

1. **¿Qué transmite visualmente?** — ¿Profesionalidad, confianza, modernidad, o lo contrario?
2. **¿Genera confianza o no?** — ¿Por qué un constructor confiaría (o no) en estos números?
3. **¿Qué cambiarías en UX?** — Prioriza 3–5 cambios que tengan mayor impacto.
4. **¿Qué mejoraría la percepción de valor?** — Cómo hacer que el usuario sienta que vale la pena pagar por Tuvia.
5. **¿Cómo hacerlo más vendible?** — Elementos de UI, copy, flujos que refuercen el pitch.
6. **¿Qué le falta para ser indispensable?** — Qué haría que un constructor no pueda trabajar sin Tuvia.

Evita respuestas genéricas. Enfócate en este tipo de usuario: **constructor pequeño/mediano en México**, que trabaja en obra, usa Excel y papeles, y necesita saber si está ganando o perdiendo en cada obra.
