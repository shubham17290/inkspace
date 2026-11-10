import { cn } from "@/backend/lib/utils";

type LogoProps = {
  theme?: "dark" | "light";
  className?: string;
};

export function Logo({ theme = "dark", className }: LogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span
        aria-hidden="true"
        className={cn(
          "grid size-7 place-items-center rounded-[4px] pb-0.5",
          theme === "light" ? "bg-paper text-ink" : "bg-ink text-paper",
        )}
      >
        <span className="font-serif text-[19px] font-semibold italic leading-none">
          i
        </span>
      </span>
      <span
        className={cn(
          "font-serif text-[22px] font-semibold leading-none tracking-[-0.035em]",
          theme === "light" ? "text-paper" : "text-ink",
        )}
      >
        Ink<span className="italic">Space</span>
      </span>
    </span>
  );
}
