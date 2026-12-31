import type { Metadata } from "next"
import { A, Email, LegalPage, type LegalSection } from "@/components/site/legal"

export const metadata: Metadata = {
  title: "Terms of Service | OSHunt",
  description: "The rules for using OSHunt: your account, what the results mean, fair use, donations and liability.",
}

const SECTIONS: LegalSection[] = [
  {
    id: "about",
    title: "About OSHunt",
    body: (
      <>
        <p>
          OSHunt helps developers find open source projects and issues. It has four tools, Discovery, Trending, Hunt and GitLense, plus Bookmarks and a usage Dashboard for your account.
        </p>
        <p>
          OSHunt is an independent project. It is not affiliated with or endorsed by GitHub, Google, or any open source project it shows. It is free, and it is still changing. Features can change or stop.
        </p>
      </>
    ),
  },
  {
    id: "account",
    title: "Your account",
    body: (
      <p>
        You must be at least 13 years old. If you are under 18, or not yet old enough to accept a contract where you live, a parent or guardian has to agree to these terms for you. You can sign up with an email address or sign in with GitHub or Google. Keep your sign-in details safe and your information accurate. You are responsible for what happens under your account. If you think it has been compromised, tell us at <Email />.
      </p>
    ),
  },
  {
    id: "results",
    title: "Results are suggestions",
    body: (
      <>
        <p>
          What OSHunt shows comes from public GitHub data and AI models. It can be incomplete, out of date or wrong. That includes issue matches, merge odds, bounty amounts and GitLense briefings. Merge odds are an estimate from a repository&apos;s recent pull requests.
        </p>
        <p>
          Bounties are offered by third parties. OSHunt does not offer, pay, hold or check them. Before you start work, read the issue and the project&apos;s contributing guide. We cannot promise that an issue is still open or unclaimed, that a maintainer will accept your work, or that a bounty will be paid.
        </p>
      </>
    ),
  },
  {
    id: "use",
    title: "Acceptable use",
    body: (
      <>
        <p>Open source runs on volunteers&apos; time. When you use OSHunt, you agree not to:</p>
        <ul>
          <li>Break the law or infringe anyone&apos;s rights.</li>
          <li>Scrape or bulk-download OSHunt data, or use automated tools to access it, except through pages we provide.</li>
          <li>Probe, test or attack the security of OSHunt, or get in the way of other people using it.</li>
          <li>Impersonate someone else, or misrepresent your skills, contributions or affiliations.</li>
          <li>Fake or farm contributions, for example by opening spam pull requests or claiming issues you do not intend to work on.</li>
          <li>Harass maintainers or other contributors, or send spam, malware or unlawful content.</li>
        </ul>
        <p>Being shown an issue is not permission to skip a project&apos;s own rules. Follow each repository&apos;s contributing guide and code of conduct.</p>
      </>
    ),
  },
  {
    id: "limits",
    title: "Usage limits",
    body: (
      <p>
        Free accounts have daily limits on GitHub reads and AI messages, and a short limit on how fast you can send requests. Your <A href="/dashboard">dashboard</A> shows them. We can change the limits, and requests over a limit may be refused. Please do not try to get around them, for example with extra accounts or automated tools.
      </p>
    ),
  },
  {
    id: "content",
    title: "Your code and content",
    body: (
      <>
        <p>
          You keep ownership of your code and of what you save on OSHunt. OSHunt claims no rights over them, and uses what you save, such as bookmarks, only to run the features for you. GitLense reads public repository content to answer your questions. That content belongs to its owners and stays under their licenses.
        </p>
        <p>
          If you think something shown on OSHunt infringes your rights or should not be shown, email <Email /> with the link and the reason. We will review it and remove it where we should.
        </p>
      </>
    ),
  },
  {
    id: "ours",
    title: "Our property",
    body: (
      <p>
        The OSHunt name, logo, interface and original content belong to OSHunt. These terms let you use the service. They do not transfer ownership. If you send us feedback, we may use it without owing you anything.
      </p>
    ),
  },
  {
    id: "third-party",
    title: "Other services",
    body: (
      <p>
        OSHunt depends on services we do not run, including GitHub, Google, AI model providers and our host. It also links to projects we do not control. Their own terms and policies apply when you use them, and we are not responsible for their content or availability. The <A href="/privacy">Privacy Policy</A> lists who handles your data.
      </p>
    ),
  },
  {
    id: "donations",
    title: "Donations",
    body: (
      <p>
        OSHunt is free. Donations through Buy Me a Coffee are voluntary gifts. They are not a purchase, and they do not create a right to any feature, limit or support. Buy Me a Coffee handles the payment under its own terms. If we ever add paid plans, we will update these terms first. See <A href="/coffee">Buy me a coffee</A>.
      </p>
    ),
  },
  {
    id: "ending",
    title: "Ending your use",
    body: (
      <>
        <p>
          You can stop using OSHunt at any time. To delete your account, email <Email /> from the address on the account.
        </p>
        <p>
          We may suspend or end access if you break these terms, put the service or other people at risk, or the law requires it. Where it is reasonable, we will say why first. Parts of these terms that should reasonably survive, such as ownership, disclaimers, liability and governing law, continue after your access ends.
        </p>
      </>
    ),
  },
  {
    id: "availability",
    title: "Availability and changes",
    body: (
      <p>
        We work to keep OSHunt running, but we cannot promise it will always be available or free of errors. We may add, change or remove features, and run maintenance without notice.
      </p>
    ),
  },
  {
    id: "disclaimers",
    title: "Disclaimers",
    body: (
      <p>
        To the extent the law allows, OSHunt is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo;, without warranties of any kind. We do not promise that results will be accurate, that issues will be available, or that using OSHunt will lead to a merged contribution, a job or any other result.
      </p>
    ),
  },
  {
    id: "liability",
    title: "Liability",
    body: (
      <>
        <p>
          To the extent the law allows, OSHunt and the people behind it are not liable for indirect, incidental or consequential damages, or for lost profits, data or opportunities, arising from your use of the service. Our total liability for any claim is limited to the amount you paid OSHunt in the twelve months before the claim. Because OSHunt is free, that is zero.
        </p>
        <p>
          If your breach of these terms leads to a claim against OSHunt, you agree to cover the reasonable costs we incur, to the extent the law allows. Nothing here limits liability that cannot legally be limited, or rights you have under consumer protection law.
        </p>
      </>
    ),
  },
  {
    id: "changes",
    title: "Changes to these terms",
    body: (
      <p>
        We may update these terms. The date at the top shows the latest version. If a change significantly affects you, we will tell signed-in users by email or with a notice on the site. If you keep using OSHunt after a change takes effect, you accept the updated terms.
      </p>
    ),
  },
  {
    id: "law",
    title: "Governing law and contact",
    body: (
      <>
        <p>
          These terms are governed by the laws of India. Disputes that cannot be settled directly are subject to the courts of Bhopal, Madhya Pradesh. If part of these terms is unenforceable, the rest stays in effect. Not enforcing a right does not waive it. You cannot transfer your rights under these terms. We may transfer ours as part of a merger or sale. These terms and the Privacy Policy are the whole agreement between you and OSHunt.
        </p>
        <p>
          Questions: <Email />. Before taking anything formal, please email us first. Most things are quicker to settle in a conversation.
        </p>
      </>
    ),
  },
]

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      updated="December 22, 2027"
      intro={
        <p>
          These terms are the agreement between you and OSHunt. By creating an account or using OSHunt, you accept them and the <A href="/privacy">Privacy Policy</A>. If you do not agree, please do not use OSHunt.
        </p>
      }
      summary={[
        "OSHunt is free, independent and not affiliated with GitHub. Features can change or stop.",
        "Results are suggestions. Issue matches, merge odds, bounty amounts and AI briefings can be wrong, so check the issue and the project's rules before you start.",
        "Bounties come from third parties. OSHunt does not offer, hold, pay or check them.",
        "Be fair: no scraping, no spam pull requests and no getting around the usage limits.",
        "You keep ownership of your code and what you save. Donations are voluntary gifts, not a purchase.",
      ]}
      sections={SECTIONS}
      related={{ href: "/privacy", label: "Read the Privacy Policy" }}
    />
  )
}