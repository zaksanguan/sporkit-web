import fs from "node:fs";
import path from "node:path";
import Image from "next/image";
import SpinWheel from "@/components/SpinWheel";
import SpinDemo from "@/components/SpinDemo";
import LatestPosts from "@/components/LatestPosts";
import SiteFooter from "@/components/SiteFooter";
import { getLatestPosts } from "@/lib/latestPosts";
import { getT, itemName, rich, type Lang, type T } from "@/lib/i18n/web";
import {
  BookmarkIcon,
  CaretIcon,
  CloseIcon,
  CookieIcon,
  StoreCheckIcon,
} from "@/components/Icons";

// The hero food photo is optional while the design is being finished:
// if public/landing/hero.webp is missing the hero simply shows no photo.
const HERO_PHOTO = fs.existsSync(path.join(process.cwd(), "public/landing/hero.webp"));

function Pills({ t }: { t: T }) {
  const pills = [t("landing.spin.pillNearby"), t("landing.spin.pillCuisines"), t("landing.spin.pillDishes")];
  return (
    <div className="pills" aria-hidden="true">
      {pills.map((p, i) => (
        <span key={i} className={i === 1 ? "pill pill-on" : "pill"}>
          {p}
        </span>
      ))}
    </div>
  );
}

const APP_STORE_URL = "https://apps.apple.com/app/id6813442650";
const GOOGLE_PLAY_URL =
  "https://play.google.com/store/apps/details?id=com.sporkitapp.sporkit";

function StoreBadges({ t }: { t: T }) {
  return (
    <div className="badges">
      <a href={APP_STORE_URL} className="badge-link" target="_blank" rel="noopener noreferrer">
        <Image
          src="/landing/badge-app-store.svg"
          alt={t("landing.badges.appStoreAlt")}
          width={148}
          height={48}
        />
      </a>
      <a href={GOOGLE_PLAY_URL} className="badge-link" target="_blank" rel="noopener noreferrer">
        <Image
          src="/landing/badge-google-play.svg"
          alt={t("landing.badges.googlePlayAlt")}
          width={164}
          height={48}
        />
      </a>
    </div>
  );
}

function Feature({
  title,
  icon,
  children,
}: {
  title: string;
  icon: string;
  children: React.ReactNode;
}) {
  return (
    <li className="feature">
      <h3>{title}</h3>
      <Image src={`/landing/${icon}.svg`} alt="" width={64} height={64} />
      <p>{children}</p>
    </li>
  );
}

function Sheet({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="sheet" aria-hidden="true">
      <span className="sheet-handle" />
      <span className="sheet-close">
        <CloseIcon />
      </span>
      <div className="sheet-head">
        <p className="sheet-title">{title}</p>
        <p className="sheet-sub">{subtitle}</p>
      </div>
      {children}
    </div>
  );
}

function VoteCard({
  icon,
  title,
  sub,
  question,
  no,
  yes,
}: {
  icon: React.ReactNode;
  title: string;
  sub: string;
  question: string;
  no: string;
  yes: string;
}) {
  return (
    <div className="row row-vote">
      <div className="row-main">
        {icon}
        <div className="row-text">
          <p className="row-title">{title}</p>
          <p className="row-sub">{sub}</p>
        </div>
      </div>
      <hr />
      <p className="vote-q">{question}</p>
      <div className="vote-buttons">
        <span className="btn-ghost">{no}</span>
        <span className="btn-orange">{yes}</span>
      </div>
    </div>
  );
}

export default async function LandingPage({ lang }: { lang: Lang }) {
  const t = getT(lang);
  const latest = await getLatestPosts(9);
  return (
    <main>
      {/* HERO */}
      <section className="hero">
        <div className="hero-inner">
          {HERO_PHOTO && (
            <div className="hero-photo">
              <Image
                src="/landing/hero.webp"
                alt={t("landing.hero.photoAlt")}
                width={1594}
                height={1158}
                priority
                sizes="(max-width: 900px) 100vw, 760px"
              />
            </div>
          )}
          <div className="hero-copy">
            <Image
              className="hero-logo"
              src="/landing/logo.svg"
              alt={t("landing.hero.logoAlt")}
              width={172}
              height={138}
              priority
            />
            <div className="stack-2">
              <h1>{t("landing.hero.title")}</h1>
              <p className="lede">{rich(t("landing.hero.lede"))}</p>
            </div>
            <div className="stack-3">
              <p className="tagline">{t("landing.hero.tagline")}</p>
              <StoreBadges t={t} />
            </div>
          </div>
        </div>
      </section>

      {/* LATEST POSTS (hidden until there are 3 real in-app posts; shows up to 9) */}
      {latest.length >= 3 && (
        <section className="section" id="latest">
          <div className="head">
            <h2>{t("landing.latest.title")}</h2>
            <p>{rich(t("landing.latest.subtitle"))}</p>
          </div>
          <LatestPosts posts={latest} lang={lang} />
        </section>
      )}

      {/* WHAT IS SPORKIT */}
      <section className="section" id="what">
        <div className="head">
          <h2>{rich(t("landing.what.title"))}</h2>
          <p>{t("landing.what.body")}</p>
        </div>
        <h3 className="sub-head">{t("landing.what.how")}</h3>
        <div className="steps">
          <div className="step">
            <div className="step-text">
              <p className="step-title">
                <BookmarkIcon />
                {t("landing.steps.saveTitle")}
              </p>
              <p>{rich(t("landing.steps.saveBody"))}</p>
            </div>
            <Sheet title={t("landing.sheet.restaurant")} subtitle={t("landing.sheet.restaurantSub")}>
              <div className="row row-plain">
                <BookmarkIcon />
                <div className="row-text">
                  <p className="row-title">{t("landing.sheet.wantTitle")}</p>
                  <p className="row-sub">{t("landing.sheet.wantSub")}</p>
                </div>
                <CaretIcon />
              </div>
              <div className="row row-plain">
                <StoreCheckIcon />
                <div className="row-text">
                  <p className="row-title">{t("landing.sheet.ateTitle")}</p>
                  <p className="row-sub">{t("landing.sheet.ateSub")}</p>
                </div>
                <CaretIcon />
              </div>
            </Sheet>
          </div>
          <div className="step">
            <div className="step-text">
              <p className="step-title">
                <StoreCheckIcon />
                {t("landing.steps.verdictTitle")}
              </p>
              <p>{rich(t("landing.steps.verdictBody"))}</p>
            </div>
            <Sheet title={t("landing.sheet.restaurant")} subtitle={t("landing.sheet.restaurantSub")}>
              <VoteCard
                icon={<StoreCheckIcon />}
                title={t("landing.sheet.ateTitle")}
                sub={t("landing.sheet.ateVoteSub")}
                question={t("landing.sheet.goBackQuestion")}
                no={t("landing.sheet.goBackNo")}
                yes={t("landing.sheet.goBackYes")}
              />
            </Sheet>
          </div>
          <div className="step">
            <div className="step-text">
              <p className="step-title">
                <CookieIcon />
                {t("landing.steps.dishTitle")}
              </p>
              <p>{rich(t("landing.steps.dishBody"))}</p>
            </div>
            <Sheet title={t("landing.sheet.dish")} subtitle={t("landing.sheet.dishSub")}>
              <VoteCard
                icon={<CookieIcon />}
                title={t("landing.sheet.ateItTitle")}
                sub={t("landing.sheet.ateItSub")}
                question={t("landing.sheet.orderAgainQuestion")}
                no={t("landing.sheet.orderNo")}
                yes={t("landing.sheet.orderYes")}
              />
            </Sheet>
          </div>
        </div>
      </section>

      {/* EAT WHERE IT'S WORTH IT */}
      <section className="section" id="worth-it">
        <div className="head">
          <h2>{t("landing.worth.title")}</h2>
          <p>{t("landing.worth.body")}</p>
        </div>
        <ul className="features">
          <Feature title={t("landing.worth.honestTitle")} icon="fork-mark">
            {t("landing.worth.honestBody")}
          </Feature>
          <Feature title={t("landing.worth.seeTitle")} icon="camera">
            {t("landing.worth.seeBody")}
          </Feature>
          <Feature title={t("landing.worth.feedTitle")} icon="sparkle">
            {t("landing.worth.feedBody")}
          </Feature>
          <Feature title={t("landing.worth.diaryTitle")} icon="stack">
            {t("landing.worth.diaryBody")}
          </Feature>
        </ul>
      </section>

      {/* SPIN */}
      <section className="section" id="spin">
        <div className="head">
          <h2>{t("landing.spin.title")}</h2>
          <p>{t("landing.spin.body")}</p>
        </div>
        <SpinDemo lang={lang} />
        <div className="wheels">
          <div className="wheel-col">
            <h3>{t("landing.spin.pickCategory")}</h3>
            <Pills t={t} />
            <SpinWheel lang={lang} label={t("landing.spin.wheelAlt1")} />
            <span className="spin-btn">{t("landing.spin.spin")}</span>
          </div>
          <div className="wheel-col">
            <h3>{t("landing.spin.spin")}</h3>
            <Pills t={t} />
            <SpinWheel
              lang={lang}
              label={t("landing.spin.wheelAlt2")}
              lit={{ Indian: "hot", Mexican: "warm", Thai: "warm" }}
            />
            <span className="wait-pill">{t("landing.spin.fate")}</span>
          </div>
          <div className="wheel-col">
            <h3>{t("landing.spin.results")}</h3>
            <Pills t={t} />
            <SpinWheel
              lang={lang}
              label={t("landing.spin.wheelAlt3")}
              lit={{ Italian: "hot" }}
            />
            <div className="result">
              <p className="result-label">{t("landing.spin.youGot")}</p>
              <p className="result-value">{itemName(t, "Italian")}</p>
            </div>
          </div>
        </div>
      </section>

      {/* RESTAURANTS */}
      <section className="section section-band" id="restaurants">
        <div className="head">
          <h2>{rich(t("landing.owners.title"))}</h2>
          <p>{rich(t("landing.owners.body"))}</p>
        </div>
        <ul className="features">
          <Feature title={t("landing.owners.verifiedTitle")} icon="seal-check">
            {t("landing.owners.verifiedBody")}
          </Feature>
          <Feature title={t("landing.owners.pageTitle")} icon="storefront">
            {t("landing.owners.pageBody")}
          </Feature>
          <Feature title={t("landing.owners.feelTitle")} icon="chart-bar">
            {t("landing.owners.feelBody")}
          </Feature>
          <Feature title={t("landing.owners.editTitle")} icon="note-pencil">
            {t("landing.owners.editBody")}
          </Feature>
        </ul>
        <a className="cta" href="/claim">
          {t("landing.owners.cta")}
        </a>
      </section>

      {/* CLOSING BAND */}
      <section className="closing">
        <div className="head head-dark">
          <h2>{rich(t("landing.closing.title"))}</h2>
          <p>{t("landing.closing.body")}</p>
        </div>
        <div className="stack-3">
          <StoreBadges t={t} />
        </div>
      </section>

      {/* FOOTER */}
      <SiteFooter lang={lang} />
    </main>
  );
}
