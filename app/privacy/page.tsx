import type { Metadata } from "next";
import { metadataFromRegistry } from "../content-registry";

export const metadata: Metadata = metadataFromRegistry("/privacy");

export default function PrivacyPage() {
  return (
    <main className="page-main legal-page" id="main-content">
      <section
        className="page-section legal-section"
        aria-labelledby="privacy-title"
      >
        <article className="legal-document">
          <p className="eyebrow">Dreki Solutions LLC</p>
          <h1 id="privacy-title">Privacy Policy</h1>
          <p className="legal-effective">Effective: December 8, 2026</p>

          <p>
            Dreki Solutions LLC (&quot;we,&quot; &quot;us&quot;) operates
            dreki-solutions.ai and related internal software tools. This policy
            describes the information we handle, why we handle it, and the
            choices available to you.
          </p>

          <section aria-labelledby="privacy-website-title">
            <h2 id="privacy-website-title">Website inquiries</h2>
            <p>
              When the online inquiry form is active, we collect the information
              you choose to submit, including your name, work email, company,
              industry, area of interest, your message, timeline,
              optional phone number, and consent choices. We may also process
              the source page, limited campaign parameters in the page address,
              and your IP address as submission context and for abuse
              prevention.
            </p>
            <p>
              We use inquiry information to respond, evaluate whether Dreki may
              be a fit, arrange a strategy call, maintain business records, and
              protect the form. We do not sell personal information.
            </p>
          </section>

          <section aria-labelledby="privacy-roadmap-title">
            <h2 id="privacy-roadmap-title">Free ad roadmap survey</h2>
            <p>
              When you request a free 90-day ad roadmap, we collect your first
              name, business name, email address, website, and your survey
              answers. Answers may include what you make, how you find
              customers, your monthly revenue range, average order, margin, ad
              budget, what you have tried, and anything else you choose to tell
              us. We also record your consent choices and when you gave them.
            </p>
            <p>
              We use this information to build your roadmap, email it to you,
              follow up about our services, and improve the roadmap. Your
              answers are processed by Anthropic&apos;s Claude AI model to draft
              the roadmap, and Brett Moser reviews every roadmap before it is
              sent. Under Anthropic&apos;s commercial terms, Anthropic may not
              train its models on this content. We do not sell your survey
              answers or share them with other businesses for their marketing.
            </p>
            <p>
              The roadmap survey does not collect phone numbers or send text
              messages.
            </p>
          </section>

          <section aria-labelledby="privacy-newsletter-title">
            <h2 id="privacy-newsletter-title">Marketing emails</h2>
            <p>
              If you check the email consent box on the roadmap survey or
              subscribe to the Dreki Dispatch newsletter, we may send you
              marketing emails about our services, tips, and offers. We store
              your email address, signup date, and the consent wording you
              accepted. Email consent is separate from audit requests and
              text-message consent.
            </p>
            <p>
              Every marketing email includes our postal address and a link to
              unsubscribe. You can also unsubscribe by emailing{" "}
              <a href="mailto:brett@dreki-solutions.ai">
                brett@dreki-solutions.ai
              </a>
              . We honor unsubscribe requests within 10 business days.
              Unsubscribing from marketing emails does not stop emails needed to
              deliver a roadmap or service you requested.
            </p>
            <p>
              The private editorial area uses essential session cookies to
              verify the owner&apos;s sign-in. Draft articles and the subscriber
              list are accessible only to the signed-in owner.
            </p>
          </section>

          <section aria-labelledby="privacy-audit-title">
            <h2 id="privacy-audit-title">
              Free audit requests and text messages
            </h2>
            <p>
              For digital presence audit requests, we collect the owner&apos;s
              first and last name, email address, company name, city, state,
              phone number, text-message consent choice, and Terms and Privacy
              Policy agreement. Requests are sent through Resend to Dreki&apos;s
              business inbox so we can review and respond. We retain the consent
              wording, choice, request identifier, and email receipt time with
              the request. See the{" "}
              <a
                href="https://resend.com/legal/privacy-policy"
                target="_blank"
                rel="noreferrer"
              >
                Resend Privacy Policy
              </a>
              .
            </p>
            <p>
              Text-message consent is optional. Providing a phone number alone
              does not authorize text messages. If you opt in, Dreki Solutions
              LLC may send service texts: opt-in confirmations, appointment
              reminders, order and waitlist updates, and status updates on
              client projects in production. No marketing or promotional texts
              are sent through this program. Message frequency varies. Msg &amp;
              data rates may apply. Reply HELP for help. Reply STOP to opt out,
              or email brett@dreki-solutions.ai. Consent is not a condition of
              purchase. Mobile information and text-message opt-in data will not
              be shared with third parties or affiliates for marketing or
              promotional purposes. Service providers may process this
              information only to help deliver our services.
            </p>
            <p>
              We do not sell or share your SMS opt-in data or personal
              information with third parties for marketing purposes.
            </p>
            <p>
              Text-message opt-in data and consent are excluded from all other
              sharing described in this policy.
            </p>
            <p>
              Agreeing to our Terms and Privacy Policy does not authorize text
              messages. Text-message consent is collected separately. Read our{" "}
              <a href="/terms">Terms and Conditions</a> for the messaging
              program details.
            </p>
          </section>

          <section aria-labelledby="privacy-processors-title">
            <h2 id="privacy-processors-title">Service providers</h2>
            <p>
              Dreki uses HubSpot to receive and manage online inquiries. HubSpot
              processes submitted information on Dreki&apos;s behalf. Review the{" "}
              <a
                href="https://legal.hubspot.com/privacy-policy"
                rel="noreferrer"
                target="_blank"
              >
                HubSpot Privacy Policy
              </a>
              .
            </p>
            <p>
              Dreki uses Anthropic&apos;s Claude AI model to draft roadmaps from
              survey answers. Review the{" "}
              <a
                href="https://www.anthropic.com/legal/commercial-terms"
                rel="noreferrer"
                target="_blank"
              >
                Anthropic Commercial Terms
              </a>
              .
            </p>
            <p>
              Dreki uses ClickUp to store and manage roadmap survey answers.
              ClickUp processes this information on Dreki&apos;s behalf. Review
              the{" "}
              <a
                href="https://clickup.com/terms/privacy"
                rel="noreferrer"
                target="_blank"
              >
                ClickUp Privacy Policy
              </a>
              .
            </p>
            <p>
              Dreki uses Gmail to send roadmaps and marketing emails. Review the{" "}
              <a
                href="https://policies.google.com/privacy"
                rel="noreferrer"
                target="_blank"
              >
                Google Privacy Policy
              </a>
              .
            </p>
            <p>
              Dreki uses Cloudflare Turnstile to distinguish ordinary visitors
              from automated abuse. Turnstile processes technical signals for
              that security purpose. Review the{" "}
              <a
                href="https://www.cloudflare.com/turnstile-privacy-policy/"
                rel="noreferrer"
                target="_blank"
              >
                Cloudflare Turnstile Privacy Addendum
              </a>
              .
            </p>
          </section>

          <section aria-labelledby="privacy-analytics-title">
            <h2 id="privacy-analytics-title">Website analytics</h2>
            <p>
              Dreki uses Google Analytics to measure website visits and page
              usage. Google Analytics uses cookies and processes information
              about your browser, device, and interactions with the website.
              Review the{" "}
              <a
                href="https://policies.google.com/privacy"
                rel="noreferrer"
                target="_blank"
              >
                Google Privacy Policy
              </a>
              .
            </p>
            <p>
              When configured, Dreki uses Cloudflare Web Analytics for aggregate
              page-traffic and performance measurement. The service is designed
              without cookies or cross-site visitor tracking and does not
              receive information entered in our forms. Review the{" "}
              <a
                href="https://www.cloudflare.com/policies/privacy/"
                rel="noreferrer"
                target="_blank"
              >
                Cloudflare Privacy Policy
              </a>
              .
            </p>
          </section>

          <section aria-labelledby="privacy-retention-title">
            <h2 id="privacy-retention-title">Retention and requests</h2>
            <p>
              We keep inquiry, survey, and business records only as long as
              reasonably needed to respond, deliver a roadmap, manage a
              potential or active business relationship, meet legal
              obligations, and resolve disputes. We keep a record of unsubscribe
              requests so we do not email you again. You may ask to access,
              correct, or delete information you submitted by using the contact
              address below. Some records may be retained when required for
              legal, security, or legitimate business-record purposes.
            </p>
          </section>

          <section aria-labelledby="privacy-youtube-title">
            <h2 id="privacy-youtube-title">YouTube API Services</h2>
            <p>
              Our internal publishing tools use YouTube API Services to upload
              and manage content exclusively on our own YouTube channel. By
              using YouTube functionality through our tools, users agree to the{" "}
              <a
                href="https://www.youtube.com/t/terms"
                rel="noreferrer"
                target="_blank"
              >
                YouTube Terms of Service
              </a>
              . The{" "}
              <a
                href="https://policies.google.com/privacy"
                rel="noreferrer"
                target="_blank"
              >
                Google Privacy Policy
              </a>{" "}
              applies to Google&apos;s handling of that data.
            </p>
            <p>
              Our API client is an internal, single-user tool operated by the
              channel owner. It does not access, collect, or store personal data
              belonging to any third-party YouTube user. The only Google data it
              stores is the owner&apos;s own authorization credential, kept in
              secured credential storage and used solely to publish to our own
              channel. It does not use cookies and serves no advertising.
            </p>
            <p>
              Access granted to our API client can be revoked at any time via
              the{" "}
              <a
                href="https://security.google.com/settings/security/permissions"
                rel="noreferrer"
                target="_blank"
              >
                Google security settings page
              </a>
              .
            </p>
          </section>

          <section aria-labelledby="privacy-contact-title">
            <h2 id="privacy-contact-title">Contact</h2>
            <p>
              <a href="mailto:brett@dreki-solutions.ai">
                brett@dreki-solutions.ai
              </a>
            </p>
          </section>
        </article>
      </section>
    </main>
  );
}
