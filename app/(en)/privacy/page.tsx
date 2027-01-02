import type { Metadata } from "next"
import SiteFooter from "@/components/SiteFooter"

const title = "Privacy Policy — SporkIt"
const description = "How SporkIt collects, uses and protects your information."

export const metadata: Metadata = {
  title,
  description,
  openGraph: {
    title,
    description,
    url: "https://sporkitapp.com/privacy",
    siteName: "SporkIt",
    type: "website",
    images: [{ url: "/og-image.jpg", width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: ["/og-image.jpg"],
  },
}

export default function PrivacyPage() {
  return (
    <html lang="en">
      <head>
        <meta charSet="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;800&display=swap" rel="stylesheet" />
        <link rel="icon" type="image/png" href="/favicon.png" />
        <style dangerouslySetInnerHTML={{ __html: `
          *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
          html, body { background: #0F0F0F; color: #FFFFFF; font-family: 'Plus Jakarta Sans', sans-serif; -webkit-font-smoothing: antialiased; }
          .page { max-width: 680px; margin: 0 auto; padding: 48px 24px 80px; }
          .logo-link { display: flex; align-items: center; gap: 4px; text-decoration: none; margin-bottom: 48px; }
          .logo-link:hover { text-decoration: none; }
          .logo-circle { width: 36px; height: 36px; border-radius: 50%; background: #FF8C00; display: flex; align-items: flex-start; justify-content: center; overflow: visible; flex-shrink: 0; }
          .logo-circle svg { margin-top: -1px; }
          .wordmark { font-size: 32px; font-weight: 800; color: #FFFFFF; letter-spacing: -0.7px; }
          .wordmark span { color: #FF8C00; }
          h1 { font-size: 32px; font-weight: 800; color: #FFFFFF; letter-spacing: -0.5px; margin-bottom: 8px; }
          .meta { font-size: 14px; color: #888888; margin-bottom: 48px; }
          h2 { font-size: 18px; font-weight: 700; color: #FF8C00; margin-top: 40px; margin-bottom: 12px; }
          p { font-size: 15px; line-height: 1.7; color: #CCCCCC; margin-bottom: 16px; }
          ul { padding-left: 20px; margin-bottom: 16px; }
          li { font-size: 15px; line-height: 1.7; color: #CCCCCC; margin-bottom: 6px; }
          a { color: #FF8C00; text-decoration: none; }
          a:hover { text-decoration: underline; }
          .footer { margin-top: 64px; padding-top: 24px; border-top: 1px solid #222222; font-size: 13px; color: #555555; }
        `}} />
      </head>
      <body>
        <div className="page">
          <a href="https://sporkitapp.com" className="logo-link">
            <div className="logo-circle">
              <svg width="18" height="30" viewBox="0 0 78 127" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M38.4995 0C42.968 0 45.9579 0.4931 45.9995 0.5C44.4995 4.99985 43.9995 15.5 43.9995 15.5C43.9985 15.5168 43.5 24.0034 43.9995 27.5C44.8545 30.0718 45.7997 32.0001 49.9995 35C58.5534 41.1099 70.4995 45.5001 75.9995 66.5C81.011 85.6347 68.4995 113 53.4995 122C53.3328 113.167 52.7995 94.6 51.9995 93C51.3327 92.5 49.8992 91.8002 47.4995 93L45.9995 125.5C45.6659 125.833 44.4991 126.5 42.4995 126.5L41.4995 93C41.17 92.8354 40.1265 92.5093 38.561 92.501C36.9958 92.5095 35.9526 92.8355 35.6235 93L34.6235 126.5C32.6236 126.5 31.4569 125.833 31.1235 125.5L29.6235 93C27.2236 91.8 25.7902 92.5 25.1235 93C24.3235 94.6 23.7902 113.167 23.6235 122C8.62353 113 -3.88793 85.6347 1.12352 66.5C6.62353 45.5 18.5696 41.1099 27.1235 35C31.3235 32 32.2685 30.0719 33.1235 27.5C33.6233 24.0015 33.1239 15.5072 33.1235 15.5C33.1235 15.5 32.6235 4.99985 31.1235 0.5C31.1431 0.496743 34.0832 0.00901329 38.4995 0Z" fill="#0F0F0F"/>
              </svg>
            </div>
            <div className="wordmark">Spork<span>It</span></div>
          </a>

          <h1>Privacy Policy</h1>
          <p className="meta">Last updated: December 2026</p>

          <p>SporkIt ("we", "us", or "our") is committed to protecting your privacy. This Privacy Policy explains how we collect, use, and share information when you use the SporkIt app and website (sporkitapp.com).</p>

          <h2>1. Information We Collect</h2>
          <p>We collect the following types of information:</p>
          <ul>
            <li><strong>Phone number</strong> — required to create an account and verify your identity via one-time password (OTP).</li>
            <li><strong>Profile information</strong> — your display name, username, profile photo, and optional bio.</li>
            <li><strong>Location data</strong> — if you grant permission, we use your location to show nearby restaurants and calculate distances. Location is never stored on our servers without your explicit action.</li>
            <li><strong>Content you create</strong> — videos, photos, reviews, sporks, and dish preferences you submit through the app.</li>
            <li><strong>Activity in the app</strong> — which videos you watch (a view is counted after a few seconds), the places you spork, the people you block, and your notification settings.</li>
            <li><strong>Push notification token</strong> — if you allow notifications, an identifier for your phone so we can send you alerts.</li>
            <li><strong>Restaurant claims</strong> — restaurant owners who claim a restaurant on our website send us their name, role, contact details (phone, LINE ID or email) and a proof document. These are stored privately and used only to check the claim.</li>
            <li><strong>Crash and diagnostic data</strong> — if the app crashes or hits an error, we receive a technical report with the error details, your device model, operating system version and app version. We do not intentionally include your name, phone number or other profile details in these reports.</li>
            <li><strong>Anonymous usage data</strong> — the app records simple events, such as that the app was opened, which screens were viewed, and whether an upload or a sign-up step worked or failed. These events are tied to a random identifier created on your phone. The identifier is not linked to your account, your name or your phone number. We keep these events for 90 days and then delete them.</li>
          </ul>

          <h2>2. How We Use Your Information</h2>
          <ul>
            <li>To create and manage your account</li>
            <li>To personalise your feed based on your dish preferences</li>
            <li>To show restaurant distances and nearby recommendations</li>
            <li>To display your public profile, reviews, and sporks to other users</li>
            <li>To send you OTP verification codes via SMS (Twilio)</li>
            <li>To detect and prevent spam, abuse, and policy violations</li>
            <li>To find and fix crashes and bugs</li>
            <li>To understand how the app is used and to spot problems early</li>
            <li>To improve and develop SporkIt features</li>
          </ul>

          <h2>3. What We Share</h2>
          <p>We do not sell your personal information. We share data only in the following circumstances:</p>
          <ul>
            <li><strong>Service providers</strong> — we use Supabase (database), Twilio (SMS), Bunny.net (video hosting), Sentry (crash and error reports, processed in the United States), Expo (push notifications and app updates), Google Firebase Cloud Messaging and Apple Push Notification service (push notification delivery), Vercel (website hosting), and Google (Places API) to operate the app and website. These providers process data on our behalf under strict agreements.</li>
            <li><strong>Public content</strong> — your username, profile photo, reviews, and sporks are visible to other SporkIt users. Videos you post are public by default.</li>
            <li><strong>Legal requirements</strong> — we may disclose information if required by law or to protect the safety of our users.</li>
          </ul>

          <h2>4. Your Phone Number</h2>
          <p>Your phone number is used solely for account verification. We never share your phone number with other users, advertisers, or third parties. It is stored securely and used only to send you OTP codes when you log in.</p>

          <h2>5. Location Data</h2>
          <p>Location access is optional. If granted, your device location is used in-session to show nearby restaurants and distances. We do not continuously track your location in the background. You can revoke location permission at any time in your device settings.</p>

          <h2>6. Content Moderation</h2>
          <p>You can report videos, reviews, restaurants and users inside the app, and you can block other users. Our team reviews reports and can remove content or accounts that break our rules.</p>

          <h2>7. Data Retention</h2>
          <p>We keep your account data for as long as your account is active. When you delete your account in the app, your profile, phone number, sporks, saved places, reviews, videos, photos and dish preferences are deleted straight away. If you ask by email instead, we delete them within 30 days. Encrypted backups are removed within 30 days. Reports about rule-breaking content may be kept without your profile details.</p>

          <h2>8. Your Rights</h2>
          <p>You have the right to:</p>
          <ul>
            <li>Access the personal data we hold about you</li>
            <li>Request correction of inaccurate data</li>
            <li>Request deletion of your account and personal data (<a href="https://sporkitapp.com/delete-account">sporkitapp.com/delete-account</a>)</li>
            <li>Withdraw location permission at any time</li>
          </ul>
          <p>To exercise these rights, contact us at <a href="mailto:contact@sporkitapp.com">contact@sporkitapp.com</a>.</p>

          <h2>9. Children</h2>
          <p>SporkIt is not intended for users under the age of 18. We do not knowingly collect personal information from children. If you believe a child has provided us with personal data, please contact us and we will delete it promptly.</p>

          <h2>10. Changes to This Policy</h2>
          <p>We may update this Privacy Policy from time to time. When we do, we will update the date at the top of this page. Continued use of SporkIt after changes constitutes acceptance of the updated policy.</p>

          <h2>11. Contact</h2>
          <p>If you have questions about this Privacy Policy, contact us at <a href="mailto:contact@sporkitapp.com">contact@sporkitapp.com</a>.</p>
          <p>SporkIt is operated by Zak Sanguanshua, Bangkok, Thailand.</p>

        </div>
        <SiteFooter narrow={680} langLink={false} />
      </body>
    </html>
  )
}
