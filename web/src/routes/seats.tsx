import { createFileRoute } from '@tanstack/react-router'
import { ExamSeating } from '../components/exam-seating'

export const Route = createFileRoute('/seats')({ component: ExamSeating })
