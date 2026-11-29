import { createFileRoute } from '@tanstack/react-router'
import { Alerts } from '../components/alerts'
export const Route = createFileRoute('/alerts')({ component: Alerts })
