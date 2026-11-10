import type { Metadata, Viewport } from "next";
import { Fraunces, Inter, Newsreader } from "next/font/google";
import { ThemeProvider } from "@/frontend/components/theme-provider";
import { Toaster } from "@/frontend/components/ui/sonner";
import "./globals.css";

/* -------------------------------------------------------------------------- */
/*  Site constants — single source of truth                                   */
/* -------------------------------------------------------------------------- */

const SITE_NAME = "InkSpace";
const SITE_TAGLINE = "Stories worth keeping";
const SITE_DESCRIPTION =
  "An independent editorial space for considered writing on design, technology, culture, and the craft of making things.";

/**
 * Canonical origin. Prefer `NEXT_PUBLIC_SITE_URL`; fall back to the legacy
 * `NEXT_PUBLIC_APP_URL` so both env-var names in the codebase resolve to the
 * same value while they're being unified. Localhost fallback keeps dev happy.
 */
const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ??
  process.env.NEXT_PUBLIC_APP_URL ??
  "http://localhost:3000";

/* -------------------------------------------------------------------------- */
/*  Viewport                                                                  */
/* -------------------------------------------------------------------------- */

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f2ea" },
    { media: "(prefers-color-scheme: dark)", color: "#14120f" }
  ]
};

/* -------------------------------------------------------------------------- */
/*  Fonts — self-hosted by next/font, no network call on the client           */
/* -------------------------------------------------------------------------- */

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap"
});

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  display: "swap"
});

const newsreader = Newsreader({
  subsets: ["latin"],
  variable: "--font-newsreader",
  display: "swap"
});

/* -------------------------------------------------------------------------- */
/*  Metadata                                                                  */
/* -------------------------------------------------------------------------- */

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_NAME} — ${SITE_TAGLINE}`,
    template: `%s — ${SITE_NAME}`
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  authors: [{ name: SITE_NAME, url: SITE_URL }],
  creator: SITE_NAME,
  publisher: SITE_NAME,

  /* Every page inherits `/` unless it overrides — child routes should
     override with their own canonical. */
  alternates: { canonical: "/" },

  /* Stop iOS from turning phone-like strings into tel: links. */
  formatDetection: { telephone: false, email: false, address: false },

  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1
    }
  },

  openGraph: {
    type: "website",
    /* `url` was missing in the original — some scrapers ignore `metadataBase`
       for OG and fall back to nothing. Set it explicitly. */
    url: SITE_URL,
    siteName: SITE_NAME,
    title: `${SITE_NAME} — ${SITE_TAGLINE}`,
    description: SITE_DESCRIPTION,
    locale: "en_US"
    /* Add once you have an `app/opengraph-image.tsx`:
       images: [`${SITE_URL}/opengraph-image`], */
  },

  twitter: {
    card: "summary_large_image",
    title: `${SITE_NAME} — ${SITE_TAGLINE}`,
    description: SITE_DESCRIPTION
    /* creator: "@inkspace", */
  }

  /* Uncomment when you have verification tokens:
     verification: {
       google: "…",
       other: { "msvalidate.01": "…" },
     }, */

  /* Uncomment if you add a web manifest:
     manifest: "/manifest.webmanifest", */
};

/* -------------------------------------------------------------------------- */
/*  FOUC guard                                                                */
/* -------------------------------------------------------------------------- */

/**
 * Runs before first paint so the initial frame matches the user's stored
 * theme (or system preference). Inline and blocking *deliberately* —
 * `<Script strategy="beforeInteractive">` also blocks but costs a network
 * round-trip; for ~120 bytes of code, inline HTML is strictly faster.
 *
 * IMPORTANT: the storage key `inkspace-theme` MUST match the `storageKey`
 * configured on your `<ThemeProvider>`. If `ThemeProvider` wraps `next-themes`
 * with its default key of `"theme"`, this script reads a key nothing ever
 * writes — the toggle silently breaks and the FOUC returns on every reload.
 * Verify the provider uses `storageKey="inkspace-theme"`, or update this
 * string to match.
 *
 * Under a strict Content-Security-Policy, inline `<script>` requires either
 * `script-src 'unsafe-inline'` or a `sha256-…` hash of the exact string
 * below. Regenerate the hash whenever this string changes.
 */
const FOUC_SCRIPT = `(function(){try{var k='inkspace-theme';var t=localStorage.getItem(k);if(t!=='light'&&t!=='dark'){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';}document.documentElement.classList.toggle('dark',t==='dark');}catch(e){}})();`;

/* -------------------------------------------------------------------------- */
/*  Root layout                                                               */
/* -------------------------------------------------------------------------- */

export default function RootLayout({
  children
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: FOUC_SCRIPT }} />
      </head>
      <body
        className={`${inter.variable} ${fraunces.variable} ${newsreader.variable} min-h-dvh font-sans antialiased`}
      >
        <a
          href="#main-content"
          className="sr-only rounded-md bg-ink px-4 py-2 text-sm font-medium text-paper focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 focus:ring-offset-paper"
        >
          Skip to content
        </a>

        {/* ThemeProvider wraps both the page content AND the Toaster so
            toast styling follows the active theme. The original had
            `<Toaster />` as a sibling — its CSS variables resolved against
            the default scheme, not the user's choice. */}
        <ThemeProvider>
          {children}
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
