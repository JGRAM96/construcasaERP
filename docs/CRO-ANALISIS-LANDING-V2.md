# Analisis CRO — Landing Tuvia v2 (post-rediseno)

Documento de analisis estrategico. Sin cambios de codigo.
Fecha: Abril 2026

---

## 1. Diagnostico general

### Lo que esta bien

1. **Un solo CTA principal (WhatsApp).** La version anterior tenia 3 CTAs competidores en el hero (registro, demo, agendar demo). Ahora hay uno claro. Esto elimina paralisis de decision.

2. **Flujo coherente de seccion.** Hero (dolor) -> Problema (agitacion) -> Como funciona (solucion) -> Prueba social (confianza) -> Precios (decision) -> Oferta (incentivo) -> FAQ (objeciones) -> Flotante (escape final). Sigue AIDA y PAS correctamente.

3. **WhatsApp como canal primario.** Para PyME de construccion en Mexico, esto es correcto. El dueno no quiere registrarse en un sistema que no entiende. Quiere hablar con alguien. La friccion de un formulario de registro es altisima para este perfil.

4. **Boton flotante fijo.** Asegura que el canal de contacto siempre este visible sin importar donde este el usuario en la pagina.

5. **Seccion de oferta con checklist.** "Implementacion + 3 meses" con lista de lo que incluye es un buen patron de oferta tipo Hormozi. Reduce percepcion de riesgo.

6. **FAQ con acordeon.** Buena decision de UX. El formato pregunta/respuesta es natural para objeciones de venta.

7. **Registro como opcion secundaria.** Vive en pricing y footer, sin competir con WhatsApp. Correcto.

---

### Lo que esta mal

1. **Cero urgencia en toda la pagina.** No hay ninguna razon para actuar HOY en vez de manana, la semana que viene o nunca. Toda la landing es informativa. Nada empuja la decision.

2. **Sin anclaje economico.** El precio ($799 - $3,500/mes) se muestra sin ningun contexto de cuanto cuesta NO tener Tuvia. El usuario ve gasto, no inversion. Para PyME, eso es un muro.

3. **Prueba social fragil.** Un solo caso (Construcasa), sin nombre de persona real, sin foto, sin logo. Para un comprador conservador de construccion, esto no genera confianza suficiente. Lo pueden leer como inventado.

4. **Copy descriptivo, no emocional.** La mayoria del texto describe funcionalidades o procesos. No hay narrativa de transformacion, no hay contraste "antes vs despues", no hay dolor en pesos.

5. **El mismo CTA repetido sin variacion.** "Hablar por WhatsApp" aparece identico en hero, como funciona, pricing, oferta y flotante. Cuando todo dice lo mismo, nada resalta. El cerebro lo filtra.

6. **Acentos ausentes en toda la landing.** Todo el texto esta sin acentos (nomina, informacion, Mexico, como, etc.). Para un profesional mexicano, esto se ve descuidado. No inspira confianza en un producto que promete "control".

7. **La oferta no tiene precio ni valor ancla.** "Implementacion + 3 meses" suena bien, pero: cuanto cuesta normalmente? Cuanto se ahorran? Es gratis? Es un descuento? Sin marco de referencia, la oferta no tiene peso.

---

## 2. Top 5 problemas de conversion (ordenados por impacto)

### Problema 1: No hay urgencia ni escasez

**Impacto: CRITICO**

No existe una sola razon para que alguien actue hoy. Ninguna oferta tiene fecha limite, no hay cupos limitados, no hay temporada que cierre, nada.

**Por que importa:** En B2B de nicho tradicional, la decision se pospone siempre. El dueno de constructora tiene 50 urgencias diarias. Si tu landing no le da una razon para actuar AHORA, vuelve al grupo de WhatsApp y se olvido de ti. La intencion no sobrevive 24 horas.

**Framework:** Hormozi Value Equation -> el "delay" destruye valor percibido. Si puede obtenerlo cuando quiera, el valor percibido baja a cero urgente.

---

### Problema 2: Sin anclaje economico (el precio se ve como gasto)

**Impacto: CRITICO**

$1,799 MXN/mes suena a "otro gasto" para una PyME que ya paga salarios, materiales, permisos. En ningun punto de la landing se establece cuanto pierde una constructora por NO tener control.

**Lo que falta:** Un frame tipo "Si una obra mediana pierde entre $15,000 y $40,000 al mes en fugas invisibles (materiales sin registro, horas extras no controladas, errores de nomina), el plan Crecimiento se paga solo en la primera semana."

**Framework:** Pricing psychology -> el precio solo se evalua contra una referencia. Si la referencia es "otro software", $1,799 compite con Excel gratis. Si la referencia es "lo que pierdes sin control", $1,799 es nada.

---

### Problema 3: Prueba social insuficiente para el perfil de comprador

**Impacto: ALTO**

Un caso anonimo sin foto, sin logo, sin nombre real. "Director de operaciones, Construcasa Arquitectos" sin rostro es indistinguible de ficcion para un dueno de constructora que desconfia de todo lo digital.

**Contexto del buyer persona:** Este perfil compra por referencia y confianza personal. Pregunta "quien mas lo usa?" antes de "que hace?". Un solo caso anonimo no cruza ese umbral.

**Lo que necesita:** Minimo 2-3 testimonios con nombre real, cargo, ciudad. Idealmente con foto. Si solo hay un cliente, al menos ponerle nombre y apellido real al testimonio (con permiso). Un caso honesto con contexto vale mas que metricas genericas.

---

### Problema 4: Hero no cuantifica el dolor ni la promesa

**Impacto: ALTO**

"Sabes si tu obra te esta dejando dinero... o te esta costando?" es una buena pregunta. Pero no establece magnitud. Cuanto? En que plazo? El subheadline ("Controla nomina, materiales y costos en un solo lugar") es una descripcion de features, no una promesa de resultado.

**Contraste:**
- Actual: "Controla nomina, materiales y costos en un solo lugar"
- Con resultado: "Detecta fugas de $15,000+ por obra al mes. Sin cambiar como trabajas."

El primero describe. El segundo promete un resultado economico concreto.

**Framework:** Jobs to be Done -> el "job" no es "controlar", es "saber si estoy ganando o perdiendo y poder hacer algo al respecto antes de que sea tarde". El copy actual describe la herramienta, no el resultado del job.

---

### Problema 5: Seccion "Como funciona" vende proceso, no resultado

**Impacto: MEDIO-ALTO**

Los 4 pasos actuales son:
1. Nos escribes por WhatsApp
2. Te mostramos el sistema con tus datos
3. Te ayudamos a configurar todo
4. Operas con control desde la primera semana

Esto describe lo que TUVIA hace. No lo que el CLIENTE obtiene. El unico paso orientado a resultado es el 4, que es vago.

**Problema adicional:** El paso 1 ("Nos escribes por WhatsApp") como primer paso de "como funciona" genera una percepcion subconsciente de "proceso de ventas", no de "producto que resuelve mi problema". Es como si un restaurante pusiera "Paso 1: Llama para reservar" en vez de "Paso 1: Elige tu platillo".

---

## 3. Recomendaciones estrategicas por seccion

### 3.1 HERO

**Estado actual:** Pregunta fuerte + descripcion generica + CTA sin urgencia.

**Recomendaciones:**

- **Agregar una cifra de dolor debajo del H1.** Algo tipo: "La constructora promedio pierde entre $15,000 y $40,000 al mes en fugas que no puede ver." Esto convierte la pregunta abstracta en amenaza concreta. No tiene que ser un dato de estudio formal; puede ser "basado en datos de nuestros primeros clientes" si es real.

- **Reescribir el subheadline hacia resultado, no feature.** En vez de "Controla nomina, materiales y costos en un solo lugar", algo como: "Sabe exactamente cuanto gana o pierde cada obra. Cada semana. Sin depender de Excel ni de la memoria de nadie." Esto describe un resultado, no una herramienta.

- **Agregar microcopy de urgencia bajo el CTA.** En vez de "Te respondemos en menos de 2 horas en dia habil", combinar con urgencia: "Solo aceptamos 5 implementaciones nuevas por mes. Te respondemos en menos de 2 horas." Esto crea dos efectos: escasez + velocidad.

- **El badge "Software de construccion para Mexico" es generico.** Podria ser mas especifico: "Para constructoras de 1 a 10 obras en Mexico" o "Usado por constructoras en Leon, CDMX y Monterrey". Esto segmenta y genera reconocimiento.

---

### 3.2 PROBLEMA

**Estado actual:** 6 tarjetas de dolor, bien escritas pero descriptivas.

**Recomendaciones:**

- **Reducir a 4 dolores.** 6 es demasiado para scanear. Los dos que se pueden fusionar o eliminar: "Pierdes horas juntando informacion cada semana" (es consecuencia de los otros) y "No tienes contratos ni registros formales" (es un dolor secundario, no el principal).

- **Agregar cifras al dolor.** En vez de "Un error humano se come el margen de la obra", algo como: "Un error en un pedido de materiales puede costarte $8,000 o mas. Y lo descubres cuando ya es tarde." El dolor con numero duele mas.

- **Agregar un CTA al final de esta seccion.** Despues de agitar el dolor, el usuario esta en su pico de incomodidad. Si no le das salida inmediata, el dolor se diluye mientras sigue scrolleando. Un texto tipo: "Si te identificas con al menos dos de estos problemas, hablemos." + boton WhatsApp.

- **El copy "Esto le pasa a 9 de cada 10 constructoras en Mexico" necesita respaldo.** Si no tienes un estudio que lo sustente, es mejor reformular: "Lo vemos todos los dias en constructoras de 1 a 5 obras" o "Cada constructora que nos escribe tiene al menos 3 de estos problemas." Son afirmaciones credibles sin inventar estadisticas.

---

### 3.3 COMO FUNCIONA

**Estado actual:** 4 pasos orientados a proceso de onboarding.

**Recomendaciones:**

- **Renombrar los pasos hacia resultados.** En vez de "Nos escribes por WhatsApp", el titulo del paso deberia ser el resultado: "Entendemos tu operacion". En vez de "Te ayudamos a configurar todo", algo como "Tu equipo opera en 1 dia, no en semanas."

- **Destacar el tiempo.** "En 1 dia ya estas operando" es un diferenciador brutal contra cualquier ERP o sistema complejo. Deberia ser el mensaje mas visible de esta seccion. Actualmente dice "En 7 dias ya tienes visibilidad real" en el paso 4, lo cual es peor que la realidad (el usuario dijo que el onboarding es en 1 dia o menos).

- **Agregar un dato de contraste.** Algo como: "Un ERP tarda meses. Tuvia tarda 1 dia." Es simple, memorable y ataca directamente la objecion de "otro sistema complicado."

---

### 3.4 PRUEBA SOCIAL

**Estado actual:** Caso Construcasa con metricas + quote anonimo.

**Recomendaciones:**

- **Poner nombre real al testimonial.** "Ing. Roberto Sanchez, Director de operaciones, Construcasa Arquitectos" es infinitamente mas creible que "Director de operaciones" a secas. Si existe el contacto, pedir permiso. Si no existe, no inventarlo.

- **Agregar estructura Antes vs Despues.** Dos columnas o un parrafo narrativo: "Antes: 3 Excels, reportes el viernes, no sabiamos si la obra 2 iba bien o mal. Despues: cada lunes vemos utilidad por obra, la nomina se cierra en 15 minutos, dejamos de perder $30,000/mes en materiales sin registro." Esto es muchisimo mas poderoso que metricas sueltas.

- **El dato "23% reduccion en sobrecostos" necesita contexto.** 23% de que? Si es 23% de $500,000, son $115,000. Eso hay que decirlo. El porcentaje solo no significa nada para alguien que piensa en pesos, no en porcentajes.

- **Agregar al menos un segundo testimonio.** Aunque sea mas corto. Dos voces diferentes eliminan la percepcion de "caso unico fabricado".

---

### 3.5 PRECIOS

**Estado actual:** 3 planes + tabla comparativa + CTA WhatsApp.

**Recomendaciones:**

- **Agregar anclaje economico ANTES de los precios.** Un texto arriba de las tarjetas tipo: "Una constructora de 2 obras pierde en promedio $20,000 al mes en fugas no detectadas. El plan Arranque cuesta $799." Esto reenmarca el precio como fraccion del problema.

- **Los planes Arranque y Empresa todavia llevan a /register.** Si la estrategia es WhatsApp-first, estos CTAs son inconsistentes. El usuario que hace clic en "Comenzar" (Arranque) llega a un formulario de registro que rompe el flujo consultivo. Deberian todos apuntar a WhatsApp o, como minimo, el CTA de Arranque deberia decir "Empezar por WhatsApp" o similar.

- **Eliminar o simplificar la tabla comparativa para movil.** El usuario objetivo no es tecnico y probablemente llega desde el celular. Una tabla de 640px minimo con 8 filas es mucho. Los 3-4 diferenciadores clave (obras, trabajadores, dashboard, soporte) bastan.

- **Agregar "desde" o "equivale a X por dia".** $1,799/mes suena a mucho. $60/dia suena a nada. $2.70 por trabajador por semana suena a absurdamente barato. Reencuadrar.

---

### 3.6 OFERTA

**Estado actual:** Implementacion + 3 meses con checklist, sin precio, sin urgencia, sin deadline.

**Recomendaciones:**

- **Agregar un precio tachado o valor de referencia.** "Normalmente la implementacion personalizada tiene un costo de $15,000. Hoy la incluimos sin costo con cualquier plan." Esto le da peso a la oferta. Sin referencia, "gratis" no se siente valioso.

- **Agregar deadline o escasez.** "Oferta disponible para las primeras 10 constructoras que nos escriban este mes" o "Esta oferta es valida hasta el [fecha]". Sin limite temporal, la urgencia es cero.

- **Reposicionar esta seccion ANTES de precios.** Si el usuario ve primero que la implementacion es gratuita y que hay 3 meses de acompanamiento, el precio posterior se percibe como mucho mas razonable. Actualmente ve el precio primero (posible rechazo) y la oferta despues (ya perdiste su atencion).

- **El label "Nuestra propuesta" es debil.** No dice nada. Mejor: "Oferta de lanzamiento" o "Para constructoras que inician este mes".

---

### 3.7 FAQ

**Estado actual:** 7 preguntas, cobertura decente, pero con huecos criticos.

**Recomendaciones:**

- **La respuesta sobre implementacion dice "entre 1 y 3 dias habiles".** Esto contradice la realidad (1 dia o menos). Peor: convierte un diferenciador en algo mediocre. "1 dia" es memorable. "1 a 3 dias" suena a "depende" y genera incertidumbre.

- **Falta la pregunta sobre celular/movil.** "Se puede usar desde el celular?" es probablemente la pregunta #1 de un residente de obra o un dueno que esta en campo. La respuesta deberia ser directa: "Si. Tuvia funciona desde cualquier navegador en tu celular. No necesitas descargar nada."

- **Falta la pregunta sobre internet en obra.** "Necesito internet en la obra?" es una objecion real. Si funciona offline o requiere conexion, hay que decirlo.

- **Falta la pregunta sobre el maestro de obras / personal de campo.** "Mi maestro de obras o mi capturista puede usarlo?" Esta es clave porque el dueno no va a meter datos el mismo.

- **Las respuestas son demasiado largas.** FAQ para este perfil deberia ser: pregunta directa, respuesta en 1-2 oraciones, punto. El formato actual tiene parrafos de 3-4 lineas que un dueno de constructora no va a leer.

---

## 4. Propuestas de mejora de copy (ejemplos puntuales)

### Hero H1
- **Actual:** "Sabes si tu obra te esta dejando dinero... o te esta costando?"
- **Alternativa A:** "Cuanto dinero perdiste en tu ultima obra sin darte cuenta?"
- **Alternativa B:** "Tu obra gana $50,000 o pierde $50,000. Hoy no lo sabes."
- **Por que:** La alternativa A es mas directa y personal. La B cuantifica. Ambas son mas incisivas que una pregunta generica.

### Hero subheadline
- **Actual:** "Controla nomina, materiales y costos en un solo lugar. Sin Excel, sin WhatsApp, sin perder informacion."
- **Propuesta:** "Ve la utilidad real de cada obra, cada semana. Sin armar reportes, sin perseguir recibos, sin sorpresas al cierre."
- **Por que:** Cambia de "que hace el producto" a "que obtiene el usuario". Nombra el resultado (#utilidad real, cada semana) y los dolores que elimina.

### CTA Hero
- **Actual:** "Hablar por WhatsApp"
- **Propuesta:** "Saber si mi obra esta perdiendo dinero"
- **Por que:** No vendes el canal (WhatsApp), vendes el resultado de usarlo. El boton verde con icono ya comunica que es WhatsApp. El texto deberia comunicar QUE OBTIENE el usuario al dar clic.

### Microcopy bajo CTA Hero
- **Actual:** "Te respondemos en menos de 2 horas en dia habil"
- **Propuesta:** "Te respondemos en menos de 2 horas. Solo 5 espacios de implementacion este mes."
- **Por que:** Agrega escasez al microcopy sin inventar (controlas cuantas implementaciones manejas al mes).

### Titulo seccion Problema
- **Actual:** "Esto le pasa a 9 de cada 10 constructoras en Mexico"
- **Propuesta:** "Lo vemos en cada constructora que nos escribe"
- **Por que:** Es honesto, no requiere estudio, y posiciona a Tuvia como experto que habla con muchas constructoras.

### Titulo seccion Como funciona
- **Actual:** "De no saber cuanto gastas a tener control total en 4 pasos"
- **Propuesta:** "En 1 dia pasas de no saber a tener control. Asi:"
- **Por que:** El diferenciador de velocidad es enorme. Hay que ponerlo en el titulo, no esconderlo en el paso 4.

### CTA de Como funciona
- **Actual:** "Quiero empezar"
- **Propuesta:** "Ver si Tuvia me sirve (WhatsApp)"
- **Por que:** "Quiero empezar" compromete. "Ver si me sirve" es baja friccion y honesto.

### Label de la oferta
- **Actual:** "Nuestra propuesta"
- **Propuesta:** "Oferta de lanzamiento — cupos limitados"
- **Por que:** "Nuestra propuesta" no dice nada. "Oferta de lanzamiento" comunica temporalidad. "Cupos limitados" comunica escasez.

### CTA de la oferta
- **Actual:** "Hablar por WhatsApp"
- **Propuesta:** "Reservar mi lugar"
- **Por que:** Con escasez establecida, "reservar" es coherente y genera mas accion que otro "hablar por WhatsApp" identico.

---

## 5. Ideas para aumentar urgencia y cierre

### 5.1 Escasez real (no fabricada)

**"Solo implementamos 5 constructoras nuevas al mes."**

Esto es controlable: el equipo tiene capacidad limitada de onboarding personalizado. Si realmente hacen acompanamiento de 4 semanas, no pueden atender 50 al mes. Comunicar ese limite real genera escasez honesta.

Donde usarlo: microcopy bajo CTA del hero, titulo de la seccion de oferta, mensaje pre-redactado de WhatsApp.

### 5.2 Temporalidad de la oferta

**"La implementacion gratuita es hasta [mes]."**

Si la oferta de implementacion + 3 meses es una oferta de lanzamiento, ponerle fecha de vencimiento. Si es permanente, al menos presentarla como "Para constructoras que inicien en [mes actual]." Esto crea un "ahora o nunca" natural.

### 5.3 Calculadora de perdidas

No como seccion nueva, sino como una linea en el hero o en la seccion de problema:

"Una constructora con 2 obras y 30 trabajadores pierde en promedio $25,000 al mes en fugas no detectadas. Con Tuvia, esas fugas se identifican desde la primera semana."

Esto ancla el costo del problema y hace que el precio del plan se sienta pequeno.

### 5.4 Garantia explicita

Actualmente dice "Sin permanencia: si no te funciona, cancelas sin costo." Eso esta en la oferta como un item de lista. Deberia ser mas prominente y con mas peso:

"Si en 30 dias no ves mejora en tu control de obra, cancelas sin preguntas y sin costo. Asi de simple."

Esto invierte el riesgo. Para un comprador desconfiado, la garantia es mas importante que las features.

### 5.5 Mensaje de WhatsApp con contexto

El mensaje pre-cargado actual es: "Hola, quiero entender si estoy ganando dinero en mis obras."

Esto esta bien pero se puede mejorar:

"Hola, tengo [X] obras activas y quiero saber si estoy perdiendo dinero sin darme cuenta. Vi la oferta de implementacion en su pagina."

La mencion de la oferta crea un marco de conversacion donde la urgencia ya esta establecida. El vendedor puede responder: "Perfecto, nos quedan X espacios este mes."

---

## 6. Objeciones que faltan cubrir en FAQ

### Objeciones criticas ausentes

| Objecion | Por que importa | Respuesta sugerida (concepto) |
|----------|----------------|-------------------------------|
| **Se puede usar desde el celular?** | El residente de obra y el dueno estan en campo. Si creen que necesitan computadora, no les sirve. | "Si. Funciona desde el navegador de tu celular. No necesitas descargar ninguna app." |
| **Necesito internet en la obra?** | Muchas obras no tienen WiFi estable. Es una objecion real de campo. | Responder honestamente segun la realidad del producto. |
| **Mi maestro de obras / capturista puede usarlo?** | El dueno no va a capturar datos. Necesita saber que su equipo operativo lo puede usar. | "Si. La interfaz esta pensada para gente de obra. No necesitas experiencia con software." |
| **Cuanto cuesta la implementacion?** | La oferta dice "implementacion gratuita" pero no lo dice explicitamente. Genera ambiguedad. | "La implementacion tiene un valor de $X pero esta incluida sin costo en nuestra oferta de lanzamiento." |
| **Que pasa con mi informacion si cancelo?** | Miedo a lock-in. Comun en primer software. | "Exportas toda tu informacion antes de cancelar. Es tuya." (ya existe parcialmente pero deberia ser mas directa) |
| **Tengo que dejar de usar Excel de un dia para otro?** | La transicion da miedo. | "No. Puedes usar ambos al principio. La mayoria de nuestros clientes dejan Excel naturalmente en 2-3 semanas porque Tuvia es mas rapido." |
| **Funciona si solo tengo 1 obra?** | El plan Arranque dice "hasta 2 obras" pero no dice "desde 1". | "Si. El plan Arranque funciona perfecto para 1 obra." |

### Mejoras a respuestas existentes

| Pregunta actual | Problema | Mejora |
|----------------|----------|--------|
| "Cuanto tiempo toma implementarlo?" | Dice "1 a 3 dias habiles". La realidad es 1 dia o menos. La respuesta actual es PEOR que la realidad. | Cambiar a: "1 dia habil. Te ayudamos a cargar tu informacion y tu equipo opera al dia siguiente." |
| "Que pasa si mi equipo no es muy tecnologico?" | La respuesta es vaga: "te acompanamos en las primeras semanas". | Mas concreta: "Tuvia se usa desde el celular. Si tu equipo sabe usar WhatsApp, puede usar Tuvia. Te acompanamos las primeras 4 semanas." |
| "Es un ERP o un sistema contable?" | Buena pregunta pero respuesta muy larga. | Acortar a: "No. Es control operativo de obra. No reemplaza a tu contador: le da numeros limpios por proyecto." (1 oracion en vez de 3) |

---

## 7. Orden de prioridad de implementacion

Si tuviera que elegir 5 cambios que muevan conversion con el menor esfuerzo:

1. **Agregar escasez real al hero y a la oferta.** "Solo X implementaciones este mes." Cambio de copy en 2 lineas. Impacto alto.

2. **Corregir FAQ de implementacion de "1-3 dias" a "1 dia".** Es peor que la realidad. Cambio de 1 linea. Impacto medio-alto.

3. **Agregar anclaje economico antes de precios.** "Una constructora pierde $X al mes sin control. El plan cuesta $Y." Cambio de 1 parrafo. Impacto alto.

4. **Poner acentos en todo el copy.** "nomina" -> "nomina" no, mejor dicho: toda la landing esta sin acentos. Se ve descuidado para un producto que vende "control". Impacto en percepcion de calidad.

5. **Agregar las 3 preguntas criticas de FAQ** (celular, internet, maestro de obras). Cierra objeciones reales de campo. Impacto medio.

---

## 8. Nota sobre la ecuacion de valor (Hormozi)

**Valor = (Resultado soñado x Probabilidad percibida) / (Tiempo hasta resultado x Esfuerzo/Sacrificio)**

| Variable | Estado actual | Diagnostico |
|----------|--------------|-------------|
| **Resultado soñado** | "Controlar costos de obra" | Debil. El resultado soñado real es "saber si gano o pierdo y poder actuar a tiempo". Hay que cuantificarlo en pesos. |
| **Probabilidad percibida** | 1 caso sin nombre real | Baja. Necesita mas prueba social, garantia explicita, nombres reales. |
| **Tiempo hasta resultado** | "En 7 dias" (paso 4 de Como funciona) | Bueno pero mal comunicado. Si es 1 dia, hay que decirlo con fuerza. |
| **Esfuerzo/Sacrificio** | "Te ayudamos a configurar todo" | Bien comunicado pero falta decir: "no necesitas dejar Excel de golpe", "funciona desde el celular", "no necesitas instalar nada". |

**Conclusion:** El mayor leverage esta en subir la probabilidad percibida (mas prueba social) y reducir el esfuerzo percibido (celular, 1 dia, sin cambio de habitos).

---

*Analisis generado como herramienta interna de CRO. No contiene cambios de codigo.*
