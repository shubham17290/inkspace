import { z } from "zod";
import {
  BLOG_CATEGORIES,
  MAX_CONTENT_LENGTH,
  MAX_SLUG_LENGTH,
  MAX_TITLE_LENGTH,
  MIN_PUBLISHED_CONTENT_LENGTH,
} from "../constants";
import { htmlToPlainText, isValidCoverImage } from "../content";
import { isValidSlug } from "../slug";

export const blogInputSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, "Title must be at least 3 characters.")
      .max(MAX_TITLE_LENGTH, `Title must be ${MAX_TITLE_LENGTH} characters or fewer.`),
    slug: z
      .string()
      .trim()
      .max(MAX_SLUG_LENGTH, "Slug is too long.")
      .refine((value) => !value || isValidSlug(value), {
        message: "Use lowercase letters, numbers, and single hyphens.",
      })
      .optional()
      .transform((value) => value ?? ""),
    content: z
      .string()
      .max(MAX_CONTENT_LENGTH, "This article is too long.")
      .default(""),
    coverImage: z
      .string()
      .trim()
      .max(500, "Cover image URL is too long.")
      .refine((value) => !value || isValidCoverImage(value), {
        message: "Enter a valid https image URL, or a same-origin path such as /covers/my-cover.svg.",
      })
      .optional()
      .transform((value) => value ?? ""),
    category: z.enum(BLOG_CATEGORIES, {
      message: "Choose a valid category.",
    }),
    status: z.enum(["DRAFT", "PUBLISHED"]),
    // Raw bounds only — semantic validation (dedupe by slug, per-tag
    // length, non-symbol names) lives in lib/tags.normalizeTagList,
    // applied by the write actions so errors map to the tags field.
    // Optional on purpose: update callers that omit `tags` leave the
    // article's tags untouched (backward compatibility); an explicit
    // empty array clears them.
    tags: z.array(z.string().trim().max(40)).max(10).optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.status === "PUBLISHED" &&
      htmlToPlainText(data.content).length < MIN_PUBLISHED_CONTENT_LENGTH
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["content"],
        message: `Published articles need at least ${MIN_PUBLISHED_CONTENT_LENGTH} characters of content.`,
      });
    }
  });

export type BlogInput = z.infer<typeof blogInputSchema>;
export type BlogStatusValue = BlogInput["status"];
