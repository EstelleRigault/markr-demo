"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * Counts which pages are opened and which marked buttons are pressed, so we can see what people use.
 * It sends a name and nothing else: no cookies, no visitor IDs and no test IDs.
 * A real product would use a tool such as PostHog, and `track` is the only thing that would change.
 */
function track(event: "viewed" | "clicked", name: string) {
  fetch("/api/usage", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ event, name }),
    keepalive: true, // still arrives if the click leads to another page
  }).catch(() => undefined);
}

export function Usage() {
  const pathname = usePathname();
  useEffect(() => {
    track("viewed", pathname.startsWith("/tests/") ? "test" : pathname.slice(1) || "upload");
  }, [pathname]);

  // One listener for the whole site. To count a button, give it a data-track name.
  useEffect(() => {
    const onClick = ({ target }: MouseEvent) => {
      const name = target instanceof Element && target.closest<HTMLElement>("[data-track]")?.dataset.track;
      if (name) track("clicked", name);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  return null;
}
