import type { Metadata, Viewport } from "next";
import { Fraunces, Inter, Newsreader } from "next/font/google";
import { ThemeProvider } from "@/frontend/components/theme-provider";
import { Toaster } from "@/frontend/components/ui/sonner";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f2ea" },
    { media: "(prefers-color-scheme: dark)", color: "#14120f" },
  ],
};

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  display: "swap",
});

const newsreader = Newsreader({
  subsets: ["latin"],
  variable: "--font-newsreader",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  ),
  title: {
    default: "InkSpace — Stories worth keeping",
    template: "%s — InkSpace",
  },
  description:
    "An independent editorial space for considered writing on design, technology, culture, and the craft of making things.",
  openGraph: {
    type: "website",
    siteName: "InkSpace",
    title: "InkSpace — Stories worth keeping",
    description:
      "An independent editorial space for considered writing on design, technology, culture, and the craft of making things.",
  },
  twitter: {
    card: "summary_large_image",
    title: "InkSpace — Stories worth keeping",
    description:
      "An independent editorial space for considered writing on design, technology, culture, and the craft of making things.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('inkspace-theme');if(t!=='light'&&t!=='dark'){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';}if(t==='dark'){document.documentElement.classList.add('dark');}}catch(e){}})();`,
          }}
        />
      </head>
      <body
        className={`${inter.variable} ${fraunces.variable} ${newsreader.variable} font-sans antialiased`}
      >
        <a
          href="#main-content"
          className="sr-only z-[100] rounded-md bg-ink px-4 py-2 text-sm font-medium text-paper focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
        >
          Skip to content
        </a>
        <ThemeProvider>{children}</ThemeProvider>
        <Toaster />
      </body>
    </html>
  );
}
