import { createFileRoute } from "@tanstack/react-router";
import { AssignmentDetails } from "../screens/AssignmentDetails";

export const Route = createFileRoute("/assignment/$assignmentId")({
  validateSearch: (search: Record<string, unknown>) => ({
    subject:
      typeof search.subject === "string" && /^\d+$/.test(search.subject)
        ? search.subject
        : undefined,
    name:
      typeof search.name === "string" ? search.name.slice(0, 180) : undefined,
  }),
  component: AssignmentRoute,
});

function AssignmentRoute() {
  const { assignmentId } = Route.useParams();
  const { subject, name } = Route.useSearch();
  return (
    <AssignmentDetails
      assignmentId={assignmentId}
      subject={subject}
      name={name}
    />
  );
}
