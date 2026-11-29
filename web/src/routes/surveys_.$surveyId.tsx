import { createFileRoute } from '@tanstack/react-router'
import { Survey } from '../components/surveys'
export const Route = createFileRoute('/surveys_/$surveyId')({
  component: () => <Survey key={Route.useParams().surveyId} surveyId={Route.useParams().surveyId} />,
})
