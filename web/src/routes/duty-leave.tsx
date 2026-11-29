import { createFileRoute } from '@tanstack/react-router'
import { DutyLeaves } from '../components/duty-leave'
export const Route = createFileRoute('/duty-leave')({ component: DutyLeaves })
