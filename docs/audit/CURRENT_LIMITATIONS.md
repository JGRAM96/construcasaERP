# Current limitations (audit)

This section states **explicit non-goals** and **known gaps** so auditors and stakeholders do not over-interpret the product.

---

## Not accounting software

- No general ledger, chart of accounts, or double-entry bookkeeping.  
- **FinancialMovement** is an **operational ledger** for costs/income lines per project, not a legal accounting book.

---

## No SAT / Mexico tax compliance in product

- No **CFDI** generation, PAC integration, or SAT-specific validation.  
- Tax IDs (RFC, etc.) may be **stored** for HR/contract purposes; **reporting to tax authorities** is out of scope.

---

## No invoicing / AR module

- No customer invoicing, accounts receivable aging, or payment gateway as a first-class accounting module.  
- **Estimations** and manual **income** movements support **construction billing awareness**, not formal invoicing.

---

## Operational focus

- Strength is **field + payroll + materials + subcontracts + contracts** for **job cost and document** workflows.  
- **UX** is still evolving; some flows are power-user oriented.  
- **Mobile** may be limited to responsive web; native apps are not assumed.

---

## Integration and exports

- **Exports** (e.g. organization JSON) and **raw SQL** maintenance bypass normal Prisma org middleware—treat as **privileged** operations.  
- **Third-party ERP sync** is not a built-in feature.

---

## Security / process

- **Legal validity** of generated PDFs depends on customer process (signatures, witnesses)—software provides **generation and storage**, not legal advice.  
- **RBAC** and **tenant middleware** reduce risk of cross-org data access; they do not replace **SOC2-style** organizational controls unless separately implemented.

---

## Honest product statement

Tuvia targets **operational management** for Mexican construction SMEs: **one place** for projects, people, weekly payroll, simple costs, and contracts—not a replacement for an accountant, tax firm, or enterprise ERP.
