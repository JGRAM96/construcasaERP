# Reporte — ts-node y carga de tipos globales Express

**Fecha:** 18 de marzo de 2026  
**Problema:** TS2339 en runtime con ts-node — Express Request no reconoce `user` y `organizationId`  
**Causa:** ts-node no carga archivos `.d.ts` globales por defecto

---

## 1. Cambios realizados

### package.json

| Script | Antes | Después |
|--------|-------|---------|
| `dev` | `ts-node src/app.ts` | `ts-node --files src/app.ts` |

**Motivo:** La opción `--files` hace que ts-node respete el `include` de `tsconfig.json` y cargue todos los archivos, incluidos los `.d.ts` con declaraciones globales.

---

## 2. Verificación de estructura

### `src/types/express.d.ts`

| Requisito | Estado |
|-----------|--------|
| Archivo existe | ✅ |
| `declare global { namespace Express { interface Request { ... } } }` | ✅ |
| `user?: UserPayload` | ✅ |
| `organizationId?: string` | ✅ |
| `export {}` al final | ✅ |

```typescript
declare global {
  namespace Express {
    interface UserPayload { id: string; email?: string; organizationId?: string; }
    interface Request {
      user?: UserPayload;
      organizationId?: string;
      userPlan?: UserPlan;
      role?: string;
    }
  }
}
export {};
```

---

## 3. tsconfig.json

| Configuración | Valor | Estado |
|--------------|-------|--------|
| `include` | `["src/**/*"]` | ✅ Incluye `src/types/express.d.ts` |
| `typeRoots` | No definido | No modificado — no necesario |

**Conclusión:** No se modificó `tsconfig.json`. El flag `--files` es suficiente para que ts-node cargue los archivos del `include`.

---

## 4. Validación

| Prueba | Resultado |
|--------|-----------|
| `npm run dev` | ✅ ts-node compila sin TS2339 |
| Backend arranca | ✅ Llega a `[BOOTSTRAP] Checking schema` |
| Sin errores de compilación | ✅ |

---

## 5. Riesgos si NO se usa `--files`

| Riesgo | Impacto |
|--------|---------|
| TS2339 en runtime | `Property 'user' does not exist on type 'Request'` |
| Tipos globales ignorados | ts-node no carga `express.d.ts` |
| Comportamiento distinto a `tsc` | `tsc --noEmit` compila bien, ts-node falla |
| Errores en middlewares/controladores | Cualquier uso de `req.user` o `req.organizationId` puede fallar |

---

## 6. Alternativas (no aplicadas)

| Alternativa | Motivo |
|-------------|--------|
| `typeRoots: ["./node_modules/@types", "./src/types"]` | Sustituye el default; habría que mantener ambos. `--files` es más directo. |
| `import "./types/express"` en app.ts | Requiere modificar código; `--files` no toca la lógica. |
| `TS_NODE_FILES=true` | Equivalente a `--files`; el flag en el script es más explícito. |

---

## 7. Scripts que usan ts-node

| Script | Usa `--files` | Nota |
|--------|----------------|------|
| `dev` | ✅ | Principal — arranque del backend |
| `import:labor` | No | Si importa código que usa `req.user`, podría necesitarlo |
| `import:materials` | No | Script de datos |
| `seed:system` | No | Seed de sistema |

**Recomendación:** Si algún script que use ts-node falla con TS2339 al tocar rutas con `req.user`/`req.organizationId`, añadir `--files` a ese script.
