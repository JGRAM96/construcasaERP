# TUVIA – CORE SYSTEM

## 🧠 Qué es realmente

Tuvia NO es un CRM.

Es un **ERP de construcción enfocado en control financiero real por obra**.

El objetivo del sistema es:

> Saber en tiempo real si una obra está ganando o perdiendo dinero.

---

## 🏗️ Stack

- Frontend: Next.js (App Router)
- Backend: Node.js + Prisma
- DB: Supabase (PostgreSQL)
- Deploy: Render
- Multi-tenant: organizationId

---

## 🔑 Módulos principales

### 1. Nómina (Payroll)
- Sistema semanal
- Grid editable tipo Excel
- Campos:
  - daysWorked
  - bonus
  - discount
  - infonavit
  - imss
- Fórmula:
  finalAmount = base + bonus - discount - infonavit - imss

---

### 2. Personal (Workers)
- Datos fiscales:
  - RFC
  - CURP
  - NSS
- Documentos:
  - INE
  - NSS
  - Constancia fiscal

---

### 3. Contratos
- Generación masiva
- Tipos laborales (6 tipos)
- Plantillas personalizadas (DOCX → HTML)
- Variables dinámicas {{variable}}

---

### 4. Pedidos (Material Orders)
- Flujo:
  - pending
  - approved
  - purchased
  - invoiced
- Integración con costos

---

### 5. Subcontratos
- Registro de trabajos externos
- Pagos:
  - anticipo
  - avance
  - finiquito
- Impacto en costo real

---

### 6. Sistema Financiero

#### Costos reales:
- Materiales
- Mano de obra
- Subcontratos

#### Ingresos:
- Estimaciones

---

## 📊 Dashboards

### Admin
- Gráficas (costos, tiempo, estimaciones)
- Barras:
  - presupuesto vs costo
  - tiempo vs avance
  - cobranza vs contrato

### Residente
- Solo:
  - presupuesto vs estimaciones
  - tiempo

---

## ⚠️ Problemas encontrados

### Prisma vs Supabase
- Tablas ya existen → migraciones fallan
- Columnas duplicadas

### Tipos Decimal
- Prisma Decimal rompe TS
- Siempre convertir con Number()

### Recharts
- Tipado incompatible
- Tooltips eliminados

### Service Worker
- Problemas con PDFs

---

## 🧩 Workflow actual

1. Prompt → Cursor
2. Código generado
3. Git commit
4. Push
5. Deploy en Render
6. SQL manual en Supabase (cuando falla Prisma)

---

## 🚨 Estado actual

Sistema funcional:

✔ Nómina  
✔ Costos  
✔ Contratos  
✔ Subcontratos  
✔ Dashboards  

---

## 🔥 Lo que falta (CRÍTICO)

- Utilidad por obra
- Alertas automáticas
- Flujo de caja

---

## 🎯 Objetivo siguiente

Convertir el sistema en:

> Sistema de decisión financiera en tiempo real