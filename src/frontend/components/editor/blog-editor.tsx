"use client";

import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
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
import { SaveStatusIndicator } from "@/frontend/components/editor/save-status-indicator";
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
import {
  AUTOSAVE_DEBOUNCE_MS,
  RECOVERY_WRITE_DEBOUNCE_MS,
  nextRetryDelayMs,
  parseRecoveryRecord,
  recoveryStorageKey,
  resolveSaveStatus,
  shouldOfferRecovery,
  snapshotKey,
  type EditorDraftSnapshot,
  type RecoveryRecord,
  type SaveStatus,
} from "@/backend/lib/editor-draft";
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
  /** Scopes browser recovery records to this user (Phase 08C). */
  userId: string;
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
  userId,
}: BlogEditorProps) {
  const router = useRouter();
  const titleRef = useRef<HTMLTextAreaElement>(null);

  // Computed every render but only consumed by first-render initializers
  // (useState/useRef/effects with [] deps) — semantically a mount constant.
  const initialSnapshot: EditorDraftSnapshot = {
    title: initialBlog?.title ?? "",
    slug: initialBlog?.slug ?? "",
    content: initialBlog?.content ?? "",
    coverImage: initialBlog?.coverImage ?? null,
    category:
      initialBlog && isBlogCategory(initialBlog.category)
        ? initialBlog.category
        : "Writing",
    tags: initialBlog?.tags ?? [],
  };

  const [title, setTitle] = useState(initialSnapshot.title);
  const [slug, setSlug] = useState(initialSnapshot.slug);
  const [content, setContent] = useState(initialSnapshot.content);
  const [coverImage, setCoverImage] = useState<string | null>(
    initialSnapshot.coverImage,
  );
  const [tags, setTags] = useState<string[]>(initialSnapshot.tags);
  const [category, setCategory] = useState<BlogCategory>(
    initialSnapshot.category as BlogCategory,
  );
  const [status, setStatus] = useState<EditorStatus>(
    initialBlog?.status ?? "DRAFT",
  );
  const [slugTouched, setSlugTouched] = useState(Boolean(initialBlog));
  const [saving, setSaving] = useState<EditorStatus | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<EditorFieldErrors>({});
  const [createdId, setCreatedId] = useState<string | null>(
    initialBlog?.id ?? null,
  );
  const [autosaveInFlight, setAutosaveInFlight] = useState(false);
  const [lastSaveFailed, setLastSaveFailed] = useState(false);
  const [everSaved, setEverSaved] = useState(Boolean(initialBlog));
  const [savedAtLabel, setSavedAtLabel] = useState<string | null>(null);
  const [online, setOnline] = useState(true);
  const [recoveryOffer, setRecoveryOffer] = useState<RecoveryRecord | null>(
    null,
  );
  const [publishArmed, setPublishArmed] = useState(false);

  // Server-acknowledged snapshot key. Dirty is DERIVED by comparing the
  // live snapshot value — reverting an edit makes the form clean again,
  // and edits made during a save stay dirty for the next attempt.
  const [savedSnapshotKey, setSavedSnapshotKey] = useState(() =>
    snapshotKey(initialSnapshot),
  );
  const savedKeyRef = useRef(savedSnapshotKey);
  // Optimistic-concurrency token (ref so async save loops never read stale).
  const tokenRef = useRef<string | undefined>(
    toIsoDateString(initialBlog?.updatedAt),
  );
  const inFlightRef = useRef<Promise<boolean> | null>(null);
  const savingRef = useRef(false);
  const seqRef = useRef(0);
  const statusRef = useRef<EditorStatus>(status);
  const liveRef = useRef<EditorDraftSnapshot>(initialSnapshot);
  const lastOutcomeRef = useRef<SaveOutcome | null>(null);

  const currentSnapshot: EditorDraftSnapshot = useMemo(
    () => ({ title, slug, content, coverImage, category, tags }),
    [title, slug, content, coverImage, category, tags],
  );
  const currentKey = snapshotKey(currentSnapshot);
  const isDirty = currentKey !== savedSnapshotKey;

  useEffect(() => {
    liveRef.current = currentSnapshot;
    statusRef.current = status;
  }, [currentSnapshot, status]);

  const saveStatus: SaveStatus = resolveSaveStatus({
    dirty: isDirty,
    saving: saving !== null || autosaveInFlight,
    lastSaveFailed,
    online,
    everSaved,
  });

  useEffect(() => {
    const element = titleRef.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${element.scrollHeight}px`;
  }, [title]);

  /* Online/offline tracking for the save-status indicator (Phase 08B). */
  useEffect(() => {
    setOnline(navigator.onLine);
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  /* Warn before closing/refreshing with unsaved changes, and persist the
     recovery record synchronously so a refresh keeps the latest edits.
     (Client-side <Link> navigation is handled in handleBackClick.) */
  useEffect(() => {
    if (!isDirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      writeRecoveryRecord();
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDirty, createdId, savedSnapshotKey]);

  /* Offer recovery of a previous session's unsaved snapshot (Phase 08C).
     Runs once on mount; stale or identical records are cleaned up. */
  useEffect(() => {
    const key = recoveryStorageKey(userId, initialBlog?.id ?? null);
    let raw: string | null = null;
    try {
      raw = window.localStorage.getItem(key);
    } catch {
      return;
    }
    if (!raw) return;
    const record = parseRecoveryRecord(raw);
    if (
      record &&
      shouldOfferRecovery({
        record,
        userId,
        serverSnapshot: initialSnapshot,
        serverUpdatedAt: toIsoDateString(initialBlog?.updatedAt),
      })
    ) {
      setRecoveryOffer(record);
    } else {
      try {
        window.localStorage.removeItem(key);
      } catch {
        /* storage unavailable — nothing to clean */
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Persist the recovery record (debounced) while dirty; clear it once
     the server holds exactly what the browser has. While a recovery
     offer is pending the stored record must stay untouched — clearing
     or overwriting it would make the banner's Restore a dead end if
     the tab closes before the writer decides. */
  useEffect(() => {
    if (recoveryOffer) return;
    if (!isDirty) {
      clearRecoveryRecords();
      return;
    }
    const timer = window.setTimeout(() => {
      writeRecoveryRecord();
    }, RECOVERY_WRITE_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentKey, isDirty, createdId, recoveryOffer]);

  /* Disarm the two-step publish confirmation after a few seconds. */
  useEffect(() => {
    if (!publishArmed) return;
    const timer = window.setTimeout(() => setPublishArmed(false), 4000);
    return () => window.clearTimeout(timer);
  }, [publishArmed]);

  /* Autosave (Phase 08A): drafts only — never publishes, never touches a
     published article's live revision. Debounced, single-flight via
     persist(), skipped while offline or locally invalid. */
  useEffect(() => {
    if (!isDirty || status !== "DRAFT" || saving || !online) return;
    if (!canAutosave()) return;
    const timer = window.setTimeout(() => {
      void persist("DRAFT", "autosave");
    }, AUTOSAVE_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentKey, savedSnapshotKey, status, online, saving, autosaveInFlight]);

  /* Ctrl/Cmd+S outside the rich-text surface (the editor registers its
     own handler for keystrokes inside `.tiptap`). Saves in the current
     mode — a published article is updated, never unpublished. */
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) return;
      if (event.key.toLowerCase() !== "s") return;
      const target = event.target as HTMLElement | null;
      if (target?.closest?.(".tiptap")) return;
      event.preventDefault();
      void handleSave(
        statusRef.current === "PUBLISHED" ? "PUBLISHED" : "DRAFT",
      );
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function recoveryKeyFor(blogId: string | null): string {
    return recoveryStorageKey(userId, blogId);
  }

  function writeRecoveryRecord() {
    try {
      window.localStorage.setItem(
        recoveryKeyFor(createdId),
        JSON.stringify({
          version: 1,
          userId,
          blogId: createdId,
          savedAtMs: Date.now(),
          baseUpdatedAt: tokenRef.current ?? null,
          snapshot: liveRef.current,
        }),
      );
    } catch {
      /* quota/private mode — recovery is best-effort, saving still works */
    }
  }

  function clearRecoveryRecords() {
    try {
      window.localStorage.removeItem(recoveryKeyFor(createdId));
      if (createdId) {
        window.localStorage.removeItem(recoveryKeyFor(null));
      }
    } catch {
      /* ignore */
    }
  }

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
    clearField("title");
    if (!slugTouched) {
      setSlug(generateSlug(nextTitle, MAX_SLUG_LENGTH));
    }
  }

  function handleRegenerateSlug() {
    setSlug(generateSlug(title, MAX_SLUG_LENGTH));
    setSlugTouched(true);
    clearField("slug");
  }

  function restoreRecovery() {
    if (!recoveryOffer) return;
    const snap = recoveryOffer.snapshot;
    setTitle(snap.title);
    setSlug(snap.slug);
    if (snap.slug) setSlugTouched(true);
    setContent(snap.content);
    setCoverImage(snap.coverImage);
    if (isBlogCategory(snap.category)) setCategory(snap.category);
    setTags(snap.tags);
    setRecoveryOffer(null);
    toast.success("Recovered version restored. It will autosave shortly.");
  }

  function discardRecovery() {
    clearRecoveryRecords();
    setRecoveryOffer(null);
  }

  /** Silent local validity gate for autosave (no error UI churn). */
  function canAutosave(): boolean {
    const snap = liveRef.current;
    if (snap.title.trim().length < 3) return false;
    if (snap.slug && !isValidSlug(snap.slug)) return false;
    return true;
  }

  type SaveOutcome =
    | { ok: true; id: string; slug: string; status: EditorStatus; isNew: boolean }
    | { ok: false };

  /**
   * Single-flight persistence core. Overlapping calls join the in-flight
   * attempt instead of racing it; callers re-invoke while still dirty so
   * the newest snapshot always lands eventually, and sequence guards
   * keep stale responses from overwriting newer state. Autosave retries
   * transient failures with backoff; validation/concurrency failures
   * surface immediately and are never retried blindly.
   */
  function persist(
    nextStatus: EditorStatus,
    source: "manual" | "autosave",
  ): Promise<boolean> {
    if (inFlightRef.current) return inFlightRef.current;

    const sentSnapshot = liveRef.current;
    const sentKey = snapshotKey(sentSnapshot);
    const targetId = createdId;
    const seq = ++seqRef.current;
    const isAutosave = source === "autosave";

    if (isAutosave) setAutosaveInFlight(true);
    else {
      setSaving(nextStatus);
      savingRef.current = true;
    }

    const run = async (): Promise<boolean> => {
      let attempt = 0;
      for (;;) {
        try {
          const payload = {
            title: sentSnapshot.title,
            slug: sentSnapshot.slug,
            content: sentSnapshot.content,
            coverImage: sentSnapshot.coverImage ?? "",
            category: sentSnapshot.category as BlogCategory,
            tags: sentSnapshot.tags,
            status: nextStatus,
            expectedUpdatedAt: tokenRef.current,
          };
          const result = targetId
            ? await updateBlogAction(targetId, payload)
            : await createBlogAction(payload);

          if (seq !== seqRef.current) return false; // superseded

          if (!result.success) {
            // Partial save (article written, tag sync failed — PR #10):
            // adopt the fresh concurrency token so the next save isn't
            // rejected as a stale-editor conflict. The snapshot is NOT
            // marked saved; the form stays dirty and re-saving retries
            // the full payload.
            if (result.updatedAt) {
              tokenRef.current = result.updatedAt;
            }
            const isConcurrency =
              /changed since/i.test(result.message) ||
              /modified elsewhere|newer version/i.test(result.message);
            if (isAutosave) {
              if (isConcurrency) {
                setFormError(result.message);
                toast.error(result.message);
              }
              setLastSaveFailed(true);
            } else {
              setFormError(result.message);
              setFieldErrors(result.fieldErrors ?? {});
              toast.error(result.message);
            }
            return false;
          }

          // Server acknowledged exactly `sentSnapshot`.
          savedKeyRef.current = sentKey;
          setSavedSnapshotKey(sentKey);
          if (result.updatedAt) tokenRef.current = result.updatedAt;
          setStatus(result.status);
          setLastSaveFailed(false);
          setEverSaved(true);
          setSavedAtLabel(
            new Date().toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            }),
          );
          if (!targetId) {
            setCreatedId(result.id);
            try {
              window.localStorage.removeItem(recoveryKeyFor(null));
            } catch {
              /* ignore */
            }
          }
          lastOutcomeRef.current = {
            ok: true,
            id: result.id,
            slug: result.slug,
            status: result.status,
            isNew: !targetId,
          };
          return true;
        } catch {
          if (seq !== seqRef.current) return false;
          if (isAutosave) {
            const delay = nextRetryDelayMs(attempt);
            attempt += 1;
            if (delay !== null) {
              await new Promise((resolve) =>
                window.setTimeout(resolve, delay),
              );
              if (seq !== seqRef.current) return false;
              continue;
            }
          }
          if (!isAutosave) {
            const message =
              "We could not save this article. Please try again.";
            setFormError(message);
            toast.error(message);
          }
          setLastSaveFailed(true);
          return false;
        }
      }
    };

    const promise = run().finally(() => {
      inFlightRef.current = null;
      if (isAutosave) setAutosaveInFlight(false);
      else {
        setSaving(null);
        savingRef.current = false;
      }
    });
    inFlightRef.current = promise;
    return promise;
  }

  /** Persist the current draft (if valid + dirty) without navigating. */
  async function flushDraftToServer(): Promise<boolean> {
    for (let i = 0; i < 3; i += 1) {
      const dirtyNow = snapshotKey(liveRef.current) !== savedKeyRef.current;
      if (!dirtyNow) return true;
      if (statusRef.current !== "DRAFT") return true;
      if (!canAutosave()) return false;
      const ok = await persist("DRAFT", "autosave");
      if (!ok) return false;
    }
    return snapshotKey(liveRef.current) === savedKeyRef.current;
  }

  async function handleSave(nextStatus: EditorStatus) {
    if (savingRef.current) return;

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

    const ok = await persist(nextStatus, "manual");
    const outcome = lastOutcomeRef.current;
    // persist() joins an in-flight autosave when one is running; if that
    // attempt saved a different status, let the next click finish the job.
    if (!ok || !outcome?.ok || outcome.status !== nextStatus) return;

    if (outcome.status === "PUBLISHED") {
      toast.success(
        initialBlog ? "Article updated and published." : "Your story is live.",
      );
      router.push(`/blog/${outcome.slug}`);
      router.refresh();
      return;
    }

    if (outcome.isNew) {
      toast.success("Draft saved.");
      router.push(`/dashboard/edit/${outcome.id}`);
      router.refresh();
      return;
    }

    if (initialBlog?.status === "PUBLISHED") {
      toast.success("Article moved to drafts.");
      router.push("/dashboard?tab=drafts");
      router.refresh();
      return;
    }

    toast.success("Draft saved.");
  }

  /**
   * Publishing workflow (Phase 08G): two-step confirmation for drafts,
   * and a save-before-publish flush so the published revision is never
   * behind what the writer sees (stale-content publishing prevented).
   */
  async function handlePublishClick() {
    if (statusRef.current === "PUBLISHED") {
      void handleSave("PUBLISHED");
      return;
    }
    if (!publishArmed) {
      setPublishArmed(true);
      return;
    }
    setPublishArmed(false);
    if (savingRef.current) return;

    const flushed = await flushDraftToServer();
    if (!flushed) {
      toast.error("Could not save the latest draft. Fix the highlighted fields, then publish.");
      return;
    }
    await handleSave("PUBLISHED");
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
              onClick={handleBackClick}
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
            <SaveStatusIndicator
              status={saveStatus}
              savedLabel={savedAtLabel}
              className="mr-1"
              onRetry={() => void handleSave(statusRef.current)}
            />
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
              onClick={() => void handlePublishClick()}
              disabled={saving !== null}
              aria-describedby={publishArmed && !isPublished ? "publish-confirm-hint" : undefined}
            >
              {saving === "PUBLISHED" ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Send className="size-3.5" />
              )}
              {publishArmed && !isPublished ? "Confirm publish" : primaryLabel}
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
        {recoveryOffer ? (
          <div
            role="alert"
            className="mx-auto mb-7 flex max-w-[760px] flex-wrap items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-[13px] leading-snug text-amber-900"
          >
            <p className="min-w-0 flex-1">
              <strong className="font-semibold">Unsaved version found.</strong>{" "}
              From {new Date(recoveryOffer.savedAtMs).toLocaleString()} —
              restore it, or discard and keep the last saved version.
            </p>
            <span className="flex items-center gap-2">
              <button
                type="button"
                onClick={restoreRecovery}
                className="inline-flex h-8 items-center rounded-md bg-ink px-3 text-[12px] font-medium text-paper transition-colors hover:bg-ink-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                Restore
              </button>
              <button
                type="button"
                onClick={discardRecovery}
                className="inline-flex h-8 items-center rounded-md border border-amber-400/60 px-3 text-[12px] font-medium text-amber-900 transition-colors hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                Discard
              </button>
            </span>
          </div>
        ) : null}

        {formError ? (
          <div
            role="alert"
            className="mx-auto mb-7 max-w-[760px] rounded-lg border border-destructive/20 bg-destructive/[0.045] px-4 py-3 text-[13px] leading-snug text-destructive"
          >
            {formError}
          </div>
        ) : null}

        {publishArmed && !isPublished ? (
          <p id="publish-confirm-hint" className="sr-only">
            Publishing makes this article visible to everyone. Click publish again to confirm.
          </p>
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
                clearField("content");
              }}
              error={fieldErrors.content?.[0]}
              onSaveShortcut={() =>
                void handleSave(
                  statusRef.current === "PUBLISHED" ? "PUBLISHED" : "DRAFT",
                )
              }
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
        <SaveStatusIndicator
          status={saveStatus}
          savedLabel={savedAtLabel}
          className="mb-2 flex"
          onRetry={() => void handleSave(statusRef.current)}
        />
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
            onClick={() => void handlePublishClick()}
            disabled={saving !== null}
          >
            {saving === "PUBLISHED" ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Send className="size-4" />
            )}
            {publishArmed && !isPublished ? "Confirm publish" : isPublished ? "Update" : "Publish"}
          </Button>
        </div>
      </div>
    </div>
  );
}
