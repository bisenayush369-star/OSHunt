import { Fragment, type CSSProperties } from "react";
import type { Metadata, ResolvingMetadata } from "next";
import Link from "next/link";
import Navbar from "@/components/ui/Navbar";
import { Backdrop } from "@/components/contact/backdrop";
import { ContactChannels } from "@/components/contact/contact-channels";
import { ContactForm } from "@/components/contact/contact-form";
import { CONTACT, SITE_URL } from "@/lib/contact";
import "./contact.css";

const TITLE = "Contact OSHunt";
const DESCRIPTION =
  "Send OSHunt a question, a bug report or a feature idea. We reply by email.";
const HEADLINE = [
  { id: "send", word: "Send" },
  { id: "us", word: "us" },
  { id: "first-a", word: "a" },
  { id: "question", word: "question," },
  { id: "second-a", word: "a" },
  { id: "bug", word: "bug" },
  { id: "or", word: "or" },
  { id: "an", word: "an" },
  { id: "idea", word: "idea" },
] as const;

// A page that sets its own openGraph replaces the parent's, image included. The share image from app/opengraph-image.tsx is
// passed on here, so a link to this page keeps its preview.
export async function generateMetadata(_props: unknown, parent: ResolvingMetadata): Promise<Metadata> {
  const { openGraph, twitter } = await parent;
  return {
    title: { absolute: TITLE },
    description: DESCRIPTION,
    alternates: { canonical: `${SITE_URL}/contact` },
    openGraph: {
      type: "website",
      siteName: "OSHunt",
      title: TITLE,
      description: DESCRIPTION,
      url: `${SITE_URL}/contact`,
      images: openGraph?.images,
    },
    twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: twitter?.images },
  };
}

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "ContactPage",
  name: TITLE,
  url: `${SITE_URL}/contact`,
  description: DESCRIPTION,
  mainEntity: { "@type": "Organization", name: "OSHunt", url: SITE_URL, email: CONTACT.email },
};

const step = (index: number) => ({ "--i": index }) as CSSProperties;

export default function ContactPage() {
  return (
    <>
    <Navbar />
    <div className="oh-contact os-sans relative isolate">
      <Backdrop />

      <main id="main" tabIndex={-1} className="os-wrap max-w-[1080px] pb-24 pt-10 focus:outline-none sm:pt-14">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
        />

        <header className="max-w-2xl">
          <nav aria-label="Breadcrumb" style={step(0)} className="oh-enter font-mono text-xs text-(--oh-muted)">
            <ol className="flex items-center gap-2">
              <li>
                <Link
                  href="/"
                  className="-mx-1 -my-4 inline-block rounded-sm px-1 py-4 underline-offset-4 outline-hidden transition-colors hover:text-(--oh-strong) hover:underline focus-visible:ring-2 focus-visible:ring-(--oh-accent)"
                >
                  oshunt
                </Link>
              </li>
              <li aria-hidden="true">/</li>
              <li aria-current="page" className="text-(--oh-strong)">
                contact
              </li>
            </ol>
          </nav>
          <h1 className="os-display mt-4 text-[28px] leading-[1.15] text-(--oh-strong) sm:text-[34px]">
            {HEADLINE.map((item, index) => (
              <Fragment key={item.id}>
                <span className="oh-word-clip">
                  <span style={step(index)} className="oh-word">
                    {item.word}
                  </span>
                </span>
                {index < HEADLINE.length - 1 ? " " : null}
              </Fragment>
            ))}
          </h1>
          <p style={step(4)} className="oh-enter mt-3 text-pretty text-[15px] leading-[1.7] text-(--oh-soft)">
            Pick a topic, write a few lines, and we’ll reply by email.
          </p>
        </header>

        <div className="mt-8 grid items-start gap-8 lg:mt-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-10">
          <div style={step(5)} className="oh-enter min-w-0">
            <ContactForm />
          </div>
          <ContactChannels />
        </div>

      </main>
    </div>
    </>
  );
}