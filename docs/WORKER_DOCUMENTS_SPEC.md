# Worker Documents Specification

Defines how official worker documents are stored, managed, and used for contract generation.

---

## Overview

Workers must support storing official Mexican employment documents. Each document type can have:
- **Text value** — the alphanumeric identifier (e.g. RFC number, CURP, NSS)
- **File upload** — PDF or image proving the document (scanned ID, certificate, etc.)

---

## 1. Document Types

| Type      | Description              | Example text value  | File purpose                    |
|-----------|--------------------------|---------------------|---------------------------------|
| `nss`     | Número de Seguro Social  | 12 34 56 7890 1     | IMSS card scan                  |
| `rfc`     | RFC (SAT)                | XAXX010101000       | Tax certificate scan            |
| `curp`     | CURP                     | XAXX010101HDFXXX00  | CURP certificate scan           |
| `ine`     | INE / INE frontal         | —                   | INE scan (front)                |
| `contract`| Contrato laboral firmado | —                   | Signed employment contract PDF  |

---

## 2. Schema: WorkerDocument

```
┌─────────────────────────────────────────────────────────────────┐
│ WorkerDocument                                                   │
├─────────────────────────────────────────────────────────────────┤
│ id              UUID         PK                                  │
│ worker_id       UUID         FK → workers(id) ON DELETE CASCADE   │
│ document_type   ENUM        nss | rfc | curp | ine | contract     │
│ text_value      VARCHAR     nullable (e.g. "XAXX010101000")      │
│ file_url        VARCHAR     nullable (storage path or URL)        │
│ created_at      TIMESTAMP   DEFAULT now()                         │
├─────────────────────────────────────────────────────────────────┤
│ UNIQUE(worker_id, document_type)  — one record per type per worker│
└─────────────────────────────────────────────────────────────────┘
```

### Prisma model (proposed)

```prisma
enum WorkerDocumentType {
  nss
  rfc
  curp
  ine
  contract
}

model WorkerDocument {
  id           String             @id @default(uuid())
  workerId     String             @map("worker_id")
  documentType WorkerDocumentType @map("document_type")
  textValue    String?            @map("text_value")
  fileUrl      String?            @map("file_url")
  createdAt    DateTime           @default(now()) @map("created_at")

  worker Worker @relation(fields: [workerId], references: [id], onDelete: Cascade)

  @@unique([workerId, documentType])
  @@map("worker_documents")
}

model Worker {
  // ... existing fields
  documents WorkerDocument[]
}
```

---

## 3. Entity relationship

```
                    ┌─────────────┐
                    │   Worker    │
                    ├─────────────┤
                    │ id          │◄──────────────┐
                    │ name        │               │
                    │ ...         │               │
                    └─────────────┘               │
                           │                      │
                           │ 1:N                  │
                           ▼                      │
                    ┌──────────────────┐         │
                    │ WorkerDocument   │         │
                    ├──────────────────┤         │
                    │ id               │         │
                    │ worker_id   ─────┘         │
                    │ document_type              │
                    │ text_value                 │
                    │ file_url                   │
                    │ created_at                 │
                    └──────────────────┘         │
```

---

## 4. Cascading delete

When a **Worker** is deleted:
- All related **WorkerDocument** records are deleted (Prisma `onDelete: Cascade`)
- No orphan documents remain

When a **Project** is deleted:
- Workers are unassigned via WorkerProject (project-scoped)
- Worker records remain; documents remain (organization-level workers)

---

## 5. Usage examples

### 5.1 Save RFC (text only)

```typescript
await prisma.workerDocument.upsert({
  where: {
    workerId_documentType: { workerId: "worker-123", documentType: "rfc" },
  },
  create: {
    workerId: "worker-123",
    documentType: "rfc",
    textValue: "XAXX010101000",
    fileUrl: null,
  },
  update: { textValue: "XAXX010101000" },
});
```

### 5.2 Save INE (file upload only)

```typescript
// After uploading file to storage (S3, local, etc.)
const fileUrl = "/uploads/workers/worker-123/ine-frontal.pdf";

await prisma.workerDocument.upsert({
  where: {
    workerId_documentType: { workerId: "worker-123", documentType: "ine" },
  },
  create: {
    workerId: "worker-123",
    documentType: "ine",
    textValue: null,
    fileUrl,
  },
  update: { fileUrl },
});
```

### 5.3 Save NSS with proof document

```typescript
await prisma.workerDocument.upsert({
  where: {
    workerId_documentType: { workerId: "worker-123", documentType: "nss" },
  },
  create: {
    workerId: "worker-123",
    documentType: "nss",
    textValue: "12 34 56 7890 1",
    fileUrl: "/uploads/workers/worker-123/nss-card.pdf",
  },
  update: {
    textValue: "12 34 56 7890 1",
    fileUrl: "/uploads/workers/worker-123/nss-card.pdf",
  },
});
```

### 5.4 Fetch all documents for a worker

```typescript
const documents = await prisma.workerDocument.findMany({
  where: { workerId: "worker-123" },
  orderBy: { documentType: "asc" },
});

// Result: [{ documentType: "curp", textValue: "...", fileUrl: "..." }, ...]
```

---

## 6. Contract generation integration

Worker documents are used during **labor contract generation** as follows:

### 6.1 Variable substitution

Contract templates use placeholders that map to worker document text values:

| Variable    | Document type | Use in contract                    |
|------------|---------------|-------------------------------------|
| `{{worker.rfc}}`     | rfc   | Tax identification in contract header |
| `{{worker.curp}}`   | curp  | Identity verification in annexes     |
| `{{worker.nss}}`    | nss   | IMSS registration in labor clauses   |

The contract assembler:
1. Loads the worker's `WorkerDocument` records.
2. Resolves variables: `{{worker.rfc}}` → `documents.find(d => d.documentType === "rfc")?.textValue`.
3. Inserts values into the final contract PDF.

### 6.2 Required documents for contract

Before generating a contract, the system can validate:

```
Required for labor contract:
- rfc (text_value) — mandatory for tax clause
- curp (text_value) — mandatory for identity
- nss (text_value) — mandatory for IMSS
- ine (file_url)   — optional but recommended for records
- contract (file_url) — created after signing; stores the generated/signed PDF
```

### 6.3 Post-signing flow

1. Contract is generated from template + worker data.
2. Worker signs (physical or digital).
3. Signed PDF is uploaded → saved as `WorkerDocument` with `documentType: "contract"`.
4. `file_url` points to the stored signed contract.

---

## 7. API / service pattern

```typescript
// Get document map for contract assembly
function getWorkerDocumentMap(workerId: string): Promise<Record<string, string>> {
  const docs = await prisma.workerDocument.findMany({
    where: { workerId },
  });
  return Object.fromEntries(
    docs
      .filter((d) => d.textValue != null)
      .map((d) => [`worker.${d.documentType}`, d.textValue!])
  );
}

// Usage in contract assembler
const vars = await getWorkerDocumentMap(worker.id);
const contractText = template.replace(/\{\{worker\.(\w+)\}\}/g, (_, key) => vars[`worker.${key}`] ?? "");
```

---

## 8. File storage notes

- **Allowed formats:** PDF, JPG, PNG (validate on upload).
- **Path pattern:** `workers/{workerId}/{documentType}.{ext}`.
- **Access control:** Ensure files are served only to authorized org members.
- **Cleanup:** When `WorkerDocument` is deleted (or worker cascade), remove associated files from storage.
