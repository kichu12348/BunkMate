import { createFileRoute } from '@tanstack/react-router'
import { Forum } from '../components/forum'
export const Route = createFileRoute('/forum')({ component: Forum })
