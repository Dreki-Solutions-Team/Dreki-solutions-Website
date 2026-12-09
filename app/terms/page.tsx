import type { Metadata } from "next";
import Link from "next/link";
import { metadataFromRegistry } from "../content-registry";

export const metadata: Metadata = metadataFromRegistry("/terms");

export default function TermsPage() {
  return (
    <main className="page-main legal-page" id="main-content">
      <section
        className="page-section legal-section"
        aria-labelledby="terms-title"
      >
        <article className="legal-document">
          <p className="eyebrow">Dreki Solutions LLC</p>
          <h1 id="terms-title">Terms and Conditions</h1>
          <p className="legal-effective">Effective: December 8, 2026</p>
          <p>
            These terms cover use of the Dreki Solutions LLC website, requests
            for a free digital presence audit or free ad roadmap, our emails,
            paid services, and optional text messages. Our{" "}
            <Link href="/privacy">Privacy Policy</Link> explains how we handle
            your information.
          </p>

          <section aria-labelledby="terms-audit">
            <h2 id="terms-audit">Free audit requests</h2>
            <p>
              The digital presence audit is free to request and does not require
              a purchase. Submit accurate information for a business you own or
              are authorized to represent. We use your details to review and
              respond to your request. Submitting a request does not create a
              paid service agreement or a commitment to buy.
            </p>
            <p>
              Audit observations are general business information. They do not
              guarantee search rankings, traffic, leads, sales, or other
              results. Any paid work requires a separate agreed scope.
            </p>
          </section>

          <section aria-labelledby="terms-roadmap">
            <h2 id="terms-roadmap">Free ad roadmap</h2>
            <p>
              The 90-day ad roadmap is free and does not require a purchase or a
              call. You must be 18 or older and make marketing decisions for the
              business you describe. Submit accurate answers; the roadmap is
              only as specific as the information you give.
            </p>
            <p>
              The roadmap is drafted with an AI model from your answers and
              reviewed by Brett Moser before it is sent. It is general marketing
              guidance, not financial, legal, or regulatory advice. Targets in
              the roadmap are estimates, not guarantees. Results depend on your
              product, pricing, website, ad spend, and market. You may use your
              roadmap for your own business. Requesting a roadmap does not
              create a paid service agreement.
            </p>
          </section>

          <section aria-labelledby="terms-email">
            <h2 id="terms-email">Email communications</h2>
            <p>
              When you request a roadmap or audit, we email you what you asked
              for. If you also check the email consent box or subscribe to the
              Dreki Dispatch newsletter, we may send marketing emails about our
              services, tips, and offers. Every marketing email includes an
              unsubscribe link and our postal address. We honor unsubscribe
              requests within 10 business days. Unsubscribing does not stop
              emails needed to deliver something you requested or a service you
              bought.
            </p>
          </section>

          <section
            id="terms-paid-services"
            aria-labelledby="terms-services-title"
          >
            <h2 id="terms-services-title">
              Paid services and monthly commitments
            </h2>
            <p>
              The business brand kit is $1,500 one time for a logo, colors,
              type, and guidelines. Owner personal brand development is $750 one
              time for positioning and a profile overhaul. Select the service
              you intend to purchase. Brett will follow up by email to arrange
              the work.
            </p>
            <p>
              Social media marketing and the monthly content retainer are each
              $1,000 per month, billed monthly in advance. Each has an initial
              three-month commitment: three monthly payments, totaling $3,000
              before applicable tax. After the first three months, each
              subscription renews month to month until canceled.
            </p>
            <p>
              For social media marketing, choose one monthly option at checkout:
              30 static ad posts, or 20 posts and 8 videos. Content is posted
              after your approval.
            </p>
            <p>
              You may request cancellation at any time through{" "}
              <Link href="/billing">Manage billing</Link>. Cancellation takes
              effect no earlier than the end of the initial three-month
              commitment; after that, it takes effect at the end of the current
              paid monthly period. The confirmation shows your scheduled end
              date. Service and monthly billing continue until that date. For
              help, email{" "}
              <a href="mailto:brett@dreki-solutions.ai">
                brett@dreki-solutions.ai
              </a>
              .
            </p>
            <p>
              Stripe handles payment details. Applicable tax is displayed before
              payment. Checkout requires your agreement to these terms and the
              monthly commitment where applicable. An unpaid or failed payment
              does not by itself cancel the subscription or settle outstanding
              invoices.
            </p>
          </section>

          <section aria-labelledby="terms-food-makers">
            <h2 id="terms-food-makers">Meta ad management for food makers</h2>
            <p>
              This service includes 30 days of ad creative each month (static,
              carousel, commercial-style UGC spots, and short video) and
              management of your Meta ad campaigns.
            </p>
            <ul>
              <li>
                <strong>Founding pilot:</strong> the first 3 clients pay $750 per
                month for 90 days, with no minimum commitment.
              </li>
              <li>
                <strong>Standard:</strong> after the pilot, or for clients after
                the first 3, the fee is $1,000 per month, month to month, with
                no minimum commitment.
              </li>
              <li>
                <strong>Billing and cancellation:</strong> the fee is billed
                monthly in advance. Cancel any time by emailing{" "}
                <a href="mailto:brett@dreki-solutions.ai">
                  brett@dreki-solutions.ai
                </a>
                . Cancellation takes effect at the end of the current paid
                month.
              </li>
              <li>
                <strong>Ad spend:</strong> you pay Meta directly for ad spend.
                We recommend at least $500 per month. Ad spend is not included
                in our fee and is not refundable by Dreki Solutions.
              </li>
              <li>
                <strong>Your accounts:</strong> you own your Meta business
                portfolio, Page, Instagram account, ad account, pixel, and data.
                You grant Dreki partner access and can remove it at any time.
              </li>
              <li>
                <strong>Approval:</strong> ads run only after you approve them.
              </li>
              <li>
                <strong>Product claims:</strong> you are responsible for the
                accuracy of claims about your products. We will not publish
                health or nutrition claims your labeling does not support.
              </li>
              <li>
                <strong>No guarantee:</strong> we do not guarantee sales,
                revenue, return on ad spend, or customer counts.
              </li>
            </ul>
          </section>

          <section aria-labelledby="terms-sms">
            <h2 id="terms-sms">Dreki Solutions Service Notifications</h2>
            <p>
              Dreki Solutions LLC (&quot;Dreki Solutions&quot;) offers optional
              service text notifications for clients and sign-ups. These include
              opt-in confirmations, appointment reminders, order and waitlist
              updates, and status updates on client projects in production. No
              marketing or promotional texts are sent through this program.
            </p>
            <p>
              If you select the separate text-message consent checkbox, you
              authorize Dreki Solutions LLC to send recurring service texts to
              the number you provide for these purposes. Message frequency
              varies based on your requests and services. Msg &amp; data rates
              may apply.
            </p>
            <p>
              Text-message consent is optional and is not a condition of
              purchase or of requesting a free audit. Providing a phone number
              or agreeing to these Terms and the Privacy Policy does not by
              itself authorize texts. You must separately choose to receive text
              messages. The free ad roadmap does not include text messages.
            </p>
          </section>

          <section aria-labelledby="terms-stop">
            <h2 id="terms-stop">Help and opting out</h2>
            <p>
              <strong>Reply HELP for help.</strong> You can also contact{" "}
              <a href="mailto:brett@dreki-solutions.ai">
                brett@dreki-solutions.ai
              </a>{" "}
              or call <a href="tel:+15172157573">(517) 215-7573</a>.
            </p>
            <p>
              <strong>Reply STOP to opt out.</strong> You may receive a final
              message confirming your opt-out. No further program messages will
              be sent unless you opt in again. Opting out of texts does not
              cancel your audit request; you may continue communicating with us
              by email.
            </p>
            <p>
              Text delivery depends on your mobile carrier and network
              availability. Carriers are not liable for delayed or undelivered
              messages. You are responsible for any messaging or data charges
              imposed by your provider.
            </p>
          </section>

          <section aria-labelledby="terms-privacy">
            <h2 id="terms-privacy">Privacy and consent records</h2>
            <p>
              We retain your consent choices and the wording shown with your
              request. Mobile information and text-message opt-in data are not
              sold or shared with third parties or affiliates for marketing or
              promotional purposes. Service providers may process information to
              deliver services on our behalf. See the{" "}
              <Link href="/privacy">Privacy Policy</Link> for details and
              contact us to request access, correction, or deletion.
            </p>
          </section>

          <section aria-labelledby="terms-use">
            <h2 id="terms-use">Website use</h2>
            <p>
              Do not submit false information, impersonate others, abuse our
              forms, or interfere with the website. Dreki&apos;s original website
              content, branding, and demonstration materials remain the property
              of Dreki Solutions LLC unless otherwise identified.
            </p>
            <p>
              We may update these terms and will identify the effective date on
              this page. Questions about these terms can be sent to{" "}
              <a href="mailto:brett@dreki-solutions.ai">
                brett@dreki-solutions.ai
              </a>
              .
            </p>
          </section>
        </article>
      </section>
    </main>
  );
}
