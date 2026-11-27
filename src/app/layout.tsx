import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Mini Ads Engine",
  description: "Plan, generate, localize, launch and learn from audio ads with Claude and ElevenLabs.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
