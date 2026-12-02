import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "@xterm/xterm/css/xterm.css";
import "@xyflow/react/dist/style.css";
import "./globals.css";
import { Providers } from "@/components/providers";
import { HydrationGate } from "@/components/app/hydration-gate";
import { AppShell } from "@/components/app/app-shell";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "GitVerse — Master Git through real workflows",
    template: "%s · GitVerse",
  },
  description:
    "An interactive Git learning environment with a real simulation engine, animated commit graphs, multi-developer collaboration, merge conflicts, and professional workflows.",
  applicationName: "GitVerse",
  keywords: ["git", "learn git", "git simulation", "merge conflicts", "rebase", "developer"],
};

export const viewport: Viewport = {
  themeColor: "#080a0d",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full font-sans">
        <Providers>
          <HydrationGate>
            <AppShell>{children}</AppShell>
          </HydrationGate>
        </Providers>
      </body>
    </html>
  );
}
