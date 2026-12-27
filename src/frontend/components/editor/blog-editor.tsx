"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Globe2,
  Loader2,
  Lock,
  RefreshCw,
  Save,
  Send,
} from "lucide-react";
import { toast } from "sonner";
import { createBlogAction, updateBlogAction } from "@/backend/actions/blog";
import { Logo } from "@/frontend/components/logo";
import { CoverUploader } from "@/frontend/components/editor/cover-uploader";
import { TagInput } from "@/frontend/components/editor/tag-input";
import { RichTextEditor } from "@/frontend/components/editor/rich-text-editor";
import { Button } from "@/frontend/components/ui/button";
import { Label } from "@/frontend/components/ui/label";
import {
  BLOG_CATEGORIES,
  MAX_SLUG_LENGTH,
  MIN_PUBLISHED_CONTENT_LENGTH,
  isBlogCategory,
  type BlogCategory,
} from "@/backend/lib/constants";
import { generateSlug, isValidSlug } from "@/backend/lib/slug";
import { cn } from "@/backend/lib/utils";

type EditorStatus = "DRAFT" | "PUBLISHED";

export type BlogEditorInitialData = {
  id: string;
  title: string;
  slug: string;
  content: string;
  coverImage: string | null;
  category: string;
  status: EditorStatus;
  tags?: string[];
  /** Last-saved timestamp, used as the optimistic-concurrency token. */
  updatedAt?: string | Date;
};

type BlogEditorProps = {
  initialBlog?: BlogEditorInitialData;
  cloudinaryConfigured: boolean;
};

type EditorField =
  | "title"
  | "slug"
  | "content"
  | "coverImage"
  | "category"
  | "tags";

type EditorFieldErrors = Partial<Record<EditorField, string[]>>;

function statusLabel(status: EditorStatus) {
  return status === "PUBLISHED" ? "Published" : "Draft";
}

function toIsoDateString(
  value: string | Date | undefined,
): string | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

export function BlogEditor({
  initialBlog,
  cloudinaryConfigured,
}: BlogEditorProps) {
  const router = useRouter();
  const titleRef = useRef<HTMLTextAreaElement>(null);

  const [title, setTitle] = useState(initialBlog?.title ?? "");
  const [slug, setSlug] = useState(initialBlog?.slug ?? "");
  const [content, setContent] = useState(initialBlog?.content ?? "");
  const [coverImage, setCoverImage] = useState<string | null>(
    initialBlog?.coverImage ?? null,
  );
  const [tags, setTags] = useState<string[]>(initialBlog?.tags ?? []);
  const [category, setCategory] = useState<BlogCategory>(
    initialBlog && isBlogCategory(initialBlog.category)
      ? initialBlog.category
      : "Writing",
  );
  const [status, setStatus] = useState<EditorStatus>(
    initialBlog?.status ?? "DRAFT",
  );
  const [slugTouched, setSlugTouched] = useState(Boolean(initialBlog));
  const [saving, setSaving] = useState<EditorStatus | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<EditorFieldErrors>({});
  const [isDirty, setIsDirty] = useState(false);
  const [savedUpdatedAt, setSavedUpdatedAt] = useState<string | undefined>(
    () => toIsoDateString(initialBlog?.updatedAt),
  );

  useEffect(() => {
    const element = titleRef.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${element.scrollHeight}px`;
  }, [title]);

  /* Warn before closing/refreshing with unsaved changes. (Client-side
     <Link> navigation is handled separately in handleBackClick.) */
  useEffect(() => {
    if (!isDirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isDirty]);

  function handleBackClick(event: MouseEvent) {
    if (
      isDirty &&
      !window.confirm(
        "You have unsaved changes. Leave without saving?",
      )
    ) {
      event.preventDefault();
    }
  }

  function clearField(field: EditorField) {
    if (fieldErrors[field]) {
      setFieldErrors((current) => ({ ...current, [field]: undefined }));
    }
  }

  function handleTitleChange(nextTitle: string) {
    setTitle(nextTitle);
    setIsDirty(true);
    clearField("title");
    if (!slugTouched) {
      setSlug(generateSlug(nextTitle, MAX_SLUG_LENGTH));
    }
  }

  function handleRegenerateSlug() {
    setSlug(generateSlug(title, MAX_SLUG_LENGTH));
    setSlugTouched(true);
    setIsDirty(true);
    clearField("slug");
  }

  async function handleSave(nextStatus: EditorStatus) {
    if (saving) return;

    setFormError(null);
    setFieldErrors({});

    if (title.trim().length < 3) {
      setFieldErrors({ title: ["Title must be at least 3 characters."] });
      setFormError("Please check the highlighted fields.");
      titleRef.current?.focus();
      return;
    }

    if (slug && !isValidSlug(slug)) {
      setFieldErrors({
        slug: ["Use lowercase letters, numbers, and single hyphens."],
      });
      setFormError("Please check the highlighted fields.");
      return;
    }

    if (nextStatus === "PUBLISHED") {
      const plainText = content
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/gi, " ")
        .replace(/\s+/g, " ")
        .trim();

      if (plainText.length < MIN_PUBLISHED_CONTENT_LENGTH) {
        setFieldErrors({
          content: [
            `Published articles need at least ${MIN_PUBLISHED_CONTENT_LENGTH} characters of content.`,
          ],
        });
        setFormError("Add a little more to the story before publishing.");
        return;
      }
    }

    setSaving(nextStatus);

    const payload = {
      title,
      slug,
      content,
      coverImage: coverImage ?? "",
      category,
      tags,
      status: nextStatus,
      // Optimistic-concurrency token: the server rejects the save if the
      // article was modified elsewhere since it was loaded/last saved.
      expectedUpdatedAt: savedUpdatedAt,
    };

    try {
      const result = initialBlog
        ? await updateBlogAction(initialBlog.id, payload)
        : await createBlogAction(payload);

      if (!result.success) {
        // Partial save (article written, tag sync failed): adopt the
        // fresh concurrency token so "save again" isn't rejected as a
        // stale-editor conflict.
        if (result.updatedAt) {
          setSavedUpdatedAt(result.updatedAt);
        }
        setFormError(result.message);
        setFieldErrors(result.fieldErrors ?? {});
        toast.error(result.message);
        setSaving(null);
        return;
      }

      setStatus(result.status);
      setIsDirty(false);
      if (result.updatedAt) {
        setSavedUpdatedAt(result.updatedAt);
      }

      if (result.status === "PUBLISHED") {
        toast.success(
          initialBlog ? "Article updated and published." : "Your story is live.",
        );
        router.push(`/blog/${result.slug}`);
        router.refresh();
        return;
      }

      if (!initialBlog) {
        toast.success("Draft saved.");
        router.push(`/dashboard/edit/${result.id}`);
        router.refresh();
        return;
      }

      if (initialBlog.status === "PUBLISHED") {
        toast.success("Article moved to drafts.");
        router.push("/dashboard?tab=drafts");
        router.refresh();
        return;
      }

      toast.success("Draft saved.");
      setSaving(null);
    } catch {
      const message = "We could not save this article. Please try again.";
      setFormError(message);
      toast.error(message);
      setSaving(null);
    }
  }

  const isPublished = status === "PUBLISHED";
  const secondaryLabel = isPublished ? "Move to drafts" : "Save draft";
  const primaryLabel = isPublished ? "Update article" : "Publish article";

  return (
    <div className="min-h-screen bg-paper pb-24 md:pb-0">
      <header className="sticky top-0 z-40 border-b border-line bg-paper/95 backdrop-blur-md">
        <div className="mx-auto flex h-[66px] max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3.5">
            <Button asChild variant="ghost" size="icon-sm" aria-label="Back to dashboard">
              <Link href="/dashboard" onClick={handleBackClick}>
                <ArrowLeft className="size-4" />
              </Link>
            </Button>
            <Link
              href="/"
              aria-label="InkSpace home"
              className="hidden rounded-sm sm:block"
            >
              <Logo />
            </Link>
            <span className="hidden h-4 w-px bg-line sm:block" />
            <p className="truncate text-[10px] font-semibold uppercase tracking-[0.15em] text-muted">
              {initialBlog ? "Edit article" : "New article"}
            </p>
          </div>

          <div className="hidden items-center gap-2 md:flex">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.13em]",
                isPublished
                  ? "bg-accent-soft text-accent"
                  : "border border-line bg-surface text-muted",
              )}
            >
              <span
                className={cn(
                  "size-1.5 rounded-full",
                  isPublished ? "bg-accent" : "bg-muted/60",
                )}
              />
              {statusLabel(status)}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleSave("DRAFT")}
              disabled={saving !== null}
            >
              {saving === "DRAFT" ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Save className="size-3.5" />
              )}
              {secondaryLabel}
            </Button>
            <Button
              type="button"
              variant="accent"
              size="sm"
              onClick={() => handleSave("PUBLISHED")}
              disabled={saving !== null}
            >
              {saving === "PUBLISHED" ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Send className="size-3.5" />
              )}
              {primaryLabel}
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
        {formError ? (
          <div
            role="alert"
            className="mx-auto mb-7 max-w-[760px] rounded-lg border border-destructive/20 bg-destructive/[0.045] px-4 py-3 text-[13px] leading-snug text-destructive"
          >
            {formError}
          </div>
        ) : null}

        <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_320px] xl:gap-14">
          <div className="mx-auto w-full max-w-[760px]">
            <label htmlFor="article-title" className="sr-only">
              Article title
            </label>
            <textarea
              id="article-title"
              ref={titleRef}
              rows={1}
              value={title}
              onChange={(event) => handleTitleChange(event.target.value)}
              placeholder="Give your story a title"
              maxLength={120}
              disabled={saving !== null}
              aria-invalid={Boolean(fieldErrors.title)}
              aria-describedby={fieldErrors.title ? "title-error" : undefined}
              className="block w-full max-w-full resize-none overflow-hidden border-0 bg-transparent p-0 font-serif text-[clamp(1.7rem,6vw,3.15rem)] font-semibold leading-[1.08] tracking-[-0.045em] text-ink outline-none placeholder:text-muted/35 focus:outline-none focus-visible:outline-none"
            />
            {fieldErrors.title ? (
              <p id="title-error" className="field-error">
                {fieldErrors.title[0]}
              </p>
            ) : null}

            <div className="mt-5 min-w-0">
              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-mono text-[11px] text-muted">/blog/</span>
                <input
                  aria-label="Article URL slug"
                  value={slug}
                  onChange={(event) => {
                    setSlug(event.target.value);
                    setSlugTouched(true);
                    setIsDirty(true);
                    clearField("slug");
                  }}
                  placeholder="auto-generated-from-title"
                  maxLength={MAX_SLUG_LENGTH}
                  disabled={saving !== null}
                  aria-invalid={Boolean(fieldErrors.slug)}
                  className="min-w-0 flex-1 border-b border-transparent bg-transparent py-1 font-mono text-[11px] text-ink-soft outline-none transition-colors placeholder:text-muted/60 focus:border-line-strong"
                />
                <button
                  type="button"
                  onClick={handleRegenerateSlug}
                  disabled={!title || saving !== null}
                  className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[10px] font-medium text-muted transition-colors hover:bg-secondary hover:text-ink disabled:pointer-events-none disabled:opacity-40"
                >
                  <RefreshCw className="size-3" />
                  From title
                </button>
              </div>
              {fieldErrors.slug ? (
                <p className="field-error">{fieldErrors.slug[0]}</p>
              ) : (
                <p className="mt-1.5 text-[10px] text-muted/80">
                  Lowercase letters, numbers, and hyphens. Leave blank and we
                  will generate one.
                </p>
              )}
            </div>

            <div className="my-8 h-px bg-line" />

            <RichTextEditor
              value={content}
              onChange={(html) => {
                setContent(html);
                setIsDirty(true);
                clearField("content");
              }}
              error={fieldErrors.content?.[0]}
            />
          </div>

          <aside className="space-y-4 lg:sticky lg:top-[86px]">
            <section className="surface-card p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-[10px] font-semibold uppercase tracking-[0.15em] text-muted">
                  Cover image
                </h2>
                <Globe2 className="size-3.5 text-muted/60" />
              </div>
              <div className="mt-4">
                <CoverUploader
                  value={coverImage}
                  onChange={(next) => {
                    setCoverImage(next);
                    setIsDirty(true);
                    clearField("coverImage");
                  }}
                  cloudinaryEnabled={cloudinaryConfigured}
                  error={fieldErrors.coverImage?.[0]}
                />
              </div>
            </section>

            <section className="surface-card p-5">
              <h2 className="text-[10px] font-semibold uppercase tracking-[0.15em] text-muted">
                Article details
              </h2>

              <div className="mt-4">
                <Label htmlFor="article-category">Category</Label>
                <select
                  id="article-category"
                  value={category}
                  onChange={(event) => {
                    const next = event.target.value;
                    if (isBlogCategory(next)) {
                      setCategory(next);
                      setIsDirty(true);
                    }
                    clearField("category");
                  }}
                  disabled={saving !== null}
                  className="mt-1.5 h-10 w-full rounded-lg border border-line bg-surface px-3 text-[13px] text-ink outline-none transition-colors focus:border-line-strong focus:ring-2 focus:ring-accent/20"
                >
                  {BLOG_CATEGORIES.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
                {fieldErrors.category ? (
                  <p className="field-error">{fieldErrors.category[0]}</p>
                ) : null}
              </div>

              <div className="mt-4">
                <Label htmlFor="article-tags">Tags</Label>
                <div className="mt-1.5">
                  <TagInput
                    id="article-tags"
                    value={tags}
                    disabled={saving !== null}
                    error={fieldErrors.tags?.[0]}
                    onChange={(next) => {
                      setTags(next);
                      setIsDirty(true);
                      clearField("tags");
                    }}
                  />
                </div>
              </div>

              <div className="mt-4 border-t border-line pt-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                  Current status
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.12em]",
                      isPublished
                        ? "bg-accent-soft text-accent"
                        : "border border-line bg-paper text-muted",
                    )}
                  >
                    <span
                      className={cn(
                        "size-1.5 rounded-full",
                        isPublished ? "bg-accent" : "bg-muted/60",
                      )}
                    />
                    {statusLabel(status)}
                  </span>
                </div>
                <p className="mt-2.5 text-[11px] leading-relaxed text-muted">
                  {isPublished
                    ? "This article is visible to everyone on the public site."
                    : "Only you can see this article until it is published."}
                </p>
              </div>
            </section>

            <div className="rounded-xl border border-dashed border-line-strong bg-surface/50 p-4">
              <div className="flex items-center gap-2 text-ink">
                <Lock className="size-3.5" />
                <p className="text-[11px] font-medium">Drafts stay private.</p>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
                Take your time. You can save as often as you like and publish
                only when the piece feels ready.
              </p>
            </div>
          </aside>
        </div>
      </main>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper/95 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur-md md:hidden">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            onClick={() => handleSave("DRAFT")}
            disabled={saving !== null}
          >
            {saving === "DRAFT" ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            {secondaryLabel}
          </Button>
          <Button
            type="button"
            variant="accent"
            className="flex-1"
            onClick={() => handleSave("PUBLISHED")}
            disabled={saving !== null}
          >
            {saving === "PUBLISHED" ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Send className="size-4" />
            )}
            {isPublished ? "Update" : "Publish"}
          </Button>
        </div>
      </div>
    </div>
  );
}
