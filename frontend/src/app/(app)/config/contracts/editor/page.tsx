"use client";

import { Suspense } from "react";
import { ContractTemplateEditorContent } from "@/components/contracts/ContractTemplateEditorContent";
import { Loader2 } from "lucide-react";

export default function ContractTemplateEditorPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center">
          <Loader2 className="h-10 w-10 animate-spin text-tuvia-primary" />
        </div>
      }
    >
      <ContractTemplateEditorContent
        templateType="contract"
        listPath="/config/contracts"
        editorPath="/config/contracts/editor"
        pageTitle="Editor de plantillas de contrato"
        backLinkLabel="← Plantillas de contrato"
        saveContextHint="Podrás usarla en nómina y regeneración de contratos."
      />
    </Suspense>
  );
}
