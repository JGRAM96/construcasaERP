# Refinamiento estrategico CRO — Landing Tuvia v3

Revision critica del analisis previo + estrategia accionable.
Sin cambios de codigo. Solo decisiones de conversion.

---

## 1. Evaluacion critica del analisis previo

### Lo que es REALMENTE critico (si, hay que hacerlo)

| Punto del analisis previo | Veredicto | Por que |
|--------------------------|-----------|---------|
| Falta urgencia/escasez | CRITICO -- confirmo | Sin razon para actuar hoy, no hay conversion. El constructor tiene 50 problemas mas urgentes que "explorar un software". Si no le das razon para actuar AHORA, se fue. |
| Falta anclaje economico en precios | CRITICO -- confirmo | El precio sin contexto de perdida es un muro. Pero el analisis previo sobreestima la complejidad: no necesitas calculadora. Necesitas UNA linea arriba de los precios. |
| FAQ dice "1 a 3 dias" cuando es 1 dia | CRITICO -- subestimado en el analisis previo | Esto es peor que un error de copy. El onboarding en 1 dia es probablemente el diferenciador mas fuerte de Tuvia frente a cualquier alternativa. Y el propio FAQ lo minimiza. Es como si un restaurante de comida rapida dijera "tu orden en 15 a 45 minutos". Mata la propuesta. |

### Lo que es "nice to have" (no urgente)

| Punto del analisis previo | Veredicto | Por que |
|--------------------------|-----------|---------|
| Reducir dolores de 6 a 4 | BAJO IMPACTO | 6 esta bien si se scanean rapido. El problema no es la cantidad, es que todos dicen lo mismo sin pesos ni tiempo. Mejor agregar una cifra a 2 de los existentes que eliminar items. |
| Reposicionar Oferta antes de Precios | RIESGO | Suena logico en teoria. En practica, el usuario que no sabe el precio se pregunta "cuanto cuesta?" durante toda la oferta y no procesa el mensaje. El orden actual (Precios -> Oferta) funciona si el precio se enmarca bien. No mover sin testear. |
| Variar texto de CTA en cada seccion | MEDIO | El analisis previo tiene razon en que "Hablar por WhatsApp" 6 veces se vuelve invisible. Pero la solucion no es 6 textos creativos distintos. Son 2-3 variantes en los momentos clave: hero, post-dolor, oferta. El resto puede ser identico. |
| Acentos en todo el copy | COSMETICO -- PERO NECESARIO | El analisis lo marca como problema #4 en prioridad. Es demasiado alto. Los acentos no van a mover la tasa de conversion de 1% a 3%. Pero si se van a notar si el usuario es un ingeniero o arquitecto. Hacerlo, pero no antes de los cambios de contenido. |

### Lo que FALTA COMPLETAMENTE en el analisis previo

| Punto faltante | Impacto |
|---------------|---------|
| **Construcasa es verificable publicamente y el analisis no lo aprovecha.** Construcasa Arquitectura y Suministro para la Construccion, S.A. de C.V. tiene presencia en licitaciones de obra publica del gobierno de Guanajuato, ganaron la rehabilitacion del Teatro Manuel Doblado en 2025 por $9.4M MXN, llevan 20+ anos operando, estan en Yelp y Facebook. Esto NO se esta usando. | CRITICO |
| **El FinancialDashboardMock domina el fold inferior del hero.** Es un componente animado grande que empuja todo el contenido hacia abajo. En movil, el usuario puede pasar 2-3 scrolls solo en el hero antes de llegar a la seccion de problema. Esto diluye el flujo PAS. | ALTO |
| **No hay tracking de eventos.** La landing no tiene gtag, Plausible, Meta Pixel ni ningun evento de clic en WhatsApp, scroll a pricing, ni nada. Sin datos, todas las "mejoras" son apuestas ciegas. | CRITICO para iteracion |
| **El mensaje pre-cargado de WhatsApp es pasivo.** "Hola, quiero entender si estoy ganando dinero en mis obras" suena a curiosidad, no a intencion. El vendedor que recibe ese mensaje no sabe si es un lead caliente o alguien que dio clic por accidente. | MEDIO-ALTO |
| **Inconsistencia de CTAs en pricing.** Arranque y Empresa llevan a /register (autoservicio), pero Crecimiento lleva a WhatsApp (venta consultiva). Esto confunde el modelo de venta. Si la estrategia es venta consultiva, TODOS deberian ir a WhatsApp. Si hay autoservicio, hay que decidir para quien. | ALTO |

---

## 2. Los verdaderos puntos de fuga

El analisis previo se enfoca mucho en copy. Los puntos de fuga reales son mas profundos.

### Fuga 1: La landing no demuestra que Construcasa es real

El usuario lee "Construcasa Arquitectos, Leon, GTO" y piensa: "se lo inventaron."

**Realidad verificable de Construcasa:**
- Razon social: Construcasa Arquitectura y Suministro para la Construccion, S.A. de C.V.
- Fundada en 2004. Mas de 20 anos en la industria.
- Sede en Leon, Guanajuato (Pedregal del Valle 149).
- Adjudicada en licitacion publica 2025/072/D para la rehabilitacion del Teatro Manuel Doblado por $9,404,917 MXN.
- Registrada en directorios de empresa (DunsGuide, Yelp).
- Pagina de Facebook con 567 seguidores.

**Nada de esto esta en la landing.** El caso se presenta como un testimonio generico cuando hay suficiente evidencia publica para construir un caso de estudio verificable que NO depende de nombre personal ni foto.

**Por que importa:** Un constructor mexicano no confía en testimonios genericos. Pero si le dices "esta empresa gano una licitacion de $9.4 millones del gobierno de Guanajuato y usa Tuvia para controlar sus obras", eso cruza el umbral de confianza. Es verificable. Es serio. Es su mundo.

### Fuga 2: No hay razon economica para actuar hoy

El constructor promedio piensa: "Esto suena bien, algun dia lo veo." Y nunca regresa.

La landing no establece:
- Cuanto pierde por no tener control (costo del problema).
- Que la oferta es temporal (no hay deadline).
- Que la capacidad de implementacion es limitada (no hay escasez).

Sin estos tres elementos, la pagina es un folleto. Informa pero no convierte.

### Fuga 3: El modelo de venta esta partido

Crecimiento (plan estrella) -> WhatsApp (venta consultiva).
Arranque -> /register (autoservicio).
Empresa -> /register (autoservicio).

Esto mezcla dos modelos de venta en la misma pagina. Si el usuario objetivo es un constructor que desconfia de la tecnologia y compra por confianza personal, NINGUN plan deberia mandar a un formulario de registro frio. Todos deberian pasar por la conversacion.

Si el plan Arranque es para el usuario que ya sabe lo que quiere y puede autoatenderse, eso es correcto. Pero entonces el CTA deberia decir algo diferente a "Comenzar" (que suena igual para todos). Y el flujo de registro deberia pedirle al menos un telefono para seguimiento.

### Fuga 4: El hero hace trabajar al usuario en vez de trabajar para el

El H1 es una pregunta: "Sabes si tu obra te esta dejando dinero... o te esta costando?"

Las preguntas retoricas funcionan cuando la respuesta obvia genera incomodidad. Aqui la respuesta es "no se" -- que es exactamente lo que el usuario ya sabe. No le estas diciendo algo nuevo. No le estas generando una emocion que no tenia.

Comparar:
- "Sabes si tu obra te esta dejando dinero?" -> "No, la verdad no." (ya lo sabia)
- "El mes pasado, tu obra perdio entre $15,000 y $40,000. Ni te enteraste." -> incomodidad nueva

La primera confirma. La segunda confronta. La conversion viene de la confrontacion, no de la confirmacion.

### Fuga 5: La seccion "Como funciona" empieza vendiendo el canal, no el resultado

Paso 1: "Nos escribes por WhatsApp."

El constructor que lee esto piensa: "Ok, esto es un proceso de ventas." No piensa: "Ok, esto resuelve mi problema."

El primer paso de "como funciona" deberia ser lo que EL obtiene, no lo que TUVIA necesita de el. El WhatsApp es el mecanismo. El resultado es lo que vende.

---

## 3. Estrategia de conversion mejorada

### 3.1 Como hacer que 1 cliente sea suficiente para convertir

**Principio:** No necesitas 50 testimonios. Necesitas que 1 caso sea tan verificable, tan especifico y tan relevante que el usuario no pueda descartarlo.

**Construcasa tiene todo lo necesario:**

1. **Empresa real y verificable.** No es una startup anonima. Tiene 20+ anos, gana licitaciones publicas, esta registrada formalmente. El constructor puede buscarla en Google y encontrar registros reales.

2. **Contexto que el buyer persona reconoce.** "Constructora en Leon, Guanajuato, enfocada en obra publica." Esto es lenguaje que un constructor entiende. No es "startup tech de San Francisco."

3. **Resultados concretos y medibles:**
   - Nomina: de 4 horas a 30 minutos.
   - Reduccion de errores en pedidos de materiales.
   - Mayor control operativo.

4. **Escala que el buyer persona identifica como propia.** 3 obras simultaneas, 45 trabajadores. Eso es exactamente el perfil de la PyME constructora objetivo.

**Como estructurar el caso SIN nombre personal ni foto:**

Formato "mini caso de estudio":

> **Empresa:** Construcasa Arquitectos -- Leon, Guanajuato
> **Giro:** Constructora de obra publica y privada. 20+ anos de operacion.
> **Escala:** 3 obras simultaneas, 45 trabajadores.
>
> **Antes de Tuvia:**
> - Nomina semanal: 4 horas de trabajo manual
> - Pedidos de materiales con errores frecuentes
> - Sin visibilidad del costo real por obra
>
> **Despues de Tuvia:**
> - Nomina semanal: 30 minutos
> - Pedidos verificados contra catalogo y obra
> - Costo real visible cada semana
>
> **Resultado clave:** "Antes terminabamos la obra y no sabiamos si habiamos ganado o perdido. Con Tuvia, cada semana sabemos exactamente donde estamos."
> -- Equipo directivo, Construcasa Arquitectos

**Por que funciona sin nombre personal:**
- El nombre de la empresa ES la credencial. Es verificable.
- "Equipo directivo" es creible para una empresa real (no para una empresa inventada, pero Construcasa se puede buscar).
- Los numeros (4 hrs -> 30 min) son concretos y dolorosos para alguien que lo vive cada viernes.
- El formato Antes/Despues crea contraste visual y emocional.

**Refuerzo adicional:** Agregar una linea como "Construcasa participa en licitaciones de obra publica en Guanajuato" o "Constructora con mas de 20 anos de trayectoria en Leon, GTO." Esto no expone personas pero si establece que es una empresa seria con historial publico. El constructor que duda puede verificar en 30 segundos.

### 3.2 Como aumentar urgencia REAL (sin mentir)

Hay tres tipos de urgencia que se pueden aplicar honestamente:

**A) Escasez de capacidad (real)**

Si el equipo de Tuvia hace onboarding personalizado con acompanamiento de 4 semanas, hay un limite real de cuantas empresas pueden implementar al mes. Si ese numero es 5, 8 o 10, hay que comunicarlo.

Ejemplo: "Solo implementamos [N] constructoras nuevas al mes porque el acompanamiento es personalizado. Actualmente quedan [X] espacios para [mes]."

Esto es real, verificable, y crea urgencia sin manipulacion.

**B) Temporalidad de la oferta (controlable)**

"Implementacion + 3 meses gratis" es una oferta de lanzamiento. Las ofertas de lanzamiento tienen fecha. Si no la tiene, no es oferta de lanzamiento; es el precio base con nombre bonito.

Decisiones:
- Si la oferta es permanente, no la llames "oferta". Llamala "lo que incluye tu plan."
- Si la oferta es temporal, ponle fecha. "Valida para constructoras que inicien antes del [fecha]."
- Si quieres flexibilidad, usa ciclos mensuales: "Oferta de abril: implementacion sin costo + 3 meses." Cada mes se renueva con la fecha actualizada.

**C) Costo de la inaccion (educacion)**

No es urgencia fabricada; es realidad economica. Cada semana que una constructora opera sin control, pierde dinero en fugas invisibles. Esto no es presion de ventas; es un hecho.

Ejemplo para el hero o para la seccion de problema: "Cada semana sin control de costos, una obra de 2 a 3 millones puede perder entre $5,000 y $15,000 en fugas que nadie detecta: materiales sin registro, horas extras no verificadas, pagos duplicados."

Esto no vende Tuvia. Vende la consecuencia de no actuar. Tuvia es la solucion que aparece despues.

### 3.3 Como hacer que el precio se vea como inversion

El analisis previo propone anclaje economico. Correcto. Pero la ejecucion importa.

**Lo que NO funciona:** "Una constructora pierde $40,000 al mes." (demasiado vago, suena inventado)

**Lo que SI funciona:** Usar la data real de Construcasa.

"Construcasa Arquitectos ahorraba 3.5 horas por semana solo en nomina. A un costo administrativo de $150/hora, eso son $2,100 al mes. Solo en ese rubro. Su plan cuesta $1,799."

Esto es:
- Especifico (3.5 horas, $150/hora)
- Vinculado a un caso real (no generico)
- Comparable directamente con el precio

No hace falta que sea exacto al centavo. Pero si hace falta que sea honesto y rastreable.

**Formato sugerido arriba de las tarjetas de precio:**

"El plan Crecimiento cuesta $1,799/mes. Construcasa ahorra mas que eso solo en tiempo de nomina. Sin contar errores de pedidos, pagos duplicados y horas perdidas armando reportes."

---

## 4. Refinamiento por seccion

### HERO -- Hacer que duela, no que pregunte

**Problema central:** La pregunta retorica no genera incomodidad nueva.

**Propuestas (elegir 1, no mezclar):**

**Opcion A -- Confrontacion directa:**
- H1: "Tu obra esta perdiendo dinero. La pregunta es cuanto."
- Sub: "Construcasa lo descubrio: 3.5 horas perdidas por semana solo en nomina. Errores en pedidos que costaban miles. Con Tuvia, lo resolvieron en 1 dia."

**Opcion B -- Dolor cuantificado:**
- H1: "Cada semana sin control, tu obra pierde entre $5,000 y $15,000 en fugas que no ves."
- Sub: "Nomina, materiales, subcontratos. Todo en un lugar. Listo en 1 dia. Sin ser contador."

**Opcion C -- Resultado directo (mas segura):**
- H1: "Sabe cuanto gana o pierde cada obra. Cada semana. En 1 dia."
- Sub: "Control de nomina, materiales y costos de obra para constructoras en Mexico. Sin Excel, sin ERP, sin complicaciones."

La opcion A es la mas agresiva. La B es la mas racional. La C es la mas segura. La actual no es ninguna de las tres: es una pregunta que confirma lo que el usuario ya sabe.

**Microcopy bajo CTA:** Combinar velocidad de respuesta + escasez: "Te respondemos en menos de 2 horas. [N] espacios de implementacion disponibles en [mes]."

**El badge:** Cambiar "Software de construccion para Mexico" a algo verificable: "Usado por constructoras en Leon, CDMX y Monterrey" o "Para constructoras de 1 a 10 obras."

---

### PROBLEMA -- Agregar dinero, no solo descripcion

**Problema central:** Los 6 dolores describen situaciones pero no cuantifican consecuencias.

**Cambios puntuales (no reescritura completa):**

Los 4 dolores que SI deben tener cifra:

1. "No sabes cuanto te cuesta realmente cada obra" -> Agregar al body: "En promedio, una obra sin control tiene entre 8% y 15% de sobrecostos que nadie ve hasta que ya no hay margen."

2. "Pagas nomina sin saber si estas ganando" -> Agregar: "El corte de nomina manual le cuesta a una constructora entre 3 y 4 horas cada semana. Con 50 semanas al ano, son 200 horas de trabajo administrativo."

3. "Un error humano se come el margen de la obra" -> Agregar: "Un pedido duplicado de cemento, un pago doble a un subcontratista. $5,000, $10,000, $20,000. Se descubren cuando ya es tarde."

Los 2 dolores que pueden quedarse como estan (son de contexto, no de dinero):
- "Excel ya no te sirve cuando creces"
- "Pierdes horas juntando informacion cada semana"

El dolor 6 ("No tienes contratos ni registros formales") es valido pero es secundario. No eliminar, pero si dejarlo al final y reducir prominencia visual si se puede.

**Agregar CTA post-dolor:** "Si te identificas con esto, hablemos. Te decimos en 15 minutos si Tuvia te sirve."

---

### COMO FUNCIONA -- Vender resultado, no proceso

**Paso 1 actual:** "Nos escribes por WhatsApp"
**Propuesta:** "Entendemos tu operacion"
Descripcion: "Nos cuentas cuantas obras manejas y que problemas enfrentas. En 15 minutos sabemos si Tuvia te sirve."

**Paso 2 actual:** "Te mostramos el sistema con tus datos"
**Propuesta:** "Ves tu obra en el sistema"
Descripcion: "Usamos tus datos reales: tu nomina, tus materiales, tus obras. No es una demo generica."

**Paso 3 actual:** "Te ayudamos a configurar todo"
**Propuesta:** "Tu equipo opera en 1 dia"
Descripcion: "Cargamos todo. Proyectos, trabajadores, catalogos. No te dejamos con un tutorial. En 24 horas tu equipo esta operando."

**Paso 4 actual:** "Operas con control desde la primera semana"
**Propuesta:** "Sabes cuanto gana cada obra. Cada semana."
Descripcion: "Nomina cerrada, materiales registrados, costos por obra visibles. Cada lunes sabes exactamente donde estas."

El titulo de seccion deberia reflejar el diferenciador de velocidad:
- Actual: "De no saber cuanto gastas a tener control total en 4 pasos"
- Propuesta: "En 1 dia, pasas de no saber a tener control total"

---

### PRUEBA SOCIAL -- Caso de estudio verificable

**Problema central:** Se presenta como testimonio generico cuando hay suficiente informacion publica para construir un caso creible.

**Datos publicos disponibles de Construcasa:**
- Nombre legal: Construcasa Arquitectura y Suministro para la Construccion, S.A. de C.V.
- Fundada en 2004. Mas de 20 anos en la industria.
- Sede: Leon, Guanajuato.
- Participa en licitaciones de obra publica estatal y municipal.
- Adjudicada en rehabilitacion del Teatro Manuel Doblado (2025) por $9.4M MXN.
- Registrada en DunsGuide, Yelp, Facebook.

**Estructura recomendada:**

Reemplazar el formato actual de "3 metricas + quote" por un mini caso de estudio con formato Antes/Despues:

**Header:**
"Caso real: Construcasa Arquitectos"
"Constructora con 20+ anos en Leon, Guanajuato. Obra publica y privada."

**Contexto:**
"3 obras simultaneas. 45 trabajadores. Antes, todo se manejaba con Excel y WhatsApp."

**Antes:**
- Nomina semanal: 4 horas de trabajo manual
- Errores frecuentes en pedidos de materiales
- Sin visibilidad del costo real por obra hasta el cierre

**Despues:**
- Nomina semanal: 30 minutos
- Pedidos verificados contra catalogo
- Costo real por obra visible cada semana

**Quote:**
"Antes terminabamos la obra y no sabiamos si habiamos ganado o perdido. Con Tuvia, cada semana sabemos exactamente donde estamos."
-- Equipo directivo, Construcasa Arquitectos

**Metricas (conservar las existentes, pero con contexto):**
- "87% menos tiempo en nomina" (4 hrs -> 30 min) -- esto es mas impactante que "6 hrs ahorro semanal"
- "Errores de pedido reducidos" (sin % generico, mejor como narrativa)
- "45 trabajadores gestionados" (mantener)

**Nota de verificabilidad:** Agregar discretamente al pie: "Construcasa es una constructora registrada con trayectoria verificable en Leon, GTO."

Esto le dice al constructor dudoso: "puedes buscarlo."

---

### PRECIOS -- Dejar de parecer gasto

**Cambio #1 (maximo impacto, minimo esfuerzo):**

Agregar una linea justo debajo del subtitulo, antes de las tarjetas:

"Construcasa ahorra mas en tiempo de nomina de lo que cuesta su plan. Sin contar errores evitados, horas administrativas y reportes que ya no arma a mano."

Esto es anclaje real, basado en un caso verificable, no en un porcentaje inventado.

**Cambio #2: Unificar CTAs en WhatsApp**

Si la estrategia es venta consultiva, los 3 planes deberian apuntar a WhatsApp. Arranque y Empresa no deberian mandar a /register. Razon: si el usuario llega a un formulario de registro frio despues de leer una pagina que habla de "acompanamiento" y "te ayudamos", hay una disonancia. El mensaje es "te llevamos de la mano" pero el CTA es "registrate solo."

Si se quiere mantener registro para usuarios autoatendidos, que sea una opcion explicita debajo del CTA de WhatsApp: "Prefieres registrarte directo? Crea tu cuenta aqui." Pero no como CTA principal de la tarjeta.

**Cambio #3: Reencuadrar precio como "por dia" o "por trabajador"**

Debajo del precio de cada plan, agregar:
- Arranque $799/mes = "$27 por dia" o "$40 por trabajador al mes"
- Crecimiento $1,799/mes = "$60 por dia" o "$26 por trabajador al mes"

Para alguien que paga $5,000-$10,000 en nomina por semana, $60/dia es invisible.

---

### OFERTA -- Darle peso real

**Cambio #1: Asignar valor monetario a lo que incluye**

Actualmente la oferta dice "Configuracion completa, acompanamiento, 3 meses de acceso." Suena bien pero no tiene peso porque no tiene referencia.

Propuesta:
- "Configuracion personalizada (valor: $8,000)"
- "Acompanamiento 4 semanas (valor: $6,000)"
- "3 meses de acceso completo (valor: hasta $10,500)"
- Total: "Hasta $24,500 en valor. Incluido sin costo."

Si los numeros no son reales, no inventarlos. Pero si el servicio tiene un precio que se podria cobrar, hay que comunicarlo para que la oferta tenga peso.

**Cambio #2: Poner deadline**

"Oferta disponible para constructoras que inicien en [mes actual]. [N] espacios de implementacion restantes."

Si el mes cambia, la oferta se renueva. Esto es honesto y controlable.

**Cambio #3: Cambiar label**

"Nuestra propuesta" -> "Oferta de lanzamiento" o "Oferta para nuevas constructoras en [mes]."

---

### FAQ -- Corregir errores, agregar objeciones criticas

**Correcciones inmediatas:**

1. "Cuanto tiempo toma implementarlo?" -- CAMBIAR de "1 a 3 dias habiles" a:
"Un dia habil. Cargamos tu informacion, configuramos tus obras y tu equipo opera al dia siguiente."

2. "Que pasa si mi equipo no es muy tecnologico?" -- CAMBIAR a:
"Tuvia se usa desde el celular. Si tu equipo sabe usar WhatsApp, puede usar Tuvia. Te acompanamos las primeras 4 semanas hasta que todos se sientan comodos."

3. "Es un ERP o un sistema contable?" -- ACORTAR a:
"No. Es control operativo de obra: nomina, materiales y costos por proyecto. No reemplaza a tu contador; le da numeros limpios desde el campo."

**Preguntas que DEBEN agregarse:**

4. "Se puede usar desde el celular?"
"Si. Tuvia funciona desde el navegador de cualquier celular. No necesitas descargar una app ni tener computadora."

5. "Necesito internet en la obra?"
"Necesitas conexion para subir datos, pero funciona con la senal de celular normal. No necesitas WiFi dedicado en la obra." (AJUSTAR segun realidad tecnica del producto)

6. "Mi maestro de obras o mi capturista puede usarlo?"
"Si. La interfaz esta pensada para gente de obra. No necesitas experiencia con software. Te acompanamos para que todo tu equipo lo domine."

7. "Tengo que dejar Excel de un dia para otro?"
"No. Puedes usar ambos al principio. La mayoria de nuestros clientes dejan Excel naturalmente en 2-3 semanas porque Tuvia es mas rapido."

**Respuestas actuales que estan bien como estan:**
- "Mis datos estan seguros?" (correcta)
- "Funciona para obras chicas?" (correcta)
- "Puedo cancelar en cualquier momento?" (correcta, pero mover mas arriba en la lista)
- "Sirve para generar contratos?" (correcta)

---

## 5. CTA Strategy -- Variaciones por contexto

### El problema actual:
"Hablar por WhatsApp" aparece 6+ veces con el mismo texto. El cerebro lo normaliza.

### Principio:
El texto del CTA debe variar segun la emocion del momento en la pagina.

| Ubicacion | Emocion del usuario | CTA orientado a resultado | CTA orientado a curiosidad | CTA orientado a perdida |
|-----------|--------------------|--------------------------|--------------------------|-----------------------|
| **Hero** | Interes inicial | "Saber cuanto pierdo en mis obras" | "Ver si Tuvia me sirve" | "Dejar de perder dinero en obra" |
| **Post-problema** | Incomodidad | "Quiero resolver esto" | "Diagnostico rapido de mi operacion" | "Ya no quiero operar a ciegas" |
| **Post-como funciona** | Esperanza | "Empezar en 1 dia" | "Quiero ver como funciona con mis datos" | -- |
| **Post-social proof** | Confianza | "Quiero los mismos resultados" | "Hablar con el equipo de Tuvia" | -- |
| **Pricing** | Evaluacion | "Elegir mi plan por WhatsApp" | "Ayudenme a elegir el plan correcto" | -- |
| **Oferta** | Urgencia | "Reservar mi espacio este mes" | -- | "No perder la oferta de [mes]" |

**Recomendacion:** No usar las 18 variantes. Elegir 3-4 que representen las emociones principales:

1. **Hero:** "Saber si mi obra esta perdiendo dinero" (perdida -- alta friccion baja)
2. **Post-problema:** "Quiero resolver esto" (accion -- pico de dolor)
3. **Pricing/Como funciona:** "Hablar por WhatsApp" (neutro -- standard)
4. **Oferta:** "Reservar mi lugar este mes" (urgencia -- escasez)

### Mensaje pre-cargado de WhatsApp

**Actual:** "Hola, quiero entender si estoy ganando dinero en mis obras"

**Propuesta:** "Hola, tengo [X] obras y quiero ver si estoy perdiendo dinero sin darme cuenta. Vi la oferta de implementacion en su pagina."

Beneficios:
- Menciona la oferta (enmarca la conversacion en urgencia)
- "Perdiendo dinero" es mas fuerte que "ganando dinero" (loss aversion)
- "[X] obras" es un campo que el usuario completa y le hace pensar en su situacion concreta

**Idealmente, el texto variaria segun el CTA que el usuario presiono.** Hero: mensaje con curiosidad. Oferta: mensaje con mencion de la oferta. Pricing: mensaje con mencion del plan. Esto se puede hacer con URLs de WhatsApp diferentes (diferentes parametros `text=`).

---

## 6. Top 5 ajustes de alto impacto

Ordenados por relacion impacto/esfuerzo. Todos son cambios de copy o datos, no de estructura.

### 1. Reconstruir prueba social como caso de estudio verificable

**Impacto:** CRITICO
**Esfuerzo:** Medio (reestructurar datos existentes + agregar contexto publico)

Cambiar de "metricas genericas + quote anonimo" a formato Antes/Despues con datos verificables de Construcasa. Incluir "20+ anos en Leon, GTO", "obra publica y privada", y los resultados reales: 4 hrs -> 30 min en nomina.

Esto es el cambio que mas confianza genera. Sin confianza, nada de lo demas importa. El constructor no compra features. Compra la seguridad de que otro como el ya lo hizo y funciono.

### 2. Corregir FAQ de implementacion a "1 dia"

**Impacto:** ALTO
**Esfuerzo:** Minimo (cambiar 1 linea de texto)

"1 a 3 dias" -> "1 dia habil." Agregar las 4 preguntas faltantes (celular, internet, maestro de obras, Excel).

El onboarding en 1 dia es probablemente el diferenciador mas fuerte de Tuvia. Esconderlo o minimizarlo es un error de posicionamiento, no solo de copy. "1 dia" deberia aparecer en el hero, en como funciona, en la oferta y en el FAQ. Es la respuesta a la objecion mas grande del buyer persona: "no quiero otro sistema complicado."

### 3. Agregar anclaje economico real en pricing

**Impacto:** ALTO
**Esfuerzo:** Bajo (1 parrafo + ajuste de precio por dia)

Usar la data de Construcasa para anclar: "Solo en tiempo de nomina, Construcasa ahorra mas de lo que cuesta su plan." Agregar equivalencia diaria debajo de cada precio.

Esto transforma la percepcion de $1,799/mes de "gasto" a "inversion que se paga sola."

### 4. Agregar urgencia real al hero y a la oferta

**Impacto:** ALTO
**Esfuerzo:** Bajo (2-3 lineas de copy)

Hero microcopy: "Solo [N] implementaciones nuevas al mes. Te respondemos en menos de 2 horas."
Oferta label: "Oferta de [mes] -- [N] espacios restantes."

Esto crea razon para actuar hoy. Sin esto, la landing es un folleto bonito que nadie guarda.

### 5. Unificar todos los CTAs de pricing en WhatsApp

**Impacto:** MEDIO-ALTO
**Esfuerzo:** Minimo (cambiar 2 links de /register a WhatsApp)

Si la estrategia es venta consultiva, que sea consultiva para todos. No mandar al usuario conservador a un formulario de registro frio cuando toda la pagina le prometio acompanamiento.

---

## Nota final

El analisis previo (V2) identifico los problemas correctos pero los priorizo desde la perspectiva del copy, no desde la perspectiva del comprador. Los acentos, la variacion de CTAs y la reduccion de tarjetas de dolor son mejoras cosmeticas. Lo que realmente mueve la tasa de conversion de esta landing son tres cosas:

1. **Confianza.** Construcasa es un activo enorme que se esta usando al 20% de su potencial. Ese caso de estudio, bien estructurado, es el contenido mas importante de toda la pagina.

2. **Urgencia.** Sin razon para actuar hoy, no hay conversion. Y la urgencia tiene que ser real: capacidad limitada de onboarding, oferta con fecha, costo semanal de la inaccion.

3. **Velocidad.** "1 dia" es un diferenciador brutal. Cada vez que la landing dice "7 dias" o "1 a 3 dias", esta tirando ese diferenciador a la basura.

Todo lo demas es optimizacion. Estos tres son fundamento.

---

*Documento de estrategia CRO. No contiene cambios de codigo. Solo decisiones de conversion.*
