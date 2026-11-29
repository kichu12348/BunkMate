import { createFileRoute } from '@tanstack/react-router'
import { Accounts } from '../components/accounts'

export const Route = createFileRoute('/accounts')({ component: Accounts })
