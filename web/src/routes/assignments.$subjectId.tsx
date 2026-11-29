import { createFileRoute } from '@tanstack/react-router'
import { Assignments } from '../components/academic'
export const Route = createFileRoute('/assignments/$subjectId')({
  component: () => <Assignments subjectId={Route.useParams().subjectId} />,
})
