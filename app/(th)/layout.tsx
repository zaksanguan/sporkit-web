import { SiteRoot } from "@/lib/siteLayout";

export { metadata, viewport } from "@/lib/siteLayout";

// Root layout for the Thai pages (everything under /th): same look, <html lang="th">.
export default function ThaiRootLayout({ children }: { children: React.ReactNode }) {
  return <SiteRoot lang="th">{children}</SiteRoot>;
}
