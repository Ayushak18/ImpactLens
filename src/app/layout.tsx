import { GeistSans } from "geist/font/sans";
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ImpactLens",
  description: "Programme intelligence for NGOs",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body className={`${GeistSans.variable} bg-background font-sans text-foreground antialiased`}>{children}</body>
    </html>
  );
}
