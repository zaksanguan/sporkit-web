"use client";

// Interactive spin wheel for phones: a working demo with fixed sample data per tab.
// Nothing here is real data: the places are invented and the note says so.
import { useEffect, useRef, useState } from "react";
import SpinWheel from "@/components/SpinWheel";
import { getT, itemName, type Lang } from "@/lib/i18n/web";

type Item = { label: string; note?: string };
type Tab = "Nearby" | "Cuisines" | "Dishes";
const TABS: Tab[] = ["Nearby", "Cuisines", "Dishes"];

const DATA: Record<Tab, Item[]> = {
  Nearby: [
    { label: "Baan Noodle", note: "0.4" },
    { label: "Som Tam Hut", note: "0.6" },
    { label: "Pizza Alley", note: "0.8" },
    { label: "Wok Station", note: "1.1" },
    { label: "Grill House", note: "1.3" },
    { label: "Taco Cart", note: "1.6" },
    { label: "Curry Pot", note: "2.0" },
    { label: "Sushi Corner", note: "2.4" },
  ],
  Cuisines: [
    { label: "Mexican" },
    { label: "Thai" },
    { label: "Japanese" },
    { label: "Korean" },
    { label: "Chinese" },
    { label: "Italian" },
    { label: "Vietnamese" },
    { label: "Indian" },
  ],
  Dishes: [
    { label: "Pad Thai" },
    { label: "Ramen" },
    { label: "Pizza" },
    { label: "Burger" },
    { label: "Sushi" },
    { label: "Tacos" },
    { label: "Som Tam" },
    { label: "Dumplings" },
  ],
};

export default function SpinDemo({ lang = "en" }: { lang?: Lang }) {
  const t = getT(lang);
  const tr = (k: string) => t(`landing.spin.${k}`);
  const [tab, setTab] = useState<Tab>("Cuisines");
  const [spinning, setSpinning] = useState(false);
  const [current, setCurrent] = useState<number | null>(null); // slice lit "hot"
  const [trail, setTrail] = useState<number[]>([]); // slices it just passed ("warm")
  const [picked, setPicked] = useState<number | null>(null);
  const lastPick = useRef<Record<string, number>>({});
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const items = DATA[tab];
  const clear = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  useEffect(() => clear, []);

  const choose = (t: Tab) => {
    if (spinning || t === tab) return;
    setTab(t);
    setCurrent(null);
    setTrail([]);
    setPicked(null);
  };

  const spin = () => {
    if (spinning) return;
    const n = items.length;
    let target = Math.floor(Math.random() * n);
    if (target === lastPick.current[tab]) target = (target + 1 + Math.floor(Math.random() * (n - 1))) % n; // never the same twice in a row
    lastPick.current[tab] = target;
    setPicked(null);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setCurrent(target);
      setTrail([]);
      setPicked(target);
      return;
    }
    setSpinning(true);
    const start = current ?? Math.floor(Math.random() * n);
    const steps = 16 + ((target - start + n) % n);
    let at = 0;
    for (let i = 1; i <= steps; i++) {
      const delay = 55 + Math.pow(i / steps, 2.2) * 330;
      at += delay;
      const idx = (start + i) % n;
      timers.current.push(
        setTimeout(() => {
          setCurrent(idx);
          setTrail((t) => [...t.filter((x) => x !== idx), (start + i - 1 + n) % n].slice(-2));
          if (i === steps) {
            setTrail([]);
            setPicked(target);
            setSpinning(false);
          }
        }, at),
      );
    }
  };

  const lit: Record<string, "hot" | "warm"> = {};
  trail.forEach((i) => (lit[items[i].label] = "warm"));
  if (current !== null) lit[items[current].label] = "hot";
  const result = picked !== null ? items[picked] : null;

  return (
    <div className="spin-demo">
      <div className="pills" role="tablist" aria-label={tr("tabsLabel")}>
        {TABS.map((name) => (
          <button
            key={name}
            type="button"
            role="tab"
            aria-selected={name === tab}
            className={name === tab ? "pill pill-on" : "pill"}
            onClick={() => choose(name)}
            disabled={spinning && name !== tab}
          >
            {tr(name === "Nearby" ? "pillNearby" : name === "Cuisines" ? "pillCuisines" : "pillDishes")}
          </button>
        ))}
      </div>
      <SpinWheel
        labels={items.map((i) => i.label)}
        lit={lit}
        lang={lang}
        label={tr(tab === "Nearby" ? "wheelAltNearby" : tab === "Cuisines" ? "wheelAltCuisines" : "wheelAltDishes")}
      />
      <div className="spin-demo-action">
        {spinning ? (
          <span className="wait-pill">{tr("fate")}</span>
        ) : (
          <button type="button" className="spin-btn" onClick={spin}>
            {result ? tr("again") : tr("spin")}
          </button>
        )}
      </div>
      <div className="result spin-demo-result" aria-live="polite">
        {result && !spinning && (
          <>
            <p className="result-label">{tr("youGot")}</p>
            <p className="result-value">
              {itemName(t, result.label)}
            </p>
            {result.note && <p className="result-note">{t("landing.spin.kmAway", { n: result.note })}</p>}
          </>
        )}
      </div>
      <p className="spin-demo-hint">
        {tab === "Nearby" ? tr("hintNearby") : tr("hintOther")}
      </p>
    </div>
  );
}
