import type { Metadata } from "next";
import { metadataFromRegistry } from "../../content-registry";
import styles from "../start/quiz.module.css";

export const metadata: Metadata = metadataFromRegistry("/roadmap/unsubscribe");

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function RoadmapUnsubscribePage({ searchParams }: { searchParams: Search }) {
  const params = await searchParams;
  const token = typeof params.t === "string" ? params.t.slice(0, 300) : "";
  const status = typeof params.status === "string" ? params.status : "";

  const heading =
    status === "done"
      ? "You're unsubscribed."
      : status === "invalid"
        ? "That unsubscribe link didn't work."
        : status === "error"
          ? "We couldn't record that yet."
          : "Unsubscribe from roadmap marketing emails";

  return (
    <main className={`page-main ${styles.page}`} id="main-content">
      <section className={styles.card} aria-labelledby="unsubscribe-title">
        <h1 id="unsubscribe-title" className={styles.introTitle}>{heading}</h1>
        {status === "done" && (
          <p className={styles.introText}>
            You won&apos;t get marketing tips from Dreki Solutions at this address. It can take up to
            10 business days to take full effect.
          </p>
        )}
        {(status === "invalid" || status === "error" || (!status && !token)) && (
          <p className={styles.introText}>
            Reply &quot;unsubscribe&quot; to any of our emails, or email{" "}
            <a href="mailto:brett@dreki-solutions.ai?subject=unsubscribe">brett@dreki-solutions.ai</a>,
            and Brett will remove you within 10 business days.
          </p>
        )}
        {!status && token && (
          <form method="post" action={`/api/roadmap/unsubscribe?t=${encodeURIComponent(token)}`}>
            <p className={styles.introText}>
              This stops marketing tips from Dreki Solutions. It does not cancel anything you bought.
            </p>
            <input type="hidden" name="source" value="page" />
            <button type="submit" className={`button button-primary ${styles.primary}`}>
              Unsubscribe<span aria-hidden="true">→</span>
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
