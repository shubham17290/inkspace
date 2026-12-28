"use client";

import { useEffect, useState } from "react";
import { Check, Link2, Share2 } from "lucide-react";
import { cn } from "@/backend/lib/utils";

/**
 * Share row for an article: copy-link with inline confirmation, native
 * share sheet where available, and plain intent links for X/WhatsApp
 * (no third-party scripts, no tracking).
 */
export function ShareArticle({
  title,
  url,
  className,
}: {
  title: string;
  url: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  // Detected after mount: reading navigator during render would
  // mismatch the server-rendered HTML.
  const [canNativeShare, setCanNativeShare] = useState(false);
  useEffect(() => {
    setCanNativeShare("share" in navigator);
  }, []);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable (permissions/insecure context): fall back
      // to the native share sheet if there is one.
      if (navigator.share) {
        void navigator.share({ title, url }).catch(() => undefined);
      }
    }
  }

  const buttonClass =
    "inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 text-[12px] font-medium text-ink-soft transition-colors hover:border-accent hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40";

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
        Share
      </span>
      <button type="button" onClick={copyLink} className={buttonClass}>
        {copied ? (
          <Check className="size-3.5 text-accent" aria-hidden="true" />
        ) : (
          <Link2 className="size-3.5" aria-hidden="true" />
        )}
        {copied ? "Copied" : "Copy link"}
      </button>
      <span role="status" aria-live="polite" className="sr-only">
        {copied ? "Link copied to clipboard" : ""}
      </span>
      <a
        href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(title)}&url=${encodeURIComponent(url)}`}
        target="_blank"
        rel="noopener noreferrer"
        className={buttonClass}
      >
        Post to X
      </a>
      <a
        href={`https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}`}
        target="_blank"
        rel="noopener noreferrer"
        className={buttonClass}
      >
        WhatsApp
      </a>
      {canNativeShare ? (
        <button
          type="button"
          onClick={() =>
            void navigator.share({ title, url }).catch(() => undefined)
          }
          className={buttonClass}
        >
          <Share2 className="size-3.5" aria-hidden="true" />
          More
        </button>
      ) : null}
    </div>
  );
}
