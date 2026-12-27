"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/frontend/components/ui/button";
import { updateProfileAction } from "@/backend/actions/profile";
import { MAX_BIO_LENGTH } from "@/backend/lib/constants";
import { cn } from "@/backend/lib/utils";

type ProfileFormProps = {
  initial: { username: string; bio: string; image: string };
};

const fieldClass =
  "h-10 w-full rounded-md border border-line bg-paper px-3 text-sm text-ink placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:opacity-60";

export function ProfileSettingsForm({ initial }: ProfileFormProps) {
  const router = useRouter();
  const [username, setUsername] = useState(initial.username);
  const [bio, setBio] = useState(initial.bio);
  const [image, setImage] = useState(initial.image);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<"username" | "bio" | "image", string>>
  >({});

  const publicPath =
    username.trim() && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(username.trim().toLowerCase())
      ? `/author/${username.trim().toLowerCase()}`
      : null;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFieldErrors({});
    try {
      const result = await updateProfileAction({ username, bio, image });
      if (result.success) {
        toast.success("Profile saved.");
        router.refresh();
      } else {
        toast.error(result.message);
        if (result.fieldErrors) setFieldErrors(result.fieldErrors);
      }
    } catch {
      toast.error("We could not save your profile. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="surface-card mt-8 p-5 md:p-6" noValidate>
      <div>
        <label htmlFor="profile-username" className="text-sm font-medium text-ink">
          Username
        </label>
        <div className="relative mt-1.5">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted"
          >
            @
          </span>
          <input
            id="profile-username"
            name="username"
            type="text"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder="your-handle"
            autoComplete="off"
            spellCheck={false}
            className={cn(fieldClass, "pl-7")}
            aria-invalid={fieldErrors.username ? true : undefined}
            aria-describedby={
              fieldErrors.username ? "profile-username-error" : "profile-username-hint"
            }
          />
        </div>
        {fieldErrors.username ? (
          <p id="profile-username-error" className="mt-1.5 text-[13px] text-destructive" role="alert">
            {fieldErrors.username}
          </p>
        ) : (
          <p id="profile-username-hint" className="mt-1.5 text-[13px] text-muted">
            3–30 lowercase letters, numbers, and single hyphens.
            {publicPath ? (
              <>
                {" "}
                Your public profile is{" "}
                <a className="font-medium text-accent underline-offset-4 hover:underline" href={publicPath}>
                  {publicPath}
                </a>
                .
              </>
            ) : null}
          </p>
        )}
      </div>

      <div className="mt-6">
        <label htmlFor="profile-bio" className="text-sm font-medium text-ink">
          Bio
        </label>
        <textarea
          id="profile-bio"
          name="bio"
          value={bio}
          onChange={(event) => setBio(event.target.value)}
          rows={4}
          maxLength={MAX_BIO_LENGTH}
          placeholder="A line or two about what you write and why."
          className={cn(
            fieldClass,
            "h-auto resize-y py-2.5 leading-relaxed",
          )}
          aria-invalid={fieldErrors.bio ? true : undefined}
          aria-describedby={fieldErrors.bio ? "profile-bio-error" : undefined}
        />
        <div className="mt-1.5 flex items-center justify-between gap-3">
          {fieldErrors.bio ? (
            <p id="profile-bio-error" className="text-[13px] text-destructive" role="alert">
              {fieldErrors.bio}
            </p>
          ) : (
            <span />
          )}
          <p className="text-[12px] tabular-nums text-muted" aria-live="polite">
            {bio.length}/{MAX_BIO_LENGTH}
          </p>
        </div>
      </div>

      <div className="mt-6">
        <label htmlFor="profile-image" className="text-sm font-medium text-ink">
          Profile image URL
        </label>
        <div className="mt-1.5 flex items-start gap-3">
          <input
            id="profile-image"
            name="image"
            type="url"
            value={image}
            onChange={(event) => setImage(event.target.value)}
            placeholder="https://…"
            autoComplete="off"
            className={fieldClass}
            aria-invalid={fieldErrors.image ? true : undefined}
            aria-describedby={fieldErrors.image ? "profile-image-error" : undefined}
          />
          {image.trim() ? (
            // eslint-disable-next-line @next/next/no-img-element -- author-supplied avatar preview
            <img
              src={image.trim()}
              alt=""
              className="size-10 shrink-0 rounded-full border border-line-strong object-cover"
            />
          ) : null}
        </div>
        {fieldErrors.image ? (
          <p id="profile-image-error" className="mt-1.5 text-[13px] text-destructive" role="alert">
            {fieldErrors.image}
          </p>
        ) : (
          <p className="mt-1.5 text-[13px] text-muted">
            Paste an https image URL. Leave empty to use your initials instead.
          </p>
        )}
      </div>

      <div className="mt-8 flex justify-end">
        <Button type="submit" disabled={saving}>
          {saving ? "Saving…" : "Save profile"}
        </Button>
      </div>
    </form>
  );
}
