import { Link } from '@tanstack/react-router'
import { timeAgo } from '@bunkmate/core/attendance'
import { useApp } from '../client/app-state'
import { useResource } from '../client/use-resource'
import { Icon, Notice, type IconName } from './ui'

interface Assignment {
  id: string | number
  name: string
  activity_type: string
  created_at: string
  course: { id: number }[]
}
interface AssignmentDetail {
  assessment?: Assignment
  questions: { id: number; number: string; question?: { type: string; value: string }[]; text: string | null; maximum_mark: string; orquestion_group_id: number | null }[]
  answers: { examquestion_id: number; answer: string | null; score: string | null }[]
  groups: { id: number; best_of_questions: string }[]
}

const activityStyle: Record<string, { icon: IconName; tone: string }> = {
  assignment: { icon: 'document-text', tone: 'accent' }, quiz: { icon: 'help-circle', tone: 'secondary' },
  exam: { icon: 'school', tone: 'danger' }, project: { icon: 'folder', tone: 'safe' },
}

function Loading({ error, retry }: { error?: string; retry: () => void }) {
  return error ? <><Notice error>{error}</Notice><button type="button" className="action outline" onClick={retry}>Retry</button></>
    : <div className="spinner" aria-label="Loading" />
}

export function Assignments({ subjectId }: { subjectId: string }) {
  const { snapshot } = useApp()
  const { data, error, retry } = useResource<Assignment[]>('assignments')
  const rows = data?.filter((assignment) => assignment.course?.some((course) => String(course.id) === subjectId))
  const subject = snapshot?.subjects.find((item) => item.id === subjectId)
  return <main className="assignments-page">
    <header className="assignment-list-header">
      <div className="inline"><Link className="icon-button" to="/subjects/$subjectId" params={{ subjectId }} aria-label="Back to subject"><Icon name="chevron-back" size={24} /></Link><h1>Assignments</h1></div>
      {subject && <p>Assignments for {subject.name} ({subject.code})</p>}
      {rows && <span className="survey-badge accent">{rows.length} {rows.length === 1 ? 'Assignment' : 'Assignments'}</span>}
    </header>
    <div className="screen-body stack">
      {!rows && <Loading error={error} retry={retry} />}
      {rows?.length === 0 && <div className="survey-state"><span className="muted"><Icon name="document-text-outline" size={64} /></span>
        <h2>No Assignments</h2><p className="muted">There are no assignments for this subject at the moment.</p>
      </div>}
      {rows?.map((row) => {
        const style = activityStyle[row.activity_type.toLowerCase()] ?? { icon: 'clipboard', tone: 'accent' }
        return <Link className="survey-card" key={row.id} to="/assignment/$assignmentId" params={{ assignmentId: String(row.id) }} search={{ subject: subjectId, name: row.name }}>
          <div className="survey-card-title"><span className={'survey-type ' + style.tone}><Icon name={style.icon} size={16} /></span>
            <h2 title={row.name}>{row.name.length > 20 ? row.name.slice(0, 20) + '...' : row.name}</h2>
            <span className={'survey-badge ' + style.tone}>{row.activity_type}</span>
          </div>
          <p className="survey-meta"><Icon name="time-outline" size={14} />Posted {timeAgo(row.created_at)}</p>
        </Link>
      })}
    </div>
  </main>
}

function plainText(value: string) {
  const document = new DOMParser().parseFromString(value, 'text/html')
  document.querySelectorAll('script, style, iframe, object').forEach((element) => element.remove())
  return document.body.textContent?.trim() || value
}

export function AssignmentDetails({ assignmentId, name, subject }: { assignmentId: string; name?: string; subject?: string }) {
  const { data, error, retry } = useResource<AssignmentDetail>('assignments/' + assignmentId)
  const answers = new Map(data?.answers.map((answer) => [answer.examquestion_id, answer]))
  const questions = data?.questions ?? []
  const individual = questions.filter((question) => question.orquestion_group_id == null)
  const grouped = (data?.groups ?? []).flatMap((group) => questions.filter((question) => question.orquestion_group_id === group.id)
    .sort((a, b) => Number(answers.get(b.id)?.score ?? 0) - Number(answers.get(a.id)?.score ?? 0))
    .slice(0, Math.max(0, Number(group.best_of_questions) || 0)))
  const totals = [...individual, ...grouped].reduce((result, question) => {
    result.score += Number(answers.get(question.id)?.score) || 0
    result.maximum += Number(question.maximum_mark) || 0
    return result
  }, { score: 0, maximum: 0 })
  const scorePercentage = totals.maximum ? Math.round(100 * totals.score / totals.maximum) : 0

  return <main>
    <header className="screen-header assignment-detail-header">
      {subject ? <Link className="icon-button" to="/assignments/$subjectId" params={{ subjectId: subject }} aria-label="Back to assignments"><Icon name="chevron-back" size={24} /></Link>
        : <Link to="/" className="icon-button" aria-label="Back to Home"><Icon name="chevron-back" size={24} /></Link>}
      <h1>{name || 'Assignment Details'}</h1>
    </header>
    <div className="screen-body stack">
      {!data && <Loading error={error} retry={retry} />}
      {data && <section className="surface stack assignment-performance">
        <div className="spread"><h2><Icon name="analytics-outline" size={18} />Performance</h2><strong>{scorePercentage}%</strong></div>
        <div className="progress-track" role="progressbar" aria-label="Performance" aria-valuenow={Math.max(0, Math.min(100, scorePercentage))}>
          <span style={{ width: Math.max(0, Math.min(100, scorePercentage)) + '%' }} />
        </div>
        <p className="muted">Score: <strong>{totals.score}</strong> / {totals.maximum}</p>
      </section>}
      {data && questions.length === 0 && <Notice>No questions available.</Notice>}
      {questions.map((question) => {
        const answer = answers.get(question.id)
        const text = question.question?.find((part) => part.type === 'text')?.value ?? question.text
        return <article className="surface stack" key={question.id}>
          <div className="spread"><h2>Question {question.number}</h2><span className="muted">{answer?.score ?? '—'}/{question.maximum_mark}</span></div>
          {text && <p>{plainText(text)}</p>}
          {answer?.answer && <div className="stack"><strong>Your answer</strong><p>{plainText(answer.answer)}</p></div>}
        </article>
      })}
    </div>
  </main>
}
