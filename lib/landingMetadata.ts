import type { Metadata } from "next";
import { getT, type Lang } from "@/lib/i18n/web";

const SITE = "https://sporkitapp.com";

// Title, description, canonical address and the language twin (hreflang) of the landing page.
export function landingMetadata(lang: Lang): Metadata {
  const t = getT(lang);
  const title = t("meta.title");
  const description = t("meta.description");
  const path = lang === "th" ? "/th" : "/";
  return {
    title,
    description,
    alternates: {
      canonical: path,
      languages: { en: "/", th: "/th", "x-default": "/" },
    },
    openGraph: {
      title,
      description,
      url: `${SITE}${path === "/" ? "" : path}`,
      siteName: "SporkIt",
      type: "website",
      locale: lang === "th" ? "th_TH" : "en_US",
      images: [{ url: "/og-image.jpg", width: 1200, height: 630 }],
    },
    twitter: { card: "summary_large_image", title, description, images: ["/og-image.jpg"] },
  };
}
