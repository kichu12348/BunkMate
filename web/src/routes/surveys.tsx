import { createFileRoute } from '@tanstack/react-router'
import { Surveys } from '../components/surveys'
export const Route = createFileRoute('/surveys')({ component: Surveys })
