import { DEFAULTS, normalizeRule, petPrefs, ruleIdentity, validDay } from './plan.js'
export function initialSnapshot() {
  return { revision: 0, rules: DEFAULTS.map((r) => ({ ...r })), done: [], lead: 5 }
}
export function changePlan(prev, op, newId) {
  if (!op || typeof op !== 'object') throw Error('计划数据无效。')
  const s = { ...prev, rules: [...prev.rules], done: [...prev.done] }
  if (op.type === 'add' || op.type === 'import') {
    if (!Array.isArray(op.rules) || !op.rules.length || op.rules.length > 120)
      throw Error('每次可添加 1–120 项。')
    const entries = op.rules.map(normalizeRule),
      known = new Set(s.rules.map(ruleIdentity))
    for (const rule of entries) {
      if (rule.conference && s.rules.some((x) => x.conference?.key === rule.conference.key)) continue
      const key = ruleIdentity(rule)
      if (known.has(key)) continue
      known.add(key)
      s.rules.push({ ...rule, id: newId() })
    }
    if (s.rules.length === prev.rules.length) return prev
  } else if (op.type === 'edit' || op.type === 'delete') {
    const i = s.rules.findIndex((r) => r.id === op.id)
    if (i < 0 || !op.before || ruleIdentity(s.rules[i]) !== ruleIdentity(op.before))
      throw Error('这条计划已在另一窗口改动。请重新打开后编辑。')
    if (op.type === 'edit') {
      const rule = normalizeRule(op.rule)
      if (s.rules.some((r, j) => i !== j && ruleIdentity(r) === ruleIdentity(rule)))
        throw Error('已有相同的计划。')
      s.rules[i] = { ...rule, id: op.id }
    } else {
      s.rules.splice(i, 1)
      s.done = s.done.filter((k) => !k.endsWith('/' + op.id))
    }
  } else if (op.type === 'done') {
    if (!validDay(op.day) || !s.rules.some((r) => r.id === op.id)) throw Error('找不到这项计划。')
    const key = op.day + '/' + op.id
    s.done = s.done.filter((k) => k !== key)
    if (op.value === true) s.done.push(key)
  } else if (op.type === 'settings') {
    s.settings = petPrefs({ ...s.settings, ...op.patch })
  } else if (op.type === 'lead') {
    if (![0, 5, 10, 15].includes(op.value)) throw Error('提前提醒可选 0、5、10 或 15 分钟。')
    s.lead = op.value
  } else throw Error('无法识别这个操作。')
  s.revision++
  return s
}
