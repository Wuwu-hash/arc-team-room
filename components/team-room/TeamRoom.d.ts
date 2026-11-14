// Types for TeamRoom.jsx (the project doesn't compile JS, so TypeScript reads this instead).
import type { CSSProperties } from "react";

export type TeamRoomProps = {
  firmName?: string;
  /** 0 Just me · 1 2–4 · 2 5–10 · 3 11+ */
  tier?: number;
  seated?: number;
  /** image URL for the stand's badge; null shows the firm's initials */
  logo?: string | null;
  /** false hides the name stand (step 01, before there's a firm) */
  showSign?: boolean;
  /** CSS font-family for the stand's text; defaults to "Geist, system-ui, sans-serif" */
  fontFamily?: string;
  /** CSS font-family for the stand's text; defaults to "Geist, system-ui, sans-serif" */
  fontFamily?: string;
  /** >1 fills more of the frame; 1 leaves the usual margin */
  zoom?: number;
  /** moves the room down the frame, as a share of its height */
  shift?: number;
  modelsUrl?: string;
  className?: string;
  style?: CSSProperties;
};

export default function TeamRoom(props: TeamRoomProps): React.JSX.Element;
