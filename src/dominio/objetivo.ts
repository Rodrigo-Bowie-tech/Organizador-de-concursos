// Objetivo central (07/12/2026, a pedido do usuário: "ficar preparado para ser primeiro colocado de
// engenharia elétrica num futuro concurso do TRF3; depois de preparado, fazer outros concursos enquanto
// não sai o edital"). O objetivo fica fixo no topo da Home e no fechamento semanal, com um termômetro de
// prontidão medido pelos dados do app: teoria do edital inteira, acerto alto e constante nas questões,
// simulados acima da meta e, se o concurso tem discursiva, uma por semana.

import { segundosLiquidos } from './cronometro';
import { diaSP, instanteSP, somarDias } from './datas';
import { todasAsQuestoes } from './desempenho';
import { topicoConcluido, topicosFolha } from './painel';
import type { Concurso, DiaISO, Disciplina, Id, ObjetivoCentral, RegistroQuestoes, Sessao, Simulado } from './tipos';

/** Metas da prontidão: o nível de quem disputa o primeiro lugar. */
export const PRONTIDAO = {
  /** Acerto geral nas questões da janela. */
  acertoGeral: 0.9,
  /** Acerto mínimo de cada disciplina, com pelo menos `questoesPorDisciplina` questões na janela. */
  acertoDisciplina: 0.85,
  questoesPorDisciplina: 10,
  janelaDias: 30,
  /** Os últimos N simulados do concurso, todos na meta (nota de corte do concurso, ou 90% sem ela). */
  simulados: 3,
  notaSimulado: 0.9,
  /** Discursivas (sessões da disciplina discursiva) nos últimos 28 dias. */
  discursivas: 4,
} as const;

export interface CriterioProntidao {
  id: 'teoria' | 'acerto' | 'simulados' | 'discursiva';
  nome: string;
  detalhe: string;
  /** 0 a 1. */
  progresso: number;
  cumprido: boolean;
}

export interface Prontidao {
  objetivo: ObjetivoCentral;
  concurso: Concurso | null;
  /** Dias de hoje até `prontoAte` (negativo depois da data). */
  dias: number;
  criterios: CriterioProntidao[];
  cumpridos: number;
  pronto: boolean;
}

export interface EntradaProntidao {
  concursos: Concurso[];
  disciplinas: Disciplina[];
  sessoes: Sessao[];
  ativa?: Sessao | null;
  registrosQuestoes: RegistroQuestoes[];
  simulados: Simulado[];
  hoje: DiaISO;
  /** Para o tempo da sessão em andamento; sem ele, o fim do dia. */
  agora?: Date | number;
}

const pct = (x: number) => `${Math.round(x * 100)}%`;

export function prontidao(objetivo: ObjetivoCentral, e: EntradaProntidao): Prontidao {
  const concurso = e.concursos.find((c) => c.id === objetivo.concursoId) ?? null;
  const dias = Math.round((instanteSP(objetivo.prontoAte).getTime() - instanteSP(e.hoje).getTime()) / 86_400_000);
  const doConcurso = e.disciplinas.filter((d) => d.concursoId === objetivo.concursoId);
  const objetivas = doConcurso.filter((d) => d.tipo !== 'discursiva');
  const criterios: CriterioProntidao[] = [];

  // 1. Teoria: todos os tópicos-folha do edital (os cortados também: o primeiro lugar não corta nada).
  const folhas = objetivas.flatMap((d) => topicosFolha(d.topicos));
  const concluidos = folhas.filter(topicoConcluido).length;
  criterios.push({
    id: 'teoria',
    nome: 'Edital inteiro estudado',
    detalhe: folhas.length ? `${concluidos} de ${folhas.length} tópicos com a teoria concluída` : 'Edital ainda sem tópicos cadastrados',
    progresso: folhas.length ? concluidos / folhas.length : 0,
    cumprido: folhas.length > 0 && concluidos === folhas.length,
  });

  // 2. Acerto nos últimos 30 dias. Questões de tópicos vinculados (outro concurso, mesmo assunto) contam
  // para a disciplina do objetivo.
  const disciplinaDoTopico = new Map<Id, Id>();
  const disciplinaDoGrupo = new Map<string, Id>();
  for (const d of objetivas) {
    for (const t of Object.values(d.topicos)) {
      disciplinaDoTopico.set(t.id, d.id);
      if (t.grupoEquivalenciaId) disciplinaDoGrupo.set(t.grupoEquivalenciaId, d.id);
    }
  }
  for (const d of e.disciplinas) {
    if (d.concursoId === objetivo.concursoId) continue;
    for (const t of Object.values(d.topicos)) {
      const alvo = t.grupoEquivalenciaId ? disciplinaDoGrupo.get(t.grupoEquivalenciaId) : undefined;
      if (alvo) disciplinaDoTopico.set(t.id, alvo);
    }
  }
  const idsObjetivas = new Set(objetivas.map((d) => d.id));
  const desde = somarDias(e.hoje, -(PRONTIDAO.janelaDias - 1));
  const porDisciplina = new Map<Id, { feitas: number; acertos: number }>();
  for (const q of todasAsQuestoes(e.sessoes, e.registrosQuestoes)) {
    if (q.dia < desde || q.dia > e.hoje) continue;
    const disc = (q.topicoId && disciplinaDoTopico.get(q.topicoId)) || (q.disciplinaId && idsObjetivas.has(q.disciplinaId) ? q.disciplinaId : null);
    if (!disc) continue;
    const a = porDisciplina.get(disc) ?? { feitas: 0, acertos: 0 };
    a.feitas += q.feitas;
    a.acertos += q.acertos;
    porDisciplina.set(disc, a);
  }
  const feitas = [...porDisciplina.values()].reduce((t, a) => t + a.feitas, 0);
  const acertos = [...porDisciplina.values()].reduce((t, a) => t + a.acertos, 0);
  const geral = feitas ? acertos / feitas : 0;
  const naMeta = objetivas.filter((d) => {
    const a = porDisciplina.get(d.id);
    return a && a.feitas >= PRONTIDAO.questoesPorDisciplina && a.acertos / a.feitas >= PRONTIDAO.acertoDisciplina;
  }).length;
  criterios.push({
    id: 'acerto',
    nome: `Acerto de ${pct(PRONTIDAO.acertoGeral)} nos últimos ${PRONTIDAO.janelaDias} dias`,
    detalhe: feitas
      ? `${pct(geral)} em ${feitas} questões · ${naMeta} de ${objetivas.length} disciplinas com ${PRONTIDAO.questoesPorDisciplina}+ questões e ${pct(PRONTIDAO.acertoDisciplina)}+`
      : 'Nenhuma questão lançada nos últimos 30 dias',
    progresso: objetivas.length ? (Math.min(1, geral / PRONTIDAO.acertoGeral) + naMeta / objetivas.length) / 2 : 0,
    cumprido: objetivas.length > 0 && geral >= PRONTIDAO.acertoGeral && naMeta === objetivas.length,
  });

  // 3. Simulados: os últimos N do concurso, todos na meta.
  const meta = (s: Simulado) => (concurso?.notaCorte != null ? s.notaTotal >= concurso.notaCorte : s.notaMaxima > 0 && s.notaTotal / s.notaMaxima >= PRONTIDAO.notaSimulado);
  const ultimos = e.simulados
    .filter((s) => s.concursoId === objetivo.concursoId && s.dia <= e.hoje)
    .sort((a, b) => b.dia.localeCompare(a.dia))
    .slice(0, PRONTIDAO.simulados);
  let seguidos = 0;
  for (const s of ultimos) {
    if (!meta(s)) break;
    seguidos++;
  }
  const alvo = concurso?.notaCorte != null ? `nota ${concurso.notaCorte}+` : `${pct(PRONTIDAO.notaSimulado)}+`;
  criterios.push({
    id: 'simulados',
    nome: `${PRONTIDAO.simulados} simulados seguidos na meta (${alvo})`,
    detalhe: ultimos.length ? `${seguidos} seguido(s) na meta · último: ${ultimos[0].notaTotal}/${ultimos[0].notaMaxima}` : 'Nenhum simulado do concurso ainda',
    progresso: seguidos / PRONTIDAO.simulados,
    cumprido: seguidos >= PRONTIDAO.simulados,
  });

  // 4. Discursiva, se o concurso tem: uma por semana (sessões da disciplina nos últimos 28 dias).
  const discursivas = new Set(doConcurso.filter((d) => d.tipo === 'discursiva').map((d) => d.id));
  if (discursivas.size) {
    const de28 = somarDias(e.hoje, -27);
    const agora = e.agora ?? instanteSP(somarDias(e.hoje, 1)).getTime();
    const feitasD = [...e.sessoes, ...(e.ativa ? [e.ativa] : [])].filter((s) => {
      const dia = diaSP(s.inicio);
      return s.disciplinaId && discursivas.has(s.disciplinaId) && dia >= de28 && dia <= e.hoje && segundosLiquidos(s, agora) >= 60;
    }).length;
    criterios.push({
      id: 'discursiva',
      nome: `Discursiva toda semana (${PRONTIDAO.discursivas} em 4 semanas)`,
      detalhe: `${feitasD} nas últimas 4 semanas`,
      progresso: Math.min(1, feitasD / PRONTIDAO.discursivas),
      cumprido: feitasD >= PRONTIDAO.discursivas,
    });
  }

  const cumpridos = criterios.filter((c) => c.cumprido).length;
  return { objetivo, concurso, dias, criterios, cumpridos, pronto: cumpridos === criterios.length };
}
