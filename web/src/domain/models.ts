export interface Account {
  id: string;
  name: string;
  username: string;
}

export interface Profile extends Account {
  year: string;
  semester: string;
}

export interface DutyLeave extends DutyLeavePeriod {
  reason: string;
  approved: boolean;
  createdAt: number;
  document?: Blob;
  documentName?: string;
}
import type { DutyLeavePeriod } from "@bunkmate/core/duty-leave";
