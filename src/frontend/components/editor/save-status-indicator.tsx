"use client";

import { CloudOff, Loader2, RotateCw } from "lucide-react";
import { cn } from "@/backend/lib/utils";
import type { SaveStatus } from "@/backend/lib/editor-draft";

type SaveStatusIndicatorProps = {
  status: SaveStatus;
  /** Human label for the last successful save, e.g. "Saved 12:03". */
  savedLabel?: string | null;
  onRetry?: () => void;
  className?: string;
};

const STATUS_TEXT: Record<Exclude<SaveStatus, "idle">, string> = {
  unsaved: "Unsaved changes",
  saving: "Saving…",
  saved: "Saved",
  error: "Save failed",
  offline: "Offline — kept in this browser",
};

/**
 * Autosave status pill (Phase 08). Reflects actual server results: it
 * only shows "Saved" after the blog action acknowledged persistence.
 * Rendered in the editor header; `idle` (nothing edited yet) shows
 * nothing rather than claiming a save that never happened.
 */
export function SaveStatusIndicator({
  status,
  savedLabel,
  onRetry,
  className,
}: SaveStatusIndicatorProps) {
  if (status === "idle") return null;

  const showRetry = status === "error" && Boolean(onRetry);

  return (
    <span
      role="status"
      aria-live="polite"
      className={cn(
        "inline-flex items-center gap-1.5 text-[11px] font-medium",
        status === "error" ? "text-destructive" : "text-muted",
        className,
      )}
    >
      {status === "saving" ? (
        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
      ) : status === "offline" ? (
        <CloudOff className="size-3.5" aria-hidden="true" />
      ) : (
        <span
          aria-hidden="true"
          className={cn(
            "size-1.5 rounded-full",
            status === "saved" && "bg-accent",
            status === "unsaved" && "bg-amber-500",
            status === "error" && "bg-destructive",
          )}
        />
      )}
      <span>
        {STATUS_TEXT[status]}
        {status === "saved" && savedLabel ? ` ${savedLabel}` : ""}
      </span>
      {showRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1 font-semibold text-destructive underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          <RotateCw className="size-3" aria-hidden="true" />
          Retry
        </button>
      ) : null}
    </span>
  );
}
