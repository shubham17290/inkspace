"use client";

import dynamic from "next/dynamic";
import type { ToasterProps as SonnerProps } from "sonner";

// Phase 09: the toast runtime only matters after first interaction —
// load it client-side after mount instead of shipping it in the
// initial bundle of every page.
const Sonner = dynamic(
  () => import("sonner").then((mod) => mod.Toaster),
  { ssr: false },
);

type ToasterProps = SonnerProps;

function Toaster({ ...props }: ToasterProps) {
  return (
    <Sonner
      theme="light"
      position="bottom-center"
      gap={12}
      closeButton
      toastOptions={{
        classNames: {
          toast:
            "!rounded-xl !border !border-line !bg-surface !text-ink !shadow-[0_20px_50px_-20px_rgba(27,26,23,0.4)] !font-sans",
          title: "!text-sm !font-medium !text-ink",
          description: "!text-[13px] !text-muted",
          actionButton: "!bg-ink !text-paper",
          cancelButton: "!bg-secondary !text-ink",
          closeButton: "!border-line !bg-surface !text-muted hover:!text-ink",
          icon: "!text-accent",
        },
      }}
      {...props}
    />
  );
}

export { Toaster };
