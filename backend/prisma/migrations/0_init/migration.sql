-- Migración inicial única: crea la base completa desde cero en PostgreSQL 13 o posterior.
-- Parte 1: equivalente exacto de schema.prisma (generada con el motor de esquema de Prisma).
-- Parte 2 (al final): lo que schema.prisma no puede expresar.
-- No requiere extensiones: gen_random_uuid() es nativa desde PostgreSQL 13.

-- CreateEnum
CREATE TYPE "CustomTemplateType" AS ENUM ('contract', 'receipt');

-- CreateEnum
CREATE TYPE "SubcontractStatus" AS ENUM ('active', 'completed', 'cancelled');

-- CreateEnum
CREATE TYPE "SubcontractPaymentType" AS ENUM ('partial', 'final');

-- CreateEnum
CREATE TYPE "MaterialOrderStatus" AS ENUM ('pending', 'approved', 'purchased', 'invoiced');

-- CreateEnum
CREATE TYPE "FinancialMovementType" AS ENUM ('payroll', 'material', 'expense', 'adjustment', 'income', 'subcontract');

-- CreateEnum
CREATE TYPE "WorkerDocumentType" AS ENUM ('rfc', 'curp', 'nss', 'ine', 'contract');

-- CreateEnum
CREATE TYPE "PayrollStatus" AS ENUM ('draft', 'closed');

-- CreateEnum
CREATE TYPE "PlanType" AS ENUM ('FREE', 'PLUS', 'PREMIUM');

-- CreateEnum
CREATE TYPE "OrganizationPlanType" AS ENUM ('BASIC', 'PRO', 'ENTERPRISE');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "is_platform_admin" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_plans" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "plan_type" "PlanType" NOT NULL,
    "contracts_used" INTEGER NOT NULL,
    "contracts_limit" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contracts" (
    "id" TEXT NOT NULL,
    "contract_type" TEXT NOT NULL,
    "form_data" JSONB NOT NULL,
    "pdf_path" TEXT,
    "user_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "contract_id" TEXT NOT NULL,
    "contract_text" TEXT NOT NULL,
    "organization_id" UUID NOT NULL,
    "worker_id" TEXT,
    "project_id" TEXT,
    "legacy_unscoped" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "contracts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clauses" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "clause_code" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "clause_text" TEXT NOT NULL,
    "contract_types" TEXT[],
    "type_sat" TEXT,
    "resume" TEXT,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "clauses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clause_variables" (
    "id" TEXT NOT NULL,
    "variable" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "clause_variables_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contract_archetypes" (
    "id" TEXT NOT NULL,
    "clause_code" TEXT NOT NULL,
    "precio_alzado" TEXT,
    "administracion" TEXT,
    "remodelacion" TEXT,
    "obra_parcial" TEXT,
    "servicios_tecnicos" TEXT,
    "destajista" TEXT,
    "subcontratista" TEXT,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contract_archetypes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contract_templates" (
    "id" TEXT NOT NULL,
    "template_name" TEXT NOT NULL,
    "contract_type" TEXT NOT NULL,
    "clause_codes" TEXT[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contract_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clause_variables_laboral" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "variable" TEXT NOT NULL,
    "label" TEXT NOT NULL,

    CONSTRAINT "clause_variables_laboral_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contract_templates_laboral" (
    "id" TEXT NOT NULL,
    "template_name" TEXT NOT NULL,
    "contract_type" TEXT NOT NULL,
    "clause_codes" TEXT[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contract_templates_laboral_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contract_templates_custom" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "html" TEXT NOT NULL,
    "variables" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "version" INTEGER NOT NULL DEFAULT 1,
    "template_type" "CustomTemplateType" NOT NULL DEFAULT 'contract',

    CONSTRAINT "contract_templates_custom_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "worker_contracts" (
    "id" TEXT NOT NULL,
    "worker_id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "template_id" UUID,
    "pdf_url" TEXT,
    "signed_file_url" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "worker_contracts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contract_template_versions" (
    "id" TEXT NOT NULL,
    "template_id" UUID NOT NULL,
    "html" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contract_template_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contract_archetypes_laboral" (
    "id" TEXT NOT NULL,
    "clause_code" TEXT NOT NULL,
    "contract_type" TEXT NOT NULL,
    "status" TEXT NOT NULL,

    CONSTRAINT "contract_archetypes_laboral_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quick_contract_sections" (
    "id" TEXT NOT NULL,
    "section_code" TEXT NOT NULL,
    "section_title" TEXT NOT NULL,
    "order" INTEGER NOT NULL,

    CONSTRAINT "quick_contract_sections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quick_contract_clauses" (
    "id" TEXT NOT NULL,
    "clause_code" TEXT NOT NULL,
    "section_code" TEXT NOT NULL,
    "clause_title" TEXT NOT NULL,
    "clause_text" TEXT NOT NULL,
    "order" INTEGER NOT NULL,

    CONSTRAINT "quick_contract_clauses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quick_contract_variables" (
    "id" TEXT NOT NULL,
    "variable" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "source" TEXT NOT NULL,

    CONSTRAINT "quick_contract_variables_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quick_contract_form_fields" (
    "id" TEXT NOT NULL,
    "field" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "required" BOOLEAN NOT NULL,
    "step" INTEGER NOT NULL,
    "placeholder" TEXT,

    CONSTRAINT "quick_contract_form_fields_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organizations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "plan_type" "OrganizationPlanType" NOT NULL DEFAULT 'BASIC',
    "created_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,
    "is_trial" BOOLEAN NOT NULL DEFAULT true,
    "trial_ends_at" TIMESTAMP(6),
    "stripe_customer_id" TEXT,
    "stripe_subscription_id" TEXT,
    "stripe_price_id" TEXT,
    "subscription_status" TEXT,
    "current_period_end" TIMESTAMP(6),
    "onboarding_completed" BOOLEAN NOT NULL DEFAULT false,
    "billing_pending_review" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "automation_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "type" VARCHAR(32) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "automation_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trial_email_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "day_sent" INTEGER NOT NULL,
    "sent_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "trial_email_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stripe_webhook_events" (
    "id" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "customer_id" TEXT,
    "subscription_id" TEXT,

    CONSTRAINT "stripe_webhook_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organization_users" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'member',
    "created_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organization_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organization_invitations" (
    "id" TEXT NOT NULL,
    "organization_id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'member',
    "token" TEXT,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organization_invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "material_catalog" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "material_catalog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "projects" (
    "id" TEXT NOT NULL,
    "organization_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "client_name" TEXT NOT NULL,
    "location" TEXT,
    "budget_amount" DECIMAL(15,2) NOT NULL,
    "start_date" DATE,
    "end_date" DATE,
    "status" TEXT NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "contract_amount" DECIMAL,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "resident_user_id" TEXT,
    "contract_extension_amount" DECIMAL(15,2),
    "contract_extension_days" INTEGER,
    "is_demo_seed" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "estimations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" TEXT NOT NULL,
    "amount" DECIMAL NOT NULL,
    "estimation_date" DATE NOT NULL,
    "pdf_url" TEXT,
    "created_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,
    "subtype" TEXT,
    "is_paid" BOOLEAN DEFAULT false,

    CONSTRAINT "estimations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subcontracts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "total_amount" DECIMAL NOT NULL,
    "paid_amount" DECIMAL DEFAULT 0,
    "status" TEXT DEFAULT 'active',
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subcontracts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subcontract_payments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "subcontract_id" UUID NOT NULL,
    "amount" DECIMAL NOT NULL,
    "type" "SubcontractPaymentType" NOT NULL,
    "date" DATE NOT NULL,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "receipt_pdf_path" TEXT,

    CONSTRAINT "subcontract_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "material_orders" (
    "id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "created_by_id" TEXT NOT NULL,
    "status" "MaterialOrderStatus" NOT NULL DEFAULT 'pending',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approved_at" TIMESTAMP(3),
    "purchased_at" TIMESTAMP(3),
    "notes" TEXT,

    CONSTRAINT "material_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "material_order_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "order_id" TEXT NOT NULL,
    "material_name" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "quantity" DECIMAL(12,4) NOT NULL,
    "note" TEXT,

    CONSTRAINT "material_order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "material_purchases" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "order_id" TEXT NOT NULL,
    "total_amount" DECIMAL(15,2) NOT NULL,
    "invoice_url" TEXT,
    "created_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,
    "supplier_id" UUID,

    CONSTRAINT "material_purchases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "financial_movements" (
    "id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "amount" DECIMAL(15,2) NOT NULL,
    "reference_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "organization_id" UUID NOT NULL,
    "concept" TEXT NOT NULL,
    "type" "FinancialMovementType" NOT NULL,
    "subtype" TEXT,

    CONSTRAINT "financial_movements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workers" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "position" TEXT NOT NULL,
    "weekly_salary" DECIMAL(15,2) NOT NULL,
    "ine_url" TEXT,
    "tax_certificate_url" TEXT,
    "photo_url" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "organization_id" UUID NOT NULL,
    "rfc" TEXT,
    "curp" TEXT,
    "nss" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "is_demo_seed" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "workers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "worker_audit_logs" (
    "id" TEXT NOT NULL,
    "worker_id" TEXT NOT NULL,
    "changed_fields" JSONB NOT NULL,
    "old_value" JSONB,
    "new_value" JSONB,
    "changed_by" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "worker_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "worker_documents" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "worker_id" TEXT NOT NULL,
    "document_type" "WorkerDocumentType" NOT NULL,
    "text_value" TEXT,
    "file_url" TEXT,
    "created_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "worker_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "worker_projects" (
    "id" TEXT NOT NULL,
    "worker_id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "worker_projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendances" (
    "id" TEXT NOT NULL,
    "worker_id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "present" BOOLEAN NOT NULL,
    "project_id" TEXT NOT NULL,
    "organization_id" UUID NOT NULL,
    "is_demo_seed" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "attendances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payrolls" (
    "id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "week_start" DATE NOT NULL,
    "week_end" DATE NOT NULL,
    "total_amount" DECIMAL(15,2) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "PayrollStatus" NOT NULL DEFAULT 'draft',
    "is_demo_seed" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "payrolls_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payroll_items" (
    "id" TEXT NOT NULL,
    "payroll_id" TEXT NOT NULL,
    "worker_id" TEXT NOT NULL,
    "days_worked" INTEGER NOT NULL,
    "amount" DECIMAL(15,2) NOT NULL,
    "weekly_salary_snapshot" DECIMAL(15,2),
    "daily_rate_snapshot" DECIMAL(15,2),
    "bonus" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "discount" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "infonavit" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "imss" DECIMAL DEFAULT 0,
    "notes" TEXT,

    CONSTRAINT "payroll_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payroll_receipts" (
    "id" TEXT NOT NULL,
    "payroll_id" TEXT NOT NULL,
    "payroll_item_id" TEXT NOT NULL,
    "worker_id" TEXT NOT NULL,
    "pdf_path" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payroll_receipts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payroll_processing_metrics" (
    "id" TEXT NOT NULL,
    "payroll_id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "employees_count" INTEGER NOT NULL,
    "combined_time_ms" INTEGER NOT NULL,
    "background_time_ms" INTEGER NOT NULL,
    "total_time_ms" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payroll_processing_metrics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "suppliers" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "contact_name" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "address" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "suppliers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "supplier_payments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "purchase_order_id" TEXT NOT NULL,
    "supplier_id" UUID NOT NULL,
    "amount" DECIMAL(15,2) NOT NULL,
    "concept" TEXT,
    "payment_date" TIMESTAMPTZ(6) NOT NULL,
    "receipt_url" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "supplier_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_permissions" (
    "id" TEXT NOT NULL,
    "organization_id" UUID,
    "role" TEXT NOT NULL,
    "resource" TEXT NOT NULL,
    "can_view" BOOLEAN NOT NULL DEFAULT false,
    "can_create" BOOLEAN NOT NULL DEFAULT false,
    "can_edit" BOOLEAN NOT NULL DEFAULT false,
    "can_delete" BOOLEAN NOT NULL DEFAULT false,
    "can_approve" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_invoices" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "supplier" TEXT NOT NULL,
    "supplier_id" UUID,
    "total_amount" DECIMAL(15,2) NOT NULL,
    "invoice_file_url" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_feedback" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "user_email" TEXT,
    "message" TEXT NOT NULL,
    "current_route" VARCHAR(2048) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_feedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "demo_requests" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "email" VARCHAR(320) NOT NULL,
    "phone" VARCHAR(40),
    "message" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "demo_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_schedules" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" TEXT NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "type" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "user_plans_user_id_key" ON "user_plans"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "contracts_contract_id_key" ON "contracts"("contract_id");

-- CreateIndex
CREATE INDEX "idx_contracts_organization_id" ON "contracts"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "clauses_clause_code_key" ON "clauses"("clause_code");

-- CreateIndex
CREATE UNIQUE INDEX "clause_variables_variable_key" ON "clause_variables"("variable");

-- CreateIndex
CREATE UNIQUE INDEX "contract_archetypes_clause_code_key" ON "contract_archetypes"("clause_code");

-- CreateIndex
CREATE UNIQUE INDEX "contract_templates_contract_type_key" ON "contract_templates"("contract_type");

-- CreateIndex
CREATE UNIQUE INDEX "clause_variables_laboral_variable_key" ON "clause_variables_laboral"("variable");

-- CreateIndex
CREATE UNIQUE INDEX "contract_templates_laboral_contract_type_key" ON "contract_templates_laboral"("contract_type");

-- CreateIndex
CREATE INDEX "worker_contracts_worker_id_idx" ON "worker_contracts"("worker_id");

-- CreateIndex
CREATE INDEX "contract_template_versions_template_id_idx" ON "contract_template_versions"("template_id");

-- CreateIndex
CREATE UNIQUE INDEX "contract_archetypes_laboral_clause_code_contract_type_key" ON "contract_archetypes_laboral"("clause_code", "contract_type");

-- CreateIndex
CREATE UNIQUE INDEX "quick_contract_sections_section_code_key" ON "quick_contract_sections"("section_code");

-- CreateIndex
CREATE UNIQUE INDEX "quick_contract_clauses_clause_code_key" ON "quick_contract_clauses"("clause_code");

-- CreateIndex
CREATE UNIQUE INDEX "quick_contract_variables_variable_key" ON "quick_contract_variables"("variable");

-- CreateIndex
CREATE UNIQUE INDEX "quick_contract_form_fields_field_key" ON "quick_contract_form_fields"("field");

-- CreateIndex
CREATE INDEX "automation_events_organization_id_created_at_idx" ON "automation_events"("organization_id", "created_at");

-- CreateIndex
CREATE INDEX "automation_events_type_idx" ON "automation_events"("type");

-- CreateIndex
CREATE INDEX "trial_email_logs_organization_id_idx" ON "trial_email_logs"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "trial_email_logs_organization_id_day_sent_key" ON "trial_email_logs"("organization_id", "day_sent");

-- CreateIndex
CREATE UNIQUE INDEX "organization_users_organization_id_user_id_key" ON "organization_users"("organization_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "organization_invitations_token_key" ON "organization_invitations"("token");

-- CreateIndex
CREATE INDEX "idx_invitation_email" ON "organization_invitations"("email");

-- CreateIndex
CREATE UNIQUE INDEX "organization_invitations_organization_id_email_key" ON "organization_invitations"("organization_id", "email");

-- CreateIndex
CREATE UNIQUE INDEX "material_catalog_name_key" ON "material_catalog"("name");

-- CreateIndex
CREATE UNIQUE INDEX "projects_id_organization_id_key" ON "projects"("id", "organization_id");

-- CreateIndex
CREATE INDEX "idx_estimations_project" ON "estimations"("project_id");

-- CreateIndex
CREATE UNIQUE INDEX "material_purchases_order_id_key" ON "material_purchases"("order_id");

-- CreateIndex
CREATE INDEX "material_purchases_supplier_id_idx" ON "material_purchases"("supplier_id");

-- CreateIndex
CREATE INDEX "worker_audit_logs_worker_id_idx" ON "worker_audit_logs"("worker_id");

-- CreateIndex
CREATE INDEX "worker_audit_logs_changed_by_idx" ON "worker_audit_logs"("changed_by");

-- CreateIndex
CREATE INDEX "worker_audit_logs_created_at_idx" ON "worker_audit_logs"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "worker_documents_unique" ON "worker_documents"("worker_id", "document_type");

-- CreateIndex
CREATE UNIQUE INDEX "worker_projects_worker_id_project_id_key" ON "worker_projects"("worker_id", "project_id");

-- CreateIndex
CREATE INDEX "idx_attendances_project_org" ON "attendances"("project_id", "organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "attendances_worker_id_project_id_date_key" ON "attendances"("worker_id", "project_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "payrolls_project_id_week_start_key" ON "payrolls"("project_id", "week_start");

-- CreateIndex
CREATE INDEX "payroll_receipts_payroll_id_idx" ON "payroll_receipts"("payroll_id");

-- CreateIndex
CREATE INDEX "payroll_receipts_payroll_item_id_idx" ON "payroll_receipts"("payroll_item_id");

-- CreateIndex
CREATE INDEX "payroll_processing_metrics_organization_id_idx" ON "payroll_processing_metrics"("organization_id");

-- CreateIndex
CREATE INDEX "payroll_processing_metrics_created_at_idx" ON "payroll_processing_metrics"("created_at");

-- CreateIndex
CREATE INDEX "supplier_payments_organization_id_idx" ON "supplier_payments"("organization_id");

-- CreateIndex
CREATE INDEX "supplier_payments_purchase_order_id_idx" ON "supplier_payments"("purchase_order_id");

-- CreateIndex
CREATE INDEX "supplier_payments_supplier_id_idx" ON "supplier_payments"("supplier_id");

-- CreateIndex
CREATE INDEX "supplier_payments_payment_date_idx" ON "supplier_payments"("payment_date");

-- CreateIndex
CREATE UNIQUE INDEX "role_permissions_organization_id_role_resource_key" ON "role_permissions"("organization_id", "role", "resource");

-- CreateIndex
CREATE INDEX "order_invoices_order_id_idx" ON "order_invoices"("order_id");

-- CreateIndex
CREATE INDEX "user_feedback_user_id_idx" ON "user_feedback"("user_id");

-- CreateIndex
CREATE INDEX "user_feedback_created_at_idx" ON "user_feedback"("created_at");

-- CreateIndex
CREATE INDEX "demo_requests_email_idx" ON "demo_requests"("email");

-- CreateIndex
CREATE INDEX "demo_requests_created_at_idx" ON "demo_requests"("created_at");

-- AddForeignKey
ALTER TABLE "user_plans" ADD CONSTRAINT "user_plans_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_worker_id_fkey" FOREIGN KEY ("worker_id") REFERENCES "workers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_templates_custom" ADD CONSTRAINT "contract_templates_custom_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worker_contracts" ADD CONSTRAINT "worker_contracts_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worker_contracts" ADD CONSTRAINT "worker_contracts_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "contract_templates_custom"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worker_contracts" ADD CONSTRAINT "worker_contracts_worker_id_fkey" FOREIGN KEY ("worker_id") REFERENCES "workers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_template_versions" ADD CONSTRAINT "contract_template_versions_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "contract_templates_custom"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_owner_fk" FOREIGN KEY ("owner_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "automation_events" ADD CONSTRAINT "automation_events_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trial_email_logs" ADD CONSTRAINT "trial_email_logs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_users" ADD CONSTRAINT "organization_users_org_fk" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "organization_users" ADD CONSTRAINT "organization_users_user_fk" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "organization_invitations" ADD CONSTRAINT "organization_invitations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_resident_user_id_fkey" FOREIGN KEY ("resident_user_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "estimations" ADD CONSTRAINT "estimations_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "subcontracts" ADD CONSTRAINT "subcontracts_project_fk" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "subcontract_payments" ADD CONSTRAINT "subcontract_payments_fk" FOREIGN KEY ("subcontract_id") REFERENCES "subcontracts"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "material_orders" ADD CONSTRAINT "material_orders_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "material_orders" ADD CONSTRAINT "material_orders_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "material_order_items" ADD CONSTRAINT "material_order_items_order_fk" FOREIGN KEY ("order_id") REFERENCES "material_orders"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "material_purchases" ADD CONSTRAINT "material_purchases_order_fk" FOREIGN KEY ("order_id") REFERENCES "material_orders"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "material_purchases" ADD CONSTRAINT "material_purchases_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "financial_movements" ADD CONSTRAINT "financial_movements_project_id_organization_id_fkey" FOREIGN KEY ("project_id", "organization_id") REFERENCES "projects"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workers" ADD CONSTRAINT "workers_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worker_audit_logs" ADD CONSTRAINT "worker_audit_logs_worker_id_fkey" FOREIGN KEY ("worker_id") REFERENCES "workers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worker_documents" ADD CONSTRAINT "worker_documents_worker_fk" FOREIGN KEY ("worker_id") REFERENCES "workers"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "worker_projects" ADD CONSTRAINT "worker_projects_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worker_projects" ADD CONSTRAINT "worker_projects_worker_id_fkey" FOREIGN KEY ("worker_id") REFERENCES "workers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendances" ADD CONSTRAINT "attendances_worker_id_fkey" FOREIGN KEY ("worker_id") REFERENCES "workers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendances" ADD CONSTRAINT "attendances_project_org_fk" FOREIGN KEY ("project_id", "organization_id") REFERENCES "projects"("id", "organization_id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "payrolls" ADD CONSTRAINT "payrolls_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_items" ADD CONSTRAINT "payroll_items_payroll_id_fkey" FOREIGN KEY ("payroll_id") REFERENCES "payrolls"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_items" ADD CONSTRAINT "payroll_items_worker_id_fkey" FOREIGN KEY ("worker_id") REFERENCES "workers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_receipts" ADD CONSTRAINT "payroll_receipts_payroll_id_fkey" FOREIGN KEY ("payroll_id") REFERENCES "payrolls"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_receipts" ADD CONSTRAINT "payroll_receipts_payroll_item_id_fkey" FOREIGN KEY ("payroll_item_id") REFERENCES "payroll_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_receipts" ADD CONSTRAINT "payroll_receipts_worker_id_fkey" FOREIGN KEY ("worker_id") REFERENCES "workers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_payments" ADD CONSTRAINT "supplier_payments_organization_fk" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "supplier_payments" ADD CONSTRAINT "supplier_payments_purchase_order_fk" FOREIGN KEY ("purchase_order_id") REFERENCES "material_orders"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "supplier_payments" ADD CONSTRAINT "supplier_payments_supplier_fk" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "order_invoices" ADD CONSTRAINT "order_invoices_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "material_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_invoices" ADD CONSTRAINT "order_invoices_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "project_schedules" ADD CONSTRAINT "project_schedules_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- ---------------------------------------------------------------------------
-- Parte 2: SQL manual
-- ---------------------------------------------------------------------------

-- Los permisos globales tienen organization_id NULL y el índice único normal no
-- detecta duplicados entre NULL. Este índice parcial impide repetir rol + recurso.
CREATE UNIQUE INDEX "role_permissions_global_role_resource_key"
  ON "role_permissions"("role", "resource") WHERE "organization_id" IS NULL;

-- Permisos globales por rol. Mismos valores que src/scripts/seedRolePermissions.ts.
-- Sin estas filas, RBAC_ENFORCE=true rechaza todo con "permission not configured".
INSERT INTO "role_permissions" ("id", "role", "resource", "can_view", "can_create", "can_edit", "can_delete", "can_approve")
VALUES
  (gen_random_uuid(), 'admin', 'workers', true, true, true, true, true),
  (gen_random_uuid(), 'admin', 'payroll', true, true, true, true, true),
  (gen_random_uuid(), 'admin', 'attendance', true, true, true, true, true),
  (gen_random_uuid(), 'admin', 'orders', true, true, true, true, true),
  (gen_random_uuid(), 'admin', 'projects', true, true, true, true, true),
  (gen_random_uuid(), 'admin', 'subcontracts', true, true, true, true, true),
  (gen_random_uuid(), 'admin', 'estimations', true, true, true, true, true),
  (gen_random_uuid(), 'admin', 'reports', true, true, true, true, true),
  (gen_random_uuid(), 'admin', 'contracts', true, true, true, true, true),
  (gen_random_uuid(), 'admin', 'materials', true, false, false, false, false),
  (gen_random_uuid(), 'admin', 'organization', true, true, true, true, true),
  (gen_random_uuid(), 'admin', 'financial', true, true, true, true, true),
  (gen_random_uuid(), 'residente', 'workers', true, true, true, false, false),
  (gen_random_uuid(), 'residente', 'payroll', true, false, false, false, false),
  (gen_random_uuid(), 'residente', 'attendance', true, true, true, false, false),
  (gen_random_uuid(), 'residente', 'orders', true, true, false, false, false),
  (gen_random_uuid(), 'residente', 'projects', true, false, false, false, false),
  (gen_random_uuid(), 'residente', 'subcontracts', true, true, false, false, false),
  (gen_random_uuid(), 'residente', 'estimations', true, true, false, false, false),
  (gen_random_uuid(), 'residente', 'reports', false, false, false, false, false),
  (gen_random_uuid(), 'residente', 'contracts', false, false, false, false, false),
  (gen_random_uuid(), 'residente', 'materials', true, false, false, false, false),
  (gen_random_uuid(), 'residente', 'organization', true, false, false, false, false),
  (gen_random_uuid(), 'residente', 'financial', false, false, false, false, false),
  (gen_random_uuid(), 'compras', 'workers', true, false, false, false, false),
  (gen_random_uuid(), 'compras', 'payroll', false, false, false, false, false),
  (gen_random_uuid(), 'compras', 'attendance', false, false, false, false, false),
  (gen_random_uuid(), 'compras', 'orders', true, false, false, false, true),
  (gen_random_uuid(), 'compras', 'projects', true, false, false, false, false),
  (gen_random_uuid(), 'compras', 'subcontracts', true, false, false, false, false),
  (gen_random_uuid(), 'compras', 'estimations', false, false, false, false, false),
  (gen_random_uuid(), 'compras', 'reports', false, false, false, false, false),
  (gen_random_uuid(), 'compras', 'contracts', false, false, false, false, false),
  (gen_random_uuid(), 'compras', 'materials', true, false, false, false, false),
  (gen_random_uuid(), 'compras', 'organization', true, false, false, false, false),
  (gen_random_uuid(), 'compras', 'financial', true, false, false, false, false);
