import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "../components/providers";
export const metadata: Metadata = {
  title: "BuildGrid · Continuous integration",
  description: "Private continuous integration for small teams",
  other: { "page-type": "software", "site-kind": "software" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-type="software">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
