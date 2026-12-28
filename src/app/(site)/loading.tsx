/**
 * Route-level loading skeleton for public pages (home, article, author).
 * Mirrors the editorial layout — hero block, then a card grid — so the
 * page doesn't jump when content lands. Pure CSS shimmer; the global
 * reduced-motion rules turn it into static blocks.
 */
function SkeletonBlock({ className }: { className: string }) {
  return (
    <div
      aria-hidden="true"
      className={`relative overflow-hidden rounded-lg bg-secondary ${className}`}
    >
      <div className="animate-skeleton absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-surface/60 to-transparent" />
    </div>
  );
}

export default function SiteLoading() {
  return (
    <div className="shell py-12 md:py-16" role="status" aria-label="Loading">
      <span className="sr-only">Loading stories…</span>
      <SkeletonBlock className="h-3 w-28" />
      <SkeletonBlock className="mt-5 h-12 w-full max-w-2xl" />
      <SkeletonBlock className="mt-3 h-12 w-full max-w-xl" />
      <SkeletonBlock className="mt-6 h-4 w-full max-w-md" />
      <div className="mt-12 grid gap-x-6 gap-y-10 sm:grid-cols-2 sm:gap-x-8 lg:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((index) => (
          <div key={index}>
            <SkeletonBlock className="aspect-[16/10] w-full" />
            <SkeletonBlock className="mt-4 h-3 w-24" />
            <SkeletonBlock className="mt-3 h-6 w-full" />
            <SkeletonBlock className="mt-2 h-4 w-5/6" />
            <SkeletonBlock className="mt-4 h-4 w-32" />
          </div>
        ))}
      </div>
    </div>
  );
}
