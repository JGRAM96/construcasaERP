"use client";

import { ReceiptDemoBlocks, DemoFinalCtaBlock } from "@/components/demo/demoConversionCopy";

export default function DemoReciboPage() {
  return (
    <div className="w-full min-w-0 max-w-6xl mx-auto px-4 sm:px-6 pb-10 space-y-8 overflow-hidden">
      <div>
        <h1 className="text-lg sm:text-xl font-semibold text-tuvia-dark">Recibo</h1>
        <p className="text-sm sm:text-base text-tuvia-dark/60 mt-0.5">
          Documentación de pagos en la demo
        </p>
      </div>
      <ReceiptDemoBlocks />
      <DemoFinalCtaBlock />
    </div>
  );
}
