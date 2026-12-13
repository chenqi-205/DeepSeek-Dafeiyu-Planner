import YAML5 from '../vendor/js-yaml.cjs'
import { dayKey, localClock, normalizeRule } from './plan.js'

export const CONFERENCE_SOURCE = 'https://ccfddl.com/conference/allconf.yml'
export const CONF_FIELDS = Object.freeze({
  abstract_deadline: '摘要',
  deadline: '全文',
  rebuttal_deadline: '作者回复',
  decision_deadline: '结果公布',
})
export const catalogLimit = 3 * 1024 * 1024
const pacificFormatter = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
  timeZone: 'America/Los_Angeles',
})
// Treat a published wall time as belonging to its source zone. Never parse it as device local time.
export function convertConferenceTime(raw, zone) {
  const m = String(raw || '')
    .trim()
    .match(/^(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)(?::(\d\d))?$/)
  if (!m) return null
  const [y, mo, d, h, mi, s] = [...m.slice(1, 6).map(Number), Number(m[6] || 0)]
  const local = Date.UTC(y, mo - 1, d, h, mi, s)
  if (
    y < 1990 ||
    y >= 2200 ||
    h > 23 ||
    mi > 59 ||
    s > 59 ||
    new Date(local).toISOString().slice(0, 10) !== m[1] + '-' + m[2] + '-' + m[3]
  )
    return null
  const z = String(zone || '')
    .trim()
    .toUpperCase()
    .replace(/\s/g, '')
  if (z === 'AOE') return local + 12 * 3600000
  if (['PT', 'AMERICA/LOS_ANGELES'].includes(z)) {
    const matches = [7, 8]
      .map((off) => local + off * 3600000)
      .filter((ms) => {
        const p = Object.fromEntries(pacificFormatter.formatToParts(ms).map((v) => [v.type, Number(v.value)]))
        return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) === local
      })
    return matches.length === 1 ? matches[0] : null
  }
  if (['UTC', 'GMT', 'Z'].includes(z)) return local
  const offset = z.match(/^(?:UTC|GMT)([+-])(\d{1,2})(?::?(\d\d))?$/)
  if (!offset || Number(offset[3]) > 59) return null
  const min = Number(offset[2]) * 60 + Number(offset[3] || 0)
  if (min > 14 * 60) return null
  return local - (offset[1] === '-' ? -1 : 1) * min * 60000
}
function cleanText(input, limit = 160) {
  return typeof input === 'string' ? input.trim().replace(/\s+/g, ' ').slice(0, limit) : ''
}
export function readCatalog(body) {
  if (typeof body !== 'string' || body.length > catalogLimit || !body.trim())
    throw Error('会议数据过大或为空。')
  if (/(?:^|\s)[*&][A-Za-z0-9_-]+(?:\s|$)/m.test(body) || /^[ \t]*[!%]/m.test(body))
    throw Error('请使用 CCFDDL 的原始会议表。')
  const docs = YAML5.load(body, { schema: YAML5.CORE_SCHEMA, maxDepth: 30, maxAliases: 0 })
  if (!Array.isArray(docs) || docs.length > 4000) throw Error('会议目录格式不正确。')
  const rows = []
  const seen = new Set()
  for (const item of docs) {
    const name = cleanText(item?.title, 60)
    if (!name || !Array.isArray(item.confs)) continue
    const rank = cleanText(item.rank?.ccf, 12) || 'N'
    const desc = cleanText(item.description, 230)
    for (const conf of item.confs) {
      const id = cleanText(conf?.id, 90),
        year = Number(conf?.year),
        zone = cleanText(conf?.timezone, 36)
      if (!id || !Number.isInteger(year) || !Array.isArray(conf.timeline)) continue
      let link = ''
      try {
        const u = new URL(conf.link)
        if (u.protocol === 'https:' && !u.username && !u.password) link = u.href
      } catch {}
      for (let i = 0; i < conf.timeline.length; i++) {
        const round = conf.timeline[i]
        if (!round || typeof round !== 'object') continue
        const comment = cleanText(round.comment, 150)
        for (const [field, label] of Object.entries(CONF_FIELDS)) {
          if (!(field in round)) continue
          const raw = cleanText(round[field], 32) || 'TBD'
          const at = convertConferenceTime(raw, zone)
          const key = [id, i + 1, field].join('/')
          if (seen.has(key)) continue
          seen.add(key)
          const track = conf.timeline.length > 1 ? '第 ' + (i + 1) + ' 轮' : ''
          const title = [name, year, track, label + (field === 'decision_deadline' ? '' : ' DDL')]
            .filter(Boolean)
            .join(' ')
          rows.push({
            key,
            id,
            name,
            title,
            rank,
            desc,
            year,
            zone,
            field,
            label,
            comment,
            raw,
            link,
            track,
            at,
          })
          if (rows.length > 40000) throw Error('会议条目过多。')
        }
      }
    }
  }
  if (!rows.some((t) => t.at)) throw Error('未读到可用的截稿时间。')
  return rows
}
export function filterCatalog(
  items,
  { text = '', stage = 'sub', rank = '', history = false, now = Date.now() } = {},
) {
  const compact = (s) => s.toLowerCase().replace(/[-_ .\/]+/g, '')
  const terms = text.toLowerCase().trim().split(/\s+/).map(compact).filter(Boolean)
  const acronym = compact(text.replace(/\d{4}/g, ''))
  const matches = []
  for (const r of items) {
    if (
      stage === 'sub'
        ? !['abstract_deadline', 'deadline'].includes(r.field)
        : stage !== 'all' && r.field !== stage
    )
      continue
    if (rank && r.rank !== rank) continue
    if (r.at != null && r.at <= now && !history) continue
    const name = compact(r.name),
      hay = compact([r.name, r.year, r.desc, r.comment, r.id].join(' '))
    if (!terms.every((t) => hay.includes(t))) continue
    const exact = acronym && acronym === name
    const group =
      (!acronym || exact ? 0 : name.includes(acronym) ? 1 : 2) * 4 + (r.at == null ? 2 : r.at <= now ? 1 : 0)
    matches.push({ r, group, sort: r.at == null ? -r.year : r.at <= now ? -r.at : r.at })
  }
  return matches
    .sort((a, b) => a.group - b.group || a.sort - b.sort || a.r.title.localeCompare(b.r.title))
    .map((m) => m.r)
}
export function asPlan(t) {
  if (!Number.isFinite(t.at)) throw Error('时间待定，不能设置倒计时。')
  return normalizeRule({
    title: t.title,
    repeat: 'once',
    point: true,
    from: dayKey(new Date(t.at)),
    start: localClock(t.at),
    action: 'focus',
    clock: 'start',
    window: 0,
    conference: { key: t.key, at: t.at, field: t.field, source: t.raw + ' ' + t.zone },
  })
}
export async function getCatalogText(fetcher = fetch) {
  const response = await fetcher(CONFERENCE_SOURCE, {
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
    signal: AbortSignal.timeout(16000),
  })
  if (!response.ok || Number(response.headers.get('content-length')) > catalogLimit)
    throw Error('会议数据暂不可用。')
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let text = '',
    bytes = 0
  const reader = response.body.getReader()
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    bytes += value.length
    if (bytes > catalogLimit) {
      await reader.cancel()
      throw Error('数据超出限制。')
    }
    text += decoder.decode(value, { stream: true })
  }
  return text + decoder.decode()
}
