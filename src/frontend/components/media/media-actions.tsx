"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/frontend/components/ui/button";
import { deleteMediaAction } from "@/backend/actions/media";
import { cn } from "@/backend/lib/utils";

/**
 * Per-item library actions (Phase 07.2): copy the stable URL for reuse
 * in an article, and a two-step delete (server re-validates ownership
 * and published-article references before anything is removed).
 */
export function MediaActions({
  mediaId,
  secureUrl,
  filename,
}: {
  mediaId: string;
  secureUrl: string;
  filename: string | null;
}) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(secureUrl);
      setCopied(true);
      toast.success("Image URL copied.");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy the URL. Select it from the page instead.");
    }
  }

  function handleDelete() {
    startTransition(async () => {
      const result = await deleteMediaAction(mediaId);
      if (result.success) {
        toast.success("Image deleted.");
        setConfirming(false);
        router.refresh();
      } else {
        toast.error(result.message);
        setConfirming(false);
      }
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleCopy}
        aria-label={filename ? `Copy URL for ${filename}` : "Copy image URL"}
      >
        {copied ? (
          <Check className="size-3.5" aria-hidden="true" />
        ) : (
          <Copy className="size-3.5" aria-hidden="true" />
        )}
        {copied ? "Copied" : "Copy URL"}
      </Button>

      {confirming ? (
        <span className="inline-flex items-center gap-2">
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={handleDelete}
            disabled={pending}
          >
            <Trash2 className="size-3.5" aria-hidden="true" />
            {pending ? "Deleting…" : "Confirm delete"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setConfirming(false)}
            disabled={pending}
          >
            Cancel
          </Button>
        </span>
      ) : (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={cn("text-muted hover:text-destructive")}
          onClick={() => setConfirming(true)}
          aria-label={filename ? `Delete ${filename}` : "Delete image"}
        >
          <Trash2 className="size-3.5" aria-hidden="true" />
          Delete
        </Button>
      )}
    </div>
  );
}
