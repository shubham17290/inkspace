import { cn } from "@/backend/lib/utils";
import { optimizeCloudinaryUrl } from "@/backend/lib/image-url";

type BlogCoverProps = {
  src?: string | null;
  alt: string;
  className?: string;
  priority?: boolean;
  /** Delivery width for Cloudinary covers (Phase 09); ignored for
      non-Cloudinary sources. Cards ~800, heroes ~1600. */
  width?: number;
};

export function BlogCover({
  src,
  alt,
  className,
  priority = false,
  width = 1200,
}: BlogCoverProps) {
  return (
    <div
      className={cn(
        "relative overflow-hidden bg-secondary",
        className,
      )}
    >
      {src ? (
        // Covers may come from Cloudinary or a user-provided https URL.
        // eslint-disable-next-line @next/next/no-img-element -- remote cover hosts are not known at build time.
        <img
          src={optimizeCloudinaryUrl(src, width)}
          alt={alt}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          className="block h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 border border-line/70 bg-[#eee7da] p-4 text-center">
          <span className="font-serif text-2xl italic text-muted/60 sm:text-3xl">
            InkSpace
          </span>
          <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted/50">
            An unfinished cover
          </span>
        </div>
      )}
    </div>
  );
}
