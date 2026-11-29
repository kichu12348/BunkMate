import { createFileRoute } from '@tanstack/react-router'
import { SubjectScreen } from '../components/subject'

export const Route = createFileRoute('/subjects/$subjectId')({ component: SubjectRoute })

function SubjectRoute() {
  return <SubjectScreen subjectId={Route.useParams().subjectId} />
}
