import { studentApiBase, studentEndpoints, studentRequests, type StudentRequest } from '@bunkmate/core/student-api'
import type { D1Database } from '@cloudflare/workers-types'
import type { Profile } from '../domain/models'
import { ktuSemesters, ktuService, type Semester } from '@bunkmate/core/campus'
import { CampusError, connectKtu, findGifs, forumHistory, loadKtuGrades, openForumSocket, type KtuSession } from './campus'
import { SeatingError, isSeatingAdmin, lookupSeating, publishSeating, seatingApiPaths, seatingPublications } from './exam-seating'
import { noticeStatus, submitNotice } from './paddle-ocr'

export interface Env {
  SESSIONS: D1Database
  BUNKMATE_API_URL?: string
  BUNKMATE_SESSION_KEY?: string
  BUNKMATE_FORUM_URL?: string
  BUNKMATE_KTU_URL?: string
  BUNKMATE_KLIPY_KEY?: string
  BUNKMATE_KLIPY_URL?: string
  BUNKMATE_SEATING_ADMINS?: string
  BUNKMATE_HF_TOKEN?: string
  BUNKMATE_OCR_SPACE_URL?: string
}

interface Session {
  id_hash: string
  account_id: string
  token: string
  profile: string
  expires_at: number
}

const cookieName = '__Host-bunkmate'
const ktuCookieName = '__Host-bunkmate-ktu'
const accountsCookieName = '__Host-bunkmate-accounts'
const lifetime = 60 * 60 * 24 * 14
const encoder = new TextEncoder()
const decoder = new TextDecoder()

function json(body: unknown, status = 200, ...cookies: string[]) {
  const headers = new Headers({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
  for (const cookie of cookies) headers.append('Set-Cookie', cookie)
  return Response.json(body, { status, headers })
}

function sessionCookie(value: string, maxAge: number, name = cookieName) {
  return name + '=' + value + '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=' + maxAge
}

function readCookie(request: Request, name: string) {
  return request.headers.get('Cookie')?.split(';').map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(name + '='))?.slice(name.length + 1)
}

function toBase64(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes))
}

function fromBase64(value: string) {
  return Uint8Array.from(atob(value), (char) => char.charCodeAt(0))
}

async function hash(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value))
  return toBase64(new Uint8Array(digest))
}

async function encryptionKey(env: Env) {
  const bytes = fromBase64(env.BUNKMATE_SESSION_KEY ?? '')
  if (bytes.length !== 32) throw new Error('A 256-bit session key is required')
  return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

async function seal(token: string, key: CryptoKey, idHash: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const bytes = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(idHash) }, key, encoder.encode(token))
  return toBase64(iv) + '.' + toBase64(new Uint8Array(bytes))
}

async function unsealValue(value: string, env: Env, context: string) {
  const [iv, encrypted] = value.split('.')
  const key = await encryptionKey(env)
  const bytes = await crypto.subtle.decrypt({
    name: 'AES-GCM',
    iv: fromBase64(iv),
    additionalData: encoder.encode(context),
  }, key, fromBase64(encrypted))
  return decoder.decode(bytes)
}

function unseal(session: Session, env: Env) {
  return unsealValue(session.token, env, session.id_hash)
}

async function findSession(value: string | undefined, env: Env) {
  if (!value || !/^[\w-]{72}$/.test(value)) return null
  return env.SESSIONS.prepare('SELECT * FROM sessions WHERE id_hash = ? AND expires_at > ?')
    .bind(await hash(value), Date.now()).first<Session>()
}

async function loadSession(request: Request, env: Env) {
  return findSession(readCookie(request, cookieName), env)
}

interface SavedSession { id: string; value: string }

async function savedSessions(request: Request, env: Env) {
  const cookie = readCookie(request, accountsCookieName)
  if (!cookie) return []
  try {
    const accounts: SavedSession[] = JSON.parse(await unsealValue(cookie, env, accountsCookieName))
    return accounts.slice(0, 5)
  } catch { return [] }
}

async function savedSessionCookie(accounts: SavedSession[], env: Env, key?: CryptoKey) {
  if (!accounts.length) return sessionCookie('', 0, accountsCookieName)
  return sessionCookie(await seal(JSON.stringify(accounts), key ?? await encryptionKey(env), accountsCookieName), lifetime, accountsCookieName)
}

async function activeKtuSession(request: Request, session: Session, env: Env) {
  const cookie = readCookie(request, ktuCookieName)
  if (!cookie) return
  try {
    const data = JSON.parse(await unsealValue(cookie, env, 'ktu:' + session.id_hash)) as KtuSession
    if (data.expires > Date.now()) return data
  } catch { /* A stale KTU session can be connected again. */ }
}

class UpstreamError extends Error {
  constructor(readonly status: number, message: string) { super(message) }
}

type AuthFailure = 'user-agent' | 'database' | 'session' | 'unclassified'

async function classifyAuthFailure(response: Response): Promise<AuthFailure> {
  const type = response.headers.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase()
  if (!response.body || !(type === 'application/json' || type?.endsWith('+json'))) {
    await response.body?.cancel().catch(() => undefined)
    return 'unclassified'
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let size = 0
  let text = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.length
      if (size > 4096) return 'unclassified'
      text += decoder.decode(value, { stream: true })
    }
    const error: unknown = JSON.parse(text + decoder.decode())
    if (!error || typeof error !== 'object') return 'unclassified'
    const diagnostic = ['message', 'error', 'exception']
      .map((key) => (error as Record<string, unknown>)[key])
      .filter((value): value is string => typeof value === 'string')
      .join(' ')
    if (/\buser[\s_-]?agent\b/i.test(diagnostic)) return 'user-agent'
    if (/\b(?:SQLSTATE|PDOException|QueryException)\b/i.test(diagnostic)) return 'database'
    if (/\b(?:SessionException|SessionHandler|TokenException|JWTException)\b/i.test(diagnostic)) return 'session'
    return 'unclassified'
  } catch {
    return 'unclassified'
  } finally {
    await reader.cancel().catch(() => undefined)
    reader.releaseLock()
  }
}

function upstreamReference(headers: Headers) {
  const requestId = headers.get('X-Request-ID')
  if (requestId && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(requestId)) return requestId
  const ray = headers.get('CF-Ray')
  if (ray && /^[a-f0-9]{16}-[A-Z]{3}$/i.test(ray)) return ray
}

async function requestStudentService(env: Env, request: StudentRequest, userAgent: string, token?: string) {
  if (!env.BUNKMATE_API_URL) throw new UpstreamError(503, 'The student service is not configured.')
  let response: Response
  try {
    response = await fetch(studentApiBase(env.BUNKMATE_API_URL) + request.url, {
      method: request.method,
      headers: {
        Accept: 'application/json',
        'User-Agent': userAgent,
        ...(request.data ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      body: request.data ? JSON.stringify(request.data) : undefined,
      redirect: 'manual',
      signal: AbortSignal.timeout(25_000),
    })
  } catch {
    throw new UpstreamError(502, 'Could not reach the student service. Please try again.')
  }

  if (response.status >= 300 && response.status < 400) {
    await response.body?.cancel()
    throw new UpstreamError(502, 'The student service redirected the request.')
  }

  if (response.status >= 500) {
    const signIn = request.url === studentEndpoints.AUTH.LOGIN
    if (signIn || request.url === studentEndpoints.MY_PROFILE) {
      const reference = upstreamReference(response.headers)
      const category = await classifyAuthFailure(response)
      console.warn(signIn ? 'Student API sign-in failed' : 'Student API profile request failed', {
        status: response.status, category, ...(reference ? { reference } : {}),
      })
      const detail = signIn
        ? 'The student service returned a server error while signing in.'
        : 'The student service could not load your profile.'
      throw new UpstreamError(502, detail + (reference ? ' Reference ' + reference + '.' : ' Try again shortly.'))
    }
    await response.body?.cancel()
    throw new UpstreamError(502, 'The student service could not complete the request.')
  }

  if (!response.ok) {
    const error = await response.json().catch(() => null) as { message?: unknown; error?: unknown } | null
    const detail = typeof error?.message === 'string' && error.message.trim() ? error.message : error?.error
    const message = typeof detail === 'string' && detail.trim()
      ? detail.slice(0, 220)
      : 'The student service could not complete the request.'
    throw new UpstreamError(response.status, message)
  }
  return response
}

function textField(data: Record<string, unknown>, field: string, maxLength = 256) {
  const value = data[field]
  if (typeof value !== 'string' || !value.trim() || value.length > maxLength) {
    throw new UpstreamError(400, 'Check the ' + field.replaceAll('_', ' ') + ' field.')
  }
  return value
}

function forwardJson(response: Response) {
  return new Response(response.status === 204 ? null : response.body, {
    status: response.status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  })
}

interface UpstreamProfile {
  first_name?: string
  last_name?: string
  user: { id: number; username: string; settings?: { default_academic_year?: string; default_semester?: string } }
}

function toProfile({ user, first_name, last_name }: UpstreamProfile): Profile {
  if (!user || !Number.isSafeInteger(user.id) || typeof user.username !== 'string') {
    throw new UpstreamError(502, 'The student service returned an invalid profile.')
  }
  return {
    id: String(user.id),
    name: [first_name, last_name].filter(Boolean).join(' ').trim() || user.username,
    username: user.username,
    year: user.settings?.default_academic_year ?? '',
    semester: user.settings?.default_semester ?? '0',
  }
}

async function requestData(request: Request, limit = 8192): Promise<Record<string, unknown>> {
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) {
    throw new UpstreamError(415, 'This request needs JSON.')
  }
  if (Number(request.headers.get('Content-Length') ?? 0) > limit) {
    throw new UpstreamError(413, 'This request is too large.')
  }
  const reader = request.body?.getReader()
  if (!reader) throw new UpstreamError(400, 'This request is missing its data.')
  try {
    let size = 0
    let jsonText = ''
    const requestDecoder = new TextDecoder()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.length
      if (size > limit) {
        await reader.cancel()
        throw new UpstreamError(413, 'This request is too large.')
      }
      jsonText += requestDecoder.decode(value, { stream: true })
    }
    const data: unknown = JSON.parse(jsonText + requestDecoder.decode())
    if (data && typeof data === 'object' && !Array.isArray(data)) return data as Record<string, unknown>
  } catch (error) {
    if (error instanceof UpstreamError) throw error
  }
  throw new UpstreamError(400, 'This request contains invalid JSON.')
}

const publicPaths = new Set(['/api/lookup', '/api/reset/options', '/api/reset/request', '/api/reset/verify'])

function publicRequest(path: string, data: Record<string, unknown>): StudentRequest {
  const username = textField(data, 'username')
  if (path === '/api/lookup') return studentRequests.lookup(username)
  if (path === '/api/reset/options') return studentRequests.resetOptions(username)
  if (path === '/api/reset/request') {
    const option = textField(data, 'option')
    if (option !== 'mail' && option !== 'sms') throw new UpstreamError(400, 'Choose a reset option.')
    return studentRequests.requestReset(username, option)
  }
  return studentRequests.verifyReset(username, textField(data, 'otp', 20), textField(data, 'password', 512))
}

export async function handleApi(request: Request, env: Env, path: string): Promise<Response> {
  const method = request.method
  if (method !== 'GET' && method !== 'POST') return json({ message: 'Method not allowed.' }, 405)
  if (method === 'POST' && request.headers.get('Origin') !== new URL(request.url).origin) {
    return json({ message: 'Open BunkMate to continue.' }, 403)
  }

  const userAgent = request.headers.get('User-Agent')?.trim() || 'BunkMate Web'
  const upstream = (description: StudentRequest, token?: string) => requestStudentService(env, description, userAgent, token)

  try {
    if (method === 'POST' && publicPaths.has(path)) {
      const requestDescription = publicRequest(path, await requestData(request))
      return forwardJson(await upstream(requestDescription))
    }

    if (path === '/api/login' && method === 'POST') {
      const data = await requestData(request)
      const credentials = { username: textField(data, 'username').trim(), password: textField(data, 'password', 512).trim() }
      const previous = await loadSession(request, env)
      const adding = data.addAccount === true
      if (adding && (!previous || request.headers.get('X-BunkMate-Account') !== previous.account_id)) {
        return json({ message: 'Reopen Settings before adding another account.' }, 409)
      }
      const saved = await savedSessions(request, env)
      const key = await encryptionKey(env)
      const response = await upstream(studentRequests.login(credentials))
      const { access_token: token } = (await response.json()) as { access_token?: string }
      if (typeof token !== 'string' || !token) throw new UpstreamError(502, 'The student service returned an invalid session.')
      const profileResponse = await upstream(studentRequests.profile(), token)
      const profile = toProfile((await profileResponse.json()) as UpstreamProfile)
      const sessionId = crypto.randomUUID() + crypto.randomUUID()
      const sessionHash = await hash(sessionId)
      const queries = [
        env.SESSIONS.prepare('INSERT INTO sessions VALUES (?, ?, ?, ?, ?)')
          .bind(sessionHash, profile.id, await seal(token, key, sessionHash), JSON.stringify(profile), Date.now() + lifetime * 1000),
        env.SESSIONS.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(Date.now()),
      ]
      const accounts = saved.filter((account) => account.id !== profile.id && account.id !== previous?.account_id)
      const previousValue = readCookie(request, cookieName)
      if (adding && previous && previousValue && previous.account_id !== profile.id) {
        accounts.unshift({ id: previous.account_id, value: previousValue })
      } else if (previous) {
        queries.push(env.SESSIONS.prepare('DELETE FROM sessions WHERE id_hash = ?').bind(previous.id_hash))
      }
      for (const entry of saved.filter((item) => item.id === profile.id && item.value !== previousValue).concat(accounts.slice(4))) {
        queries.push(env.SESSIONS.prepare('DELETE FROM sessions WHERE id_hash = ?').bind(await hash(entry.value)))
      }
      await env.SESSIONS.batch(queries)
      return json(profile, 200, sessionCookie(sessionId, lifetime), await savedSessionCookie(accounts.slice(0, 4), env, key), sessionCookie('', 0, ktuCookieName))
    }

    if (path === '/api/logout' && method === 'POST') {
      const session = await loadSession(request, env)
      if (session && request.headers.get('X-BunkMate-Account') !== session.account_id) {
        return json({ message: 'The signed-in account changed.' }, 409)
      }
      const hashes = await Promise.all((await savedSessions(request, env)).map((entry) => hash(entry.value)))
      if (session) hashes.push(session.id_hash)
      if (hashes.length) await env.SESSIONS.batch(hashes.map((id) => env.SESSIONS.prepare('DELETE FROM sessions WHERE id_hash = ?').bind(id)))
      return json({ ok: true }, 200, sessionCookie('', 0), sessionCookie('', 0, ktuCookieName), sessionCookie('', 0, accountsCookieName))
    }

    const survey = /^\/api\/surveys\/(\d{1,12})\/(start|submit)$/.exec(path)
    const assignment = /^\/api\/assignments\/(\d{1,12})$/.exec(path)
    if (!survey && !assignment && !seatingApiPaths.has(path) && !['/api/session', '/api/attendance', '/api/preferences', '/api/alerts', '/api/surveys', '/api/assignments',
      '/api/ktu/session', '/api/ktu/login', '/api/ktu/grades', '/api/ktu/logout', '/api/forum/history', '/api/forum/gifs', '/api/forum/socket',
      '/api/accounts', '/api/accounts/switch', '/api/accounts/remove'].includes(path)) {
      return json({ message: 'This endpoint was not found.' }, 404)
    }
    const session = await loadSession(request, env)
    if (!session) return json({ message: 'Sign in to continue.' }, 401, sessionCookie('', 0))
    if (path === '/api/session' && method === 'GET') return json(JSON.parse(session.profile))
    const url = new URL(request.url)
    if (path === '/api/forum/socket' && method === 'GET') {
      if (request.headers.get('Origin') !== url.origin || url.searchParams.get('account') !== session.account_id) {
        return json({ message: 'Open the public forum in BunkMate.' }, 403)
      }
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return json({ message: 'A forum socket is required.' }, 426)
      return await openForumSocket(env.BUNKMATE_FORUM_URL, JSON.parse(session.profile) as Profile, async () =>
        (await loadSession(request, env))?.id_hash === session.id_hash,
      )
    }
    if (request.headers.get('X-BunkMate-Account') !== session.account_id) {
      return json({ message: 'The signed-in account changed. Reopen this screen to continue.' }, 409)
    }
    if (seatingApiPaths.has(path)) {
      const profile = JSON.parse(session.profile) as Profile
      const admin = isSeatingAdmin(env.BUNKMATE_SEATING_ADMINS, profile.username)
      if (path === '/api/exam-seating' && method === 'GET') {
        return json({ admin, publications: await seatingPublications(env.SESSIONS) })
      }
      if (path === '/api/exam-seating/lookup' && method === 'POST') {
        return json(await lookupSeating(env.SESSIONS, session.account_id, await requestData(request, 512)))
      }
      if (path === '/api/exam-seating/import') {
        if (!admin) return json({ message: 'Only exam seating admins can import a notice.' }, 403)
        const reader = { url: env.BUNKMATE_OCR_SPACE_URL, token: env.BUNKMATE_HF_TOKEN }
        if (method === 'POST') return json(await submitNotice(request, env.SESSIONS, session.account_id, reader))
        const id = url.searchParams.get('id') ?? ''
        if (!/^[a-f0-9-]{36}$/.test(id)) return json({ message: 'Choose a valid notice import.' }, 400)
        return json(await noticeStatus(id, env.SESSIONS, session.account_id, reader))
      }
      if (path === '/api/exam-seating/publish' && method === 'POST') {
        if (!admin) return json({ message: 'Only exam seating admins can publish a notice.' }, 403)
        return json(await publishSeating(env.SESSIONS, await requestData(request, 250_000)))
      }
      return json({ message: 'Method not allowed.' }, 405)
    }
    if (path === '/api/accounts' && method === 'GET') {
      const profiles = await Promise.all((await savedSessions(request, env)).map(async (entry) => {
        const stored = await findSession(entry.value, env)
        return stored && stored.account_id === entry.id ? JSON.parse(stored.profile) as Profile : null
      }))
      return json([JSON.parse(session.profile), ...profiles.filter(Boolean)])
    }
    if ((path === '/api/accounts/switch' || path === '/api/accounts/remove') && method === 'POST') {
      const accountId = textField(await requestData(request), 'account', 40)
      const accounts = await savedSessions(request, env)
      const entry = accounts.find((item) => item.id === accountId)
      const selected = entry ? await findSession(entry.value, env) : null
      if (!entry || !selected || selected.account_id !== accountId) return json({ message: 'Sign in to that student account again.' }, 404)
      const remaining = accounts.filter((item) => item.id !== accountId)
      if (path === '/api/accounts/remove') {
        await env.SESSIONS.prepare('DELETE FROM sessions WHERE id_hash = ?').bind(selected.id_hash).run()
        return json({ ok: true }, 200, await savedSessionCookie(remaining, env))
      }
      const current = readCookie(request, cookieName)
      if (current) remaining.unshift({ id: session.account_id, value: current })
      const age = Math.max(0, Math.floor((selected.expires_at - Date.now()) / 1000))
      return json(JSON.parse(selected.profile), 200, sessionCookie(entry.value, age), await savedSessionCookie(remaining.slice(0, 4), env), sessionCookie('', 0, ktuCookieName))
    }
    if (path === '/api/ktu/session' && method === 'GET') {
      return json({ connected: Boolean(await activeKtuSession(request, session, env)) })
    }
    if (path === '/api/ktu/login' && method === 'POST') {
      const data = await requestData(request)
      const username = textField(data, 'username', 100).trim()
      const password = textField(data, 'password', 256).trim()
      const result = await connectKtu(env.BUNKMATE_KTU_URL, username, password)
      const encrypted = await seal(JSON.stringify(result), await encryptionKey(env), 'ktu:' + session.id_hash)
      return json({ connected: true }, 200, sessionCookie(encrypted, ktuService.timeLimit / 1000, ktuCookieName))
    }
    if (path === '/api/ktu/logout' && method === 'POST') return json({ connected: false }, 200, sessionCookie('', 0, ktuCookieName))
    if (path === '/api/ktu/grades' && method === 'GET') {
      const semester = url.searchParams.get('semester') as Semester
      if (!ktuSemesters.includes(semester)) return json({ message: 'Choose a semester.' }, 400)
      const connected = await activeKtuSession(request, session, env)
      if (!connected) return json({ message: 'Your KTU connection expired. Sign in to KTU again.' }, 409)
      try {
        return json(await loadKtuGrades(env.BUNKMATE_KTU_URL, connected, semester))
      } catch (error) {
        if (error instanceof CampusError && [401, 403].includes(error.status)) {
          return json({ message: 'Your KTU connection expired. Sign in to KTU again.' }, 409, sessionCookie('', 0, ktuCookieName))
        }
        throw error
      }
    }
    if (path === '/api/forum/history' && method === 'GET') {
      const offset = Number(url.searchParams.get('offset') ?? 0)
      if (!Number.isSafeInteger(offset) || offset < 0 || offset > 10_000) return json({ message: 'Invalid forum page.' }, 400)
      return json(await forumHistory(env.BUNKMATE_FORUM_URL, offset))
    }
    if (path === '/api/forum/gifs' && method === 'GET') {
      return json(await findGifs(env.BUNKMATE_KLIPY_URL, env.BUNKMATE_KLIPY_KEY,
        (url.searchParams.get('q') ?? '').trim().slice(0, 100), await hash('klipy:' + session.account_id)))
    }
    try {
      if (path === '/api/attendance' && method === 'GET') {
        return forwardJson(await upstream(studentRequests.detailedAttendance(), await unseal(session, env)))
      }
      if (path === '/api/alerts' && method === 'GET') {
        return forwardJson(await upstream(studentRequests.alerts(), await unseal(session, env)))
      }
      if (path === '/api/surveys' && method === 'GET') {
        return forwardJson(await upstream(studentRequests.surveys(), await unseal(session, env)))
      }
      if (survey && method === 'POST') {
        const token = await unseal(session, env)
        if (survey[2] === 'start') return forwardJson(await upstream(studentRequests.startSurvey(survey[1]), token))
        const data = await requestData(request, 128_000)
        if (!Array.isArray(data.studfbsurveyanswers) || data.studfbsurveyanswers.length > 300) {
          throw new UpstreamError(400, 'The survey responses are invalid.')
        }
        const answers = data.studfbsurveyanswers.map((answer: unknown) => {
          if (!answer || typeof answer !== 'object') throw new UpstreamError(400, 'A survey response is invalid.')
          const { survey_question_id, survey_choice_id, answer: text } = answer as Record<string, unknown>
          if (typeof survey_question_id !== 'number' || !Number.isSafeInteger(survey_question_id) || (survey_choice_id !== null && (typeof survey_choice_id !== 'number' || !Number.isSafeInteger(survey_choice_id))) || typeof text !== 'string' || text.length > 1500) {
            throw new UpstreamError(400, 'A survey response is invalid.')
          }
          return { survey_question_id, survey_choice_id, answer: text, course_id: null, teacher_id: null }
        })
        await upstream(studentRequests.submitSurvey(survey[1], answers), token)
        return json({ ok: true })
      }
      if (path === '/api/assignments' && method === 'GET') {
        return forwardJson(await upstream(studentRequests.assignments(), await unseal(session, env)))
      }
      if (assignment && method === 'GET') {
        const token = await unseal(session, env)
        const id = assignment[1]
        const [questions, answers, groups] = await Promise.all([
          upstream(studentRequests.assignmentQuestions(id), token).then((response) => response.json()),
          upstream(studentRequests.assignmentAnswers(id), token).then((response) => response.json()),
          upstream(studentRequests.assignmentGroups(id), token).then((response) => response.json()),
        ])
        return json({ questions, answers, groups })
      }
      if (path === '/api/preferences' && method === 'POST') {
        const data = await requestData(request)
        const field = data.field
        const value = textField(data, 'value', 16)
        if (field !== 'year' && field !== 'semester') throw new UpstreamError(400, 'Choose a valid filter.')
        if (field === 'year' ? !/^(0|\d{4}-\d{2})$/.test(value) : !['0', 'odd', 'even'].includes(value)) {
          throw new UpstreamError(400, 'Choose a valid filter.')
        }
        const token = await unseal(session, env)
        if (field === 'year') await upstream(studentRequests.setYear(value), token)
        else await upstream(studentRequests.setSemester(value), token)
        const profile = toProfile((await (await upstream(studentRequests.profile(), token)).json()) as UpstreamProfile)
        await env.SESSIONS.prepare('UPDATE sessions SET profile = ? WHERE id_hash = ?')
          .bind(JSON.stringify(profile), session.id_hash).run()
        return json(profile)
      }
    } catch (error) {
      if (error instanceof UpstreamError && error.status === 401) {
        await env.SESSIONS.prepare('DELETE FROM sessions WHERE id_hash = ?').bind(session.id_hash).run()
        return json({ message: 'Your session expired. Sign in again.' }, 401, sessionCookie('', 0))
      }
      throw error
    }
    return json({ message: 'Method not allowed.' }, 405)
  } catch (error) {
    if (error instanceof UpstreamError || error instanceof CampusError || error instanceof SeatingError) return json({ message: error.message }, error.status)
    console.error('BunkMate API request failed', { path, method, error: error instanceof Error ? error.name : 'Error' })
    return json({ message: 'BunkMate could not complete the request. Please try again.' }, 500)
  }
}
