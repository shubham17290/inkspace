import type { Metadata, Viewport } from "next";
import { Fraunces, Inter, Newsreader } from "next/font/google";
import { Toaster } from "@/frontend/components/ui/sonner";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  colorScheme: "light",
  themeColor: "#f6f2ea",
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
    <html lang="en">
      <body
        className={`${inter.variable} ${fraunces.variable} ${newsreader.variable} font-sans antialiased`}
      >
        <a
          href="#main-content"
          className="sr-only z-[100] rounded-md bg-ink px-4 py-2 text-sm font-medium text-paper focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
        >
          Skip to content
        </a>
        {children}
        <Toaster />
      </body>
    </html>
  );
}
