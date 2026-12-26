import { expect, test } from 'vitest'
import { instantOf, upcomingReminders } from './reminding'
import type { Goal, Plan, Reminder, Rest, Session } from './types'

const iso = (n: number) => new Date(n).toISOString()
test('hora local em qualquer fuso, mesmo quando a hora muda', () => {
  expect(iso(instantOf('2026-07-01', '18:30', 'Africa/Maputo'))).toBe('2026-07-01T16:30:00.000Z')
  expect(iso(instantOf('2026-07-01', '00:15', 'Africa/Maputo'))).toBe('2026-06-30T22:15:00.000Z')
  // Lisboa muda para a hora de Verão em 29 de Março de 2026.
  expect(iso(instantOf('2026-03-28', '08:00', 'Europe/Lisbon'))).toBe('2026-03-28T08:00:00.000Z')
  expect(iso(instantOf('2026-03-29', '08:00', 'Europe/Lisbon'))).toBe('2026-03-29T07:00:00.000Z')
})

const goal = { id: 'g', title: 'Falar inglês', status: 'activa' } as Goal
const base = {
  goals: [goal],
  plans: [{ goalId: 'g', days: [0, 2], minutes: 5 } as Plan], // segunda e quarta
  reminders: [{ goalId: 'g', on: true, hour: '18:30', daily: false, snoozedUntil: null, lastDay: null } as Reminder],
  sessions: [] as Session[],
  rests: [] as Rest[],
  today: '2026-07-06', // segunda
  tz: 'Africa/Maputo',
  now: Date.parse('2026-07-06T08:00:00Z'),
}
const days = (x = {}) => upcomingReminders({ ...base, ...x }).map((r) => iso(r.at).slice(5, 10))

test('avisos do telemóvel seguem o plano e calam-se quando devem', () => {
  expect(days()).toEqual(['07-06', '07-08', '07-13', '07-15'])
  expect(days({ now: Date.parse('2026-07-06T17:00:00Z') })[0]).toBe('07-08')
  expect(days({ sessions: [{ goalId: 'g', day: '2026-07-06', state: 'concluida' }] })[0]).toBe('07-08')
  expect(days({ goals: [{ ...goal, status: 'arquivada' }] })).toEqual([])
  expect(days({ reminders: [{ ...base.reminders[0]!, on: false }] })).toEqual([])
  expect(days({ reminders: [{ ...base.reminders[0]!, daily: true }] })).toHaveLength(14)
})
