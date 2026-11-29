import type { IconName, Tone } from "../../../components/Ui";

export interface Assignment {
  id: string | number;
  name: string;
  activity_type: string;
  created_at: string;
  course: { id: number }[];
}

export const activityStyle: Record<string, { icon: IconName; tone: Tone }> = {
  assignment: { icon: "document-text", tone: "accent" },
  quiz: { icon: "help-circle", tone: "secondary" },
  exam: { icon: "school", tone: "danger" },
  project: { icon: "folder", tone: "safe" },
};

export function truncateAssignmentName(name: string): string {
  return name.length > 20 ? `${name.slice(0, 20)}...` : name;
}
