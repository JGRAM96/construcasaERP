# Análisis comercial del sistema Tuvia

Documento orientado a **decisión de compra, marketing y ventas**. No describe arquitectura técnica.

---

## 1. Qué es el producto (explicado para cliente)

**Tuvia** es una plataforma en la nube para **controlar la economía y la operación de obras de construcción en México**: en un solo lugar puedes ver si los proyectos **están ganando o perdiendo dinero**, sin depender de Excel suelto, WhatsApp como archivo ni “el Excel del contador”.

### Qué problema resuelve en constructoras

- **Opacidad de costos:** los gastos (nómina, materiales, subcontratos) viven repartidos; el margen real aparece tarde o nunca.
- **Riesgo operativo y legal:** personal y acuerdos sin respaldo formal; decisiones con información incompleta.
- **Tiempo perdido:** cortes de nómina, reportes y seguimiento hechos a mano cada semana.

### Qué tipo de empresa lo necesita

- **Constructoras y desarrolladoras** con **varias obras activas** o en crecimiento (de equipos chicos a medianos).
- Dueños o directores que **necesitan decidir con números**, no solo con intuición.
- Quienes ya **sintieron el techo del Excel** o del WhatsApp como “sistema”.

---

## 2. Funcionalidades clave convertidas en beneficios

| Área | Qué hace (en negocio) | Beneficio | Dolor que ataca |
|------|------------------------|-----------|-----------------|
| **Obras (proyectos)** | Centraliza cada obra como un “centro de costo” con su propio contexto. | Claridad de qué pertenece a qué proyecto; menos mezclas de gastos. | “No sé cuánto llevaba gastada la obra X.” |
| **Nóminas** | Calcula y gestiona nóminas por obra/semana, con trazabilidad. | Menos errores en captura; cierre más rápido; base para comparar mano de obra vs presupuesto. | “Cada quincena armamos el corte a mano y nadie confía en el número.” |
| **Personal / trabajadores** | Ficha de trabajador, asignación a obras, contratos desde plantillas. | Menos riesgo laboral por informalidad; expediente en un solo sitio. | “Pagamos en efectivo y el papeleo va atrasado.” |
| **Asistencia** | Registro de asistencia ligado a la obra (donde aplique el flujo). | Base objetiva para nómina y disputas; menos “memoria” y discusiones. | “No sé si vino o no; al final pagamos igual.” |
| **Materiales y pedidos** | Pedidos de materiales por obra, conexión con costos. | Control de compras; menos fugas y duplicidades. | “Compramos dos veces o nos clavan precio porque no hay historial.” |
| **Subcontratos** | Seguimiento de subcontratistas y pagos asociados a la obra. | Visibilidad del total comprometido vs facturado. | “El sub dijo una cosa y la obra otra; al cierre salen sorpresas.” |
| **Finanzas / tablero** | Vista de costos y desglose (materiales, nómina, subcontratos, etc. según plan). | **Decisión con ROI:** ver dónde se va el dinero sin armar reportes manuales. | “El dueño pide un Excel y tarda una semana en estar listo.” |
| **Contratos (rápido y avanzado)** | Generación de contratos (obra y formatos) con formularios guiados y plantillas. | Menos riesgo legal, más velocidad, menos abogado “a destajo” para lo repetible. | “Todo es de palabra o contratos atrasados.” |
| **Compras / roles (residente, compras)** | Permisos por rol (dashboard distinto según quien entra). | El comprador o residente no ve lo mismo que el dueño: menos ruido, más foco. | “A todos les aparece todo y se confunde el equipo.” |
| **Configuración, usuarios, invitaciones** | Equipo colabora con permisos; invitación por enlace. | Escala el uso sin perder control. | “Solo una persona sabía dónde estaba la info.” |

*Los límites concretos (número de obras, usuarios, módulos finos) dependen del **plan** contratado; el enfoque comercial es: **más obras y más módulos = más control y menos fricción a medida que crece la empresa.***

---

## 3. Flujo completo del usuario (end-to-end)

1. **Aterriza en la web (landing):** ve el mensaje de **control de costos y márgenes**, botón a **WhatsApp** (“Quiero ver si me funciona”) y contenido de problema / cómo funciona / precios aproximados.
2. **Fricción posible:** si no le queda claro *qué va a ver* en la demo, puede no escribir.
3. **Conversación por WhatsApp:** aquí se define si hay **demo en vivo** o **seguimiento comercial** (el producto hoy empuja a contacto humano, no a “registro y prueba en 1 clic”).
4. **Abandono potencial:** entre “me interesó” y “agendamos” — respuesta, tiempo de vuelta, y si el vendedor conecta *dolor + demo*.
5. **Registro / cuenta:** el cliente crea usuario (p. ej. email) y entra al flujo de **onboarding** (nombre de empresa, plan, pago vía flujo de facturación del producto).
6. **Fricción:** varios pasos (cuenta + empresa + plan + pago) — cada uno es un punto de salida si no ve valor intermedio o si el trial/pago no está claro.
7. **Primera operación real:** crea **obra**, **trabajadores**, **nóminas o pedidos** según su rol. El “momento aha” suele ser el **primer tablero o primer corte** donde los números *cuadran* con lo que vive en obra.
8. **Abandono en adopción:** si nadie carga datos 2–3 semanas, el valor no aparece; el sistema solo funciona con **disciplina de carga mínima**.

**Resumen:** el embudo no es “landing → prueba self-service pura” sino **landing → relación (WhatsApp) → activación con ayuda** → operación. Los mayores riesgos de abandono están **antes de la demo** y **en las primeras 2 semanas de uso** sin ritual de carga.

---

## 4. Análisis del funnel actual

**Suposición alineada con la landing hoy:** tráfico → **CTA primario a WhatsApp** (no a registro inmediato).

| Etapa | Qué pasa hoy (visión comercial) | Dónde se pierde gente |
|-------|---------------------------------|------------------------|
| **Landing → WhatsApp** | El visitante compara, lee dolor, ve mock de tablero. | Quien no se identifica con “margen/obra” o quien prefiere **probar sola** sin hablar. |
| **WhatsApp → demo** | Depende 100% de **velocidad y calidad** de respuesta y de **script de diagnóstico** (2–3 preguntas) antes de mostrar producto. | “Te escribo después”, falta de **horario/SLA** visible, o respuesta genérica. |
| **Demo → cliente** | Cierre = confianza + prueba de que **encaja con su flujo** + oferta de plan. | Fricción de **pago** (tema mental), falta de **prueba con sus números**, o un champion interno que no sabe vender hacia arriba. |

**Información que suele faltar para convertir (y que conviene añadir o verbalizar en venta):**

- **Para quién no es** (obras de un solo operador, sin interés en margen, etc.) — afinar ICP.
- **Qué pasa en los primeros 7 días** (checklist: “carga 1 obra, X trabajadores, 1 corte de nómina”) — **reduce miedo post-compra**.
- **Diferencia clara de planes** en **resultado** (“hasta N obras, ves finanzas globales, contratos, etc.”), no solo en tablas técnicas.

---

## 5. Propuesta de mejora de conversión

### Landing

- Añadir un **CTA secundario** al registro o a “Ver precios” **sin quitar** WhatsApp (captura a quien no quiere hablar aún).
- Sección **“En 30 días lograrás X si…”** (resultado concreto, no feature).
- **Prueba social:** logos, cifra de obras/empresas o testimonio breve aunque sea piloto.
- Vídeo **10–20 s** del tablero de finanzas o del flujo nómina → **reduce incertidumbre** antes de WhatsApp.

### Flujo de demo

- **Script de 15 min:** (1) dolor, (2) 1 obra demo, (3) un número que importa (margen, nómina, pedido) — cierre con siguiente paso **explícito** (propuesta, trial o pago).
- Enviar **resumen por WhatsApp** al terminar la demo (refuerza memoria y decisores).

### Automatizaciones posibles (quick wins de marketing, no requisito de producto)

- **Respuesta automática** de WhatsApp con 2 preguntas + link a calendly o a video corto.
- **Email o WhatsApp** D+1 a leads que abrieron y no respondieron: “¿Sigue el tema del control de obras encima de la mesa?”

### Quick wins de producto (impacto comercial)

- **Checklist** post-registro: “3 pasos para ver tu primer margen” en pantalla o por email.
- **Plantilla** de “primera nómina / primer pedido” con datos mínimos — baja carga mental.

---

## 6. ICP (perfil de cliente ideal)

| Dimensión | Descripción |
|-----------|------------|
| **Tipo de empresa** | Constructora, desarrolladora o integradora que maneja **2+ obras al año** o **varias en paralelo**; con al menos 1 persona dedicada a **obra + compras o admin** (aunque sea el dueño a medias). |
| **Tamaño** | Equipos de **5–80 personas** en campo + oficina (orden de magnitud); obras de ticket medio a alto en valor relativo. |
| **Dolores principales** | Margen poco claro, nómina y materiales en Excel/WhatsApp, **decisiones tarde**, riesgo de errores en pagos. |
| **Qué los hace pagar** | **Miedo a perder dinero en la obra** + **cansancio de armar reportes a mano** + **imagen profesional** con clientes e inversionistas. |
| **Dónde no insistir (anti-ICP)** | Obra única aislada sin interés en digitalizar; equipos que no cargarán datos; buscando solo contabilidad general (no control por obra), salvo re-posicionar el mensaje. |

---

## 7. Mensajes de venta (listos para usar)

### 3 hooks principales

1. *“En obra el dinero no se pierde en un solo golpe: se te va en small talk y en Excel. Tuvia te dice si esa obra te está dejando ganancia mientras aún le puedes mover.”*  
2. *“La nómina y los materiales ya los pagas. Lo que no tienes es **una sola pantalla** donde se vea si el proyecto aguanta esos pagos.”*  
3. *“Implementación en 1 día: no es otra app más; es dejar de ser el rehén de tu propio Excel.”*  

### 3 propuestas de valor claras

1. **Claridad de margen** — costos de obra, nómina, materiales y subcontratos en un solo criterio de lectura.  
2. **Menos riesgo operativo** — personal y contratos con trazo formal y equipos con permisos claros.  
3. **Velocidad de gestión** — de cortes y pedidos a reportes, sin rearmar el mismo reporte cada lunes.  

### 3 pitches cortos (estilo WhatsApp)

1. *Hola, soy de Tuvia. Trabajamos con constructoras que ya facturan pero **no ven el margen por obra a tiempo**. Si te pasa, en 15 min te muestro cómo conectar nómina + materiales y ver dónde se va el dinero. ¿Te late esta semana?*  

2. *Te escribo porque muchas obras dejan de ser rentables no por mala venta, sino por **fugas en obra** (nómina, compras, subs). Tuvia junta eso en un tablero. Si quieres, te enseño con un ejemplo. ¿Cómo le estás haciendo hoy?*  

3. *Diferencia simple: hoy el dinero vive en 5 chats y 3 hojas; con Tuvia vive en **un solo lugar** y el dueño deja de pedir un Excel el viernes para enterarse el lunes. ¿Te mando un video de 1 min o agendamos?*  

---

*Documento generado para alinear marketing, ventas y dirección con la propuesta de valor de la plataforma. Ajustar cifras de planes y oferta comercial según hoja de precios vigente y política de demos.*
