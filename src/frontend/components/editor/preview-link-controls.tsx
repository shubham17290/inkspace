"use client";

import { useState } from "react";
import { Check, Copy, Eye, Link2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/frontend/components/ui/button";
import {
  createPreviewLinkAction,
  revokePreviewLinkAction,
} from "@/backend/actions/preview";
import { formatDate } from "@/backend/lib/format";

/**
 * Draft preview link controls (Phase 07.9), shown above the editor for
 * drafts: generate/copy/revoke/regenerate. The raw link is only ever
 * returned by the create action (membership is by hash server-side);
 * after a reload the UI can show expiry status but cannot re-display
 * the link — regenerating issues a fresh one and revokes the old.
 */
export function PreviewLinkControls({
  blogId,
  status,
  activeExpiresAt,
}: {
  blogId: string;
  status: "DRAFT" | "PUBLISHED";
  activeExpiresAt: string | null;
}) {
  const [path, setPath] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(activeExpiresAt);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  async function handleGenerate() {
    setBusy(true);
    try {
      const result = await createPreviewLinkAction(blogId);
      if (result.success) {
        setPath(result.path);
        setExpiresAt(result.expiresAt);
        toast.success("Preview link created.");
      } else {
        toast.error(result.message);
      }
    } catch {
      toast.error("Could not create a preview link. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRevoke() {
    setBusy(true);
    try {
      const result = await revokePreviewLinkAction(blogId);
      if (result.success) {
        setPath(null);
        setExpiresAt(null);
        toast.success("Preview link revoked.");
      } else {
        toast.error(result.message);
      }
    } catch {
      toast.error("Could not revoke the preview link. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCopy() {
    if (!path) return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${path}`);
      setCopied(true);
      toast.success("Preview link copied.");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy the link automatically.");
    }
  }

  if (status === "PUBLISHED") {
    return (
      <div className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-4 py-3 text-[13px] text-muted md:px-6">
          <Eye className="size-4" aria-hidden="true" />
          This article is published — anyone can read it at its public URL,
          so no preview link is needed.
        </div>
      </div>
    );
  }

  const hasActiveLink = Boolean(path || expiresAt);

  return (
    <div className="border-b border-line bg-surface">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 md:px-6">
        <span className="inline-flex items-center gap-2 text-[13px] font-medium text-ink">
          <Eye className="size-4 text-accent" aria-hidden="true" />
          Draft preview
        </span>

        {hasActiveLink ? (
          <span className="text-[13px] text-muted">
            {path
              ? "Link ready below — anyone with it can view this draft until it expires."
              : `A link is active until ${
                  expiresAt ? formatDate(new Date(expiresAt), "MMMM d, yyyy") : "—"
                }. Generate a new one to copy it again.`}
          </span>
        ) : (
          <span className="text-[13px] text-muted">
            Share a private link so an editor can review this draft without
            an account. Links expire after 7 days.
          </span>
        )}

        <span className="ml-auto inline-flex flex-wrap items-center gap-2">
          {path ? (
            <Button type="button" variant="outline" size="sm" onClick={handleCopy}>
              {copied ? (
                <Check className="size-3.5" aria-hidden="true" />
              ) : (
                <Copy className="size-3.5" aria-hidden="true" />
              )}
              {copied ? "Copied" : "Copy link"}
            </Button>
          ) : null}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleGenerate}
            disabled={busy}
          >
            <Link2 className="size-3.5" aria-hidden="true" />
            {hasActiveLink ? "Regenerate link" : "Create preview link"}
          </Button>
          {hasActiveLink ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleRevoke}
              disabled={busy}
              className="text-muted hover:text-destructive"
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
              Revoke
            </Button>
          ) : null}
        </span>

        {path ? (
          <p className="w-full break-all rounded-md border border-line bg-paper px-3 py-2 font-mono text-[12px] text-ink" aria-live="polite">
            {`${typeof window !== "undefined" ? window.location.origin : ""}${path}`}
          </p>
        ) : null}
      </div>
    </div>
  );
}
