"use client";

import { Toaster } from "react-hot-toast";
import { ThemeProvider } from "@/components/ThemeProvider";
import { AnalyticsBoundary } from "@/components/AnalyticsBoundary";
import { ConsentBanner } from "@/components/ConsentBanner";
import Link from "next/link";
import Menu from "@/components/ui/Menu";
import { ArticleStickyCTA } from "@/components/articles/ArticleStickyCTA";
import { ContactInteractionTracker } from "@/components/ContactInteractionTracker";
import { EmergencyBanner } from "@/components/home/EmergencyBanner";
import { usePathname } from "next/navigation";
import type { AnalyticsDeployment } from "@/lib/analytics-boundary";

/**
 * Article detail pages (/articles/[slug]) get the compact ArticleStickyCTA
 * instead of the global Menu. The listing page (/articles) and every other
 * route keep the normal global Menu.
 */
function isArticleDetail(pathname: string): boolean {
  const segments = pathname.split("/").filter(Boolean);
  return segments[0] === "articles" && segments.length >= 2;
}

/**
 * GlobalClient wraps the whole app with components that must run on the client side.
 * It isolates them from the server‑rendered layout, reducing the initial server bundle.
 */
export default function GlobalClient({
  children,
  analyticsDeployment,
}: {
  children: React.ReactNode;
  analyticsDeployment: AnalyticsDeployment;
}) {
  const pathname = usePathname() ?? "";
  const showArticleCTA = isArticleDetail(pathname);

  return (
    <>
      <AnalyticsBoundary deployment={analyticsDeployment} />
      <ContactInteractionTracker analyticsDeployment={analyticsDeployment} />
      <ConsentBanner />
      <Toaster position="top-center" />
      <ThemeProvider attribute="class" defaultTheme="light" enableSystem>
        {/* Top bar: EmergencyBanner scrolls away; the header stays sticky. */}
        <EmergencyBanner />
        <header className="sticky top-0 z-50 bg-white/95 backdrop-blur shadow-sm dark:bg-gray-900/95">
          <div className="container mx-auto px-2 py-2">
            {showArticleCTA ? <ArticleStickyCTA /> : <Menu />}
          </div>
        </header>
        {children}
        <footer className="border-t border-gray-200 py-6 text-center dark:border-gray-700">
          <Link
            href="/privacy"
            className="text-sm font-medium text-blue-700 underline underline-offset-4 hover:text-blue-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:text-blue-300 dark:hover:text-blue-200"
          >
            سیاست حریم خصوصی
          </Link>
        </footer>
      </ThemeProvider>
    </>
  );
}