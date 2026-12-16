import type { Metadata, Viewport } from "next";
import "@fontsource-variable/instrument-sans/standard.css";
import "@fontsource-variable/spline-sans-mono";
import "./globals.css";
import "./upload.css";
import "./tests.css";
import "./dashboard.css";
import "./tally.css";
import "./review.css";
import { PresenterProvider } from "@/components/presenter";
import { QuietRouteAnnouncer, SiteHeader } from "@/components/site-header";
import { Usage } from "@/components/usage";

export const metadata: Metadata = {
  title: { default: "Vicumbrian exam results", template: "%s | Vicumbrian exam results" },
  description: "Live exam results for Vicumbria, marked by Markr.",
};

export const viewport: Viewport = { themeColor: "#0a2622" };

// Runs before the page is drawn, so a saved light theme never flashes dark first.
const restoreTheme = `try{document.documentElement.dataset.theme=localStorage.getItem("theme")||"dark"}catch{}`;

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-AU" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: restoreTheme }} />
      </head>
      <body>
        <a className="skip" href="#main">Skip to content</a>
        <PresenterProvider>
          <SiteHeader />
          <main id="main" tabIndex={-1}>{children}</main>
        </PresenterProvider>
        <QuietRouteAnnouncer />
        <Usage />
      </body>
    </html>
  );
}
