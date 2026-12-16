"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { MarkrLogo, VicumbrianCrest } from "./brand";

const links = [
  { href: "/", label: "Upload" },
  { href: "/tests", label: "Tests" },
  { href: "/review", label: "Review" },
];

export function SiteHeader() {
  const pathname = usePathname();
  // The test page is the one on the big screen, so it doesn't advertise the staff page.
  const onBigScreen = /^\/tests\/./.test(pathname);
  return (
    <header className="site-header">
      <div className="lockup">
        <span className="lockup-markr">
          <MarkrLogo />
          Markr
        </span>
        <span className="lockup-client">
          <VicumbrianCrest />
          <span>
            Vicumbrian Department of Education
            <small>Examination results</small>
          </span>
        </span>
      </div>
      <nav aria-label="Main">
        {links
          .filter((link) => !(onBigScreen && link.href === "/review"))
          .map((link) => (
            <Link key={link.href} href={link.href} aria-current={pathname === link.href ? "page" : undefined}>
              {link.label}
            </Link>
          ))}
        <ThemeButton />
      </nav>
    </header>
  );
}

function ThemeButton() {
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === "light" ? "light" : "dark");
  }, []);
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      className="quiet"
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
      {next === "light" ? "Light theme" : "Dark theme"}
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
