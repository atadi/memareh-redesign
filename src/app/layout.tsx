import type { Metadata } from "next/types";
import { Geist, Geist_Mono } from "next/font/google";
import Script from "next/script";
import GlobalClient from "@/components/GlobalClient";
import "./globals.css";
import { getSiteUrl } from "@/lib/config";
import { SiteStructuredData } from "@/components/SiteStructuredData";
import { buildRootMetadata } from "@/lib/seo";
import {
  CONSENT_MODE_DEFAULT,
  GA4_DISABLE_PROPERTY,
  isApprovedAnalyticsDeployment,
} from "@/lib/analytics-boundary";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = buildRootMetadata(getSiteUrl());

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fa" dir="rtl" suppressHydrationWarning>
      <head>
        {/* Favicons are emitted by Next.js metadata; see buildRootMetadata in src/lib/seo.ts. */}

        {/* Analytics consent defaults + documented GA4 disable flag run BEFORE
            any analytics tag. Vercel supplies VERCEL_ENV as a system variable;
            it is absent in local dev, CI and preview, so those builds cannot
            be mistaken for the approved production website. */}
        <Script id="analytics-boundary-defaults" strategy="beforeInteractive">
          {`window[${JSON.stringify(GA4_DISABLE_PROPERTY)}]=true;window.dataLayer=window.dataLayer||[];window.gtag=window.gtag||function(){window.dataLayer.push(arguments);};window.gtag('consent','default',${JSON.stringify(CONSENT_MODE_DEFAULT)});`}
        </Script>

        <SiteStructuredData />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <GlobalClient
          analyticsDeployment={isApprovedAnalyticsDeployment(
            process.env.VERCEL_ENV,
            getSiteUrl(),
          )}
        >
          {children}
        </GlobalClient>
      </body>
    </html>
  );
}
