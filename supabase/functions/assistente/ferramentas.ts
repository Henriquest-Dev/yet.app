// O que o assistente sabe fazer. Quem executa é a aplicação, que volta a validar cada campo.
const txt = (description: string) => ({ type: 'string', description })
const int = (description: string) => ({ type: 'integer', description })
const dia = (o: string) => txt(`${o}, no formato AAAA-MM-DD`)
const hora = (o: string) => txt(`${o}, no formato HH:MM`)
const dias = {
  type: 'array',
  items: { type: 'integer' },
  description: 'Dias da semana: 0 segunda, 1 terça … 6 domingo',
}
const tool = (name: string, description: string, properties: Record<string, unknown>, required: string[] = []) => ({
  type: 'function',
  function: { name, description, parameters: { type: 'object', properties, required } },
})
export const TOOLS = [
  tool(
    'criar_meta',
    'Cria uma meta a longo prazo com plano semanal. Para uma coisa pontual usa criar_tarefa.',
    {
      titulo: txt('Frase curta no infinitivo, por exemplo «Ler 12 livros»'),
      unidade: txt('O que se conta, por exemplo «livros»'),
      alvo: { type: 'number', description: 'Quantidade a atingir, só quando há unidade' },
      etapas: { type: 'array', items: { type: 'string' }, description: 'Passos, quando a meta é uma lista de passos' },
      dias,
      minutos: int('Minutos por sessão, de 5 a 120'),
      hora: hora('Hora do lembrete'),
      prazo: dia('Data limite'),
    },
    ['titulo'],
  ),
  tool(
    'mudar_plano',
    'Muda os dias, os minutos ou a hora de uma meta.',
    { meta: txt('Referência, como m1'), dias, minutos: int('Minutos por sessão'), hora: hora('Hora da prática') },
    ['meta'],
  ),
  tool(
    'mudar_estado_da_meta',
    'Põe a meta em pausa, reactiva-a, arquiva-a ou dá-a como alcançada. Se pedirem para apagar, arquiva.',
    {
      meta: txt('Referência, como m1'),
      estado: { type: 'string', enum: ['activa', 'pausa', 'arquivada', 'alcancada'] },
    },
    ['meta', 'estado'],
  ),
  tool(
    'lembrete_da_meta',
    'Liga, desliga ou muda a hora do lembrete de uma meta.',
    { meta: txt('Referência, como m1'), ligado: { type: 'boolean' }, hora: hora('Hora do lembrete') },
    ['meta', 'ligado'],
  ),
  tool(
    'registar_avanco',
    'Regista um avanço numa meta com número: quanto juntou agora, ou o resultado actual se a meta for um resultado.',
    { meta: txt('Referência, como m1'), valor: { type: 'number' } },
    ['meta', 'valor'],
  ),
  tool(
    'concluir_etapa',
    'Marca ou desmarca uma etapa de uma meta.',
    { etapa: txt('Referência, como e1'), feita: { type: 'boolean' } },
    ['etapa', 'feita'],
  ),
  tool(
    'abrir_sessao',
    'Prepara a sessão de prática de hoje de uma meta, quando a pessoa quer começar.',
    { meta: txt('Referência, como m1') },
    ['meta'],
  ),
  tool(
    'criar_tarefa',
    'Cria uma tarefa ou lembrete pontual. Com dia e hora, o telemóvel avisa.',
    { texto: txt('O que há a fazer'), dia: dia('Dia'), hora: hora('Hora do aviso') },
    ['texto'],
  ),
  tool('concluir_tarefa', 'Dá uma tarefa como feita.', { tarefa: txt('Referência, como t1') }, ['tarefa']),
  tool('retirar_tarefa', 'Retira uma tarefa que já não interessa.', { tarefa: txt('Referência, como t1') }, ['tarefa']),
  tool(
    'guardar_nota',
    'Guarda uma nota no percurso da pessoa.',
    { texto: txt('O texto da nota'), meta: txt('Referência da meta, se houver') },
    ['texto'],
  ),
  tool('estado_de_hoje', 'Regista como a pessoa está hoje e o tempo que tem.', {
    humor: int('1 muito em baixo, 3 assim-assim, 5 óptimo'),
    minutos: int('Minutos livres hoje'),
  }),
  tool('descansar', 'Põe tudo em descanso até um dia, exclusive.', { ate: dia('Dia em que volta') }, ['ate']),
  tool('guardar_memoria', 'Guarda um facto duradouro sobre a pessoa.', { texto: txt('O facto, numa frase curta') }, [
    'texto',
  ]),
  tool('esquecer', 'Apaga uma memória.', { memoria: txt('Referência, como r1') }, ['memoria']),
  tool(
    'preparar_mensagem',
    'Escreve um email, SMS ou mensagem de WhatsApp pronto a enviar com um toque.',
    {
      canal: { type: 'string', enum: ['email', 'sms', 'whatsapp'] },
      para: txt('Email ou número com indicativo, só se a pessoa o deu'),
      assunto: txt('Assunto do email'),
      texto: txt('Mensagem completa, na voz da pessoa'),
    },
    ['canal', 'texto'],
  ),
]
