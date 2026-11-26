# Tuvia — Sistema de manual de uso + videos educativos (ejecución)

**Producto:** Tuvia — SaaS de gestión de obra  
**Audiencia:** Arquitectos, residentes de obra, personal administrativo (México / Latinoamérica)  
**Principio:** Manual por **tareas reales**, no por nombres de módulos.  
**Formato de grabación:** Celular, bien iluminado, pantalla + voz clara (30–90 s por video).

---

## Conformación visual Tuvia (para thumbnails, intros y ayuda in-app)

Usa esta paleta para overlays, subtítulos y piezas en el dashboard de ayuda (alineado con `globals.css` / Tailwind).

| Rol | Nombre en código | Hex | Uso sugerido |
|-----|------------------|-----|----------------|
| **Primario** | `tuvia-primary` | `#1E3A8A` | Títulos, botones principales, barra de ayuda, progreso |
| **Secundario / éxito** | `tuvia-secondary` | `#10B981` | Checklist completado, “listo”, acento positivo |
| **Texto fuerte** | `tuvia-dark` | `#1F2937` | Cuerpo de texto sobre fondo claro |
| **Fondo suave** | `tuvia-light` | `#F3F4F6` | Tarjetas de ayuda, panel lateral de videos |
| **Neutro** | slate (Tailwind) | `slate-50` … `slate-600` | Fondos de app, bordes, texto secundario |

**Mini guía de thumbnail:** Fondo `#F3F4F6` o blanco, barra inferior `#1E3A8A` con título en blanco, icono o check `#10B981`. Evita más de 2 colores de marca por miniatura.

---

## 1. Estructura del manual (por flujo real)

| Fase | Enfoque | Meta de adopción |
|------|---------|------------------|
| **Primer día** | Alta, primera obra, primer equipo | Que “vean algo suyo” en 1 sesión |
| **Primera semana** | Rutina básica: asistencia, un pedido, revisar números | Que entren sin miedo todos los días |
| **Operación diaria** | Residente: qué tocar en obra; admin: qué revisar | Menos WhatsApp paralelo |
| **Operación semanal** | Nómina semanal de punta a punta | El mayor ahorro de tiempo y errores |
| **Control de costos** | Entender gasto por obra vs presupuesto | Decisión con datos |
| **Gestión de materiales** | Pedidos alineados a obra y catálogo | Menos compras duplicadas |
| **Toma de decisiones** | Reportes simples: “¿voy bien o mal?” | Retención y valor percibido |

---

## 2. Fichas de contenido (por sección)

Cada ficha incluye: A–F como pediste. Los textos están en **español de obra**, México.

---

### SECCIÓN A — Primer día (setup inicial)

#### Título orientado a acción

**Cómo dejar lista tu cuenta y tu primera obra en menos de 15 minutos**

#### Explicación simple

Antes de “usar el sistema”, hay que decirle a Tuvia **quién eres**, **cuál es tu empresa** y **en qué obra estás trabajando**. Si no hay obra cargada, todo lo demás (nómina, materiales) se confunde. Este paso es el cimiento: una obra, bien nombrada, con el equipo correcto.

#### Guion de video (45–75 s)

| Momento | Texto |
|---------|--------|
| **Hook (0–3 s)** | “Si no cargas tu obra primero, después nadie sabe en qué gasto estás.” |
| **Problema** | En Excel y WhatsApp mezclan obras; aquí la obra es el centro de todo. |
| **Paso a paso** | 1) Entrar a tu cuenta. 2) Ir a **Obras** (o proyectos). 3) **Crear obra** con nombre claro (ej. *Residencial López*). 4) Invitar o dar de alta al **residente** y al **admin** con su rol. 5) Verificar que la obra aparece en el menú. |
| **Cierre** | “Con esto ya puedes registrar gente y gasto **en la obra correcta**. Siguiente video: registrar tu primer trabajador.” |

#### Título YouTube

`Tuvia: cómo crear tu primera obra y no mezclar gastos en México`

#### Descripción de video

```
Aprende a cargar tu primera obra en Tuvia en pocos minutos. Para constructoras y equipos
que manejan varias obras y quieren orden desde el día uno. Sin tecnicismos.

👉 Siguiente paso: dar de alta a tu equipo en la obra.
```

#### Ubicación en dashboard

- **Módulo:** `dashboard` inicial / `config` (según dónde esté “Obras” o “Proyectos”).
- **UI:** Tarjeta **“Primeros pasos”** (checklist) o banner superior en primera visita.
- **Contextual:** Botón **“¿Cómo creo una obra?”** junto al botón **Nueva obra** (tooltip o enlace a centro de ayuda).

---

#### Título orientado a acción

**Cómo dar de alta a tu primer trabajador en la obra correcta**

#### Explicación simple

La nómina y la asistencia **cuelgan** del trabajador. Si el trabajador no está en la obra, no puede aparecer en la nómina de esa obra. Un solo trabajador bien dado de alta enseña al equipo el patrón para el resto.

#### Guion de video (45–60 s)

| Momento | Texto |
|---------|--------|
| **Hook** | “Si el trabajador no está en la obra, no existe para la nómina de esa obra.” |
| **Problema** | Evita duplicados y nombres mal escritos que después cuestan en IMSS y pagos. |
| **Pasos** | 1) Entrar a la **obra**. 2) **Trabajadores** o **Personal**. 3) **Agregar** datos mínimos (nombre, puesto). 4) Guardar y revisar que aparece en la lista. |
| **Cierre** | “Ya puedes marcar asistencia y más adelante la nómina. No salgas sin verificar la obra arriba.” |

#### Título YouTube

`Tuvia: registrar trabajadores en obra (paso a paso) | Constructoras México`

#### Descripción

```
Cómo dar de alta a tu primer trabajador en la obra correcta en Tuvia. Ideal para
administración y residentes. Evita errores de nómina por obra equivocada.
```

#### Ubicación en dashboard

- **Módulo:** `workers` / `projects/[id]/workers` (lista de trabajadores de la obra).
- **UI:** Botón **“+”** o **Nuevo trabajador** → enlace **“Ver tutorial (1 min)”** debajo del título del formulario.

---

### SECCIÓN B — Primera semana (uso básico)

#### Título orientado a acción

**Cómo registrar asistencia en obra sin complicarte (desde el celular)**

#### Explicación simple

La asistencia es la **base de la nómina**. Si el residente no la marca, el administrativo pierde horas reconciliando. Este video es para que el de obra **toque lo mínimo** y todos confíen en el número.

#### Guion de video (60–90 s)

| Momento | Texto |
|---------|--------|
| **Hook** | “Tres toques al día y la nómina deja de ser pelea.” |
| **Problema** | Grupos de WhatsApp con fotos de lista no cuadran con pagos. |
| **Pasos** | 1) Abrir Tuvia en el **celular**. 2) Entrar a la **obra** del día. 3) **Asistencia** (o entrada/salida según flujo). 4) Marcar **presente / falta** por trabajador o flujo diario. 5) Guardar. 6) Decir al admin que revise el resumen. |
| **Cierre** | “Con esto ya hay registro serio para la semana. Siguiente: cerrar la nómina.” |

#### Título YouTube

`Asistencia en obra con Tuvia desde el celular | Residente de obra`

#### Descripción

```
Tutorial corto para residentes: cómo registrar asistencia en Tuvia por obra
en México. Sin instalar apps raras: solo el navegador del teléfono.
```

#### Ubicación en dashboard

- **Módulo:** `projects/[id]/attendance` (o ruta equivalente de asistencia).
- **UI:** **Tooltip** en el primer acceso: “¿Primera vez?” → abre video. Icono **“?”** fijo en la barra de la vista de asistencia.

---

### SECCIÓN C — Operación diaria

#### Título orientado a acción

**Qué revisa el administrador cada mañana (5 minutos)**

#### Explicación simple

El **admin** no “usa todo el sistema”: revisa **señales** (asistencia de ayer, pedidos pendientes, alertas). Eso reduce el “¿ya quedó?” en WhatsApp.

#### Guion de video (45–60 s)

| Momento | Texto |
|---------|--------|
| **Hook** | “Si no revisas tres cosas, el sistema no te sirve de nada.” |
| **Problema** | Sin rutina, Tuvia se vuelve otro lugar donde nadie mira. |
| **Pasos** | 1) **Dashboard** o **resumen**. 2) Ver **asistencia** del día anterior por obra. 3) Ver **pedidos** o **materiales** abiertos. 4) Responder solo lo que falta. |
| **Cierre** | “Esto es la rutina diaria. La semana es la nómina.” |

#### Título YouTube

`Qué revisar cada día en Tuvia (administración de obra) | Rutina 5 minutos`

#### Descripción

```
Rutina diaria para personal administrativo en constructoras: qué mirar en Tuvia
cada mañana para evitar sorpresas en obra y en nómina.
```

#### Ubicación en dashboard

- **Módulo:** `dashboard` (home después de login).
- **UI:** Widget **“Tu checklist de hoy”** con enlace al video; o sección **Ayuda** en sidebar.

---

### SECCIÓN D — Operación semanal (nómina)

#### Título orientado a acción

**Cómo hacer tu primera nómina semanal en 10 minutos (sin perder el hilo)**

#### Explicación simple

La nómina semanal es donde **caja** y **obra** se encuentran. El video debe mostrar **orden**: semana, obra, trabajadores, revisión, cierre. Si algo falla, casi siempre es **asistencia** o **obra** mal elegida.

#### Guion de video (75–90 s)

| Momento | Texto |
|---------|--------|
| **Hook** | “La nómina no es magia: es asistencia + semana + obra.” |
| **Problema** | Pagar “a ojo” sin semana cerrada es el error #1 en PyME. |
| **Pasos** | 1) Ir a **Nómina**. 2) Elegir **obra** y **semana** (o periodo que usen). 3) Revisar que **asistencia** de la semana está cargada. 4) Revisar **importes** o días. 5) **cerrar** o **generar** según el flujo. 6) Exportar o compartir PDF si aplica. |
| **Cierre** | “Si cuadra aquí, cuadra en caja. Si no, vuelve a asistencia.” |

#### Título YouTube

`Nómina semanal en Tuvia en 10 minutos | Constructoras México`

#### Descripción

```
Cómo generar tu primera nómina semanal en Tuvia: obra, semana, revisión y cierre.
Para administradores que vienen de Excel y WhatsApp. Paso a paso.
```

#### Ubicación en dashboard

- **Módulo:** `payroll` (lista / detalle de nómina).
- **UI:** **Banner** la primera vez que abren Nómina: “Ver video obligatorio (10 min)”. Botón **Ayuda** en pantalla de **nueva nómina** / **selección de semana**.

---

### SECCIÓN E — Control de costos

#### Título orientado a acción

**Cómo ver si tu obra va ganando o perdiendo (sin ser contador)**

#### Explicación simple

El dueño no quiere **contabilidad**, quiere **señal**: ¿este mes me estoy comiendo el anticipo? El video conecta **dashboard financiero** con **obras** en lenguaje de obra.

#### Guion de video (60–90 s)

| Momento | Texto |
|---------|--------|
| **Hook** | “No necesitas saber contabilidad: necesitas ver si la obra te está comiendo.” |
| **Problema** | Mezclar gastos de obras y enterarte al final. |
| **Pasos** | 1) Ir a **Finanzas** o **dashboard**. 2) Filtrar por **obra**. 3) Ver **gastos** vs **ingresos** o **utilidad** (según pantalla real). 4) Leer la tendencia: **verde** vs **rojo**. 5) Si algo no cuadra, revisar **nómina** y **materiales** de esa obra. |
| **Cierre** | “Esto es para decidir: ¿meto más gente o aprieto compras?” |

#### Título YouTube

`Control de costos por obra en Tuvia | Finanzas simples para constructoras`

#### Descripción

```
Aprende a leer el control de costos por obra en Tuvia: utilidad, gastos y señales
sin ser contador. Enfocado en constructoras en México.
```

#### Ubicación en dashboard

- **Módulo:** `financial` / dashboard financiero.
- **UI:** **Tooltip** en el primer KPI: “¿Qué significa este número?” → video. Tarjeta de ayuda lateral **colapsable** (`#F3F4F6` fondo, acento `#1E3A8A`).

---

### SECCIÓN F — Gestión de materiales

#### Título orientado a acción

**Cómo hacer un pedido de material que no se duplique ni se pierda**

#### Explicación simple

El pedido debe decir **qué**, **cuánto**, **para qué obra** y **quién lo autoriza**. Si falta uno, vuelve el WhatsApp paralelo.

#### Guion de video (60–75 s)

| Momento | Texto |
|---------|--------|
| **Hook** | “Un pedido mal hecho = compra doble o material en la obra equivocada.” |
| **Problema** | Pedidos por llamada sin registro cuestan dinero y tiempo. |
| **Pasos** | 1) **Materiales** o **Pedidos**. 2) Elegir **obra**. 3) Seleccionar **material** del catálogo o alta rápida. 4) **Cantidad** y **fecha** necesaria. 5) **Enviar** / **confirmar**. 6) Admin **verifica** contra presupuesto si aplica. |
| **Cierre** | “Si el pedido vive aquí, no pelean en el almacén.” |

#### Título YouTube

`Pedidos de materiales en Tuvia por obra | Evita compras duplicadas`

#### Descripción

```
Tutorial de pedidos de materiales enlazados a obra y catálogo en Tuvia.
Para residentes y compras en construcción en México.
```

#### Ubicación en dashboard

- **Módulo:** `materials` / `projects/[id]/orders` según producto.
- **UI:** Botón **“Primer pedido”** en flujo vacío (empty state) con thumbnail y play.

---

### SECCIÓN G — Toma de decisiones

#### Título orientado a acción

**Cómo usar el tablero para la junta semanal de obra (3 números)**

#### Explicación simple

La **junta** en obra no es para “ver el sistema”, es para **3 decisiones**: ¿vamos a tiempo? ¿vamos a presupuesto? ¿qué falta comprar? El video reduce la reunión a **números** que ya están en Tuvia.

#### Guion de video (45–75 s)

| Momento | Texto |
|---------|--------|
| **Hook** | “La junta no es para quebrarse: es para decidir con tres números.” |
| **Problema** | Reuniones sin datos = solo quejas. |
| **Pasos** | 1) Abrir **dashboard** / **obra**. 2) Número 1: **avance** o **costo acumulado**. 3) Número 2: **nómina** de la semana. 4) Número 3: **materiales** o **pendientes**. 5) Asignar **dueño** y **fecha** a lo que falta. |
| **Cierre** | “Si sales de la junta con tres acciones, Tuvia ya pagó.” |

#### Título YouTube

`Tuvia: cómo preparar la junta semanal de obra con datos reales`

#### Descripción

```
Cómo usar Tuvia para preparar la reunión semanal de obra: costos, nómina y
materiales en un solo lugar. Para directores y administración.
```

#### Ubicación en dashboard

- **Módulo:** `dashboard` + `projects/[id]`.
- **UI:** Sección **“Reportes para la juntas”** en el centro de ayuda; enlace desde **Resumen de obra**.

---

## 3. Estructura para el dashboard (ayuda in-app)

### Centro de ayuda (página única recomendada)

- **Ruta sugerida:** `/help` o `/ayuda` (dentro del app shell).
- **Secciones:** Mismas 7 fases del manual (acordeón o pestañas).
- **Cada tarjeta:** Título, 2 líneas de valor, **Play**, duración, “¿Dónde estoy en la app?” (1 línea).

**Diseño sugerido (colores):**

- Fondo página: `bg-slate-50` o `#F3F4F6`.
- Tarjeta: `bg-white`, borde `border-slate-200`, título **#1E3A8A**.
- Badge duración: `#10B981` texto blanco o texto `#10B981` sobre fondo `emerald-50`.

### Videos por módulo (mapeo)

| Área de la app | Videos que deben listarse ahí |
|----------------|-------------------------------|
| Obras / proyectos | Crear primera obra; Pedidos (si aplica) |
| Trabajadores | Alta de trabajador |
| Asistencia | Asistencia desde celular |
| Nómina | Nómina semanal 10 min |
| Finanzas / dashboard | Control de costos; Junta semanal |
| Materiales / pedidos | Pedido de material |
| Home / dashboard | Rutina diaria admin (5 min) |

### Acceso rápido contextual (prioridad de implementación)

1. **Empty states** (sin datos): “Ver cómo empezar” → video corto.  
2. **Primera visita** a cada módulo: `localStorage` o flag de usuario → modal **dismissible** con video.  
3. **Icono `?`** en headers de pantalla: panel lateral con **1 video** + 3 bullets.  
4. **Checklist de onboarding** (día 1–7): cada ítem enlaza a **un** video; al completar, confetti sutil o badge `#10B981`.

---

## 4. Priorización: 5 videos a grabar primero

| # | Video | Problema que resuelve | Por qué es crítico |
|---|--------|------------------------|-------------------|
| 1 | **Primera obra + contexto** | Mezcla de gastos entre obras / datos en el aire | Sin obra, todo lo demás falla; es el “aha” inicial. |
| 2 | **Nómina semanal en 10 min** | Horas en Excel, pagos mal cuadrados | **Máximo dolor** y **máximo valor** percibido en PyME. |
| 3 | **Asistencia desde celular** | Residente no adopta / datos no llegan | Desbloquea la nómina; sin esto, la nómina no confía. |
| 4 | **Alta de trabajador en la obra** | Errores en nómina y personal duplicado | Baja soporte “¿por qué no aparece en nómina?” |
| 5 | **Control de costos por obra (sin ser contador)** | “No sé si gano” | Alinea al dueño con el producto; sube retención. |

**Orden de grabación sugerido:** 1 → 4 → 3 → 2 → 5 (flujo lógico de datos: obra → gente → asistencia → nómina → decisión).

---

## 5. Estilo de contenido (guía para quien graba y edita)

### Tono

- **Directo, de persona a persona**, como si hablaras en la obra.  
- **Verbos en imperativo:** “Toca”, “Elige”, “Revisa”, “Guarda”.  
- **Frases cortas.** Una idea por frase.

### Errores a evitar

- ❌ “Módulo”, “integración”, “flujo de trabajo”, “optimizar”.  
- ❌ Mostrar **más de 5 clics** sin cortar en capítulos.  
- ❌ Prometer **tiempo exacto** si el producto varía por plan (mejor “unos minutos”).  
- ❌ Leer el manual de legal o de contabilidad en voz alta.

### Buenas prácticas

- ✅ Decir **nombre de la obra** en pantalla en ejemplo (“Residencial López”).  
- ✅ Mostrar **celular** en un video y **escritorio** en otro si el flujo difiere.  
- ✅ **Subtítulos quemados** (mucho ruido en obra).  
- ✅ **Un solo error común** al final: “Si no sale, revisa que arriba diga la obra correcta.”  
- ✅ **Branding:** barra inferior `#1E3A8A`, logo Tuvia claro, acento `#10B981` solo para “✓ Listo” o progreso.

---

## Checklist de ejecución (para el equipo)

- [ ] Validar nombres de rutas reales en la app (`/projects`, `/payroll`, etc.) y ajustar “Ubicación en dashboard” en este documento.  
- [ ] Crear playlist en YouTube con **nombre del producto + México** en la descripción del canal.  
- [ ] Implementar **Centro de ayuda** v1 con los 5 videos prioritarios.  
- [ ] Medir: clics en ayuda, % onboarding completado, tickets de soporte con etiqueta “cómo usar” antes/después.

---

*Documento listo para producción de contenido y alineado a la paleta Tuvia (`#1E3A8A`, `#10B981`, `#1F2937`, `#F3F4F6`). Ajustar rutas de módulos al código final de cada deploy.*
