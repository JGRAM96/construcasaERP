"use client";

import { InvitationsPanel } from "@/components/InvitationsPanel";

export default function InvitationsPage() {
  return (
    <div className="max-w-2xl mx-auto space-y-6 p-4 sm:p-6">
      <div>
        <h1 className="text-xl font-semibold text-tuvia-dark">Invitaciones</h1>
        <p className="text-sm text-tuvia-dark/60 mt-0.5">
          Invitaciones pendientes a organizaciones
        </p>
      </div>
      <InvitationsPanel />
    </div>
  );
}
