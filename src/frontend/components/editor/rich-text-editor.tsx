"use client";

import { useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import {
  Bold,
  Code2,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  Strikethrough,
  Underline,
  Undo2,
} from "lucide-react";
import { Skeleton } from "@/frontend/components/ui/skeleton";
import { cn } from "@/backend/lib/utils";
import { isHttpUrl, isSameOriginPath } from "@/backend/lib/url";

type RichTextEditorProps = {
  value: string;
  onChange: (html: string) => void;
  error?: string;
};

function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

type ToolbarButtonProps = {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
};

function ToolbarButton({
  label,
  active,
  disabled,
  onClick,
  children,
}: ToolbarButtonProps) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active || undefined}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-secondary hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:pointer-events-none disabled:opacity-35",
        active && "bg-ink text-paper hover:bg-ink hover:text-paper",
      )}
    >
      {children}
    </button>
  );
}

export function RichTextEditor({
  value,
  onChange,
  error,
}: RichTextEditorProps) {
  const [wordCount, setWordCount] = useState(0);
  const [linkError, setLinkError] = useState<string | null>(null);

  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        link: {
          openOnClick: false,
          autolink: true,
          HTMLAttributes: {
            rel: "noopener noreferrer nofollow",
            target: "_blank",
          },
        },
      }),
      Placeholder.configure({
        placeholder:
          "Begin anywhere. The first sentence does not have to be the first one.",
      }),
    ],
    content: value,
    editorProps: {
      attributes: {
        class: "tiptap focus:outline-none",
      },
    },
    onCreate: ({ editor: instance }) => {
      setWordCount(countWords(instance.getText()));
    },
    onUpdate: ({ editor: instance }) => {
      setWordCount(countWords(instance.getText()));
      onChange(instance.getHTML());
    },
  });

  /**
   * Toggle a link on the current selection. The server sanitizer only
   * allows http/https/mailto hrefs (plus same-origin paths), so validate
   * here with the same rules instead of letting a `javascript:` href into
   * the editor merely to be stripped silently on save.
   */
  function handleLinkToggle() {
    if (!editor) return;
    setLinkError(null);

    if (editor.isActive("link")) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }

    if (editor.state.selection.empty) {
      setLinkError("Select some text first, then add a link to it.");
      return;
    }

    const input = window.prompt("Link URL");
    if (!input) return;
    const href = input.trim();
    const isMailto = /^mailto:[^@\s]+@[^@\s]+$/i.test(href);
    if (!isHttpUrl(href) && !isMailto && !isSameOriginPath(href)) {
      setLinkError("Enter an http(s) URL, an email address (mailto:…), or a same-origin path.");
      return;
    }

    editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
  }

  return (
    <div className="min-w-0">
      <div className="overflow-hidden rounded-xl border border-line bg-surface">
        <div className="flex flex-nowrap items-center gap-0.5 overflow-x-auto border-b border-line px-2 py-1.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="toolbar" aria-label="Text formatting">
          {editor ? (
            <>
              <ToolbarButton
                label="Bold"
                active={editor.isActive("bold")}
                onClick={() => editor.chain().focus().toggleBold().run()}
              >
                <Bold className="size-3.5" />
              </ToolbarButton>
              <ToolbarButton
                label="Italic"
                active={editor.isActive("italic")}
                onClick={() => editor.chain().focus().toggleItalic().run()}
              >
                <Italic className="size-3.5" />
              </ToolbarButton>
              <ToolbarButton
                label="Underline"
                active={editor.isActive("underline")}
                onClick={() => editor.chain().focus().toggleUnderline().run()}
              >
                <Underline className="size-3.5" />
              </ToolbarButton>
              <ToolbarButton
                label="Strikethrough"
                active={editor.isActive("strike")}
                onClick={() => editor.chain().focus().toggleStrike().run()}
              >
                <Strikethrough className="size-3.5" />
              </ToolbarButton>
              <ToolbarButton
                label="Link"
                active={editor.isActive("link")}
                onClick={handleLinkToggle}
              >
                <Link2 className="size-3.5" />
              </ToolbarButton>

              <span className="mx-1 h-5 w-px shrink-0 bg-line" />

              <ToolbarButton
                label="Heading 2"
                active={editor.isActive("heading", { level: 2 })}
                onClick={() =>
                  editor.chain().focus().toggleHeading({ level: 2 }).run()
                }
              >
                <Heading2 className="size-4" />
              </ToolbarButton>
              <ToolbarButton
                label="Heading 3"
                active={editor.isActive("heading", { level: 3 })}
                onClick={() =>
                  editor.chain().focus().toggleHeading({ level: 3 }).run()
                }
              >
                <Heading3 className="size-4" />
              </ToolbarButton>

              <span className="mx-1 h-5 w-px shrink-0 bg-line" />

              <ToolbarButton
                label="Bullet list"
                active={editor.isActive("bulletList")}
                onClick={() =>
                  editor.chain().focus().toggleBulletList().run()
                }
              >
                <List className="size-4" />
              </ToolbarButton>
              <ToolbarButton
                label="Numbered list"
                active={editor.isActive("orderedList")}
                onClick={() =>
                  editor.chain().focus().toggleOrderedList().run()
                }
              >
                <ListOrdered className="size-4" />
              </ToolbarButton>
              <ToolbarButton
                label="Blockquote"
                active={editor.isActive("blockquote")}
                onClick={() =>
                  editor.chain().focus().toggleBlockquote().run()
                }
              >
                <Quote className="size-3.5" />
              </ToolbarButton>
              <ToolbarButton
                label="Code block"
                active={editor.isActive("codeBlock")}
                onClick={() =>
                  editor.chain().focus().toggleCodeBlock().run()
                }
              >
                <Code2 className="size-4" />
              </ToolbarButton>
              <ToolbarButton
                label="Divider"
                onClick={() =>
                  editor.chain().focus().setHorizontalRule().run()
                }
              >
                <Minus className="size-4" />
              </ToolbarButton>

              <span className="mx-1 h-5 w-px shrink-0 bg-line" />

              <ToolbarButton
                label="Undo"
                disabled={!editor.can().undo()}
                onClick={() => editor.chain().focus().undo().run()}
              >
                <Undo2 className="size-4" />
              </ToolbarButton>
              <ToolbarButton
                label="Redo"
                disabled={!editor.can().redo()}
                onClick={() => editor.chain().focus().redo().run()}
              >
                <Redo2 className="size-4" />
              </ToolbarButton>
            </>
          ) : (
            <div className="flex w-full items-center gap-2 py-1">
              <Skeleton className="size-7" />
              <Skeleton className="size-7" />
              <Skeleton className="size-7" />
              <Skeleton className="ml-2 h-7 w-20" />
            </div>
          )}
        </div>

        <div className="min-w-0 px-4 py-5 sm:px-7 sm:py-8">
          <EditorContent editor={editor} />
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-2.5 text-[10px] font-medium uppercase tracking-[0.13em] text-muted sm:px-7">
          <span>{wordCount} {wordCount === 1 ? "word" : "words"}</span>
          <span>Rich text</span>
        </div>
      </div>

      {error || linkError ? (
        <p className="mt-2 text-[12px] leading-snug text-destructive">{error ?? linkError}</p>
      ) : null}
    </div>
  );
}
