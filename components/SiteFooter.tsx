import Image from "next/image";
import { getT, homePath, type Lang } from "@/lib/i18n/web";

// One footer for the whole site (landing, Terms, Privacy, Account deletion, Claim).
export default function SiteFooter({ narrow, lang = "en", langLink = true }: { narrow?: number; lang?: Lang; langLink?: boolean }) {
  const t = getT(lang);
  // `narrow` = stacked layout inside a column of that many px (legal + claim pages).
  return (
    <footer
      className={narrow ? "site-footer site-footer-narrow" : "site-footer"}
      style={narrow ? ({ "--footer-w": `${narrow}px` } as React.CSSProperties) : undefined}
    >
      <a className="site-footer-brand" href={homePath(lang)} aria-label={t("footer.home")}>
        <Image src="/landing/fork-mark.svg" alt="" width={28} height={28} loading="eager" />
        <span className="site-footer-word">
          Spork<span className="brand">It</span>
        </span>
      </a>
      <p className="site-footer-copy">{t("footer.copy")}</p>
      <nav className="site-footer-links" aria-label={t("footer.navLabel")}>
        <a href="/terms">{t("footer.terms")}</a>
        <a href="/privacy">{t("footer.privacy")}</a>
        <a href="/delete-account">{t("footer.deleteAccount")}</a>
        <a href="mailto:contact@sporkitapp.com">{t("footer.contact")}</a>
        {/* The other language: each name is written in its own language on purpose. Hidden on pages that have no Thai twin. */}
        {langLink && (
          <a href={lang === "th" ? "/" : "/th"} hrefLang={lang === "th" ? "en" : "th"} lang={lang === "th" ? "en" : "th"}>
            {lang === "th" ? "English" : "ไทย"}
          </a>
        )}
      </nav>
      <a
        className="site-footer-tiktok"
        href="https://www.tiktok.com/@spork.it"
        aria-label={t("footer.tiktok")}
        target="_blank"
        rel="noopener noreferrer"
      >
        <Image src="/landing/tiktok.svg" alt="" width={24} height={24} loading="eager" />
      </a>
    </footer>
  );
}
