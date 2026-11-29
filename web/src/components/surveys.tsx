import { Link, useNavigate } from '@tanstack/react-router'
import { useEffect, useState, type FormEvent } from 'react'
import type { SurveyStartData } from '@bunkmate/core/api-types'
import { api, message } from '../client/api'
import { useApp } from '../client/app-state'
import { useResource } from '../client/use-resource'
import { Icon, Notice, Sheet, type IconName } from './ui'

interface SurveySummary {
  id: number
  name: string
  summary?: string | null
  start_at: string
  end_at: string
  time_required?: string | number | null
  survey_type: string
  pivot?: { end_at: string | null }
  course?: { name: string; code: string } | null
  usersubgroup?: { name: string } | null
}

const filters = { all: 'All', pending: 'Pending', expired: 'Expired' }
type Filter = keyof typeof filters
type Status = 'Completed' | 'Expired' | 'Upcoming' | 'Active'

const badge: Record<Status, { tone: string; icon: IconName }> = {
  Completed: { tone: 'safe', icon: 'checkmark-circle' },
  Expired: { tone: 'danger', icon: 'time-outline' },
  Upcoming: { tone: 'warning', icon: 'calendar-outline' },
  Active: { tone: 'accent', icon: 'play-circle' },
}

const relative = new Intl.RelativeTimeFormat(undefined, { numeric: 'always' })
function relativeDate(date: string | null | undefined, now: number) {
  const minutes = Math.round((Date.parse(date ?? '') - now) / 60_000)
  if (!Number.isFinite(minutes)) return 'Date unavailable'
  const hours = Math.round(minutes / 60)
  const days = Math.round(hours / 24)
  if (Math.abs(days) >= 365) return relative.format(Math.round(days / 365), 'year')
  if (Math.abs(days) >= 30) return relative.format(Math.round(days / 30), 'month')
  if (Math.abs(hours) >= 24) return relative.format(days, 'day')
  if (Math.abs(minutes) >= 60) return relative.format(hours, 'hour')
  return relative.format(minutes, 'minute')
}

function statusOf(survey: SurveySummary, now: number): Status {
  if (survey.pivot?.end_at) return 'Completed'
  if (Date.parse(survey.end_at) <= now) return 'Expired'
  if (Date.parse(survey.start_at) > now) return 'Upcoming'
  return 'Active'
}

function SurveyCard({ survey, now, preview }: { survey: SurveySummary; now: number; preview: () => void }) {
  const status = statusOf(survey, now)
  const tone = badge[status]
  const courseExit = survey.survey_type === 'course_exit'
  const feedback = survey.survey_type === 'student_feedback'
  const body = <>
    <div className="survey-card-title">
      <span className={'survey-type ' + (courseExit ? 'secondary' : 'accent')} title={courseExit ? 'Course Exit Survey' : feedback ? 'Student Feedback' : 'Survey'}>
        <Icon name={courseExit ? 'school-outline' : feedback ? 'chatbubble-outline' : 'document-text-outline'} size={16} />
      </span>
      <h2>{survey.name}</h2>
      <span className={'survey-badge ' + tone.tone}><Icon name={tone.icon} size={14} />{status}</span>
    </div>
    {survey.summary && <p className="survey-summary">{survey.summary}</p>}
    {survey.course && <span className="survey-meta"><Icon name="book-outline" size={14} />{survey.course.name} ({survey.course.code})</span>}
    {survey.usersubgroup && <span className="survey-meta"><Icon name="people-outline" size={14} />{survey.usersubgroup.name}</span>}
    <div className="spread survey-card-footer">
      <div><span>{status === 'Completed' || status === 'Expired' ? status : 'Ends'}:</span>
        <strong>{relativeDate(status === 'Completed' ? survey.pivot?.end_at : survey.end_at, now)}</strong>
      </div>
      {survey.time_required ? <span className="survey-meta"><Icon name="timer-outline" size={14} />{survey.time_required}</span> : null}
    </div>
  </>
  if (status === 'Active') return <Link className="survey-card" to="/surveys/$surveyId" params={{ surveyId: String(survey.id) }}>{body}</Link>
  if (status === 'Upcoming') return <article className="survey-card">
    {body}<button type="button" className="survey-card-hit" aria-label={survey.name + ', upcoming'} onClick={preview} />
  </article>
  return <article className="survey-card">{body}</article>
}

function SurveyError({ title, detail, retry }: { title: string; detail: string; retry: () => void }) {
  return <section className="survey-state" role="alert">
    <span className="status-text danger"><Icon name="alert-circle-outline" size={48} /></span>
    <h2>{title}</h2><p className="muted">{detail}</p>
    <button type="button" className="action outline" onClick={retry}>Retry</button>
  </section>
}

export function Surveys() {
  const { offline } = useApp()
  const { data, error, loading, retry } = useResource<SurveySummary[]>('surveys')
  const [filter, setFilter] = useState<Filter>('all')
  const [upcoming, setUpcoming] = useState<SurveySummary>()
  const now = Date.now()
  const all = data ?? []
  const pending = all.filter((survey) => ['Upcoming', 'Active'].includes(statusOf(survey, now)))
  const expired = all.filter((survey) => statusOf(survey, now) === 'Expired')
  const byFilter = { all, pending, expired }
  const selected = byFilter[filter]
  return <main className="surveys-page">
    <header className="survey-header spread">
      <div><h1>Surveys</h1>{data && <p>{selected.length} {selected.length === 1 ? 'survey' : 'surveys'}</p>}</div>
      {data && <button type="button" className="icon-button" disabled={offline || loading} onClick={retry} aria-label="Refresh surveys"><Icon name="refresh-outline" /></button>}
    </header>
    {error ? <SurveyError title="Error Loading Surveys" detail={error} retry={retry} /> : <>
      <div className="survey-filters" aria-label="Survey status">
        {Object.entries(filters).map(([key, label]) => <button type="button" key={key} aria-pressed={key === filter} onClick={() => setFilter(key as Filter)}>
          <strong>{byFilter[key as Filter].length}</strong>{label}
        </button>)}
      </div>
      {loading ? <div className="survey-state" role="status"><div className="spinner" /><p className="muted">Loading surveys…</p></div>
        : selected.length ? <div className="survey-cards">{selected.map((survey) =>
          <SurveyCard key={survey.id} survey={survey} now={now} preview={() => setUpcoming(survey)} />,
        )}</div>
        : <section className="survey-state"><span className="muted"><Icon name="document-text-outline" size={56} /></span>
          <h2>No Surveys Found</h2><p className="muted">{filter === 'all' ? 'There are no surveys available at the moment.' : 'No surveys'}</p>
        </section>}
    </>}
    {upcoming && <Sheet title="Survey Not Available" close={() => setUpcoming(undefined)}>
      <p className="muted">This survey will be available {relativeDate(upcoming.start_at, now)}.</p>
    </Sheet>}
  </main>
}

interface Answer { choiceId: number | null; text: string }
const emptyAnswer: Answer = { choiceId: null, text: '' }
const answered = (answer?: Answer) => Boolean(answer && (answer.choiceId !== null || answer.text.trim()))

export function Survey({ surveyId }: { surveyId: string }) {
  const { profile } = useApp()
  return profile ? <SurveyForm key={profile.id + ':' + surveyId} surveyId={surveyId} account={profile.id} /> : null
}

function SurveyForm({ surveyId, account }: { surveyId: string; account: string }) {
  const navigate = useNavigate()
  const [survey, setSurvey] = useState<SurveyStartData>()
  const [loadError, setLoadError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [answers, setAnswers] = useState<Record<number, Answer>>({})
  const [bulk, setBulk] = useState('')
  const [submitDialog, setSubmitDialog] = useState<'review' | 'complete'>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    api<SurveyStartData>('surveys/' + surveyId + '/start', {}, controller.signal, account)
      .then((data) => { if (!controller.signal.aborted) setSurvey(data) })
      .catch((problem) => { if (!controller.signal.aborted) setLoadError(message(problem)) })
    return () => controller.abort()
  }, [account, surveyId, attempt])

  const info = survey?.studFBSurvey
  const questions = survey?.questionsChoices ?? []
  const count = questions.filter((question) => answered(answers[question.id])).length
  const progress = questions.length ? Math.round(count * 100 / questions.length) : 0
  const options = [...new Set(questions.flatMap((question) => question.choices.map((choice) => choice.name)))].sort()

  function update(questionId: number, change: Partial<Answer>) {
    setAnswers((current) => ({ ...current, [questionId]: { ...(current[questionId] ?? emptyAnswer), ...change } }))
    setError('')
  }

  function quickFill(name: string) {
    setBulk(name)
    if (!name) return
    const next = { ...answers }
    for (const question of questions) {
      const match = question.choices.find((choice) => choice.name === name)
      if (!question.choices.length) next[question.id] = { choiceId: null, text: name }
      else if (match) next[question.id] = { ...emptyAnswer, ...next[question.id], choiceId: match.id }
    }
    setAnswers(next)
    setError('')
    if (questions.every((question) => answered(next[question.id]))) setSubmitDialog('review')
  }

  async function submit(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault()
    if (!survey || busy) return
    setSubmitDialog(undefined)
    setError('')
    const missing = questions.find((question) => question.answer_required && !answered(answers[question.id]))
    if (missing) {
      setError('Please answer question ' + missing.question_no + ': ' + missing.name)
      document.getElementById('survey-question-' + missing.id)?.scrollIntoView({ block: 'center' })
      return
    }
    const responses = questions.flatMap((question) => {
      const answer = answers[question.id]
      return answered(answer) ? [{
        course_id: null, teacher_id: null, survey_question_id: question.id,
        survey_choice_id: answer.choiceId, answer: answer.text.trim(),
      }] : []
    })
    setBusy(true)
    try {
      await api('surveys/' + surveyId + '/submit', { studfbsurveyanswers: responses }, undefined, account)
      setSubmitDialog('complete')
    } catch (problem) { setError(message(problem)) }
    finally { setBusy(false) }
  }

  const back = () => { void navigate({ to: '/surveys', replace: true }) }

  return <main className="survey-attempt">
    <div className="survey-attempt-top">
      <header className="survey-header survey-attempt-header">
        <Link className="icon-button" to="/surveys" aria-label="Back to Surveys"><Icon name="chevron-back" size={24} /></Link>
        <div><h1>{info?.name ?? 'Survey'}</h1>
          {info && <p>{[info.academic_year, info.survey_type].filter(Boolean).join(' • ')}</p>}
        </div>
      </header>
      {survey && <div className="survey-progress">
        <progress max={100} value={progress} aria-label="Survey progress" /><p>{progress}% Complete</p>
      </div>}
    </div>
    {loadError && <SurveyError title="Error Loading Survey" detail={loadError} retry={() => { setLoadError(''); setAttempt((previous) => previous + 1) }} />}
    {!loadError && !survey && <div className="survey-state" role="status"><div className="spinner" /><p className="muted">Loading survey…</p></div>}
    {info && <>
      <section className="survey-intro">
        <h2>{info.name}</h2>
        {info.summary && <p>{info.summary}</p>}
        <div className="survey-info">
          <span className="survey-meta"><Icon name="time-outline" size={16} />{info.time_required ? info.time_required + ' minutes' : 'No time limit'}</span>
          <span className="survey-meta"><Icon name="shield-outline" size={16} />{info.is_anonymous ? 'Anonymous' : 'Not Anonymous'}</span>
        </div>
      </section>
      {Boolean(survey.surveyCourceTeachers?.length) && <section className="survey-teachers stack">
        <h2>Course &amp; Teacher Information</h2>
        {survey.surveyCourceTeachers.map(({ id, course, teacher }) => <div className="surface" key={id}>
          {course && <h3>{course.name} ({course.code})</h3>}{teacher && <p className="muted">{teacher.first_name} {teacher.last_name}</p>}
        </div>)}
      </section>}
      <form className="survey-form stack" onSubmit={submit}>
        <h2>Survey Questions</h2>
        {options.length > 0 && <section className="surface stack">
          <h3>Quick Fill All Questions</h3>
          <p className="muted">Select a response to apply to all questions at once</p>
          <select aria-label="Quick fill response" value={bulk} onChange={(event) => quickFill(event.target.value)}>
            <option value="" disabled>Select a response for all questions</option>
            {options.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </section>}
        {!!error && <Notice error>{error}</Notice>}
        {questions.map((question) => {
          const answer = answers[question.id] ?? emptyAnswer
          const titleId = 'survey-question-' + question.id
          return <section className="surface survey-question stack" aria-labelledby={titleId} key={question.id}>
            <h3 id={titleId}><span>Q{question.question_no}</span><span>{question.name}{question.answer_required ? <em aria-label="Required"> *</em> : null}</span></h3>
            {question.choices.length > 0 && <div className="stack" role="radiogroup" aria-labelledby={titleId}>
              {question.choices.map((choice) => <label className="survey-choice" key={choice.id}>
                <input type="radio" name={'choice-' + question.id} checked={answer.choiceId === choice.id} onChange={() => update(question.id, { choiceId: choice.id })} />{choice.name}
              </label>)}
            </div>}
            {(question.allow_descriptive || !question.choices.length) ? <label>Type in Your Answer
              <textarea rows={3} placeholder="Enter your comments here…" maxLength={1500} value={answer.text} onChange={(event) => update(question.id, { text: event.target.value })} />
            </label> : null}
          </section>
        })}
        {!questions.length && <Notice>No questions were returned for this survey.</Notice>}
        <button className="action outline" disabled={busy || !questions.length}><Icon name="checkmark-circle-outline" />{busy ? 'Submitting…' : 'Submit Survey'}</button>
      </form>
    </>}
    {submitDialog === 'review' && <Sheet title="All questions answered!" close={() => setSubmitDialog(undefined)}>
      <button type="button" className="action outline" disabled={busy} onClick={() => void submit()}><Icon name="checkmark-circle-outline" />Submit Survey</button>
    </Sheet>}
    {submitDialog === 'complete' && <Sheet title="Survey Submitted" close={back}>
      <div className="stack"><p>Thank you for your feedback!</p><button type="button" className="action outline" onClick={back}>Back to surveys</button></div>
    </Sheet>}
  </main>
}
