'use client'

import { useEffect, useState } from 'react'

// Instagram, Facebook, Messenger and LINE open links in their own mini browser, which never
// hands the link to the SporkIt app. In those we swap "Download SporkIt" for "Open in SporkIt".
// Everywhere else (Safari, Chrome, ...) the phone already opens the app by itself when it is
// installed, so the normal Download button stays.
const IN_APP_BROWSER = /FBAN|FBAV|FB_IAB|FBIOS|Instagram|Messenger|Orca-Android|\bLine\//i
const HOME = 'https://sporkitapp.com'

export default function OpenInApp({ videoId }: { videoId: string }) {
  const [inApp, setInApp] = useState(false)

  useEffect(() => {
    setInApp(IN_APP_BROWSER.test(navigator.userAgent))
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
    // iPhone: try the app address, and if the page is still showing after 1.5 s the app is not installed.
    const timer = window.setTimeout(() => { window.location.href = HOME }, 1500)
    const cancel = () => { if (document.hidden) window.clearTimeout(timer) }
    document.addEventListener('visibilitychange', cancel, { once: true })
    window.location.href = `sporkit://video/${videoId}`
  }

  if (inApp) {
    return <a href={`sporkit://video/${videoId}`} onClick={open} className="banner-btn">Open in SporkIt</a>
  }
  return <a href={HOME} className="banner-btn">Download SporkIt</a>
}
