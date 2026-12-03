import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PlantCare Desktop — KSMAIOT",
  description:
    "Aplikasi desktop pemantauan tanaman dengan Next.js, Express Backend, dan Electron.js",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
