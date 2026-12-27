-- Phase 07: blogging features (author profiles, media library, tags,
-- draft preview links). Additive only — no existing columns or rows are
-- dropped or rewritten. Rollback: drop the new tables/columns below;
-- existing users/articles are unaffected either way.

-- ── Public author profile fields ──────────────────────────────────────
ALTER TABLE "User" ADD COLUMN "username" TEXT;
ALTER TABLE "User" ADD COLUMN "bio" TEXT;
ALTER TABLE "User" ADD COLUMN "image" TEXT;

-- Backfill usernames for existing users. Base slug comes from the display
-- name (falling back to the email local-part); collisions and reserved
-- names get a numeric suffix until unique. Runs in id/createdAt order so
-- the earliest account keeps the clean slug.
DO $$
DECLARE
  r RECORD;
  base TEXT;
  candidate TEXT;
  n INT;
  reserved CONSTANT TEXT[] := ARRAY[
    'admin','administrator','root','system','staff','official','team',
    'support','help','about','contact','login','logout','register',
    'signup','signin','dashboard','settings','account','profile',
    'api','blog','author','authors','feed','preview','new','edit',
    'assets','static','public','favicon','robots','sitemap','inkspace',
    'me','you','null','undefined'
  ];
BEGIN
  FOR r IN
    SELECT "id", "name", "email" FROM "User"
    WHERE "username" IS NULL
    ORDER BY "createdAt" ASC, "id" ASC
  LOOP
    base := lower(regexp_replace(
      coalesce(nullif(trim(r."name"), ''), split_part(r."email", '@', 1)),
      '[^a-zA-Z0-9]+', '-', 'g'));
    base := regexp_replace(base, '^-+|-+$', '', 'g');
    base := left(base, 30);
    base := regexp_replace(base, '-+$', '');
    IF base = '' OR length(base) < 3 THEN
      base := regexp_replace(
        lower(split_part(r."email", '@', 1)), '[^a-zA-Z0-9]+', '-', 'g');
      base := regexp_replace(base, '^-+|-+$', '', 'g');
      base := left(base, 30);
      base := regexp_replace(base, '-+$', '');
    END IF;
    IF base = '' OR length(base) < 3 THEN
      base := 'writer';
    END IF;

    candidate := base;
    n := 2;
    WHILE candidate = ANY (reserved)
       OR EXISTS (SELECT 1 FROM "User" WHERE "username" = candidate)
    LOOP
      candidate := left(base, 27) || '-' || n::TEXT;
      n := n + 1;
    END LOOP;

    UPDATE "User" SET "username" = candidate WHERE "id" = r."id";
  END LOOP;
END $$;

CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- ── Author-listing composite index ────────────────────────────────────
CREATE INDEX "Blog_authorId_status_publishedAt_idx"
  ON "Blog"("authorId", "status", "publishedAt");

-- ── Media library (metadata only; binaries stay in Cloudinary) ───────
CREATE TABLE "Media" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "publicId" TEXT NOT NULL,
    "secureUrl" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "bytes" INTEGER NOT NULL,
    "filename" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Media_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Media_userId_createdAt_idx" ON "Media"("userId", "createdAt");
ALTER TABLE "Media"
  ADD CONSTRAINT "Media_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ── Tags ──────────────────────────────────────────────────────────────
CREATE TABLE "Tag" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Tag_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Tag_slug_key" ON "Tag"("slug");

CREATE TABLE "BlogTag" (
    "blogId" TEXT NOT NULL,
    "tagId" TEXT NOT NULL,

    CONSTRAINT "BlogTag_pkey" PRIMARY KEY ("blogId", "tagId")
);
CREATE INDEX "BlogTag_tagId_idx" ON "BlogTag"("tagId");
ALTER TABLE "BlogTag"
  ADD CONSTRAINT "BlogTag_blogId_fkey"
  FOREIGN KEY ("blogId") REFERENCES "Blog"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BlogTag"
  ADD CONSTRAINT "BlogTag_tagId_fkey"
  FOREIGN KEY ("tagId") REFERENCES "Tag"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ── Draft preview tokens (hashed at rest) ─────────────────────────────
CREATE TABLE "BlogPreviewToken" (
    "id" TEXT NOT NULL,
    "blogId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BlogPreviewToken_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "BlogPreviewToken_tokenHash_key" ON "BlogPreviewToken"("tokenHash");
CREATE INDEX "BlogPreviewToken_blogId_idx" ON "BlogPreviewToken"("blogId");
CREATE INDEX "BlogPreviewToken_expiresAt_idx" ON "BlogPreviewToken"("expiresAt");
ALTER TABLE "BlogPreviewToken"
  ADD CONSTRAINT "BlogPreviewToken_blogId_fkey"
  FOREIGN KEY ("blogId") REFERENCES "Blog"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BlogPreviewToken"
  ADD CONSTRAINT "BlogPreviewToken_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
