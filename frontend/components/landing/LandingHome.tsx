"use client";

import { LandingNav } from "./LandingNav";
import { LandingAnnouncement } from "./LandingAnnouncement";
import { LandingHero } from "./LandingHero";
import { ProblemSection } from "./ProblemSection";
import { WhatTuviaDoes } from "./WhatTuviaDoes";
import { HowItWorks } from "./HowItWorks";
import { FounderTrustSection } from "./FounderTrustSection";
import { LandingProductShowcase } from "./LandingProductShowcase";
import { LandingDemo } from "./LandingDemo";
import { LandingPricing } from "./LandingPricing";
import { Offer } from "./Offer";
import { LandingFinalCta } from "./LandingFinalCta";
import { FAQSection } from "./FAQSection";
import { LandingFooter } from "./LandingFooter";
import { WhatsAppFloatingButton } from "./WhatsAppFloatingButton";

export function LandingHome() {
  return (
    <div className="min-h-screen bg-white">
      <LandingAnnouncement />
      <LandingNav />
      <main>
        <LandingHero />
        <ProblemSection />
        <WhatTuviaDoes />
        <HowItWorks />
        <FounderTrustSection />
        <LandingProductShowcase />
        <LandingDemo />
        <LandingPricing />
        <Offer />
        <LandingFinalCta />
        <FAQSection />
      </main>
      <LandingFooter />
      <WhatsAppFloatingButton />
    </div>
  );
}
