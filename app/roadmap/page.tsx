import type { Metadata } from "next";
import Link from "next/link";
import { metadataFromRegistry } from "../content-registry";
import styles from "./roadmap.module.css";

export const metadata: Metadata = metadataFromRegistry("/roadmap");

const steps = [
  ["Answer 14 questions.", "About 8 to 12 minutes on your phone."],
  ["Brett's ad agent builds your roadmap.", "Brett reviews it before it goes out."],
  ["It lands in your inbox.", "Within 24 hours."],
] as const;

const contents = [
  ["Your 90-Day Target", "new customers per month to aim for, from your revenue, average order and ad budget."],
  ["Your One Leak", "the single biggest thing costing you customers right now."],
  ["Your Ad Math", "what a new customer can cost you in ads and still pay back."],
  ["Your Hero Product", "which product leads your ads, and what to pull back on."],
  ["Your First 3 Moves", "three steps, in order, matched to where you are."],
  ["Your 90-Day Sequence", "week by week, with a checkpoint every 30 days."],
  ["The Mistake to Skip", "the one move most likely to waste your money, based on what you've tried."],
] as const;

const outcomes = [
  "I finally know what to fix first.",
  "I know what I can pay for a customer and still make money.",
  "I know which product to put my ad money behind.",
  "I have a plan for the next 90 days, not another list of tips.",
  "I stop throwing money at boosted posts.",
] as const;

const differences = [
  ["It uses your numbers.", "A chatbot gives every snack maker the same tips. This runs your revenue, average order and ad budget through the Ad Math."],
  ["It picks one leak, not twenty tips.", "The Storefront Check finds the one thing costing you most and puts it first."],
  ["It follows a set order.", "Storefront Check, Hero Pick, 30-Day Batch, Test Launch, Weekly Cut, Second Bite, Storefront Fix. Every roadmap starts where you are in that order."],
  ["It knows when to say stop.", "If your site can't take an order, it tells you to fix that before you spend a dollar on ads."],
  ["A person checks it.", "Brett reviews every roadmap before it goes out."],
] as const;

const forYou = [
  "You make sauce, seasoning, jerky, nuts, popcorn or another snack in small batches",
  "You do $10K to $50K a month",
  "You sell online and in retail",
  "You want new customers, not just likes",
] as const;

const notForYou = [
  "You haven't launched yet",
  "You run a restaurant",
  "You're a distributor or co-packer",
  "You're under $10K a month",
] as const;

const faqs = [
  ["Why is this free?", "It's how I meet makers worth working with. Some will want help running the plan. Most won't, and that's fine. The roadmap is yours either way."],
  ["How is it personalized?", "It's built from your answers: your revenue, average order, ad budget, best seller and what you've already tried. Two makers with different numbers get different roadmaps."],
  ["How long does it take?", "About 8 to 12 minutes to fill out on a phone. Your roadmap arrives by email within 24 hours."],
  ["Is it AI?", "Yes, in part. An AI agent drafts your roadmap from my playbook and your answers. I review every one before it goes out."],
  ["What if my answers are vague?", "Then your roadmap will be too. It'll still arrive, but it will read like general advice. The specific stuff (\"I boosted 5 posts at $20 each\") is what makes it yours."],
  ["What's the catch?", "Here's the honest part. I sell a done-for-you service: 30 days of ads a month plus Meta ad management. Your roadmap ends with a link to book a 15-minute call if you want me to run it. The first 3 makers get founding pilot pricing: $750 a month for 90 days, no minimum. After that it's $1,000 a month, no minimum. You pay Meta for ad spend directly, $500 or more a month. If you'd rather run the plan yourself, go for it."],
  ["Do I need to be running ads already?", "No. If you're at $0, your roadmap shows what a small first test looks like. To work with me on the paid service, plan on $500 or more a month going to Meta."],
  ["Do you guarantee results?", "No. Nobody honest can. Your roadmap gives you targets based on your numbers. What happens depends on your product, your price, your site and your ad spend."],
] as const;

function StartButton({ id }: { id: string }) {
  return (
    <div className={styles.ctaGroup}>
      <Link id={id} className={`button button-primary ${styles.cta}`} href="/roadmap/start">
        Build My Free Roadmap<span aria-hidden="true">↗</span>
      </Link>
      <p className={styles.ctaNote}>About 8 to 12 minutes. No call. No credit card.</p>
    </div>
  );
}

export default function RoadmapLandingPage() {
  return (
    <main className={`page-main ${styles.page}`} id="main-content">
      <section className={styles.hero} aria-labelledby="roadmap-title">
        <p className="eyebrow">For small-batch snack makers doing $10K to $50K a month</p>
        <h1 id="roadmap-title" className={styles.heroTitle}>
          <span>Your posts aren&apos;t the problem. Nobody&apos;s seeing them.</span>{" "}
          <em>Get a free 90-day ad roadmap built from your numbers.</em>
        </h1>
        <p className={styles.lede}>
          Answer 14 questions about your brand. Brett&apos;s ad agent builds a 90-day Meta ad plan
          from your numbers: your target, your ad math, your hero product and your first 3 moves.
          Brett reviews every one before it goes out.
        </p>
        <StartButton id="roadmap-start-top" />
      </section>

      <section className={styles.section} aria-labelledby="how-title">
        <h2 id="how-title">How it works</h2>
        <ol className={styles.steps}>
          {steps.map(([title, body], index) => (
            <li key={title}>
              <span className={styles.number}>{String(index + 1).padStart(2, "0")}</span>
              <div>
                <h3>{title}</h3>
                <p>{body}</p>
              </div>
            </li>
          ))}
        </ol>
        <figure className={styles.example}>
          <figcaption>What a good answer looks like:</figcaption>
          <blockquote>
            &ldquo;Boosted <span className={styles.mono}>5</span> posts at{" "}
            <span className={styles.mono}>$20</span> each last summer. Got likes, no orders. Paid a
            freelancer <span className={styles.mono}>$300</span> for posts that didn&apos;t fit our
            brand.&rdquo;
          </blockquote>
          <p>That answer tells us what to skip. Vague answers get vague roadmaps.</p>
        </figure>
      </section>

      <section className={styles.section} aria-labelledby="contents-title">
        <h2 id="contents-title">What&apos;s in your roadmap</h2>
        <ol className={styles.contents}>
          {contents.map(([title, body], index) => (
            <li key={title}>
              <span className={styles.number}>{index + 1}</span>
              <p>
                <strong>{`${title}:`}</strong> {body}
              </p>
            </li>
          ))}
        </ol>
      </section>

      <section className={styles.section} aria-labelledby="outcomes-title">
        <h2 id="outcomes-title">What that gets you</h2>
        <ul className={styles.quotes}>
          {outcomes.map((line) => (
            <li key={line}>&ldquo;{line}&rdquo;</li>
          ))}
        </ul>
      </section>

      <section className={styles.section} aria-labelledby="agent-title">
        <h2 id="agent-title">What is Brett&apos;s ad agent?</h2>
        <p className={styles.body}>
          It&apos;s an AI agent that runs on Brett&apos;s playbook, built from{" "}
          <span className={styles.mono}>150</span> business audits and{" "}
          <span className={styles.mono}>200</span> ads produced. It reads your answers and drafts
          your roadmap. Brett checks it.
        </p>
        <p className={styles.body}>How it&apos;s different from asking a chatbot:</p>
        <ol className={styles.differences}>
          {differences.map(([title, body], index) => (
            <li key={title}>
              <span className={styles.number}>{index + 1}</span>
              <p>
                <strong>{title}</strong> {body}
              </p>
            </li>
          ))}
        </ol>
      </section>

      <section className={`${styles.section} ${styles.fit}`} aria-labelledby="fit-title">
        <h2 id="fit-title" className={styles.srOnly}>Who it&apos;s for</h2>
        <div>
          <h3>For you if:</h3>
          <ul>{forYou.map((line) => <li key={line}>{line}</li>)}</ul>
        </div>
        <div>
          <h3>Not for you if:</h3>
          <ul>{notForYou.map((line) => <li key={line}>{line}</li>)}</ul>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="about-title">
        <h2 id="about-title">About Brett</h2>
        <p className={styles.body}>
          I&apos;m Brett Moser, founder of Dreki Solutions. I spent{" "}
          <span className={styles.mono}>6</span> years in the Army as a helicopter mechanic, and
          I&apos;ve worked on aircraft for <span className={styles.mono}>30</span> years. That work
          teaches you one thing: find what&apos;s broken, fix it in the right order, check your
          work. I run marketing the same way. Dreki is a certified Service-Disabled Veteran-Owned
          Small Business. I&apos;ve run <span className={styles.mono}>150</span> audits on small
          businesses, produced <span className={styles.mono}>200</span> ads, and I work with a
          Michigan small-batch sauce and spice maker. I built this roadmap because most small
          makers don&apos;t need more posts. They need someone to look at their numbers and show
          them where the money&apos;s leaking.
        </p>
      </section>

      <section className={styles.section} aria-labelledby="faq-title">
        <h2 id="faq-title">FAQ</h2>
        <div className={styles.faq}>
          {faqs.map(([question, answer]) => (
            <details key={question}>
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className={`${styles.section} ${styles.closing}`} aria-labelledby="closing-title">
        <h2 id="closing-title">Two ways this goes.</h2>
        <p>You keep posting, hit boost now and then, and hope the right people see it.</p>
        <p>
          Or you take <span className={styles.mono}>10</span> minutes, answer{" "}
          <span className={styles.mono}>14</span> questions, and get a{" "}
          <span className={styles.mono}>90</span>-day plan built from your own numbers.
        </p>
        <StartButton id="roadmap-start-bottom" />
      </section>

      <p className={styles.disclaimer}>
        The roadmap is general marketing guidance based on the information you provide. It is not
        financial, legal or regulatory advice. Targets are estimates, not guarantees. Results depend
        on your product, pricing, website, ad spend and market. Dreki Solutions does not guarantee
        sales, revenue, return on ad spend or customer counts. Ad spend is paid by you directly to
        Meta and is not refundable by Dreki Solutions. Any product, health or nutrition claim in
        your ads must be supported by your labeling and comply with FDA and FTC rules; you are
        responsible for the accuracy of your product claims. Meta is a trademark of Meta Platforms,
        Inc. Dreki Solutions is not affiliated with or endorsed by Meta.{" "}
        <Link href="/privacy">Privacy Policy</Link> · <Link href="/terms">Terms</Link>
      </p>
    </main>
  );
}
