import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Qwen3-TTS Studio",
  description: "Local voice cloning with Qwen3-TTS — fully on-device.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
