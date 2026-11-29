import { createFileRoute } from '@tanstack/react-router'
import { KtuResults } from '../components/ktu'
export const Route = createFileRoute('/ktu')({ component: KtuResults })
