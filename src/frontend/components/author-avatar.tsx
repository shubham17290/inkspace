import { cn } from "@/backend/lib/utils";
import { getInitials } from "@/backend/lib/format";

type AuthorAvatarProps = {
  name?: string | null;
  email?: string | null;
  className?: string;
  size?: "sm" | "md" | "lg";
};

export function AuthorAvatar({
  name,
  email,
  className,
  size = "md",
}: AuthorAvatarProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-grid shrink-0 place-items-center rounded-full border border-line-strong bg-secondary font-medium uppercase tracking-wide text-ink",
        size === "sm" && "size-7 text-[10px]",
        size === "md" && "size-9 text-[11px]",
        size === "lg" && "size-14 text-sm",
        className,
      )}
    >
      {getInitials(name, email)}
    </span>
  );
}
