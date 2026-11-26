# Diagnóstico: Generador de PDF de Contratos

## 1️⃣ Librería que genera los PDF

**Puppeteer** (por defecto). **Playwright** como alternativa opcional cuando `USE_PLAYWRIGHT=true`.

- **Principal:** Puppeteer v23.11.1
- **Alternativa:** Playwright (activada con variable de entorno)

---

## 2️⃣ Archivos responsables del PDF

| Archivo | Responsabilidad |
|---------|-----------------|
| `backend/src/modules/pdf/services/pdf.service.ts` | Servicio PDF principal: carga template, convierte texto a HTML, lanza Puppeteer |
| `backend/src/modules/pdf/services/pdfPlaywright.service.ts` | Servicio alternativo con Playwright |
| `backend/src/templates/contractTemplate.html` | Plantilla HTML con estilos CSS inline |
| `backend/src/modules/contracts/services/contractAssembler.service.ts` | Genera `contractText` (contenido legal) |
| `backend/src/modules/quick-contract/services/quickContract.service.ts` | Genera `contractText` para contrato rápido |
| `backend/src/modules/contracts/controllers/contract.controller.ts` | Endpoint `/contracts/generate` |
| `backend/src/modules/quick-contract/controllers/quickContract.controller.ts` | Endpoint `/quick-contract/generate` |

**Nota:** La función `contractTextToHtml()` está definida dentro de `pdf.service.ts` y `pdfPlaywright.service.ts` (duplicada en ambos).

---

## 3️⃣ Flujo completo de generación

```
FRONTEND
  contract-builder: POST /contracts/generate
  quick-contract:   POST /quick-contract/generate
  contracts:        descarga desde dashboard
         │
         ▼
API ENDPOINT
  contract.controller.ts → generateContract()
  quickContract.controller.ts → generate()
         │
         ▼
SERVICIO DE ENSAMBLADO
  contractAssemblerService.assembleContract()  → contractText (obra/dinámico)
  quickContractService.assembleContract()     → contractText (rápido)
         │
         ▼
SERVICIO PDF
  pdfService.generateFromHtml(contractText)
         │
         ├─ 1. Cargar contractTemplate.html
         ├─ 2. contractTextToHtml(contractText) → HTML (h2, p, br)
         ├─ 3. Reemplazar {{CONTRACT_CONTENT}} en template
         ├─ 4. page.setContent(htmlTemplate)
         └─ 5. page.pdf({ format, margin, printBackground })
         │
         ▼
RESPUESTA
  Content-Type: application/pdf
  Buffer del PDF
```

---

## 4️⃣ Configuración actual de Puppeteer / Playwright

```javascript
// pdf.service.ts (Puppeteer)
const pdf = await page.pdf({
  format: "A4",
  margin: {
    top: "2.5cm",
    right: "2.5cm",
    bottom: "2.5cm",
    left: "2.5cm",
  },
  printBackground: true,
});
```

**Playwright** usa la misma configuración.

---

## 5️⃣ Template HTML y CSS global

**Archivo:** `backend/src/templates/contractTemplate.html`

| Propiedad | Valor actual |
|-----------|--------------|
| **Font-family** | `'Times New Roman', Times, serif` |
| **Font-size (body)** | `12pt` |
| **Line-height (body)** | `1.5` |
| **Color** | `#1a1a1a` |
| **Max-width body** | `210mm` |
| **Margin body** | `0 auto` |
| **Padding body** | `2.5cm` |

---

## 6️⃣ Tipografía actual

```css
body {
  font-family: 'Times New Roman', Times, serif;
  font-size: 12pt;
  line-height: 1.5;
  color: #1a1a1a;
  max-width: 210mm;
  margin: 0 auto;
  padding: 2.5cm;
}

h1 {
  font-family: 'Times New Roman', Times, serif;
  font-size: 16pt;
  text-align: center;
  margin-bottom: 24px;
  border-bottom: 2px solid #333;
  padding-bottom: 8px;
}

h2 {
  font-family: 'Times New Roman', Times, serif;
  font-size: 12pt;
  font-weight: bold;
  margin-top: 20px;
  margin-bottom: 8px;
}
```

---

## 7️⃣ Espaciado de cláusulas

```css
p {
  margin-bottom: 12px;
  text-align: justify;
}

.content p {
  line-height: 1.5;
}

.clause {
  margin-bottom: 16px;
}

.clause-title {
  font-weight: bold;
  margin-bottom: 6px;
}
```

**Importante:** Las clases `.clause` y `.clause-title` **no se usan** en el HTML generado. La función `contractTextToHtml()` produce solo:
- `## texto` → `<h2>texto</h2>`
- `\n\n` → `</p><p>`
- `\n` → `<br>`

Por tanto, los estilos efectivos son:
- **`h2`:** margin-top 20px, margin-bottom 8px
- **`p`:** margin-bottom 12px

---

## 8️⃣ Numeración automática de cláusulas

**Sí existe**, pero en el **texto**, no en CSS.  
El assembler crea cadenas como:
- `CLÁUSULA PRIMERA – Objeto del Contrato`
- `CLÁUSULA SEGUNDA – Precio`
- `## I. DECLARACIONES`
- `## II. OBJETO Y ALCANCE`

Ese contenido ya va numerado en `contractText`. El PDF solo lo renderiza.

---

## 9️⃣ Contenedor

```css
body {
  max-width: 210mm;
  margin: 0 auto;
  padding: 2.5cm;
}

/* .content envuelve {{CONTRACT_CONTENT}} */
<div class="content">
  {{CONTRACT_CONTENT}}
</div>
```

No hay `.container` separado. El contenedor es `body` con:
- **max-width:** 210mm (A4)
- **padding:** 2.5cm (además de los márgenes de Puppeteer)

---

## 10️⃣ Impacto de modificar solo CSS

| Componente | ¿Se ve afectado al cambiar CSS? |
|------------|---------------------------------|
| **Generación de contratos** | No |
| **Cláusulas (BD, lógica)** | No |
| **Variables {{variable}}** | No |
| **Firma (bloque de firmas)** | No (solo cambio visual) |
| **Estructura legal** | No |
| **Motor legal / legalEngine** | No |

**Conclusión:** Cambiar solo `font-size`, `line-height`, `margin` y `padding` en `contractTemplate.html` es seguro.  
No se modifica:
- Lógica del assembler
- Reemplazo de variables
- Orden de cláusulas
- Texto del contrato

El PDF solo cambia su aspecto visual (compacidad, número de páginas).

---

## Resumen: puntos para reducir páginas

| Propiedad | Actual | Ajustes sugeridos |
|-----------|--------|-------------------|
| `body font-size` | 12pt | 10.5pt–11pt |
| `body line-height` | 1.5 | 1.35–1.4 |
| `body padding` | 2.5cm | 2cm |
| `h2 margin-top` | 20px | 12px–14px |
| `h2 margin-bottom` | 8px | 4px–6px |
| `p margin-bottom` | 12px | 8px–10px |
| `h1 margin-bottom` | 24px | 16px–18px |
| `page.pdf margin` | 2.5cm | 2cm |

---

*Diagnóstico generado para análisis previo a optimización de compacidad del PDF.*
