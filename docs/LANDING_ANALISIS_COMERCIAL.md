# Tuvia — Landing: estructura, producto, marketing y benchmarking comercial

Documento orientado a **comparar** la landing actual con cómo operan jugadores más grandes del mercado (enterprise global y SaaS construcción con presencia España/LATAM). Incluye **estructura de página**, **comunicación de funciones**, **marketing** y **conversión**.

**Referencias de código/documentación:** `frontend/components/landing/*`, `frontend/src/app/page.tsx`, `frontend/lib/siteMetadata.ts`, `docs/SYSTEM_OVERVIEW.md`, `docs/00_PROJECT_CORE.md`, `docs/CRM_FEATURES.md`.

---

## 1. Resumen ejecutivo para comparación competitiva

| Dimensión | Tuvia (landing actual) | Típico líder grande (Procore / Autodesk Construction Cloud como referencia) |
|-----------|-------------------------|---------------------------------------------------------------------------|
| **Núcleo de promesa** | Utilidad económica por obra: saber si ganas dinero (no “solo” construir). | Visibilidad de portafolio, colaboración en obra escala empresa, ciclo proyecto–submittals–costos BIM–integraciones. |
| **ICP en copy** | Pymes obra México: Excel/WhatsApp disperso, equipo de campo sin cultura SaaS pesada. | GC, propietarios, subs y diseño en proyectos grandes; contratos SaaS volumen alto y multi–oficina. |
| **Prueba principal** | Un caso longitudinal (Construcasa) + métricas tiempo nómina. | Logos multinacionales + analistas/industria + estudios ROI + compare pages. |
| **Precios** | Públicos en MXN desde la landing ($799–$3,500/mes + IVA). | Casi siempre ocultos; “Talk to sales” / demo cerrada tras calificación BANT. |
| **Implementación comunicada** | 1 día + acompañamiento 4 semanas (mensaje central). | Pilotos profesionales, partners, onboarding departamental meses según tamaño. |
| **Captura demanda inferior del embudo** | Fuerte canal **WhatsApp** con mensajes pre–contextualizados; demo self–serve `/demo-access`. | Formularios, SDR/AE calendar, pocas rutas asíncronas de “probar sin hablar”. |

---

## 2. Estructura de la landing (arquitectura de conversión)

Orden técnico: `LandingHome` concatena estos bloques de arriba a abajo:

```text
[Nav sticky]
  └─ anclas: cómo funciona | precios | demo | CTA demo | login | WhatsApp

[Hero]
  └─ etiqueta categoría · H1 problema/emoción · subtítulo valor · CTAs triple
  └─ mock “Finanzas” (utilidad, presupuesto vs real · app.tuvia.mx)

[#problema]
  └─ grid 6 dolores → validación empática antes de pedir tiempo

[#como-funciona]
  └─ 4 pasos (contacto sin formulario → demo con tus datos → 1 día configurado → utilidad semanal)

[Prueba social “Caso real”]
  └─ antes/después + 3 KPIs + blockquote testimonio + disclaimer trayectoria

[#demo — módulos]
  └─ 3 tarjetas visuales (dashboard · nómina · materiales) → CTA demo + WhatsApp

[#precios]
  └─ claim ROI tiempo admin · 3 tarjetas plan · tabla comparativa · footer legal

[Oferta lanzamiento — Gradiente marca]
  └─ urgencia cupo · paquete 1 día + 3 meses + bullets sin permanencia · WhatsApp SLA 2 h

[CTA final]
  └─ empieza gratis · demo vs crear cuenta vs agendar llamada · mención “14 días…”

[#preguntas — FAQ]

[Footer + WhatsApp flotante]
```

### 2.1 Patrón de narrativa vs “marketing enterprise”

| Bloque | Función táctica típica (Tuvia) | Patrón frecuente en marcas grandes |
|--------|---------------------------------|-------------------------------------|
| Problemas primero | Aumentar **relevance** rápido (dueño obra reconoce dolor); baja arrogancia marca. | A veces omiten problema explícito y abren con “plataforma #1”; confían en marca. |
| Proceso 4 pasos | Reduce ansiedad tecnológica; promete **servicio humano**. | Landing producto muestra más “capas” integradas (Safety, Finance, BIM…) y menos “te llevamos de la mano”. |
| Un solo caso fuerte | **Story** completa antes de precios; buena mnemotecnia SME. | Mosaicos de clientes/industrias carrusel logos. |
| Precio visible | Reduce fricción de descubrir costo → filtra inbound calificado también. | Ocultan precio para forzar discovery call y configurar bundles. |

---

## 3. Funciones de la plataforma: qué hace el producto vs qué vende la landing

### 3.1 Inventario técnico (producto según sistema)

Dominio fuerte según docs internos y backend:

| Área | Capacidades reales destacadas |
|------|-------------------------------|
| **Multi–tenant org** | `organizationId`; usuarios por org; RBAC roles (admin, residente, compras, etc.). |
| **Proyectos (obras)** | CRUD presupuesto, cliente, tiempos, costeo agregado. |
| **Personal** | Trabajadores con RFC/CURP/NSS, documentos, asignación a obra. |
| **Asistencia** | Semana laboral México (Lun–Sáb), upsert bulk. |
| **Nómina** | Semanal, editable grid; reglas laborales México (ej. día 7°, Infonavit, IMSS). |
| **Pedidos materiales** | Estado pending→approved→purchased→invoiced; movimientos financieros. |
| **Subcontratos** | Pagos tipo anticipo/avance/finiquito impactando costos. |
| **Contratos** | Laborales y obra; plantillas; FAQ menciona firma digital. |
| **Finanzas / reportes** | Costos obra (nómina + materiales + subcontratos…), dashboards admin/resident (docs). |
| **Estimaciones (resident)** | Comparativas cobranza/estado frente presupuesto (según sistema). |

### 3.2 Qué la landing muestra literalmente vs omisiones tácticas

| En landing (copy/bloques) | Producto existe / alineación | Hueco comunicacional vs competidor “ERP obra” clase BrickControl/global |
|---------------------------|------------------------------|------------------------------------------------------------------------|
| Dashboard financiero, utilidad, tendencia | Sí hay capa reportes/charts en producto para roles que lo tienen permitido | No se muestran aún diferenciadores BIM, planificación Gantt línea base, gestión licitaciones. |
| Nómina editable semanal | Sí · reglas México | Competidores genéricos a veces destacan compatibilidad nómina “local” menor; aquí es **core** bien posicionado. |
| Materiales / pedidos / catálogo | Sí órdenes por obra | Menos storytelling en landing sobre workflow aprobaciones comprador–obra (existe en producto). |
| Subcontratos | En pricing “materiales + subcontratos” | Casi sin copy emocional (riesgo contractual subcontratos) más allá problema legal genérico. |
| Contratos + alertas (planes medios/arriba) | Sí dominio `/contracts`, legal clauses | POCO **visual** como módulo en sección demo (solo tabla comparativa pricing). |
| Multi–usuario RBAC invitaciones | En app `/config`; no en landing | Grandes jugadores destacan governance; Tuvia asume equipo chico donde confianza es alta pero escala empresa lo pedirán. |
| Integraciones ERP/contador | FAQ niega ERP; “números limpios al contador” | vs ACC: 400+ integraciones citadas en comunicación Autodesk; diferencia debe ser mensaje abierto sobre export / CSV/API roadmap. |

**Conclusión comercial:** la landing cuenta una historia **narrow y potente**: finanzas de obra México + tiempo de implementación. No compite página a página por “lista de features” contra Procore BrickControl porque sería pérdida; competir debe ser por **outcome** para ICP México.

---

## 4. Comunicación de marketing — tono, claims y benchmarking

### 4.1 Jerarquía de mensajes actual

1. **Categoría:** software construcción México (pill hero).  
2. **Contraste emocional:** construir sí / incertidumbre rentabilidad no.  
3. **Beneficio funcional unificado:** nómina + materiales + costos un solo lugar sin Excel perdido.  
4. **Diferencial servicio:** 1 día hábil + persona real (FAQ y pasos lo refuerzan).  
5. **Prueba económica:** precios visibles + “recuperación en menos de una semana” (claim fuerte si no está respaldado con estudio público).

### 4.2 Cómo suelen comunicar los grandes (referencia cualitativa)

- **Autodesk Construction Cloud / Forma:** integración ciclo vida (diseño–obra), BIM, conectores, comparativas contra Procore, narrativa tecnológica escalable. Cliente medio distinto pero **expectativa**: “somos infraestructura sector”.  
- **Procore:** colaboración y productividad proyecto; enterprise security; ilimitaciones en tier alto; muy **sales-assisted**. Su landing empuja marca + vertical solutions + request demo antes que self-serve económico.  
- **Software tipo BrickControl ERP obra (España/LATAM playbook):** cinco grandes bloques típicos (planificación/certificación obra, ejecución, compras/subcontratos, análisis desviaciones, administración financiera-documental); multi-idioma/moneda · **overlap directo por ICP tamaño medio** más que Procore GC masivo.

### 4.3 Implicancia para el copy de Tuvia

**Fortalezas vs giants:** cercanía, idioma México, problema “Excel+WhatsApp” reconocido, SLA WhatsApp tangible, onboarding humano corto **reducido** al claim de 1 día.

**Brechas reputacionales vs giants:** menor densidad logo wall, menor “enterprise trust” (SOC2 público página, estudios externos), menor narrativa integrations ecosystem.

---

## 5. Conversión — diseño del embudo vs mercado institucional

### 5.1 Mapa de intenciones (CTAs)

| Micro–conversión | Objetivo comercial típico | Nota benchmarking |
|------------------|---------------------------|-------------------|
| `Ver demo` / `Probar gratis` → `/demo-access` | Educación product self–serve; calificación implícita | Grandes tienen menos self–serve económico; aquí puede ser diferenciador LATAM SMB. |
| WhatsApp prefilled (`demo`, `pricing`, `launchOffer`…) | **Alta intensidad outbound interno**, baja barrera idioma México | Corporativos fuerzan Salesforce + Calendly; WhatsApp bien calibrado aumenta tasas primera respuesta México. |
| `Crear cuenta` (`/register`) | Captura alta en producto sólo tardío (CTA final) | Comparar CTR vs demo; algunos SMEs convierten mejor “account + trial” después de vídeo corto que sin él. |
| Agendar llamada (`ScheduleDemoButton`) | Equivalente lite a “talk to expert” corporativo | Alinear SLA con copy “respuesta menor a 2 h” sólo donde operativamente existe. |

### 5.2 Fricción / consistencia revisable (impacto comparativo)

| Inconsistencia detectada | Riesgo en comparación vs marcas grandes (que suelen tener legal/comms alineados) |
|--------------------------|----------------------------------------------------------------------------------|
| CTA final “14 días evaluar equipo” vs oferta **3 meses** | Dudas jurídico-comerciales primer contacto (“¿trial o pago?”) |
| “Probar gratis” → sólo `/demo-access` si no existe trial igual de producto pagado sin tarjeta | Posible backlash expectativa reddit/Google reviews vs competidores con trial crédito Stripe claro |

### 5.3 Experimento sugeridos (prioridad comercial sin scope tech enorme)

- **Segmentación A/B hero:** utilidad económica (actual) vs **ahorro horas específicas** con número atribuido caso Construcasa.  
- **Segunda historia** plan Arranque (2 obras · 20 trabajadores) para simetría funnel con pricing.  
- **Módulo “Contratos/recibos”** como cuarta tarjeta visual `#demo` alineando FAQ alta intención legal.

---

## 6. Matriz comparativa práctica — Tuvia vs referentes tipo mercado “grande/maduro”

Usar sólo dirección estratégica; precios grandes players cambian por región/contrato.

| Criterio | Tuvia (como comunica hoy) | Procore / Autodesk (bucket enterprise) | Alternativa clase BrickControl ERP obra |
|---------|---------------------------|----------------------------------------|----------------------------------------|
| **Promesa primera línea** | Rentabilidad real por obra (México) | Plataforma colaborativa construcción / BIM + proyecto | Ciclo obra completa presupuesto–facturación multi–módulo |
| **ICP centro** | Pyme 1–10 obras, decisor dueño/control interno | GC multi–obra, equipo PM + subs + BIM | SME a corporativo multi–obra internacionalizado |
| **Profundidad transaccional BIM** | No es foco público | Muy alta | Variable / no siempre core |
| **Nómina región** | México explícito | Global partners / menos local nativo México | Flexible multi–país; verificar México nativo caso a caso |
| **Canal entrada lead** | Web + WhatsApp + demo | Demo ventas calificada + partners | Trial/contacto ventas mix regional |
| **Social proof formato** | 1 historia + disclaimers | Mosaicos + premios industriales | Casos estudios ERP tradicionales |

**Ventaja jugable:** doble especialización (**México + control financiero mano obra**) + **implementación rápida** + **mensualidad SMB legible**.

**Ventaja grande players difícil de copiar rápido:** red partners y marcas institucionales · no competir sólo lista features.

---

## 7. Anexo — inventario rápido (SEO, CTAs, pricing, FAQs)

### 7.1 SEO principal

**Title:** `Tuvia | Control de costos de obra para constructoras en Mexico | Implementacion en 1 dia`  

**Meta description:** control nómina, materiales y costos; 1 día; sin Excel perdido · constructoras México.

Keywords en `layout`: software construcción México, control de obra, costos de obra, sistema construcción, nómina obra, constructoras, pymes construcción.

### 7.2 CTAs (resumen)

Hero: demo `/demo-access`, WhatsApp `quickQuestion`, anchor `#como-funciona`. Navbar: mismo + `#precios` `#demo`. Secciones media: repetición demo/WhatsApp contextual. Footer: WhatsApp login register. Floating: WhatsApp rápido.

### 7.3 Planes en landing

- **Arranque** `$799 MXN/mes`: 2 obras · 20 trabajadores · 2 usuarios · nómina · materiales y subcontratos.  
- **Crecimiento** `$1,799` “más popular”: 3 · 70 · 4 usuarios · contratos/alertas · dashboard/reportes · +todo Arranque.  
- **Empresa** `$3,500`: 10 · 200 · 10 usuarios · soporte prioritario+ · mensaje escalabilidad.

Comparativa explícita: contratos/dashboard financiero no en Arranque; sí niveles altos.

### 7.4 FAQ tema ventas (ideas guion corto)

No ERP/contabilidad • 1 día implementación • cancelación flexible • mobile browser • campo con datos móvil • ergonomía obra • Excel coexistencia inicial • seguridad cloud • talla obra planes • contratos plantillas+firma (según copy).

---

*Documento combinando inventario de componentes React landing y benchmarking comercial cualitativo. Actualizar cuando cambien `LandingPricing`, claims legales o roadmap integraciones públicas.*
