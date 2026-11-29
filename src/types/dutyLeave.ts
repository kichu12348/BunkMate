export interface DutyLeave {
  id: string;
  date: string;
  reason: string;
  documentUri?: string;
  documentName?: string;
  documentType?: "image" | "pdf";
  hours: DutyLeaveHours;
  approved: boolean;
  createdAt: number;
}
import type { DutyLeaveHours } from "@bunkmate/core/duty-leave";
