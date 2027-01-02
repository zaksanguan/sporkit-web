'use client'

import { useEffect, useState } from 'react'
import { getT, type Lang } from '@/lib/i18n/web'

// Chat apps (Instagram, Facebook, Messenger, LINE) open links in their own mini browser, or hand
// them to a plain browser, and neither passes the link on to the SporkIt app. A page cannot tell
// whether the app is installed, so we offer "Open in SporkIt" and fall back to the download page.
// Android: everyone gets the button (an intent link has a clean built-in fallback).
// iPhone: only inside the chat apps (Safari shows an error pop-up when an app address fails).
const IN_APP_BROWSER = /FBAN|FBAV|FB_IAB|FBIOS|Instagram|Messenger|Orca-Android|\bLine\//i
const HOME = 'https://sporkitapp.com'

export default function OpenInApp({ videoId, lang = 'en' }: { videoId: string; lang?: Lang }) {
  const t = getT(lang)
  const [inApp, setInApp] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const ua = navigator.userAgent
    setInApp(/Android/i.test(ua) || IN_APP_BROWSER.test(ua))
  }, [])

  function open(e: React.MouseEvent) {
    e.preventDefault()
    const isAndroid = /Android/i.test(navigator.userAgent)
    if (isAndroid) {
      // Android: an intent link opens the app, or goes to the fallback page by itself.
      window.location.href =
        `intent://video/${videoId}#Intent;scheme=sporkit;package=com.sporkitapp.sporkit;` +
        `S.browser_fallback_url=${encodeURIComponent(HOME)};end`
      return
    }
    // iPhone: try the app address. If the page is still showing after 1.5 s the app is probably not
    // installed: the button turns into "Download SporkIt". The page itself never navigates away
    // (LINE and Apple pop-ups can take longer than 1.5 s to answer).
    const timer = window.setTimeout(() => setFailed(true), 1500)
    const cancel = () => { if (document.hidden) window.clearTimeout(timer) }
    document.addEventListener('visibilitychange', cancel, { once: true })
    window.location.href = `sporkit://video/${videoId}`
  }

  if (inApp && !failed) {
    return <a href={`sporkit://video/${videoId}`} onClick={open} className="banner-btn">{t('video.openInApp')}</a>
  }
  return <a href={HOME} className="banner-btn">{t('video.download')}</a>
}
