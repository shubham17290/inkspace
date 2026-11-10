"use client";

import { Toaster as Sonner } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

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
