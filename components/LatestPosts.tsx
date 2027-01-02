"use client";

import { useEffect, useRef, useState } from "react";
import HlsPlayer from "@/components/HlsPlayer";
import { CaretIcon, CloseIcon } from "@/components/Icons";
import type { LatestPost } from "@/lib/latestPosts";
import { getT, type Lang, type T } from "@/lib/i18n/web";

function timeAgo(iso: string, t: T, lang: Lang): string {
  const mins = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return t("latestPosts.justNow");
  if (mins < 60) return t("latestPosts.minAgo", { n: mins });
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return t("latestPosts.hAgo", { n: hrs });
  const days = Math.floor(hrs / 24);
  if (days < 30) return t("latestPosts.dAgo", { n: days });
  return new Date(iso).toLocaleDateString(lang === "th" ? "th-TH" : "en-GB", { day: "numeric", month: "short" });
}

export default function LatestPosts({ posts, lang = "en" }: { posts: LatestPost[]; lang?: Lang }) {
  const t = getT(lang);
  const [open, setOpen] = useState<LatestPost | null>(null);
  const [ago, setAgo] = useState<Record<string, string>>({});
  const rowRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [page, setPage] = useState(0);

  // Desktop shows whole pages of 3 only (an unfinished last page stays hidden); phones show every post.
  const perPage = 3;
  const pages = Math.floor(posts.length / perPage);

  // Which card is at the left edge of the swipe row (phones/tablets); the last dot lights at the very end.
  const onScroll = () => {
    const row = rowRef.current;
    if (!row) return;
    const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
    setPage(Math.min(pages - 1, Math.max(0, Math.round(row.scrollLeft / (row.clientWidth + gap)))));
    const cards = Array.from(row.children) as HTMLElement[];
    if (row.scrollLeft + row.clientWidth >= row.scrollWidth - 4) return setActive(cards.length - 1);
    // phones snap each card to the CENTER of the screen: the lit dot is the card nearest the center
    const center = row.scrollLeft + row.clientWidth / 2;
    let best = 0;
    cards.forEach((c, i) => {
      if (Math.abs(c.offsetLeft + c.offsetWidth / 2 - center) <
          Math.abs(cards[best].offsetLeft + cards[best].offsetWidth / 2 - center)) best = i;
    });
    setActive(best);
  };
  const goTo = (i: number) => {
    const row = rowRef.current;
    const card = row?.children[i] as HTMLElement | undefined;
    if (!row || !card) return;
    row.scrollTo({ left: card.offsetLeft + card.offsetWidth / 2 - row.clientWidth / 2, behavior: "smooth" });
  };

  const goToPage = (n: number) => {
    const row = rowRef.current;
    if (!row) return;
    const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
    row.scrollTo({ left: n * (row.clientWidth + gap), behavior: "smooth" });
  };

  // Relative times are computed in the browser so the cached page never shows a stale "2 min ago".
  useEffect(() => {
    setAgo(Object.fromEntries(posts.map((p) => [p.id, timeAgo(p.created_at, t, lang)])));
  }, [posts, lang]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <>
      <div className="latest-wrap">
      <div className="latest-grid" ref={rowRef} onScroll={onScroll}>
        {posts.map((p, i) => (
          <button
            key={p.id}
            type="button"
            className={i >= pages * perPage ? "latest-card latest-card-extra" : "latest-card"}
            onClick={() => setOpen(p)}
          >
            <span className="latest-thumb">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.thumbnail_url} alt={p.dish_name ?? t("latestPosts.dishAlt")} loading="lazy" />
              <span className="latest-play" aria-hidden="true" />
            </span>
            <span className="latest-meta">
              <span className="latest-dish">{p.dish_name ?? p.restaurant_name ?? t("latestPosts.newPost")}</span>
              {p.dish_name && p.restaurant_name && (
                <span className="latest-rest">{p.restaurant_name}</span>
              )}
              <span className="latest-by">
                {p.username ? `@${p.username}` : ""}
                {p.username && ago[p.id] ? " · " : ""}
                {ago[p.id] ?? ""}
              </span>
            </span>
          </button>
        ))}
      </div>
      {pages > 1 && (
        <>
          <button
            type="button"
            className="latest-arrow latest-arrow-prev"
            aria-label={t("latestPosts.prev")}
            disabled={page === 0}
            onClick={() => goToPage(page - 1)}
          >
            <CaretIcon />
          </button>
          <button
            type="button"
            className="latest-arrow latest-arrow-next"
            aria-label={t("latestPosts.next")}
            disabled={page >= pages - 1}
            onClick={() => goToPage(page + 1)}
          >
            <CaretIcon />
          </button>
        </>
      )}
      </div>

      {pages > 1 && (
        <div className="latest-dots latest-dots-pages">
          {Array.from({ length: pages }, (_, i) => (
            <button
              key={i}
              type="button"
              className={i === page ? "latest-dot latest-dot-on" : "latest-dot"}
              aria-label={t("latestPosts.pages", { from: i * perPage + 1, to: (i + 1) * perPage })}
              aria-current={i === page}
              onClick={() => goToPage(i)}
            />
          ))}
        </div>
      )}

      <div className="latest-dots latest-dots-cards" aria-hidden="false">
        {posts.map((p, i) => (
          <button
            key={p.id}
            type="button"
            className={i === active ? "latest-dot latest-dot-on" : "latest-dot"}
            aria-label={t("latestPosts.card", { n: i + 1, total: posts.length })}
            aria-current={i === active}
            onClick={() => goTo(i)}
          />
        ))}
      </div>

      {open && (
        <div className="modal" role="dialog" aria-modal="true" aria-label={open.dish_name ?? t("latestPosts.video")} onClick={() => setOpen(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="modal-close" aria-label={t("latestPosts.close")} onClick={() => setOpen(null)}>
              <CloseIcon />
            </button>
            <div className="modal-video">
              <HlsPlayer src={open.video_url} poster={open.thumbnail_url} autoPlay />
            </div>
            <div className="modal-info">
              <p className="latest-dish">{open.dish_name ?? open.restaurant_name}</p>
              {open.dish_name && open.restaurant_name && <p className="latest-rest">{open.restaurant_name}</p>}
              <a className="modal-link" href={`${lang === "th" ? "/th" : ""}/video/${open.id}`} target="_blank" rel="noopener noreferrer" onClick={() => setTimeout(() => setOpen(null), 0)}>{t("latestPosts.open")}</a>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
