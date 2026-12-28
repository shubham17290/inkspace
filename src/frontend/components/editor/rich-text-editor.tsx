"use client";

import { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import { Extension } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import Image from "@tiptap/extension-image";
import {
  Bold,
  Code2,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Pilcrow,
  Image as ImageIcon,
  Quote,
  Redo2,
  Strikethrough,
  Underline,
  Undo2,
} from "lucide-react";
import { Skeleton } from "@/frontend/components/ui/skeleton";
import { cn } from "@/backend/lib/utils";
import { isHttpUrl, isSameOriginPath } from "@/backend/lib/url";
import { MAX_COVER_IMAGE_BYTES } from "@/backend/lib/constants";
import { shortcutHint } from "@/backend/lib/editor-draft";

type ImageAlign = "left" | "center" | "right";

const ALIGN_OPTIONS: { value: ImageAlign; label: string }[] = [
  { value: "left", label: "Left" },
  { value: "center", label: "Center" },
  { value: "right", label: "Right" },
];

/**
 * Image node with an alignment attribute (Phase 07.1). The server
 * sanitizer only permits align=left|center|right, and article CSS
 * floats/centers accordingly. Width/height come from the extension's
 * resize support.
 */
const AlignedImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      align: {
        default: "center",
        parseHTML: (element) => element.getAttribute("align") || "center",
        renderHTML: (attributes) => ({ align: attributes.align as string }),
      },
    };
  },
});

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

/** Upload via XHR so progress is reportable; server validates again. */
function uploadInlineImage(
  file: File,
  onProgress: (percent: number) => void,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("kind", "inline");
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/upload");
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };
    xhr.onload = () => {
      try {
        const payload = JSON.parse(xhr.responseText) as {
          data?: { url?: string };
          error?: string;
        };
        if (xhr.status >= 200 && xhr.status < 300 && payload.data?.url) {
          resolve(payload.data.url);
        } else {
          reject(new Error(payload.error || "The image could not be uploaded."));
        }
      } catch {
        reject(new Error("The image could not be uploaded."));
      }
    };
    xhr.onerror = () =>
      reject(new Error("The upload failed. Check your connection and try again."));
    xhr.send(formData);
  });
}

type RichTextEditorProps = {
  value: string;
  onChange: (html: string) => void;
  error?: string;
  /** Ctrl/Cmd+S inside the editor (Phase 08). Optional. */
  onSaveShortcut?: () => void;
};

function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

type ToolbarButtonProps = {
  label: string;
  /** Display hint, e.g. "Ctrl+B" — appended to the tooltip. */
  hint?: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
};

function ToolbarButton({
  label,
  hint,
  active,
  disabled,
  onClick,
  children,
}: ToolbarButtonProps) {
  return (
    <button
      type="button"
      title={hint ? `${label} (${hint})` : label}
      aria-label={hint ? `${label}, shortcut ${hint}` : label}
      aria-keyshortcuts={hint}
      aria-pressed={active || undefined}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-secondary hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:pointer-events-none disabled:opacity-35",
        active && "bg-ink text-paper hover:bg-ink hover:text-paper",
      )}
    >
      {children}
    </button>
  );
}

export function RichTextEditor({
  value,
  onChange,
  error,
  onSaveShortcut,
}: RichTextEditorProps) {
  const [wordCount, setWordCount] = useState(0);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [imagePanelOpen, setImagePanelOpen] = useState(false);
  const [imageUrl, setImageUrl] = useState("");
  const [imageAlt, setImageAlt] = useState("");
  const [imageAlign, setImageAlign] = useState<ImageAlign>("center");
  const [imageError, setImageError] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const imageFileInputRef = useRef<HTMLInputElement>(null);
  const saveShortcutRef = useRef<(() => void) | undefined>(onSaveShortcut);
  const linkToggleRef = useRef<(() => void) | null>(null);
  const failedImageFileRef = useRef<File | null>(null);
  const [canRetryImage, setCanRetryImage] = useState(false);
  const [selectedImageAlign, setSelectedImageAlign] =
    useState<ImageAlign | null>(null);
  const [useMacSymbol] = useState(
    () =>
      typeof navigator !== "undefined" &&
      /mac|iphone|ipad/i.test(navigator.platform),
  );
  const hint = (id: string) => shortcutHint(id, useMacSymbol) ?? undefined;

  useEffect(() => {
    saveShortcutRef.current = onSaveShortcut;
  }, [onSaveShortcut]);

  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        link: {
          openOnClick: false,
          autolink: true,
          HTMLAttributes: {
            rel: "noopener noreferrer nofollow",
            target: "_blank",
          },
        },
      }),
      Placeholder.configure({
        placeholder:
          "Begin anywhere. The first sentence does not have to be the first one.",
      }),
      AlignedImage.configure({
        resize: { enabled: true, minWidth: 120 },
      }),
      // Phase 08 shortcuts TipTap does not bind by default. Mod+S must
      // prevent the browser's Save Page dialog; Mod+K mirrors the Link
      // toolbar button. Callbacks go through refs so re-renders never
      // register duplicate handlers or capture stale state.
      Extension.create({
        name: "editorShortcuts",
        addKeyboardShortcuts() {
          return {
            "Mod-s": () => {
              saveShortcutRef.current?.();
              return true;
            },
            "Mod-k": () => {
              linkToggleRef.current?.();
              return true;
            },
          };
        },
      }),
    ],
    content: value,
    editorProps: {
      attributes: {
        class: "tiptap focus:outline-none",
      },
    },
    onCreate: ({ editor: instance }) => {
      setWordCount(countWords(instance.getText()));
    },
    onUpdate: ({ editor: instance }) => {
      setWordCount(countWords(instance.getText()));
      onChange(instance.getHTML());
    },
    onSelectionUpdate: ({ editor: instance }) => {
      if (instance.isActive("image")) {
        const align = instance.getAttributes("image").align;
        setSelectedImageAlign(
          align === "left" || align === "right" ? align : "center",
        );
      } else {
        setSelectedImageAlign(null);
      }
    },
  });

  /**
   * Toggle a link on the current selection. The server sanitizer only
   * allows http/https/mailto hrefs (plus same-origin paths), so validate
   * here with the same rules instead of letting a `javascript:` href into
   * the editor merely to be stripped silently on save.
   */
  linkToggleRef.current = handleLinkToggle;

  function handleLinkToggle() {
    if (!editor) return;
    setLinkError(null);

    if (editor.isActive("link")) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }

    if (editor.state.selection.empty) {
      setLinkError("Select some text first, then add a link to it.");
      return;
    }

    const input = window.prompt("Link URL");
    if (!input) return;
    const href = input.trim();
    const isMailto = /^mailto:[^@\s]+@[^@\s]+$/i.test(href);
    if (!isHttpUrl(href) && !isMailto && !isSameOriginPath(href)) {
      setLinkError("Enter an http(s) URL, an email address (mailto:…), or a same-origin path.");
      return;
    }

    editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
  }

  function insertImageAtCursor(src: string, alt: string) {
    if (!editor) return;
    editor
      .chain()
      .focus()
      .insertContent({
        type: "image",
        attrs: { src, alt, align: imageAlign },
      })
      .run();
    setImagePanelOpen(false);
    setImageUrl("");
    setImageAlt("");
    setImageError(null);
  }

  function handleInsertImageFromUrl() {
    const src = imageUrl.trim();
    if (!src) {
      setImageError("Paste an image URL or upload a file.");
      return;
    }
    // External hotlinking is deliberately not offered (Phase 07.1):
    // uploads land on Cloudinary, and same-origin paths cover local
    // assets. Anything else must go through the uploader.
    const isCloudinaryUrl = /^https:\/\/res\.cloudinary\.com\//i.test(src);
    if (!isCloudinaryUrl && !isSameOriginPath(src)) {
      setImageError(
        "Upload the image instead, or use a same-origin path (e.g. /covers/photo.jpg).",
      );
      return;
    }
    insertImageAtCursor(src, imageAlt.trim());
  }

  async function startImageUpload(file: File) {
    setImageError(null);
    setCanRetryImage(false);
    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
      setImageError("Use a JPG, PNG, WebP, or GIF image.");
      return;
    }
    if (file.size > MAX_COVER_IMAGE_BYTES) {
      setImageError("That image is larger than 5 MB.");
      return;
    }
    setUploadProgress(0);
    try {
      const url = await uploadInlineImage(file, setUploadProgress);
      failedImageFileRef.current = null;
      // Author-supplied alt text wins; filename-derived alt
      // ("IMG 2041") is screen-reader noise, so only use it as a
      // last-resort hint when the author left the field empty and the
      // filename actually describes something.
      const filenameAlt = file.name
        .replace(/\.[^.]+$/, "")
        .replace(/[-_]+/g, " ")
        .trim();
      insertImageAtCursor(url, imageAlt.trim() || filenameAlt);
    } catch (error) {
      // Keep the file so the writer can retry without re-picking it —
      // transient network failures are the common case (Phase 08F).
      failedImageFileRef.current = file;
      setCanRetryImage(true);
      setImageError(
        error instanceof Error ? error.message : "The image could not be uploaded.",
      );
    } finally {
      setUploadProgress(null);
    }
  }

  async function handleImageFileSelected(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    await startImageUpload(file);
  }

  function handleRetryImageUpload() {
    const file = failedImageFileRef.current;
    if (file) void startImageUpload(file);
  }

  return (
    <div className="min-w-0">
      <div className="overflow-hidden rounded-xl border border-line bg-surface">
        <div className="flex flex-nowrap items-center gap-0.5 overflow-x-auto border-b border-line px-2 py-1.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="toolbar" aria-label="Text formatting">
          {editor ? (
            <>
              <ToolbarButton
                label="Bold"
                hint={hint("bold")}
                active={editor.isActive("bold")}
                onClick={() => editor.chain().focus().toggleBold().run()}
              >
                <Bold className="size-3.5" />
              </ToolbarButton>
              <ToolbarButton
                label="Italic"
                hint={hint("italic")}
                active={editor.isActive("italic")}
                onClick={() => editor.chain().focus().toggleItalic().run()}
              >
                <Italic className="size-3.5" />
              </ToolbarButton>
              <ToolbarButton
                label="Underline"
                hint={hint("underline")}
                active={editor.isActive("underline")}
                onClick={() => editor.chain().focus().toggleUnderline().run()}
              >
                <Underline className="size-3.5" />
              </ToolbarButton>
              <ToolbarButton
                label="Strikethrough"
                hint={hint("strike")}
                active={editor.isActive("strike")}
                onClick={() => editor.chain().focus().toggleStrike().run()}
              >
                <Strikethrough className="size-3.5" />
              </ToolbarButton>
              <ToolbarButton
                label="Link"
                hint={hint("link")}
                active={editor.isActive("link")}
                onClick={handleLinkToggle}
              >
                <Link2 className="size-3.5" />
              </ToolbarButton>
              <ToolbarButton
                label="Insert image"
                active={imagePanelOpen}
                onClick={() => {
                  setImagePanelOpen((open) => !open);
                  setImageError(null);
                }}
              >
                <ImageIcon className="size-3.5" />
              </ToolbarButton>

              <span className="mx-1 h-5 w-px shrink-0 bg-line" />

              <ToolbarButton
                label="Heading 2"
                hint={hint("heading2")}
                active={editor.isActive("heading", { level: 2 })}
                onClick={() =>
                  editor.chain().focus().toggleHeading({ level: 2 }).run()
                }
              >
                <Heading2 className="size-4" />
              </ToolbarButton>
              <ToolbarButton
                label="Heading 3"
                hint={hint("heading3")}
                active={editor.isActive("heading", { level: 3 })}
                onClick={() =>
                  editor.chain().focus().toggleHeading({ level: 3 }).run()
                }
              >
                <Heading3 className="size-4" />
              </ToolbarButton>

              <ToolbarButton
                label="Paragraph"
                hint={hint("paragraph")}
                active={
                  editor.isActive("paragraph") ||
                  (!editor.isActive("heading") &&
                    !editor.isActive("bulletList") &&
                    !editor.isActive("orderedList") &&
                    !editor.isActive("blockquote") &&
                    !editor.isActive("codeBlock"))
                }
                onClick={() => editor.chain().focus().setParagraph().run()}
              >
                <Pilcrow className="size-4" />
              </ToolbarButton>

              <span className="mx-1 h-5 w-px shrink-0 bg-line" />

              <ToolbarButton
                label="Bullet list"
                active={editor.isActive("bulletList")}
                onClick={() =>
                  editor.chain().focus().toggleBulletList().run()
                }
              >
                <List className="size-4" />
              </ToolbarButton>
              <ToolbarButton
                label="Numbered list"
                active={editor.isActive("orderedList")}
                onClick={() =>
                  editor.chain().focus().toggleOrderedList().run()
                }
              >
                <ListOrdered className="size-4" />
              </ToolbarButton>
              <ToolbarButton
                label="Blockquote"
                active={editor.isActive("blockquote")}
                onClick={() =>
                  editor.chain().focus().toggleBlockquote().run()
                }
              >
                <Quote className="size-3.5" />
              </ToolbarButton>
              <ToolbarButton
                label="Code block"
                active={editor.isActive("codeBlock")}
                onClick={() =>
                  editor.chain().focus().toggleCodeBlock().run()
                }
              >
                <Code2 className="size-4" />
              </ToolbarButton>
              <ToolbarButton
                label="Divider"
                onClick={() =>
                  editor.chain().focus().setHorizontalRule().run()
                }
              >
                <Minus className="size-4" />
              </ToolbarButton>

              <span className="mx-1 h-5 w-px shrink-0 bg-line" />

              <ToolbarButton
                label="Undo"
                hint={hint("undo")}
                disabled={!editor.can().undo()}
                onClick={() => editor.chain().focus().undo().run()}
              >
                <Undo2 className="size-4" />
              </ToolbarButton>
              <ToolbarButton
                label="Redo"
                hint={hint("redo")}
                disabled={!editor.can().redo()}
                onClick={() => editor.chain().focus().redo().run()}
              >
                <Redo2 className="size-4" />
              </ToolbarButton>
            </>
          ) : (
            <div className="flex w-full items-center gap-2 py-1">
              <Skeleton className="size-7" />
              <Skeleton className="size-7" />
              <Skeleton className="size-7" />
              <Skeleton className="ml-2 h-7 w-20" />
            </div>
          )}
        </div>

        {selectedImageAlign && editor ? (
          <div
            className="flex flex-wrap items-center gap-2 border-b border-line bg-paper px-4 py-2 sm:px-7"
            role="group"
            aria-label="Selected image alignment"
          >
            <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted">
              Image alignment
            </span>
            <span className="inline-flex items-center gap-1">
              {ALIGN_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={selectedImageAlign === option.value}
                  onClick={() => {
                    editor
                      .chain()
                      .focus()
                      .updateAttributes("image", { align: option.value })
                      .run();
                    setSelectedImageAlign(option.value);
                  }}
                  className={cn(
                    "inline-flex h-7 items-center rounded-md px-2.5 text-[12px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
                    selectedImageAlign === option.value
                      ? "bg-ink text-paper"
                      : "text-muted hover:bg-secondary hover:text-ink",
                  )}
                >
                  {option.label}
                </button>
              ))}
            </span>
            <span className="text-[11px] text-muted">
              Drag the corners to resize.
            </span>
          </div>
        ) : null}

        {imagePanelOpen ? (
          <div className="border-b border-line bg-paper px-4 py-4 sm:px-7">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={imageFileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="sr-only"
                aria-label="Upload an image file"
                onChange={handleImageFileSelected}
              />
              <button
                type="button"
                onClick={() => imageFileInputRef.current?.click()}
                disabled={uploadProgress !== null}
                className="inline-flex h-9 items-center gap-2 rounded-md bg-ink px-3.5 text-[13px] font-medium text-paper transition-colors hover:bg-ink-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:opacity-50"
              >
                <ImageIcon className="size-4" aria-hidden="true" />
                {uploadProgress !== null
                  ? `Uploading… ${uploadProgress}%`
                  : "Upload image"}
              </button>
              <span className="text-[12px] text-muted">
                JPG, PNG, WebP, or GIF up to 5 MB — or paste a URL:
              </span>
            </div>

            {uploadProgress !== null ? (
              <div
                className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-secondary"
                role="progressbar"
                aria-valuenow={uploadProgress}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Image upload progress"
              >
                <div
                  className="h-full bg-accent transition-[width] duration-150"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            ) : null}

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <label htmlFor="editor-image-url" className="sr-only">
                Image URL
              </label>
              <input
                id="editor-image-url"
                type="url"
                value={imageUrl}
                onChange={(event) => setImageUrl(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    handleInsertImageFromUrl();
                  }
                }}
                placeholder="/covers/photo.jpg or Cloudinary URL"
                className="h-9 min-w-52 flex-1 rounded-md border border-line bg-surface px-3 text-[13px] text-ink outline-none placeholder:text-muted/70 focus:border-line-strong focus:ring-2 focus:ring-accent/20"
              />
              <fieldset className="inline-flex items-center gap-1" aria-label="Image alignment">
                {ALIGN_OPTIONS.map((option) => (
                  <label
                    key={option.value}
                    className={`inline-flex h-9 cursor-pointer items-center rounded-md px-2.5 text-[12px] font-medium transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent/50 ${
                      imageAlign === option.value
                        ? "bg-ink text-paper"
                        : "text-muted hover:bg-secondary hover:text-ink"
                    }`}
                  >
                    <input
                      type="radio"
                      name="editor-image-align"
                      value={option.value}
                      checked={imageAlign === option.value}
                      onChange={() => setImageAlign(option.value)}
                      className="sr-only"
                    />
                    {option.label}
                  </label>
                ))}
              </fieldset>
              <button
                type="button"
                onClick={handleInsertImageFromUrl}
                disabled={uploadProgress !== null}
                className="inline-flex h-9 items-center rounded-md border border-line bg-surface px-3.5 text-[13px] font-medium text-ink transition-colors hover:border-line-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:opacity-50"
              >
                Insert at cursor
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <label htmlFor="editor-image-alt" className="sr-only">
                Image description (alt text)
              </label>
              <input
                id="editor-image-alt"
                type="text"
                value={imageAlt}
                onChange={(event) => setImageAlt(event.target.value)}
                maxLength={200}
                placeholder="Describe the image for screen readers (alt text)"
                className="h-9 min-w-52 flex-1 rounded-md border border-line bg-surface px-3 text-[13px] text-ink outline-none placeholder:text-muted/70 focus:border-line-strong focus:ring-2 focus:ring-accent/20"
              />
            </div>

            {imageError ? (
              <p className="mt-2 flex flex-wrap items-center gap-2 text-[12px] leading-snug text-destructive" role="alert">
                <span>{imageError}</span>
                {canRetryImage && uploadProgress === null ? (
                  <button
                    type="button"
                    onClick={handleRetryImageUpload}
                    className="inline-flex h-7 items-center rounded-md border border-destructive/30 px-2.5 text-[12px] font-medium text-destructive transition-colors hover:bg-destructive/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                  >
                    Retry upload
                  </button>
                ) : null}
              </p>
            ) : null}
            <p className="mt-2 text-[12px] leading-snug text-muted">
              Drag the image corners to resize. Alignment applies when the
              image is inserted.
            </p>
          </div>
        ) : null}

        <div className="min-w-0 px-4 py-5 sm:px-7 sm:py-8">
          <EditorContent editor={editor} />
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-2.5 text-[10px] font-medium uppercase tracking-[0.13em] text-muted sm:px-7">
          <span>{wordCount} {wordCount === 1 ? "word" : "words"}</span>
          <span className="hidden sm:inline">
            {hint("bold")} bold · {hint("link")} link · {hint("saveDraft")} save draft
          </span>
        </div>
      </div>

      {/* imageError already renders inside the image panel — don't
          announce it twice. */}
      {error || linkError ? (
        <p className="mt-2 text-[12px] leading-snug text-destructive" role="alert">
          {error ?? linkError}
        </p>
      ) : null}
    </div>
  );
}
