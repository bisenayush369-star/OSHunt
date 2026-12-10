import type { Metadata } from "next"
import { A, Email, LegalPage, type LegalSection } from "@/components/site/legal"

export const metadata: Metadata = {
  title: "Privacy Policy | OSHunt",
  description: "What OSHunt collects, why, who else handles it, and what you can ask us to do.",
}

const SECTIONS: LegalSection[] = [
  {
    id: "collect",
    title: "What we collect",
    body: (
      <>
        <ul>
          <li>
            <strong>Account details.</strong> If you sign up with an email address, we store your name, your email and a hash of your password. Your password itself is never stored. If you sign in with GitHub or Google, we receive your name, email address and profile picture from them, and your username from GitHub. We never see your GitHub or Google password.
          </li>
          <li>
            <strong>Sign-in tokens.</strong> We store the tokens GitHub and Google give us for your account. GitHub tokens are stored encrypted and are used to make GitHub requests on your behalf.
          </li>
          <li>
            <strong>What you save and choose.</strong> Your bookmarks, and the preferences you set when you start, such as your languages.
          </li>
          <li>
            <strong>Usage counts.</strong> How many GitHub reads and AI messages you have used today, so the daily limits can be enforced.
          </li>
          <li>
            <strong>Technical data.</strong> Your IP address and request details, used to rate limit requests and block abuse. Our host also keeps ordinary server logs.
          </li>
          <li>
            <strong>Messages to us.</strong> If you use the contact form, your name, email address and message are sent to our inbox by email.
          </li>
        </ul>
        <p>We do not collect payment details. Donations are handled by Buy Me a Coffee.</p>
      </>
    ),
  },
  {
    id: "use",
    title: "How we use it",
    body: (
      <p>
        To sign you in and keep you signed in. To run the features: matching issues and repositories, saving bookmarks and enforcing usage limits. To keep OSHunt secure and fair, for example by rate limiting and blocking abuse. To answer your messages. We do not show ads, we do not build advertising profiles, and we do not sell your data.
      </p>
    ),
  },
  {
    id: "sign-in",
    title: "GitHub and Google sign-in",
    body: (
      <>
        <p>
          We ask GitHub for your basic profile and email address only. We do not ask for access to your private repositories, and we cannot change anything in your GitHub account. Google gives us your name, email address and picture.
        </p>
        <p>
          You can remove OSHunt&apos;s access at any time: in GitHub under Settings, Applications, and in Google under the security settings of your account. Removing access does not delete your OSHunt account.
        </p>
      </>
    ),
  },
  {
    id: "ai",
    title: "AI features",
    body: (
      <>
        <p>
          Discovery, Hunt (proposal drafts) and GitLense use AI language models. To answer, OSHunt sends the text involved to a model provider: what you type, plus public repository and issue content from GitHub. We choose between providers automatically, based on availability. Providers we may use include Google (Gemini), Anthropic, Cohere, Groq, OpenRouter, Mistral, NVIDIA, Meta, Cloudflare, Hugging Face, GitHub Models, Z.ai, DeepSeek, SiliconFlow and Aion Labs.
        </p>
        <p>
          Each provider handles the text under its own terms and in its own regions, which can be outside India. Please do not type passwords, private code or other people&apos;s personal data into the AI features. Some results are cached, so the same repository does not have to be analysed twice.
        </p>
      </>
    ),
  },
  {
    id: "cookies",
    title: "Cookies and browser storage",
    body: (
      <>
        <p>
          OSHunt sets a session cookie to keep you signed in, and a security cookie that protects the sign-in forms. Both are needed for the site to work. It also keeps small items in your browser&apos;s storage, such as cached results and your progress through a guide, to save requests. These stay on your device.
        </p>
        <p>
          OSHunt does not use advertising cookies or third-party analytics scripts. You can block cookies in your browser, but then you will not be able to sign in.
        </p>
      </>
    ),
  },
  {
    id: "others",
    title: "Who else handles your data",
    body: (
      <>
        <ul>
          <li>
            <strong>Netlify</strong> hosts the site and keeps server logs.
          </li>
          <li>
            <strong>A managed PostgreSQL database</strong> holds account data, bookmarks and usage counts.
          </li>
          <li>
            <strong>Upstash</strong> holds short-lived counters used for rate limiting.
          </li>
          <li>
            <strong>Resend</strong> delivers contact form messages to our inbox.
          </li>
          <li>
            <strong>GitHub and Google</strong> for sign-in, GitHub for public repository data, and the AI providers listed above.
          </li>
          <li>
            <strong>Google Fonts</strong> serves our typeface. Your browser requests it from Google, which sees your IP address.
          </li>
          <li>
            <strong>Buy Me a Coffee</strong>, only if you choose to donate. They handle the payment under their own policy.
          </li>
        </ul>
        <p>Each of them handles data under its own policy. We do not use advertising or data broker services.</p>
      </>
    ),
  },
  {
    id: "security",
    title: "Security",
    body: (
      <p>
        OSHunt is served over HTTPS. Passwords are stored as salted hashes and GitHub tokens are stored encrypted. Sign-in and API requests are rate limited. We keep an account status and a record of admin actions so we can investigate abuse and block it. No service is perfectly secure. If a breach affects your data, we will tell you as the law requires.
      </p>
    ),
  },
  {
    id: "keep",
    title: "How long we keep it",
    body: (
      <p>
        We keep your account data until you delete your account. Usage counts and cached results are kept only as long as they are needed to run the features. After you delete your account, copies in backups held by our database provider remain until those backups expire.
      </p>
    ),
  },
  {
    id: "rights",
    title: "Your choices",
    body: (
      <>
        <p>
          You can ask us for a copy of your data, ask us to correct it, or ask us to delete your account and the data attached to it. Email <Email /> from the address on your account. We aim to reply within a week.
        </p>
        <p>
          Depending on where you live, for example under the GDPR or India&apos;s Digital Personal Data Protection Act, 2023, you may have further rights. We will honor them where they apply.
        </p>
      </>
    ),
  },
  {
    id: "children",
    title: "Children",
    body: (
      <p>
        OSHunt is not meant for children under 13, and we do not knowingly collect their data. If you think a child has an account, email us and we will delete it.
      </p>
    ),
  },
  {
    id: "changes",
    title: "Changes",
    body: (
      <p>
        When this policy changes, we update this page and the date at the top. If a change affects how your data is used in a significant way, we will tell signed-in users by email or with a notice on the site.
      </p>
    ),
  },
  {
    id: "contact",
    title: "Contact and governing law",
    body: (
      <>
        <p>
          Questions or requests about your data: <Email />.
        </p>
        <p>
          This policy is governed by the laws of India. Disputes that cannot be settled directly are subject to the courts of Bhopal, Madhya Pradesh. See also the <A href="/terms">Terms of Service</A>.
        </p>
      </>
    ),
  },
]

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      updated="December 6, 2026"
      intro={
        <>
          <p>
            This policy explains what OSHunt collects when you use it, why, who else handles it, and what you can ask us to do. OSHunt is a free tool for finding open source projects and issues. We collect what is needed to run it.
          </p>
          <p>OSHunt is operated from India and lives at oshunt.in.</p>
        </>
      }
      sections={SECTIONS}
    />
  )
}