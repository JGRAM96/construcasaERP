import type { Metadata } from "next";
import { Inter } from "next/font/google";
import {
  SITE_DESCRIPTION,
  SITE_IMAGE,
  SITE_TITLE,
  SITE_URL,
} from "@/lib/siteMetadata";
import { ConnectionNotices } from "@/components/ConnectionNotices";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_TITLE,
    template: "%s · Construcasa Obras",
  },
  description: SITE_DESCRIPTION,
  keywords: [
    "software construcción México",
    "control de obra",
    "costos de obra",
    "sistema de construcción",
    "nómina obra",
    "constructoras",
    "pymes construcción",
  ],
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: SITE_URL,
    siteName: "Construcasa Obras",
    images: [
      {
        url: SITE_IMAGE,
        width: 1200,
        height: 630,
      },
    ],
    locale: "es_MX",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [SITE_IMAGE],
  },
  manifest: "/manifest.json",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, statusBarStyle: "default", title: "Construcasa" },
};

export const viewport = {
  themeColor: "#1E3A8A",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className={inter.variable}>
      <body className={`${inter.className} antialiased min-h-screen bg-tuvia-light`}>
        {children}
        <ConnectionNotices />
      </body>
    </html>
  );
}
