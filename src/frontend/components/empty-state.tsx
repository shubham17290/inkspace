import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/backend/lib/utils";

type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
};

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col items-center justify-center rounded-xl border border-dashed border-line-strong bg-surface/50 px-5 py-12 text-center sm:px-6 sm:py-14",
        className,
      )}
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-full border border-line bg-surface text-muted sm:size-12">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <h3 className="mt-5 break-words font-serif text-[1.35rem] font-semibold tracking-[-0.025em] text-ink sm:text-2xl">
        {title}
      </h3>
      <p className="mt-2 max-w-md text-balance text-sm leading-relaxed text-muted">
        {description}
      </p>
      {action ? <div className="mt-6 flex max-w-full flex-wrap items-center justify-center gap-2">{action}</div> : null}
    </div>
  );
}
