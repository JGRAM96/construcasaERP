"use client";

import { Suspense } from "react";
import { ContractTemplateEditorContent } from "@/components/contracts/ContractTemplateEditorContent";
import { Loader2 } from "lucide-react";

export default function ReceiptTemplateEditorPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center">
          <Loader2 className="h-10 w-10 animate-spin text-tuvia-primary" />
        </div>
      }
    >
      <ContractTemplateEditorContent
        templateType="receipt"
        listPath="/config/receipts"
        editorPath="/config/receipts/editor"
        pageTitle="Editor de plantillas de recibo"
        backLinkLabel="← Plantillas de recibo"
        saveContextHint="Las plantillas de tipo recibo son independientes de las de contrato."
      />
    </Suspense>
  );
}
