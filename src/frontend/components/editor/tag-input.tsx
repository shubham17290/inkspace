"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { MAX_TAGS_PER_ARTICLE } from "@/backend/lib/constants";
import { cn } from "@/backend/lib/utils";

/**
 * Chip-style tag editor for the article editor (Phase 07.11).
 * Enter/comma adds, Backspace on an empty input removes the last tag.
 * Server validation (lib/tags.normalizeTagList) remains authoritative;
 * this component only keeps the UI honest (cap + dedupe).
 */
export function TagInput({
  id,
  value,
  onChange,
  error,
  disabled,
}: {
  id?: string;
  value: string[];
  onChange: (tags: string[]) => void;
  error?: string;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState("");

  function addTag(raw: string) {
    const name = raw.trim().replace(/\s+/g, " ");
    if (!name) return;
    if (value.length >= MAX_TAGS_PER_ARTICLE) return;
    const exists = value.some(
      (tag) => tag.toLowerCase() === name.toLowerCase(),
    );
    if (!exists) onChange([...value, name]);
    setDraft("");
  }

  function removeTag(index: number) {
    onChange(value.filter((_, i) => i !== index));
  }

  return (
    <div>
      <div
        className={cn(
          "flex flex-wrap items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-2 transition-colors focus-within:border-line-strong focus-within:ring-2 focus-within:ring-accent/20",
          error && "border-destructive/60",
        )}
      >
        {value.map((tag, index) => (
          <span
            key={`${tag}-${index}`}
            className="inline-flex items-center gap-1 rounded-full bg-ink px-2.5 py-1 text-[12px] font-medium text-paper"
          >
            {tag}
            <button
              type="button"
              onClick={() => removeTag(index)}
              disabled={disabled}
              aria-label={`Remove tag ${tag}`}
              className="inline-flex size-4 items-center justify-center rounded-full transition-colors hover:bg-paper/20 disabled:opacity-40"
            >
              <X className="size-3" aria-hidden="true" />
            </button>
          </span>
        ))}
        <input
          id={id}
          type="text"
          value={draft}
          disabled={disabled}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === ",") {
              event.preventDefault();
              addTag(draft);
            } else if (
              event.key === "Backspace" &&
              draft.trim() === "" &&
              value.length > 0
            ) {
              event.preventDefault();
              removeTag(value.length - 1);
            }
          }}
          onBlur={() => {
            if (draft.trim()) addTag(draft);
          }}
          placeholder={
            value.length >= MAX_TAGS_PER_ARTICLE
              ? "Tag limit reached"
              : "Add a tag…"
          }
          maxLength={40}
          aria-label="Add a tag"
          className="min-w-28 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-muted/70 disabled:opacity-60"
        />
      </div>
      {error ? (
        <p className="field-error" role="alert">
          {error}
        </p>
      ) : (
        <p className="mt-1.5 text-[10px] text-muted/80">
          Up to {MAX_TAGS_PER_ARTICLE} tags. Press Enter to add — tags help
          readers discover related stories.
        </p>
      )}
    </div>
  );
}
