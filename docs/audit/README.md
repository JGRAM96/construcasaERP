# Audit documentation pack (Tuvia)

Prepared for **external system audit** (e.g. AI-assisted review).  
Language: **English** for auditor clarity; product UI remains Spanish.

| Document | Contents |
|----------|----------|
| [SYSTEM_OVERVIEW.md](./SYSTEM_OVERVIEW.md) | Product definition, users, modules, stack, multi-tenancy |
| [RBAC_AND_MULTI_TENANCY.md](./RBAC_AND_MULTI_TENANCY.md) | Roles, permissions, org isolation, Prisma scope |
| [PAYROLL_SYSTEM.md](./PAYROLL_SYSTEM.md) | Weekly payroll, 7th day, ledger link |
| [CONTRACT_SYSTEM.md](./CONTRACT_SYSTEM.md) | Templates, editor, generation modes, WorkerContract |
| [FINANCIAL_SYSTEM.md](./FINANCIAL_SYSTEM.md) | Ledger, costs, profit, dashboard |
| [USER_AND_ORGANIZATION.md](./USER_AND_ORGANIZATION.md) | Auth, orgs, roles, invitations |
| [CURRENT_LIMITATIONS.md](./CURRENT_LIMITATIONS.md) | Non-goals and known gaps |

Related repo docs: `docs/RBAC_SYSTEM.md`, `docs/PAYROLL_SYSTEM.md`, `docs/FINANCIAL_SYSTEM.md`, `docs/CONTRACT_SYSTEM.md`, `docs/ORGANIZATION_PRISMA_SCOPE.md`.

## Full code-based audit (2026, Spanish)

Structured multi-document review (implementation-grounded):

| # | Document |
|---|----------|
| 01 | [01-architecture-overview.md](./01-architecture-overview.md) |
| 02 | [02-frontend-audit.md](./02-frontend-audit.md) |
| 03 | [03-backend-audit.md](./03-backend-audit.md) |
| 04 | [04-permissions-security-audit.md](./04-permissions-security-audit.md) |
| 05 | [05-pdf-system-audit.md](./05-pdf-system-audit.md) |
| 06 | [06-scaling-audit.md](./06-scaling-audit.md) |
| 07 | [07-data-consistency-audit.md](./07-data-consistency-audit.md) |
| 08 | [08-ux-product-audit.md](./08-ux-product-audit.md) |
| 09 | [09-tech-debt-audit.md](./09-tech-debt-audit.md) |
| 10 | [10-recommendations-roadmap.md](./10-recommendations-roadmap.md) |
