"use client";

import { cn } from "@/lib/utils";

interface WizardStepProps {
  steps: { label: string }[];
  currentStep: number;
  onStepClick?: (step: number) => void;
}

export function WizardStep({ steps, currentStep, onStepClick }: WizardStepProps) {
  return (
    <div className="w-full">
      <div className="flex items-center gap-2">
        {steps.map((step, idx) => {
          const stepNum = idx + 1;
          const isActive = currentStep === stepNum;
          const isPast = currentStep > stepNum;
          return (
            <div key={stepNum} className="flex flex-1 items-center">
              <button
                type="button"
                onClick={() => onStepClick?.(stepNum)}
                className={cn(
                  "flex flex-1 items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-colors",
                  isActive && "bg-tuvia-primary text-white",
                  isPast && "bg-tuvia-primary/10 text-tuvia-primary hover:bg-tuvia-primary/20",
                  !isActive && !isPast && "bg-tuvia-light text-tuvia-dark/50"
                )}
              >
                <span
                  className={cn(
                    "w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold",
                    isActive && "bg-white/20",
                    isPast && "bg-tuvia-primary/20 text-tuvia-primary",
                    !isActive && !isPast && "bg-tuvia-light"
                  )}
                >
                  {isPast ? "✓" : stepNum}
                </span>
                {step.label}
              </button>
              {idx < steps.length - 1 && (
                <div className="w-4 h-0.5 bg-slate-200 mx-1 shrink-0" />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
