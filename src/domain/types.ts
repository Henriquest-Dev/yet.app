/** Dia local no formato AAAA-MM-DD, já calculado no fuso da pessoa. */
export type Day = string

export interface Entity {
  id: string
  /** Instantes em UTC (ISO 8601). */
  createdAt: string
  updatedAt: string
  version: number
  ownerId: string
}

export type Mood = 1 | 2 | 3 | 4 | 5
export type Theme = 'claro' | 'escuro' | 'sistema'

export interface Profile extends Entity {
  name: string
  fullName: string
  /** Imagem pequena em data URL, escolhida pela pessoa. */
  photo?: string
  tz: string
  theme: Theme
  reduceMotion: boolean
  onboarded: boolean
  moodHistory: boolean
  /** Dias de histórico emocional a guardar; null guarda sem limite. */
  moodDays: number | null
  surprises: boolean
  /** Meta escolhida manualmente em Hoje. */
  focusGoalId: string | null
  /** Último dia em que a pergunta «Como estás hoje?» foi respondida ou saltada. */
  moodAskedDay: Day | null
  /** Estado de hoje; existe mesmo com o histórico desligado, e só para o próprio dia. */
  today: { day: Day; mood: Mood | null; minutes: number | null } | null
  /** Ausência já apresentada. Impede que a mesma pausa abra a retoma duas vezes. */
  returnShownFor: string | null
  returnShownDay: Day | null
  /** A pessoa ligou o assistente e sabe que as mensagens saem do dispositivo. */
  assistant?: boolean
}

export type GoalKind = 'ingles' | 'escrita' | 'leitura' | 'programacao' | 'projecto' | 'livre'
/** `contagem` parte de zero (3 livros); `numero` vai de um resultado a outro (40 → 60). */
export type Measure = 'sessoes' | 'minutos' | 'contagem' | 'numero' | 'etapas' | 'unica' | 'aberta'
export type GoalStatus = 'activa' | 'pausa' | 'alcancada' | 'arquivada'

export interface Goal extends Entity {
  title: string
  label: string
  kind: GoalKind
  why: string
  /** «Ainda não consigo…» nas palavras da pessoa. */
  wish: string
  /** Sinal de sucesso criado pela pessoa. */
  sign: string
  measure: Measure
  unit: string
  start: number
  target: number | null
  deadline: Day | null
  status: GoalStatus
  priority: number
  achievedAt: string | null
  /** Menor acção que a pessoa reconhece como avanço (metas livres). */
  smallStep: string
  book: string
  /** Mudanças de unidade ficam separadas: só contam eventos desta era. */
  era: number
  eras: { era: number; measure: Measure; unit: string; start: number; target: number | null; until: string }[]
  pausedOn: Day | null
}

export interface Plan extends Entity {
  goalId: string
  /** 0 = segunda … 6 = domingo. Vazio = sem horário. */
  days: number[]
  minutes: number
  hour: string | null
  since: Day
}

export interface Step extends Entity {
  goalId: string
  title: string
  order: number
  doneAt: string | null
}

export type SessionState = 'preparada' | 'curso' | 'pausada' | 'revisao' | 'concluida' | 'abandonada'

export interface TaskRef {
  key: string
  title: string
  short: string
  lead: string
  prompt: string
  instruction: string
  evidence: 'audio' | 'texto' | 'pagina' | 'nenhuma'
}

export interface Session extends Entity {
  goalId: string
  task: TaskRef
  minutes: number
  state: SessionState
  day: Day
  /** Intervalos de trabalho em UTC; o que está em pausa não entra. */
  spans: { from: string; to: string | null }[]
  activeSeconds: number
  recordId: string | null
  draft: string
  completedAt: string | null
  next: string
  obstacle: '' | 'tempo' | 'dificil' | 'interesse'
}

export interface ProgressEvent extends Entity {
  goalId: string
  /** Chave idempotente. Única na base de dados. */
  key: string
  day: Day
  era: number
  type: 'soma' | 'valor'
  amount: number
  sessionId: string | null
  recordId: string | null
  /** Correcção auditável: o evento fica, mas deixa de contar. */
  undoneAt: string | null
}

export type RecordType = 'nota' | 'valor' | 'audio' | 'foto' | 'video'

export interface RecordItem extends Entity {
  goalId: string | null
  sessionId: string | null
  type: RecordType
  title: string
  text: string
  value: number | null
  unit: string
  day: Day
  at: string
  fileId: string | null
  mime: string
  size: number
  duration: number
  peaks: number[]
  first: boolean
  /** Enunciado a que responde, para comparar respostas à mesma pergunta. */
  taskKey: string
  prompt: string
  repeatOf: string | null
}

export interface StoredFile {
  id: string
  data: Blob
}

export interface Reflection extends Entity {
  goalId: string | null
  a: string
  b: string
  /** Resumo legível dos dois momentos, para sobreviver à remoção de um original. */
  aLabel: string
  bLabel: string
  text: string
}

export interface MoodDay extends Entity {
  day: Day
  mood: Mood
  minutes: number | null
}

export interface Skill extends Entity {
  name: string
  goalIds: string[]
}
export interface SkillRating extends Entity {
  skillId: string
  score: number
  note: string
  day: Day
}

/** Descanso deliberado: de `from` até ao dia anterior a `until`. */
export interface Rest extends Entity {
  from: Day
  until: Day
}

export interface Reminder extends Entity {
  goalId: string
  on: boolean
  hour: string
  daily: boolean
  snoozedUntil: string | null
  lastDay: Day | null
}

/** Uma tarefa solta ou uma coisa que o assistente deve lembrar. */
export interface Note extends Entity {
  kind: 'tarefa' | 'memoria'
  text: string
  day: Day | null
  hour: string | null
  doneAt: string | null
  /** O aviso desta hora já foi dado. */
  told: boolean
}

export interface Draft {
  id: string
  value: unknown
  updatedAt: string
}

export interface OutboxItem {
  id: string
  table: string
  entityId: string
  op: 'guardar' | 'apagar'
  /** Ficheiro a retirar do servidor quando o registo é apagado. */
  fileId?: string
  state: 'pendente' | 'erro'
  attempts: number
  nextAt: number
  error: string
}
