import type { TournamentHistory } from "./history.mts";
import type { buildTournamentReport } from "./report.mts";

export type TournamentReviewStatus = "queued" | "running" | "completed" | "failed" | "cancelled";
export interface TournamentReviewResult {
  history: TournamentHistory;
  report: ReturnType<typeof buildTournamentReport>;
}
export interface TournamentReviewJob {
  id: string;
  status: TournamentReviewStatus;
  createdAt: string;
  updatedAt: string;
  title?: string;
  handCount?: number;
  error?: "invalid_history" | "result_too_large" | "processing_failed";
}
