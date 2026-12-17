import type { Metadata, Viewport } from "next";
import { JetBrains_Mono } from "next/font/google";
import { Providers } from "@/components/providers";
import "./globals.css";

const mono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

const title = "Qubit, the file you both have open";
const description =
  "Open one workspace, hand over the link, and type in the same file at the same time. Every cursor is real.";
const siteUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  title: { default: title, template: "%s | Qubit" },
  description,
  applicationName: "Qubit",
  metadataBase: new URL(siteUrl),
  openGraph: {
    title,
    description,
    siteName: "Qubit",
    type: "website",
    locale: "en_US",
  },
  twitter: { card: "summary_large_image", title, description },
  appleWebApp: { capable: true, title: "Qubit", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#0c0f0d",
  colorScheme: "dark",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={mono.variable} suppressHydrationWarning>
      <body className="min-h-screen bg-paper font-sans text-ink antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
