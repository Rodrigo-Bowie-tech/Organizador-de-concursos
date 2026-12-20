import type { BlocoPlanejado, StatusConcurso, StatusTopico, TipoDisciplina, TipoSessao } from './tipos';

export const STATUS_CONCURSO: Record<StatusConcurso, string> = {
  previsto: 'Previsto',
  edital_aberto: 'Edital aberto',
  inscrito: 'Inscrito',
  prova_feita: 'Prova feita',
};

export const STATUS_TOPICO: Record<StatusTopico, string> = {
  nao_iniciado: 'Não iniciado',
  em_estudo: 'Em estudo',
  teoria_concluida: 'Teoria concluída',
  revisado: 'Revisado',
  dominado: 'Dominado',
};

export const TIPO_DISCIPLINA: Record<TipoDisciplina, string> = {
  basica: 'Básica',
  especifica: 'Específica',
  discursiva: 'Discursiva',
};

export const TIPO_SESSAO: Record<TipoSessao, string> = {
  teoria: 'Teoria',
  questoes: 'Questões',
  revisao: 'Revisão',
  lei_seca: 'Lei seca',
  resumo: 'Resumo',
  simulado: 'Simulado',
  gestao: 'Gestão e planejamento',
};

/** Nome do grupo das sessões de gestão nas horas por assunto (não têm disciplina). */
export const GESTAO_E_PLANEJAMENTO = 'Gestão e planejamento';

/** Chave das sessões de gestão nos mapas por disciplina (nunca é id de disciplina). */
export const CHAVE_GESTAO = '#gestao';

/** Tipo do bloco do Planejamento: os de sessão e o da gestão semanal dos concursos. */
export const TIPO_BLOCO: Record<BlocoPlanejado['tipo'], string> = { ...TIPO_SESSAO, gestao: 'Gestão', rotina: 'Pausa' };

/** Cores das disciplinas, na ordem em que são atribuídas. Legíveis nos dois temas. */
export const CORES_DISCIPLINA = [
  '#2bb99a', '#4a90d9', '#e8864a', '#9b6fd0', '#d9577a',
  '#c9a227', '#3fa7b5', '#7f9c3a', '#b5674a', '#5c6fd6',
];

/** Nome do bloco no calendário: a disciplina; sem disciplina, "Simulado", "Revisões" ou "Estudo". */
export function nomeDoBloco(b: { tipo: BlocoPlanejado['tipo']; disciplinaId: string | null; atividade?: string; titulo?: string }, disciplina?: { nome: string }): string {
  if (b.titulo) return b.titulo;
  if (b.tipo === 'gestao') return 'Gestão dos concursos';
  if (b.tipo === 'rotina') return b.atividade || 'Pausa';
  if (disciplina) return disciplina.nome;
  if (b.tipo === 'simulado') return 'Simulado';
  if (b.tipo === 'revisao' && !b.disciplinaId) return 'Revisões';
  return b.disciplinaId ? 'Disciplina removida' : 'Estudo';
}

/** Títulos dos tópicos de um bloco que junta várias revisões. */
export function titulosDasRevisoes(b: { revisoes?: string[] }, disciplinas: { topicos: Record<string, { titulo: string }> }[]): string[] {
  if (!b.revisoes?.length) return [];
  return b.revisoes.map((id) => disciplinas.find((d) => d.topicos[id])?.topicos[id]?.titulo ?? 'Tópico removido');
}
