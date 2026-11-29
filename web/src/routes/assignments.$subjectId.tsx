import { createFileRoute } from "@tanstack/react-router";
import { Assignments } from "../screens/Assignments";
export const Route = createFileRoute("/assignments/$subjectId")({
  component: () => <Assignments subjectId={Route.useParams().subjectId} />,
});
