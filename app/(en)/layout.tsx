import { SiteRoot } from "@/lib/siteLayout";

export { metadata, viewport } from "@/lib/siteLayout";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <SiteRoot lang="en">{children}</SiteRoot>;
}
