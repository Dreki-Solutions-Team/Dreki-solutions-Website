import type { Metadata } from "next";
import Link from "next/link";
import { metadataFromRegistry } from "../content-registry";

export const metadata: Metadata = metadataFromRegistry("/terms");

export default function TermsPage() {
  return (
    <main className="page-main legal-page" id="main">
      <section className="page-section legal-section" aria-labelledby="terms-title">
        <article className="legal-document">
          <p className="eyebrow">Dreki Solutions LLC</p>
          <h1 id="terms-title">Terms and Conditions</h1>
          <p className="legal-effective">Effective: October 10, 2026</p>
          <p>These terms cover use of the Dreki Solutions LLC website and requests for a free digital presence audit. Our <Link href="/privacy">Privacy Policy</Link> explains how we handle your information.</p>

          <section aria-labelledby="terms-audit">
            <h2 id="terms-audit">Free audit requests</h2>
            <p>The digital presence audit is free to request and does not require a purchase. Submit accurate information for a business you own or are authorized to represent. We use your details to review and respond to your request. Submitting a request does not create a paid service agreement or a commitment to buy.</p>
            <p>Audit observations are general business information. They do not guarantee search rankings, traffic, leads, sales, or other results. Any paid work requires a separate agreed scope.</p>
          </section>

          <section aria-labelledby="terms-use">
            <h2 id="terms-use">Website use</h2>
            <p>Do not submit false information, impersonate others, abuse the form, or interfere with the website. Dreki&apos;s original website content, branding, and demonstration materials remain the property of Dreki Solutions LLC unless otherwise identified.</p>
            <p>We may update these terms and will identify the effective date on this page. Questions about these terms can be sent to <a href="mailto:brett@dreki-solutions.com">brett@dreki-solutions.com</a>.</p>
          </section>
        </article>
      </section>
    </main>
  );
}
