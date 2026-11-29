import { createFileRoute } from '@tanstack/react-router'
import { Report } from '../components/report'
export const Route = createFileRoute('/report')({ component: Report })
