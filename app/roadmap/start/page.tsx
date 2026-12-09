import type { Metadata } from "next";
import { metadataFromRegistry } from "../../content-registry";
import RoadmapQuiz from "./RoadmapQuiz";
import styles from "./quiz.module.css";

export const metadata: Metadata = metadataFromRegistry("/roadmap/start");

export default function RoadmapStartPage() {
  return (
    <main className={`page-main ${styles.page}`} id="main-content">
      <RoadmapQuiz />
    </main>
  );
}
