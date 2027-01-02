"use client";

// A small one-time offer for visitors whose browser is set to Thai: "View this page in Thai?".
// It never redirects on its own and it remembers a "no thanks" on this device.
// The wording is written in Thai on purpose (it only shows to Thai browsers); wording approved by Zak Jan 2.
import { useEffect, useState } from "react";

const KEY = "sporkit_thai_offer_dismissed";

export default function ThaiOffer() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    try {
      if (!navigator.language?.toLowerCase().startsWith("th")) return;
      if (localStorage.getItem(KEY)) return;
      setShow(true);
    } catch {
      /* storage blocked: stay hidden */
    }
  }, []);

  if (!show) return null;
  const dismiss = () => {
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      /* ignore */
    }
    setShow(false);
  };

  return (
    <div className="thai-offer" lang="th" role="region" aria-label="ภาษา">
      <span>ดูหน้านี้เป็นภาษาไทยไหม?</span>
      <a href="/th" hrefLang="th" onClick={dismiss}>
        ดูเป็นภาษาไทย
      </a>
      <button type="button" aria-label="ปิด" onClick={dismiss}>
        ✕
      </button>
    </div>
  );
}
