import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { blank, type Log } from '../src/model'
import { mergeWithOverlaps } from '../src/overlap'
import { quickStartTopics } from '../src/quickStart'
import { backupStamp, importSettings, readTransfer, reviewOverlaps } from '../src/transfer'
import { stringify } from '../src/yaml'

const docs = readFileSync(new URL('../docs/quick-start.md', import.meta.url), 'utf8')

test('each GitHub quick-start section and step is available in the offline guide', () => {
  const topics = quickStartTopics(docs)
  assert.deepEqual(quickStartTopics(docs.replaceAll('\n', '\r\n')), topics)
  assert.deepEqual(
    topics.map(([heading]) => heading),
    Array.from(docs.matchAll(/^## (.+)$/gm), (m) => m[1]),
  )
  for (const [heading, body] of topics) {
    assert.ok(Array.isArray(body) && body.length >= 2, heading)
    for (const step of body) {
      assert.ok(step && !step.includes('\n'), heading + ' needs a separate line for each step')
      assert.equal(step.split('**').length % 2, 1, step)
      for (const [, link] of step.matchAll(/\]\(([^)]+)\)/g)) assert.equal(new URL(link).protocol, 'https:')
    }
  }
  const sections = new Set(
    topics.map(([title]) =>
      title
        .toLowerCase()
        .replace(/[^a-z0-9 ]/g, '')
        .replaceAll(' ', '-'),
    ),
  )
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
  for (const [, anchor] of (docs + '\n' + readme).matchAll(/\]\((?:docs\/quick-start\.md)?#([^)]+)\)/g)) {
    if (docs.includes('](#' + anchor + ')') || readme.includes('](docs/quick-start.md#' + anchor + ')'))
      assert.ok(sections.has(anchor), 'missing quick-start section ' + anchor)
  }
})

test('full backup names distinguish exports by local time with filename-safe separators', () => {
  const morning = backupStamp(new Date(2026, 2, 10, 7, 3, 9))
  const evening = backupStamp(new Date(2026, 2, 10, 19, 8, 50))
  assert.equal(morning, '2026-03-10_07-03-09')
  assert.equal(evening, '2026-03-10_19-08-50')
  assert.ok(morning < evening)
})

function handoff(local: Log, remote: Log, acceptEdits = false) {
  const review = readTransfer(stringify(remote), 'glog-backup.yaml', local)
  assert.ok(review.full)
  const matches = reviewOverlaps(local, review)
  const merged = mergeWithOverlaps(
    local,
    review.incoming,
    matches,
    new Map(matches.map((m) => [m.incoming.id, acceptEdits ? 'replace' : 'keep'] as const)),
    acceptEdits ? 'incoming' : 'local',
  )
  importSettings(merged.log, review.incoming)
  return merged
}

test('full backup phone → computer → phone with reviewed edits and repeat imports counts each event once', () => {
  const phone = blank()
  const date = '2026-01-03'
  phone.workouts.push({ id: 'visit', name: 'Morning visit', date, exercises: [] })
  phone.entries.push({ id: 'meal', kind: 'meal', name: 'Lunch', protein: 12, date })
  phone.settings.unit = 'kg'
  const computer = handoff(blank(), phone).log
  assert.deepEqual(computer, phone)
  assert.equal(handoff(computer, phone).duplicates, 2)
  computer.workouts[0].name = 'Lunchtime visit'
  computer.entries[0].protein = 22
  computer.entries.push({ id: 'scale', kind: 'body', name: 'Body weight', date, amount: 70, unit: 'kg' })
  const defaults = handoff(phone, computer)
  assert.equal(defaults.kept, 1)
  assert.equal(defaults.conflicts, 1)
  assert.equal(defaults.log.entries[0].protein, 12)
  const reviewed = handoff(phone, computer, true)
  assert.equal(reviewed.added, 1)
  assert.equal(reviewed.changed, 2)
  assert.deepEqual(reviewed.log, computer)
  const repeat = handoff(reviewed.log, computer)
  assert.equal(repeat.duplicates, 3)
  assert.equal(repeat.added, 0)
  assert.deepEqual(repeat.log, computer)
})
