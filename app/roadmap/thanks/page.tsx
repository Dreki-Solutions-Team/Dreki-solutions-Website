import type { Metadata } from "next";
import Link from "next/link";
import { metadataFromRegistry } from "../../content-registry";
import { ROADMAP_THANKS_MESSAGE } from "@/lib/roadmap/questions";
import styles from "../start/quiz.module.css";

export const metadata: Metadata = metadataFromRegistry("/roadmap/thanks");

export default function RoadmapThanksPage() {
  return (
    <main className={`page-main ${styles.page}`} id="main-content">
      <section className={styles.card} aria-labelledby="thanks-title">
        <p className="eyebrow">Answers received</p>
        <h1 id="thanks-title" className={styles.introTitle}>{ROADMAP_THANKS_MESSAGE}</h1>
        <p className={styles.introText}>
          Brett&apos;s ad agent is drafting it now. Brett reviews every roadmap before it goes out.
          It will come from Brett Moser at brett@dreki-solutions.ai. If you don&apos;t see it,
          check your spam or promotions folder.
        </p>
        <p className={styles.introText}>No call is booked and nothing is charged.</p>
        <Link className={`button button-secondary ${styles.primary}`} href="/">
          Back to the website<span aria-hidden="true">→</span>
        </Link>
      </section>
    </main>
  );
}
