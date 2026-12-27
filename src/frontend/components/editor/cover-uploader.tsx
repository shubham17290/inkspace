"use client";

import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { ImagePlus, Link2, Loader2, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { BlogCover } from "@/frontend/components/blog-cover";
import { Button } from "@/frontend/components/ui/button";
import { Input } from "@/frontend/components/ui/input";
import { Label } from "@/frontend/components/ui/label";
import { MAX_COVER_IMAGE_BYTES } from "@/backend/lib/constants";
import { isHttpsUrl, isSameOriginPath } from "@/backend/lib/url";

type CoverUploaderProps = {
  value: string | null;
  onChange: (value: string | null) => void;
  cloudinaryEnabled: boolean;
  error?: string;
};

export function CoverUploader({
  value,
  onChange,
  cloudinaryEnabled,
  error,
}: CoverUploaderProps) {
  const [urlInput, setUrlInput] = useState("");
  const [uploading, setUploading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function openFilePicker() {
    fileInputRef.current?.click();
  }

  async function handleFile(file: File) {
    setLocalError(null);

    // Mirror the server whitelist so unsupported types (SVG, AVIF, …)
    // fail here with a clear message instead of a round-trip error.
    if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type)) {
      setLocalError("Please choose a JPG, PNG, WebP, or GIF image.");
      return;
    }

    if (file.size > MAX_COVER_IMAGE_BYTES) {
      setLocalError("Images must be 5 MB or smaller.");
      return;
    }

    setUploading(true);
    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });
      const payload = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        data?: { url?: string };
        url?: string;
        error?: string;
      };

      const url = payload.data?.url ?? payload.url;

      if (!response.ok || !url) {
        setLocalError(payload.error ?? "The image could not be uploaded.");
        return;
      }

      onChange(url);
      setUrlInput(url);
      toast.success("Cover image uploaded.");
    } catch {
      setLocalError("The image could not be uploaded. Please try again.");
    } finally {
      setUploading(false);
    }
  }

  function handleUrlSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextValue = urlInput.trim();

    if (!isHttpsUrl(nextValue) && !isSameOriginPath(nextValue)) {
      setLocalError("Enter a valid https image URL, or a same-origin path such as /covers/my-cover.svg.");
      return;
    }

    setLocalError(null);
    onChange(nextValue);
  }

  function handleRemove() {
    onChange(null);
    setUrlInput("");
    setLocalError(null);
  }

  const shownError = localError ?? error;

  return (
    <div className="space-y-3">
      <input
        ref={fileInputRef}
        id="cover-file-input"
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="sr-only"
        disabled={!cloudinaryEnabled || uploading}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) {
            void handleFile(file);
          }
          event.target.value = "";
        }}
      />

      {value ? (
        <div className="space-y-2.5">
          <div className="overflow-hidden rounded-lg border border-line">
            <BlogCover
              src={value}
              alt="Cover preview"
              className="aspect-[16/10] w-full"
            />
          </div>
          <div className="flex items-center gap-2">
            {cloudinaryEnabled ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={openFilePicker}
                disabled={uploading}
              >
                {uploading ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Upload className="size-3.5" />
                )}
                {uploading ? "Uploading…" : "Replace"}
              </Button>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleRemove}
              disabled={uploading}
              className="text-muted hover:text-destructive"
            >
              <Trash2 className="size-3.5" />
              Remove
            </Button>
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-line-strong bg-paper/40 px-4 py-7 text-center">
          <span className="mx-auto grid size-10 place-items-center rounded-full border border-line bg-surface text-muted">
            <ImagePlus className="size-4" />
          </span>
          <p className="mt-3 text-[13px] font-medium text-ink">
            Add a cover image
          </p>
          <p className="mx-auto mt-1 max-w-[15rem] text-[11px] leading-relaxed text-muted">
            {cloudinaryEnabled
              ? "JPG, PNG, WebP, or GIF. Up to 5 MB."
              : "Uploads need Cloudinary credentials. Paste an image URL below."}
          </p>
          {cloudinaryEnabled ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-3.5"
              onClick={openFilePicker}
              disabled={uploading}
            >
              {uploading ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Upload className="size-3.5" />
              )}
              {uploading ? "Uploading…" : "Choose image"}
            </Button>
          ) : null}
        </div>
      )}

      <form onSubmit={handleUrlSubmit} className="space-y-1.5">
        <Label
          htmlFor="cover-url"
          className="text-[11px] font-medium text-muted"
        >
          Or paste an image URL
        </Label>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1">
            <Link2 className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
            <Input
              id="cover-url"
              type="url"
              value={urlInput}
              onChange={(event) => {
                setUrlInput(event.target.value);
                if (localError) setLocalError(null);
              }}
              placeholder="https://example.com/cover.jpg"
              className="h-9 pl-8 text-xs"
            />
          </div>
          <Button
            type="submit"
            variant="outline"
            size="sm"
            disabled={!urlInput.trim()}
          >
            Use
          </Button>
        </div>
      </form>

      {shownError ? (
        <p className="text-[12px] leading-snug text-destructive">{shownError}</p>
      ) : null}
    </div>
  );
}
