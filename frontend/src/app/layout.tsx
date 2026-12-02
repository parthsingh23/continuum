import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Continuum | Pick up where you left off",
  description: "An offline-first workspace that preserves your flow across devices.",
  manifest: "/manifest.webmanifest",
  themeColor: "#090b10",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
