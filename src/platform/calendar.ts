import type { Goal, Plan, Reminder } from '@/domain/types'

const DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU']
const clean = (s: string) =>
  s
    .replace(/\\/g, '\\\\')
    .replace(/[,;]/g, (c) => `\\${c}`)
    .replace(/\r?\n/g, '\\n')

/** Calendário semanal em hora local flutuante: funciona mesmo com o Yet. fechado, porque quem avisa é o calendário. */
export function toCalendar(items: { goal: Goal; plan: Plan | undefined; reminder: Reminder }[], from: string) {
  const day = from.replaceAll('-', '')
  const events = items.flatMap(({ goal, plan, reminder }) => {
    const days = reminder.daily ? [0, 1, 2, 3, 4, 5, 6] : (plan?.days ?? [])
    if (!days.length) return []
    return [
      'BEGIN:VEVENT',
      `UID:${reminder.id}@yet`,
      `DTSTAMP:${day}T000000Z`,
      `DTSTART:${day}T${reminder.hour.replace(':', '')}00`,
      `DURATION:PT${plan?.minutes ?? 10}M`,
      `RRULE:FREQ=WEEKLY;BYDAY=${days.map((d) => DAYS[d]).join(',')}${goal.deadline ? `;UNTIL=${goal.deadline.replaceAll('-', '')}T235959` : ''}`,
      `SUMMARY:${clean(`Yet. ${goal.title}`)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'TRIGGER:PT0M',
      `DESCRIPTION:${clean(goal.title)}`,
      'END:VALARM',
      'END:VEVENT',
    ]
  })
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Yet//PT',
    'CALSCALE:GREGORIAN',
    ...events,
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}
