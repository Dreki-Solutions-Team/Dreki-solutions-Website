import type { ReactNode } from "react";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";

// IBM Plex Mono is used for numbers on the roadmap pages only.
export default function RoadmapLayout({ children }: { children: ReactNode }) {
  return children;
}
