"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { readDemoLeadLocal } from "@/lib/demoLeadGate";

export default function DemoGuard({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();

  useEffect(() => {
    if (!readDemoLeadLocal()) {
      router.replace("/demo-access");
    }
  }, [router]);

  return children;
}
