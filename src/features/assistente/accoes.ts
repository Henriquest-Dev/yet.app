import { z } from 'zod'
import type { Data } from '@/app/data'
import {
  addNote,
  addProgress,
  createGoal,
  deleteNote,
  finishNote,
  prepareSession,
  restUntil,
  saveEvidence,
  saveReminder,
  saveToday,
  setGoalStatus,
  toggleStep,
  uid,
  updatePlan,
  YetError,
} from '@/data/repo'
import { daysLabel, hourLabel, longDay, relDay } from '@/domain/calendar'
import { goalSchema, kindFor, labelFor } from '@/domain/goals'
import { planNextStep } from '@/domain/planner'
import type { Mood } from '@/domain/types'
import type { IconName } from '@/ui/icons'
import type { Context } from './contexto'

export interface Card {
  icon: IconName
  title: string
  sub: string
  to?: string
  /** Abre o email, as mensagens ou o WhatsApp com o texto pronto. */
  href?: string
}
export interface Call {
  nome: string
  args: unknown
}

const DAY = /^\d{4}-\d{2}-\d{2}$/
// Os modelos mandam por vezes campos vazios em vez de os omitir.
const maybe = <T extends z.ZodType>(t: T) => z.preprocess((v) => (v === '' || v === null ? undefined : v), t.optional())
const text = z.string().trim().min(1).max(500)
const day = z.string().regex(DAY)
const hour = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
const minutes = z.coerce.number().int().min(1).max(240)
const days = z
  .array(z.coerce.number().int().min(0).max(6))
  .max(7)
  .transform((x) => [...new Set(x)].sort())

const no = (m: string): never => {
  throw new YetError(m)
}
type World = { d: Data; ctx: Context }
const pick = (w: World, ref: string) =>
  w.ctx.ids.get(ref.trim().toLowerCase()) ?? no('Não encontrei a que te referes. Diz-me o nome.')
const goalOf = (w: World, ref: string) => w.d.goals.find((g) => g.id === pick(w, ref)) ?? no('Essa meta já não existe.')
const taskOf = (w: World, ref: string) =>
  w.d.notes.find((n) => n.id === pick(w, ref)) ?? no('Essa tarefa já não existe.')

const act = <T extends z.ZodType>(shape: T, run: (a: z.infer<T>, w: World) => Promise<Card>) => ({
  run: (args: unknown, w: World) => {
    const a = shape.safeParse(args)
    return a.success ? run(a.data, w) : Promise.reject(new YetError('Faltou um dado para fazer isto. Diz-me melhor.'))
  },
})

const LINK = {
  email: (to: string, subject: string, body: string) =>
    `mailto:${encodeURIComponent(to).replaceAll('%40', '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
  sms: (to: string, _s: string, body: string) =>
    `sms:${to.replace(/[^\d+]/g, '')}${/iPhone|iPad/.test(navigator.userAgent) ? '&' : '?'}body=${encodeURIComponent(body)}`,
  whatsapp: (to: string, _s: string, body: string) =>
    `https://wa.me/${to.replace(/\D/g, '')}?text=${encodeURIComponent(body)}`,
}
const CHANNEL = { email: 'Abrir no email', sms: 'Abrir nas mensagens', whatsapp: 'Abrir no WhatsApp' }

export const ACTIONS: Record<string, ReturnType<typeof act>> = {
  criar_meta: act(
    z.object({
      titulo: text,
      unidade: maybe(z.string().trim().max(24)),
      alvo: maybe(z.coerce.number().positive()),
      etapas: maybe(z.array(z.string().trim()).max(30)),
      dias: maybe(days),
      minutos: maybe(minutes),
      hora: maybe(hour),
      prazo: maybe(day),
    }),
    async (a) => {
      const kind = kindFor(a.titulo)
      const steps = (a.etapas ?? []).filter(Boolean)
      const measure = steps.length ? 'etapas' : a.alvo && a.unidade ? 'contagem' : 'aberta'
      const goal = {
        title: a.titulo,
        measure,
        unit: measure === 'contagem' ? a.unidade! : measure === 'etapas' ? 'etapas' : '',
        start: 0,
        target: measure === 'contagem' ? a.alvo! : 0,
        deadline: a.prazo ?? '',
        steps: steps.map((title) => ({ title })),
      } as const
      const ok = goalSchema.safeParse(goal)
      if (!ok.success) return no(ok.error.issues[0]!.message)
      const plan = { days: a.dias ?? [0, 2, 4], minutes: a.minutos ?? 10, hour: a.hora ?? null }
      const g = await createGoal(uid(), {
        ...plan,
        title: goal.title,
        measure,
        unit: goal.unit,
        start: 0,
        target: measure === 'contagem' ? goal.target : null,
        deadline: a.prazo ?? null,
        steps,
        kind,
        label: labelFor(goal.title, kind),
        why: '',
        wish: '',
        sign: '',
        smallStep: '',
        book: '',
      })
      return { icon: 'alvo', title: g.title, sub: `Meta criada • ${daysLabel(plan.days)}`, to: `/metas/${g.id}` }
    },
  ),
  mudar_plano: act(
    z.object({ meta: text, dias: maybe(days), minutos: maybe(minutes), hora: maybe(hour) }),
    async (a, w) => {
      const g = goalOf(w, a.meta)
      if (!a.dias && !a.minutos && !a.hora) return no('Diz-me os dias, os minutos ou a hora.')
      const p = await updatePlan(g.id, {
        ...(a.dias && { days: a.dias }),
        ...(a.minutos && { minutes: a.minutos }),
        ...(a.hora && { hour: a.hora }),
      })
      if (a.hora) await saveReminder(g.id, { hour: a.hora })
      const sub = [daysLabel(p.days), `${p.minutes} min`, p.hour && hourLabel(p.hour)].filter(Boolean).join(' • ')
      return { icon: 'relogio', title: g.title, sub, to: `/metas/${g.id}` }
    },
  ),
  mudar_estado_da_meta: act(
    z.object({ meta: text, estado: z.enum(['activa', 'pausa', 'arquivada', 'alcancada']) }),
    async (a, w) => {
      const g = goalOf(w, a.meta)
      await setGoalStatus(g.id, a.estado)
      const sub = {
        activa: 'De volta ao activo',
        pausa: 'Em pausa',
        arquivada: 'Arquivada. Podes recuperá-la no perfil.',
        alcancada: 'Meta alcançada',
      }[a.estado]
      return { icon: a.estado === 'pausa' ? 'pausa' : 'alvo', title: g.title, sub, to: `/metas/${g.id}` }
    },
  ),
  lembrete_da_meta: act(z.object({ meta: text, ligado: z.boolean(), hora: maybe(hour) }), async (a, w) => {
    const g = goalOf(w, a.meta)
    const r = await saveReminder(g.id, { on: a.ligado, ...(a.hora && { hour: a.hora }) })
    const sub = r.on ? `Lembrete às ${hourLabel(r.hour)}` : 'Lembrete desligado'
    return { icon: 'sino', title: g.title, sub, to: '/perfil/lembretes' }
  }),
  registar_avanco: act(z.object({ meta: text, valor: z.coerce.number() }), async (a, w) => {
    const g = goalOf(w, a.meta)
    if (g.measure !== 'contagem' && g.measure !== 'numero') return no('Esta meta avança com sessões ou etapas.')
    const sum = g.measure === 'contagem'
    if (sum && a.valor <= 0) return no('O avanço tem de ser maior do que zero.')
    await addProgress(g.id, `assistente:${uid()}`, sum ? 'soma' : 'valor', a.valor)
    return { icon: 'barras', title: g.title, sub: `${sum ? '+' : ''}${a.valor} ${g.unit}`, to: `/metas/${g.id}` }
  }),
  concluir_etapa: act(z.object({ etapa: text, feita: z.boolean().default(true) }), async (a, w) => {
    const s = w.d.steps.find((x) => x.id === pick(w, a.etapa)) ?? no('Essa etapa já não existe.')
    await toggleStep(s.id, a.feita)
    return { icon: 'certo', title: s.title, sub: a.feita ? 'Etapa feita' : 'Etapa reaberta', to: `/metas/${s.goalId}` }
  }),
  abrir_sessao: act(z.object({ meta: text }), async (a, w) => {
    const goal = goalOf(w, a.meta)
    const sessions = w.d.sessions.filter((s) => s.goalId === goal.id)
    const open = sessions.find((s) => ['curso', 'pausada', 'revisao'].includes(s.state))
    const today = w.d.profile.today?.day === w.d.today ? w.d.profile.today : null
    const plan = w.d.plans.find((p) => p.goalId === goal.id)
    const step = planNextStep({ goal, plan, sessions, minutes: today?.minutes, mood: today?.mood })
    const s = open ?? (await prepareSession(goal.id, step.task, step.minutes))
    return { icon: 'tocar', title: s.task.short, sub: `${s.minutes} min • Toca para começar`, to: `/sessao/${s.id}` }
  }),
  criar_tarefa: act(z.object({ texto: text, dia: maybe(day), hora: maybe(hour) }), async (a, w) => {
    const when = a.dia ?? (a.hora ? w.d.today : null)
    const n = await addNote('tarefa', a.texto, when, a.hora ?? null)
    const sub = [n.day ? relDay(n.day, w.d.today) : 'Sem data', n.hour && hourLabel(n.hour)].filter(Boolean).join(' • ')
    return { icon: n.hour ? 'sino' : 'certo', title: n.text, sub: `Tarefa • ${sub}` }
  }),
  concluir_tarefa: act(z.object({ tarefa: text }), async (a, w) => {
    const n = taskOf(w, a.tarefa)
    await finishNote(n.id, true)
    return { icon: 'certo', title: n.text, sub: 'Feito' }
  }),
  retirar_tarefa: act(z.object({ tarefa: text }), async (a, w) => {
    const n = taskOf(w, a.tarefa)
    await deleteNote(n.id)
    return { icon: 'lixo', title: n.text, sub: 'Tarefa retirada' }
  }),
  guardar_nota: act(z.object({ texto: z.string().trim().min(1).max(5000), meta: maybe(text) }), async (a, w) => {
    const goalId = a.meta ? goalOf(w, a.meta).id : null
    const r = await saveEvidence({ goalId, type: 'nota', title: a.texto.slice(0, 48), text: a.texto })
    return { icon: 'lapis', title: r.title, sub: 'Nota guardada', to: `/registos/${r.id}` }
  }),
  estado_de_hoje: act(
    z.object({ humor: maybe(z.coerce.number().int().min(1).max(5)), minutos: maybe(minutes) }),
    async (a) => {
      if (!a.humor && !a.minutos) return no('Diz-me como estás ou quanto tempo tens.')
      await saveToday({ ...(a.humor && { mood: a.humor as Mood }), ...(a.minutos && { minutes: a.minutos }) })
      const sub = a.minutos ? `Tens ${a.minutos} minutos` : 'Estado actualizado'
      return { icon: 'estrela', title: 'O teu dia', sub, to: '/hoje' }
    },
  ),
  descansar: act(z.object({ ate: day }), async (a) => {
    await restUntil(a.ate)
    return { icon: 'lua', title: 'Bom descanso', sub: `Voltas a ${longDay(a.ate)}`, to: '/hoje' }
  }),
  guardar_memoria: act(z.object({ texto: text }), async (a) => {
    await addNote('memoria', a.texto)
    return { icon: 'estrela', title: a.texto, sub: 'Vou lembrar-me' }
  }),
  esquecer: act(z.object({ memoria: text }), async (a, w) => {
    const n = taskOf(w, a.memoria)
    await deleteNote(n.id)
    return { icon: 'lixo', title: n.text, sub: 'Esquecido' }
  }),
  preparar_mensagem: act(
    z.object({
      canal: z.enum(['email', 'sms', 'whatsapp']),
      para: maybe(z.string().trim().max(200)),
      assunto: maybe(z.string().trim().max(200)),
      texto: z.string().trim().min(1).max(5000),
    }),
    async (a) => ({
      icon: 'seta',
      title: CHANNEL[a.canal],
      sub: a.texto,
      href: LINK[a.canal](a.para ?? '', a.assunto ?? '', a.texto),
    }),
  ),
}

/** Executa por ordem. Uma acção que falha explica-se a si própria e não impede as outras. */
export async function runCalls(calls: Call[], w: World) {
  const cards: Card[] = []
  const problems: string[] = []
  for (const c of calls) {
    try {
      const a = Object.hasOwn(ACTIONS, c.nome) ? ACTIONS[c.nome] : undefined
      if (a) cards.push(await a.run(c.args, w))
    } catch (e) {
      problems.push(e instanceof YetError ? e.message : 'Uma destas coisas não ficou guardada. Tenta outra vez.')
    }
  }
  return { cards, problems }
}
