import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { changePlan, initialSnapshot } from '../src/model.js'
export function dataDir() {
  return resolve(
    process.env.DAFEIYU_DATA_DIR || join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'dafeiyu'),
  )
}
export class Store {
  constructor(folder = dataDir()) {
    mkdirSync(folder, { recursive: true, mode: 0o700 })
    this.db = new DatabaseSync(join(folder, 'planner.sqlite'))
    this.db.exec(
      'PRAGMA busy_timeout=4000; PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS plan (id INTEGER PRIMARY KEY, value TEXT NOT NULL); CREATE TABLE IF NOT EXISTS alerts (key TEXT PRIMARY KEY, stamp INTEGER NOT NULL)',
    )
    this.db.prepare('INSERT OR IGNORE INTO plan VALUES (1,?)').run(JSON.stringify(initialSnapshot()))
    this.db.prepare('DELETE FROM alerts WHERE stamp < ?').run(Date.now() - 45 * 86400000)
    this.read = this.db.prepare('SELECT value FROM plan WHERE id=1')
  }
  get() {
    return JSON.parse(this.read.get().value)
  }
  change(op) {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const before = this.get(),
        after = changePlan(before, op, randomUUID)
      if (before !== after) this.db.prepare('UPDATE plan SET value=? WHERE id=1').run(JSON.stringify(after))
      this.db.exec('COMMIT')
      return after
    } catch (e) {
      this.db.exec('ROLLBACK')
      throw e
    }
  }
  claim(key) {
    if (
      typeof key !== 'string' ||
      key.length > 160 ||
      !/^(start|soon|end|due)\/\d{4}-\d{2}-\d{2}\/[\w-]+\/\d{2}:\d{2}$/.test(key)
    )
      throw Error('提醒标识无效。')
    return (
      this.db.prepare('INSERT OR IGNORE INTO alerts (key,stamp) VALUES (?,?)').run(key, Date.now())
        .changes === 1
    )
  }
  close() {
    this.db.close()
  }
}
