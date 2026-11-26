# Tuvia — Análisis CRO, landing y funnel de ventas (90 días)

**Documento de trabajo** para alinear estrategia de conversión, copy y desarrollo.  
**Producto:** Tuvia — SaaS de gestión de obra (México).  
**Estado del código revisado:** frontend `components/landing/*`, `LandingHome.tsx`, `ScheduleDemoModal`, `lib/siteMetadata.ts`, endpoint `POST /demo-request`.

---

## 1. Análisis de la landing actual (basado en código)

### 1.1 Estructura real en pantalla

Orden en `LandingHome.tsx`:

1. `LandingNav` — logo, Producto → `#solucion`, Precios → `#precios`, demo, login, CTA registro  
2. `LandingHero` — headline, subheadline, CTA registro + “Ver cómo funciona” + `ScheduleDemoButton`, mock financiero  
3. `LandingPain` — `id="problema"` (4 dolores)  
4. `LandingSolution` — `id="solucion"` (6 bloques de producto)  
5. `LandingDemo` — `id="demo"` (3 tarjetas mock)  
6. `LandingResults` — beneficios (“Lo que tu empresa gana”)  
7. `LandingPricing` — `id="precios"` (tabla comparativa)  
8. `LandingSocialProof` — testimonios  
9. `LandingFinalCta` — CTA final registro + demo  

**Qué está bien (mantener como base):**

- **Jerarquía general:** dolor → solución → prueba visual → resultados → precio → prueba social → cierre. Es una estructura de SaaS B2B sólida.  
- **Copy orientado a resultado económico** (“perder dinero”, “utilidad”, “margen”) — alineado con PyME construcción.  
- **Tono “no somos SAP / no somos contadores”** — buena diferenciación para baja adopción tech.  
- **Precios en MXN y límites concretos** (obras, trabajadores, usuarios) — transparencia útil.  
- **Doble vía de conversión:** registro + solicitud de demo (`ScheduleDemoModal` → `postDemoRequest` / backend `POST /demo-request`) — bien encaminado para B2B.  
- **UI limpia y profesional** (gradientes, mock de dashboard) — no se ve “prototipo barato”.

### 1.2 Errores y fugas de conversión

| Problema | Por qué lastima conversión |
|----------|----------------------------|
| **Tres CTAs competidoras en hero** (Registro, Ver cómo funciona, Agendar demo) | Parálisis por decisión; el visitante no sabe cuál es “el siguiente paso correcto” para su etapa. |
| **Objetivo principal poco explícito** | En construcción MX, muchos dueños **no quieren registrarse** antes de hablar con alguien. Empujar `/register` como primario puede **subir rebote**. |
| **Testimonios con texto que admite que son placeholder** | En `LandingSocialProof`: *“sustituye cuando tengas casos con logo y métricas reales”* — en UI esto **destruye confianza** si llega a producción. |
| **Prueba social sin logos, fotos ni métricas** | Para PyME tradicional, “quién más lo usa” pesa más que features. |
| **Sin sección de objeciones / FAQ** | Obra + nómina + datos = miedo a complejidad, soporte y privacidad; sin FAQ se pierden leads informados. |
| **“Cómo funciona” es débil** | `#demo` son tarjetas genéricas; falta flujo en 3–4 pasos (captura → obra → nómina → números). |
| **Navegación vs anclas** | “Producto” va a `#solucion`; la sección de dolor es `#problema` y **no está en el nav** — se pierde storytelling. |
| **Meta / OG** | `SITE_URL` por defecto `https://tudominio.com` en `siteMetadata.ts` — mal para SEO y shares si no se corrige en prod. |
| **Footer “Ir al panel”** | Puede distraer al visitante frío que aún no es usuario. |
| **Plan Empresa en pricing** | CTA mezcla “Empieza gratis 14 días” con nombre de plan — puede confundir con trial del plan equivocado. |

### 1.3 Por qué “no vendería” en estado actual (franqueza CRO)

1. **Confianza insuficiente** para un comprador conservador: sector con baja adopción tech necesita **prueba social creíble** (logos, cifras, caso breve), no disclaimers de placeholder.  
2. **Demasiados caminos** sin jerarquía clara (registro vs demo vs scroll).  
3. **Falta promesa única medible** en hero (ej. “saber utilidad por obra en X tiempo”) — el beneficio es correcto pero **no está cuantificado ni acotado en tiempo**.  
4. **Sin canal de baja fricción MX** (WhatsApp visible en hero o sticky) — en muchos embudos de construcción, **WhatsApp es el verdadero “CTA primario”**.

### 1.4 Conclusión landing

La **estructura base es buena**; el problema no es “empezar de cero” sino **enfocar un solo objetivo por tráfico**, **sustituir prueba social placeholder por real o mínimo viable creíble**, y **añadir FAQ + pasos + WhatsApp** según canal.

---

## 2. Rediseño de landing — estructura ideal (optimizada conversión)

### 2.1 Hero

- **Headline (ejemplo):**  
  *“Sabe cuánto gana (o pierde) cada obra — antes de que el cliente te pague la última estimación.”*  
- **Subheadline:**  
  *“Nómina, materiales y costos en un solo tablero. Para constructoras y despachos de obra en México — sin ERP y sin reemplazar a tu contador.”*  
- **CTA primario (elegir UNA variante según campaña):**  
  - Tráfico frío redes: **“Agendar llamada 15 min”** o **“Hablar por WhatsApp”**.  
  - Tráfico caliente / remarketing: **“Probar 14 días gratis”**.  
- **CTA secundario:** enlace a “Cómo funciona” (ancla) o video 60s.  
- **Microcopy bajo CTA:** *“Sin tarjeta para la demo · Implementación guiada”* (solo si es verdad).

### 2.2 Sección de dolor (problema real)

- Mantener 3–4 dolores **en lenguaje de obra** (no solo “Excel”): retrasos, estimaciones vs caja, subcontratos sin control, nómina desconectada del avance de obra.  
- **Una línea de puente:** “No es falta de disciplina — es falta de un solo lugar para los números.”

### 2.3 Sección de solución

- 4–6 bloques máximo; cada uno con **resultado** (“ves X por semana”) no solo feature.  
- Comparación explícita: **“Esto no reemplaza tu contador; le da números limpios por obra.”**

### 2.4 Prueba / autoridad

- Logos (aunque sean 2–3 pilotos), **una métrica** por caso (“redujimos diferencias de obra en…” / “cerramos nómina en X tiempo”).  
- Si aún no hay clientes: **“Pilotos en [ciudad]”** + foto equipo + proceso de acompañamiento — mejor que testimonios genéricos.

### 2.5 Cómo funciona (nueva sección explícita)

1. Creas la obra y el equipo.  
2. Capturas nómina y compras en la semana.  
3. Ves presupuesto vs ejecutado en el tablero.  
4. Ajustas antes de que el margen se vaya.

### 2.6 Beneficios claros (resultados medibles)

- Reutilizar `LandingResults` pero con **beneficios con número o plazo** donde sea posible.

### 2.7 Objeciones (FAQ)

- ¿Necesito contador?  
- ¿Mis capataces / compras lo van a usar?  
- ¿Datos en México / respaldo?  
- ¿Qué pasa si tengo varias obras?  
- **Cancelación / soporte.**

### 2.8 CTA final

- Repetir **la misma promesa del hero** + un solo CTA principal coherente con la campaña.

### 2.9 Precios

- Mantener tabla; alinear **texto de CTA** con plan y trial (sin mezclar “Empresa” con mensaje genérico).  
- Añadir **“¿Necesitas factura / varias obras?” → hablar con ventas**.

---

## 3. Funnel completo (contenido → cierre) — 90 días

### Top of funnel (TOF)

- **TikTok / Reels:** errores costosos en obra, “un Excel que mató el margen”, normativa laboral en tono práctico, **sin vender Tuvia en el primer 5s**.  
- **Facebook grupos / comunidades:** comentar con valor, luego contenido propio.  
- **LinkedIn:** casos, foto de obra, **dolor de director de proyecto** — tono más formal.

**Objetivo TOF:** vistas, guardados, clic al perfil o link en bio.

### Middle of funnel (MOF)

- Landing **dedicada por campaña** (misma home con UTM) o sección `/obras` si crece SEO.  
- Lead magnet opcional: **checklist “10 fugas de dinero en obra”** (PDF) o **plantilla de control semanal** — a cambio de email + WhatsApp.  
- **Demo agendada** o **respuesta por WhatsApp** en <24 h.

**Objetivo MOF:** email / teléfono / conversación.

### Bottom of funnel (BOF)

- Trial 14 días **con onboarding asistido** (llamada corta).  
- Stripe ya activo: asegurar **correo de bienvenida + checklist día 1–3–7**.  
- Cierre: **pago** o **plan anual con incentivo** (si aplica política comercial).

**Objetivo BOF:** MRR y retención día 30.

### Video → lead (flujo práctico)

1. Video termina con **una sola instrucción:** “Link en bio → [página con WhatsApp + checklist]”.  
2. En landing: **hero con WhatsApp** + formulario corto (nombre, empresa, teléfono).  
3. Oferta: **“Diagnóstico 15 min de tus costos por obra”** (no “demo genérica”).

---

## 4. Estrategia de captación de leads

| Pregunta | Recomendación |
|----------|----------------|
| ¿Landing directa o con lead magnet? | **Híbrido:** home principal para conversión general + **página o modal** para PDF/checklist en ads fríos. |
| ¿WhatsApp, formulario o demo? | **WhatsApp + formulario corto.** En MX, WhatsApp acelera confianza; el formulario alimenta CRM y seguimiento. Demo agendada para cuentas >X trabajadores o ticket alto. |
| Mensaje para convertir | *“Te mandamos en 2 min el acceso a la prueba y un ejemplo de cómo una obra de [tipo] ve utilidad por semana.”* |

---

## 5. Flujo de conversión (usuario real)

1. Ve video en red social.  
2. Clic en bio → **landing con UTM** (`?utm_source=tiktok&utm_campaign=...`).  
3. **Acción:** WhatsApp (“Hola, vi el video sobre [tema], quiero el checklist / la demo”).  
4. **Seguimiento:** respuesta plantilla + **pregunta de calificación** (obras activas, empleados, ciudad).  
5. Si califica: **llamada 15 min** o **invitación a trial** con correo de bienvenida.  

**Copy inicial WhatsApp (equipo ventas):**

> *“Hola [Nombre], gracias por escribirnos desde [red]. Para orientarte bien: ¿cuántas obras activas manejan hoy y en qué ciudad operan? Con eso te digo si el trial de 14 días te sirve tal cual o conviene una llamada corta de 15 min.”*

---

## 6. Errores críticos en SaaS de construcción (niche)

**Landing**

- Features sin **resultado en pesos o tiempo**.  
- Testimonios falsos o placeholder visibles.  
- Demasiados CTAs sin prioridad.  
- Ignorar **WhatsApp** en MX.

**Ventas**

- Demo de producto antes de **entender su obra y dolor**.  
- Precio sin anclar a **costo del problema** (fugas, horas admin, multas).  
- No pedir **campeón interno** (quién va a usar el sistema día a día).

**Comunicación**

- Jerga tech o ERP.  
- Prometer “transformación digital” vacía.  
- No dar **plan de primeros 7 días** post-registro.

---

## 7. Recomendaciones técnicas (basadas en el código)

### Frontend — prioridad alta

1. **`lib/siteMetadata.ts`:** sustituir `tudominio.com` por dominio real; validar `NEXT_PUBLIC_SITE_URL` en prod.  
2. **`LandingSocialProof.tsx`:** eliminar copy de “sustituye cuando…” en producción; usar testimonios reales o **formato “piloto”** honesto.  
3. **Unificar CTAs:** props o `variant` en `LandingHero` / `LandingFinalCta` (`primaryCta: 'register' | 'demo' | 'whatsapp'`).  
4. **Componente nuevo sugerido:** `LandingFaq.tsx` (acordeón) + ancla `#faq`.  
5. **Componente nuevo:** `LandingHowItWorks.tsx` (3–4 pasos).  
6. **WhatsApp:** botón con `https://wa.me/52XXXXXXXXXX?text=...` (número en env).  
7. **Nav:** añadir enlace a `#problema` o renombrar “Producto” a recorrido completo.

### Tracking y datos

- Eventos `data-analytics` o `gtag` / Plausible / Meta Pixel en: clic CTA hero, envío demo, clic WhatsApp, scroll 50%, vista pricing.  
- **UTM** en enlaces de bio (documentar tabla UTM por campaña).

### Backend — útil para funnel

- `POST /demo-request` ya existe — **confirmar** notificación a email interno y almacenamiento en `demoRequest`.  
- Opcional: endpoint `POST /leads` para lead magnet (mismo modelo ampliado con `source`, `utm_campaign`).  
- Webhook o cola para **notificar WhatsApp Business API** (fase 2).

---

## 8. Resumen ejecutivo

- La landing **no está mal planteada estructuralmente**; necesita **foco de CTA**, **prueba social real**, **FAQ**, **pasos claros**, **WhatsApp**, y **metadata/SEO corregidos**.  
- En 90 días, el ingreso viene de **tráfico consistente TOF + respuesta rápida en WhatsApp + trial con onboarding** — el código ya soporta demo request y registro; falta **medición y mensajes** alineados por etapa.

---

## 9. Instrucciones para el siguiente paso (Claude / implementación)

1. Priorizar cambios de copy en `LandingHero`, `LandingSocialProof`, `LandingPricing` (CTAs).  
2. Añadir `LandingFaq` + `LandingHowItWorks` y montarlos en `LandingHome.tsx` entre secciones existentes.  
3. Variable de entorno `NEXT_PUBLIC_WHATSAPP_NUMBER` + componente `WhatsAppCtaButton`.  
4. Revisar `SITE_URL` y despliegue OG.  
5. Definir **un solo CTA primario** por campaña mediante feature flag o query `?cta=demo`.

---

*Documento generado para análisis CRO y alineación producto/marketing/engineering — Tuvia.*
