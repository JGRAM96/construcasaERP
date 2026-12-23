-- CustomTemplateType: separa plantillas de contrato vs recibos u otros documentos.
CREATE TYPE "CustomTemplateType" AS ENUM ('contract', 'receipt');

ALTER TABLE "contract_templates_custom"
ADD COLUMN "template_type" "CustomTemplateType" NOT NULL DEFAULT 'contract';
