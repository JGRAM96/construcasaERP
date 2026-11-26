# Análisis CRO / UX / Copy — Landing Tuvia (basado en código frontend)

**Fuente revisada:** `frontend/components/landing/*`, `frontend/src/app/page.tsx`, `frontend/lib/siteMetadata.ts`  
**Producto:** Tuvia — SaaS de gestión de obra  
**Cliente objetivo:** Constructoras PyME en México (5–80 empleados), baja madurez digital, alta desconfianza al software  
**Meta de negocio:** Leads por WhatsApp → cierre en ~90 días  

---

## 1. Diagnóstico de la landing (estructura y flujo)

### Orden actual de secciones (`LandingHome.tsx`)

1. **Nav** — Logo, anclas `#como-funciona` / `#precios`, login, WhatsApp  
2. **Hero** — Promesa + CTA WhatsApp + secundario “Ver cómo funciona” + mock financiero  
3. **ProblemSection** — 6 dolores en grid  
4. **HowItWorks** — 4 pasos + CTA WhatsApp  
5. **SocialProof** — Caso “Construcasa Arquitectos” (antes/después, métricas, cita)  
6. **LandingPricing** — 3 planes + tabla comparativa + CTAs WhatsApp  
7. **Offer** — Paquete lanzamiento (1 día + 3 meses + bullets)  
8. **FAQSection** — 12 preguntas acordeón  
9. **Footer** — Logo, texto SEO, WhatsApp, login, registro  
10. **WhatsAppFloatingButton** — FAB fijo  

### Qué está bien alineado con el ICP

- **Hero centrado en utilidad económica** (“no saber si estás ganando dinero”), no en features abstractas.  
- **Dolores en lenguaje de obra** (nómina, Excel, margen, papeles, riesgo legal).  
- **WhatsApp como canal principal** coherente con México y perfiles poco digitalizados.  
- **“Implementación en 1 día”** repetido en hero, pricing y FAQ — buen eje de reducción de fricción.  
- **FAQ** ataca objeciones reales (ERP, celular, Excel, equipo poco técnico, datos).  
- **Mock `FinancialDashboardMock`** refuerza la promesa de “ver números” (utilidad, obras).  

### Errores de conversión y fricción

| Problema | Dónde se ve en código | Por qué importa |
|----------|------------------------|-----------------|
| **Eyebrow de pricing demasiado denso** | `LandingPricing.tsx` línea ~152: texto largo en mayúsculas antes del H2 | Carga cognitiva antes del precio; el visitante no “escanea” el beneficio en 2 segundos. |
| **Prueba social con atribución débil** | `SocialProof.tsx`: cita firmada “Equipo directivo” sin nombre ni cargo | En B2B tradicional, **persona + puesto** sube confianza; así parece testimonial genérico. |
| **Métrica “45 trabajadores” sin contexto** | `METRICS` en `SocialProof.tsx` | Suena a dato inventado si no hay **antes/después** o metodología (“de X errores a Y”). |
| **Inconsistencia ortográfica / pulido** | “construccion”, “nomina”, “despues”, “tamano”, “sesion” en varios componentes | Refuerza desconfianza en un usuario que ya teme “software chapucero”. |
| **Footer con doble guion `--` y keywords SEO apiladas** | `LandingFooter.tsx` | Poco legible; parece texto para bots, no para humanos. |
| **Meta sitio con dominio placeholder** | `siteMetadata.ts`: `https://tudominio.com` | En producción, **rompe OG/compartir en WhatsApp** si no se corrige `NEXT_PUBLIC_SITE_URL`. |
| **Secciones no usadas en la home** | Existen `LandingSolution.tsx`, `LandingPain.tsx`, `LandingFinalCta.tsx`, etc., pero **no** están en `LandingHome` | Riesgo de divergencia futura o código muerto; la “versión publicada” es solo la composición actual. |

### Claridad del mensaje

- **Problema:** claro (dinero, control, caos).  
- **Producto:** se entiende como “control operativo + nómina + materiales + costos por obra”, más en FAQ que en el hero (el hero no nombra “Tuvia” en el H1).  
- **Siguiente paso:** claro (WhatsApp).  

### Alineación ICP

**Fuerte** en dolor, tiempo de implementación y acompañamiento. **Mejorable** en: prueba social diversificada, garantías explícitas visibles antes del fold inferior, y **un solo mensaje de “quién es Tuvia”** en la primera pantalla.

---

## 2. Análisis de copy

### ¿Lenguaje del constructor o técnico?

- **Mayormente lenguaje de obra y negocio** (obra, nómina, margen, Excel, WhatsApp).  
- **Algo de SaaS** (“implementación”, “plan”, “dashboard”) — asumible si el FAQ despeja “no es ERP”.  
- **Riesgo:** la tabla de precios y la comparativa suenan a **catálogo de software**; el ICP compra **tranquilidad y control**, no filas de features.

### ¿Dolor vs features?

- **ProblemSection + Hero:** bien orientados al dolor y al resultado.  
- **Pricing + tabla:** sesgo a **features** (contratos, dashboard, soporte). Conviene **anclar cada fila a un dolor** (“Para saber si ganas por obra necesitas…”).

### ¿Qué problema resuelve?

- Implícito: **visibilidad de rentabilidad y orden operativo**.  
- Falta una **línea única** tipo: *“Tuvia es el lugar donde se registran obra, nómina y compras para que sepas cuánto te queda por proyecto cada semana.”* (ejemplo; ajustar a vuestro posicionamiento real).

### Urgencia y confianza

- **Urgencia:** “Oferta de lanzamiento — cupo limitado” (`Offer.tsx`) — útil, pero sin **número de cupos** ni **fecha** puede percibirse como frase vacía.  
- **Confianza:** un caso + disclaimer de verificabilidad está bien; falta **segundo ancla** (logos, segundo cliente, o “X obras gestionadas” si es verificable).

---

## 3. Análisis de UX

### Flujo después de entrar

1. Lee hero → decide WhatsApp o bajar.  
2. Si baja: problema → cómo funciona → prueba → precios → oferta → FAQ.  
3. **FAB WhatsApp** siempre visible — bien para recuperación de abandono.  

### Claridad de CTA

- **Primario:** WhatsApp con textos variados (“Quiero ver si me funciona”, “Ver si Tuvia me funciona”, “Reservar mi lugar”) — **bien para no repetición**, pero el usuario podría no saber si son **la misma acción**. Recomendación: **misma intención**, microcopy distinto (ej. todos = “hablar con el equipo”).  
- **Secundario hero:** ancla a `#como-funciona` — correcto.  
- **Login / registro** en nav y footer: para tráfico frío, **compiten con WhatsApp**; muchos PyME **no quieren “crear cuenta”** sin hablar antes.

### Jerarquía visual

- Hero + mock: fuerte.  
- Pricing con plan “Crecimiento” destacado: claro.  
- Bloque oscuro de SocialProof: buen ritmo; **cuidado** con densidad de texto en el eyebrow de pricing.

### Puntos de abandono probables

- Después del hero si **no reconocen el producto con nombre** en la primera vista.  
- En **pricing** si el precio asusta antes de **anclar ROI** (la frase superior lo intenta, pero es larga).  
- En **FAQ** si no hay CTA intercalado (solo texto “escríbenos por WhatsApp”).

---

## 4. Análisis de conversión

### Por qué alguien NO convertiría

1. **“¿Es real?”** — Un solo caso con métricas que pueden parecer optimistas.  
2. **“¿Me van a dejar solo?”** — Parcialmente cubierto (4 semanas, 1 día); reforzar con **proceso en 3 líneas** cerca del CTA principal.  
3. **“¿Y si no sirve?”** — “Sin permanencia” está en Offer; **no está en el hero** en una línea visible.  
4. **Precio sin ancla** — $799–$3,500 MXN/mes: falta **comparación con costo de una nómina mal hecha** o **horas de administración** (sin inventar cifras; usar rangos conservadores o ejemplo hipotético “si te toma X horas…”).  
5. **Desconfianza al software** — Ortografía y placeholders (`tudominio.com`) dañan credibilidad técnica.

### Objeciones poco resueltas en la página

- **“Ya tengo contador / ya uso un sistema X.”** — FAQ toca ERP/contador; se puede subir a **Problem** o línea en hero.  
- **“Mis subcontratistas no lo van a usar.”** — No aparece explícito.  
- **“¿Funciona sin gente dedicada a sistemas?”** — Parcialmente en FAQ; merece **bullet en Offer o hero**.

### Qué falta para confianza (sin humo)

- Foto o **video corto** de pantalla real (aunque sea 30 s).  
- **Nombre + apellido + rol** en testimonio, si legal lo permite.  
- **Política de datos / aviso de privacidad** enlazado en footer (PyME cada vez más pregunta).  
- **Número de WhatsApp visible** como texto opcional (no solo icono) para quien copia el número.

---

## 5. Propuesta de mejora (accionable)

### A) Estructura de landing optimizada (orden sugerido)

1. **Hero** — Promesa + subpromesa + CTA WhatsApp + **línea de riesgo revertido** (“Sin permanencia · te respondemos en &lt;2 h”).  
2. **“Para quién es / no es”** — 3 bullets (opcional, reduce leads basura).  
3. **Problema** — Mantener; acortar a 4–5 tarjetas si el scroll se siente largo.  
4. **Solución en una frase + cómo funciona** — Fusionar narrativa: problema → “así lo resolvemos” → 4 pasos.  
5. **Prueba social** — Reforzar testimonio; añadir **segundo elemento** de confianza si existe.  
6. **Precios** — Eyebrow **corta** + ancla de valor + planes.  
7. **Oferta** — Cupo o fecha **concretos** si son reales.  
8. **FAQ** — Mantener; añadir CTA WhatsApp **sticky** o bloque medio.  
9. **Footer** — Copy humano + enlaces legales.

### B) Cambios concretos de copy (ejemplos sector construcción, México)

| Ubicación | Problema actual | Ejemplo de mejora (adaptar) |
|-----------|------------------|-----------------------------|
| Badge hero | “Software de construccion para Mexico” | “**Software de obra para constructoras en México**” (acentos + segmento). |
| Subtítulo hero | Ya es bueno | Añadir nombre: “**Tuvia** centraliza nómina, materiales y costos por obra…” |
| Eyebrow pricing | Párrafo largo en mayúsculas | “**Menos de lo que cuesta una semana de errores en nómina**” (solo si pueden sustentarlo) o “**Precios en pesos, sin letras chiquitas**”. |
| CTA unificado | Varios verbos | Elegir **una familia**: “**Hablar por WhatsApp**” / “**Agendar conversación**” y variar solo el subtítulo. |
| Social proof | “Equipo directivo” | “**Ing. [Nombre], director de obra**” o “**[Nombre], administración**” si aplica. |
| Offer | “Cupo limitado” | “**Primeras [N] empresas en [ciudad/región]**” o fecha fin real. |

### C) CTAs

- **Primario único:** WhatsApp (mantener).  
- **Secundario:** “Ver cómo funciona” (mantener).  
- **Terciario:** evitar **Registro** tan visible en cold traffic; probar “**Crear cuenta**” solo en footer o tras WhatsApp en remarketing.

### D) Elementos que faltan (prioridad)

1. **Acentos y revisión ortográfica** en todos los strings visibles (impacto percepción de calidad).  
2. **Corregir `SITE_URL`** y OG para compartir.  
3. **Testimonio con identidad** o segundo logo cliente.  
4. **Línea de garantía** visible arriba del primer CTA.  
5. **Ancla de precio** breve encima de los planes.

---

## 6. Lista de problemas priorizados (por impacto en ventas)

| Prioridad | Problema | Acción |
|-----------|----------|--------|
| P0 | Dominio OG placeholder / SEO técnico | Configurar `NEXT_PUBLIC_SITE_URL` y validar metadatos en producción. |
| P0 | Ortografía inconsistente en toda la landing | Pasada única de copy + `es-MX` en textos. |
| P1 | Prueba social frágil (sin nombre en cita) | Negociar atribución mínima o segundo caso. |
| P1 | Eyebrow de pricing ilegible / denso | Acortar a una línea con beneficio claro. |
| P2 | Demasiados CTAs con wording distinto | Unificar intención; A/B test después. |
| P2 | Footer keyword-stuffing | Reescribir para humanos + enlace aviso de privacidad. |
| P3 | Componentes landing no montados en `LandingHome` | Eliminar o integrar para no duplicar mensajes en el futuro. |

---

## 7. Resumen ejecutivo (no genérico)

La landing **ya tiene un hilo narrativo sólido** (dolor financiero → proceso simple → WhatsApp) **adecuado a constructoras mexicanas poco digitalizadas**. Los mayores frenos a conversión **no son el orden de secciones**, sino **credibilidad percibida** (detalle de ortografía, metadatos, testimonio anónimo, métricas sin contexto) y **claridad del eyebrow de precios**. Corregir eso suele mover más aguja que rediseñar animaciones: el ICP **castiga la imprecisión** más que la falta de “marketing moderno”.

---

*Documento generado a partir del análisis del código del frontend; validar cualquier afirmación comercial con datos reales del negocio antes de publicar.*
