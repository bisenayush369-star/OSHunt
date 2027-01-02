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
            <strong>Account details.</strong> If you sign up with an email address, we store your name, your email and a hash of your password. Your password itself is never stored. If you sign in with GitHub or Google, we receive your name, email address and profile picture from them, and your username from GitHub. We never see your GitHub or Google password. We also record when you last signed in.
          </li>
          <li>
            <strong>Sign-in tokens.</strong> We store the tokens GitHub and Google give us for your account. GitHub tokens are stored encrypted and are used to make GitHub requests on your behalf.
          </li>
          <li>
            <strong>What you save.</strong> Your bookmarks, including a copy of the details of each saved repository or issue.
          </li>
          <li>
            <strong>Welcome questions.</strong> Your first and last name, what you want to use OSHunt for, and whether you asked for OSHunt updates by email. The updates box is empty unless you tick it, and you can turn updates off by emailing us.
          </li>
          <li>
            <strong>Usage records.</strong> How many GitHub reads and AI messages you have used today, so the daily limits can be enforced. We also keep a technical log of requests to GitHub and to AI providers: the service or model, the time, whether it worked and how long it took. GitHub requests made for your account are linked to it, which can show which repository you opened. The log does not contain what you type into the AI features.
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
          Hunt (proposal drafts) and GitLense use AI language models. To answer, OSHunt sends the text involved to a model provider: what you type, plus public repository and issue content from GitHub. We choose between providers automatically, based on availability. Providers we may use include Google (Gemini), Anthropic, Cohere, Groq, OpenRouter, Mistral, NVIDIA, Meta, Cloudflare, Hugging Face, GitHub Models, Z.ai, DeepSeek, SiliconFlow and Aion Labs.
        </p>
        <p>
          Each provider handles the text under its own terms and in its own regions, which can be outside India. Please do not type passwords, private code or other people&apos;s personal data into the AI features. Some AI answers are cached for up to 30 days, so the same question does not have to be processed twice. They are stored under a one-way hash of the request, not under your account.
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
          OSHunt sets a session cookie to keep you signed in, a security cookie that protects the sign-in forms, and short-lived cookies while you sign in with GitHub or Google. They are needed for the site to work. If the site lets you save bookmarks without an account, it also sets a guest cookie, for up to 400 days, so they stay with your browser. It also keeps small items in your browser&apos;s storage, such as cached results, a copy of your bookmark list, your recent technology picks and your progress through a guide, to save requests. These stay on your device.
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
            <strong>Cloudflare</strong> hosts the site and keeps server logs.
          </li>
          <li>
            <strong>A managed PostgreSQL database</strong> holds account data, bookmarks and usage records.
          </li>
          <li>
            <strong>Upstash</strong> holds short-lived counters used for rate limiting.
          </li>
          <li>
            <strong>Resend</strong> delivers contact form messages to our inbox.
          </li>
          <li>
            <strong>Gmail</strong> sends password reset codes to your email address.
          </li>
          <li>
            <strong>GitHub and Google</strong> for sign-in, GitHub for public repository data, and the AI providers listed above. Your browser also loads profile pictures and some issue details straight from GitHub, which then sees your IP address.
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
        OSHunt is served over HTTPS. Passwords are stored as salted hashes and GitHub tokens are stored encrypted. Sign-in and API requests are rate limited. We keep an account status and a record of actions taken on accounts, so we can investigate abuse and block it. No service is perfectly secure. If a breach affects your data, we will tell you as the law requires.
      </p>
    ),
  },
  {
    id: "keep",
    title: "How long we keep it",
    body: (
      <p>
        We keep your account data until you ask us to delete your account. Daily counts and cached results are kept only as long as the features need them. The request log has no automatic expiry yet. When we delete your account, we also delete the log entries linked to it. Copies in backups held by our database provider remain until those backups expire.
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
        OSHunt is not meant for children under 13, and we do not knowingly collect their data. If you are under 18, use OSHunt only with your parent or guardian&apos;s permission. If you think a child under 13 has an account, email us and we will delete it.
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
      updated="December 22, 2026"
      intro={
        <>
          <p>
            This policy explains what OSHunt collects when you use it, why, who else handles it, and what you can ask us to do. OSHunt is a free tool for finding open source projects and issues. We collect what is needed to run it.
          </p>
          <p>OSHunt is operated from India and lives at oshunt.in.</p>
        </>
      }
      summary={[
        "We store your sign-in details, your answers to the welcome questions, your bookmarks and records of your usage. Passwords are stored only as hashes.",
        "We never see your GitHub or Google password, and we do not ask for access to your private repositories.",
        "Hunt and GitLense send text to AI model providers to answer you. Discovery and Trending do not use AI.",
        "No ads, no advertising cookies, no third-party analytics, and we do not sell your data.",
        "You can ask for a copy of your data or for your account to be deleted by emailing us.",
      ]}
      sections={SECTIONS}
      related={{ href: "/terms", label: "Read the Terms of Service" }}
    />
  )
}