"use client";

import { useEffect, useState } from "react";
import { cn } from "@/backend/lib/utils";

type TocItem = { id: string; text: string; level: 2 | 3 };

function slugifyHeading(text: string): string {
  return (
    text
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, "")
      .replace(/\s+/g, "-")
      .slice(0, 80) || "section"
  );
}

/**
 * Table of contents built from the rendered article headings. Assigns
 * stable ids to h2/h3 (deduplicated), highlights the section currently
 * in view via IntersectionObserver, and renders nothing for short
 * articles (< 3 headings) where a TOC is noise.
 */
export function ArticleToc({ targetId }: { targetId: string }) {
  const [items, setItems] = useState<TocItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);

  useEffect(() => {
    const root = document.getElementById(targetId);
    if (!root) return;
    const headings = Array.from(
      root.querySelectorAll<HTMLHeadingElement>("h2, h3"),
    );
    if (headings.length < 3) return;

    const seen = new Map<string, number>();
    const toc: TocItem[] = headings.map((heading) => {
      const base = heading.id || slugifyHeading(heading.textContent ?? "");
      const count = seen.get(base) ?? 0;
      seen.set(base, count + 1);
      const id = count === 0 ? base : `${base}-${count + 1}`;
      heading.id = id;
      return {
        id,
        text: (heading.textContent ?? "").trim(),
        level: heading.tagName === "H3" ? 3 : 2,
      };
    });
    setItems(toc);

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActiveId(entry.target.id);
        }
      },
      { rootMargin: "-96px 0px -70% 0px" },
    );
    headings.forEach((heading) => observer.observe(heading));
    return () => observer.disconnect();
  }, [targetId]);

  if (items.length === 0) return null;

  return (
    <nav aria-label="Table of contents" className="text-[13px]">
      <p className="eyebrow">On this page</p>
      <ul className="mt-3 space-y-1 border-l border-line">
        {items.map((item) => (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              aria-current={activeId === item.id ? "true" : undefined}
              className={cn(
                "-ml-px block border-l-2 py-1 pr-2 leading-snug transition-colors",
                item.level === 3 ? "pl-6" : "pl-3.5",
                activeId === item.id
                  ? "border-accent font-medium text-ink"
                  : "border-transparent text-muted hover:text-ink",
              )}
            >
              {item.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
