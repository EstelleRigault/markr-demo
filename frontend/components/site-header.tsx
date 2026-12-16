"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { MarkrLogo, VicumbrianCrest } from "./brand";
import { usePresenter } from "./presenter";

const links = [
  { href: "/tally-room", label: "Tally Room" },
  { href: "/tests", label: "Tests" },
  { href: "/", label: "Upload" },
  { href: "/review", label: "Review" },
];

export function SiteHeader() {
  const pathname = usePathname();
  return (
    <header className="site-header">
      <div className="lockup">
        <Link className="lockup-markr" href="/tally-room">
          <MarkrLogo />
          Markr
        </Link>
        <span className="lockup-client">
          <VicumbrianCrest />
          <span>
            Vicumbrian Department of Education
            <small>Examination results</small>
          </span>
        </span>
      </div>
      <nav aria-label="Main">
        {links.map(({ href, label }) => {
          const within = href !== "/" && pathname.startsWith(`${href}/`);
          return (
            <Link key={href} href={href} aria-current={pathname === href ? "page" : within || undefined}>
              {label}
            </Link>
          );
        })}
        <div className="nav-icons">
          <PresentButton />
          <ThemeButton />
        </div>
      </nav>
    </header>
  );
}

/** Presents the page you're on. Upload and Review have nothing to present, so they lead to the Tally Room. */
function PresentButton() {
  const { start } = usePresenter();
  const router = useRouter();
  return (
    <button
      type="button"
      className="quiet icon-button present-icon"
      data-track="present"
      aria-label="Switch to presentation mode"
      title="Switch to presentation mode"
      onClick={() => {
        start();
        if (!document.querySelector(".presenter-bar")) router.push("/tally-room");
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M2.5 4h19M4 4v11.5h16V4M12 15.5V18M8 21.5l4-3.5 4 3.5M10.25 7.25v5l4-2.5Z" />
      </svg>
    </button>
  );
}

function ThemeButton() {
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === "light" ? "light" : "dark");
  }, []);
  const next = theme === "dark" ? "light" : "dark";
  const label = next === "light" ? "Light theme" : "Dark theme";
  return (
    <button
      type="button"
      className="quiet icon-button"
      aria-label={label}
      title={label}
      onClick={() => {
        document.documentElement.dataset.theme = next;
        try {
          localStorage.setItem("theme", next);
        } catch {
          // Private browsing can refuse storage. The theme still changes for this visit.
        }
        setTheme(next);
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        {next === "light" ? (
          <>
            <circle cx="12" cy="12" r="4.5" />
            <path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" />
          </>
        ) : (
          <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z" />
        )}
      </svg>
    </button>
  );
}

/**
 * Next.js announces page changes through an element it marks as an alert. Ours
 * are reserved for real problems, so keep the announcement but drop that role.
 */
export function QuietRouteAnnouncer() {
  useEffect(() => {
    const fix = () => {
      const announcer = document.querySelector("next-route-announcer")?.shadowRoot?.querySelector("[role=alert]");
      announcer?.removeAttribute("role");
      announcer?.setAttribute("aria-live", "polite");
    };
    fix();
    const observer = new MutationObserver(fix);
    observer.observe(document.body, { childList: true });
    return () => observer.disconnect();
  }, []);
  return null;
}
