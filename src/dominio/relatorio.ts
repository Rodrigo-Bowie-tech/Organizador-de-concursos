// Relatório da semana (30/11/2026, a pedido do usuário: fechamento semanal em PDF por e-mail). Junta
// os números de uma semana de domingo a sábado para o fechamento: horas líquidas por dia contra a meta,
// planejado × realizado, horas e questões por assunto (com a faixa da regra de corte), simulados, vales
// e o plano da semana seguinte. A análise do mentor é escrita à parte (scripts/relatorio-semanal.ts).

import { intervalosAtivos, intervalosDePausa } from './cronometro';
import { diaSP, instanteSP, somarDias } from './datas';
import { todasAsQuestoes } from './desempenho';
import { prontidao, type Prontidao } from './objetivo';
import { blocoDeEstudo, minutos } from './planejador';
import type { BlocoPlanejado, Concurso, ConfigVales, Configuracao, DiaISO, Disciplina, Id, ObjetivoCentral, RegistroQuestoes, Sessao, Simulado, Topico, UsoVale } from './tipos';
import { estadoDosVales, segundosDoVale } from './vales';
import { CHAVE_GESTAO, GESTAO_E_PLANEJAMENTO } from './rotulos';

/** Regra de corte por desempenho: ≥ 85% consolidado, 70–84% atenção, < 70% crítico. */
export type Faixa = 'consolidado' | 'atencao' | 'critico';
export const faixaDoAcerto = (taxa: number): Faixa => (taxa >= 0.85 ? 'consolidado' : taxa >= 0.7 ? 'atencao' : 'critico');

export interface DiaDoRelatorio {
  dia: DiaISO;
  estudadoSeg: number;
  pausadoSeg: number;
}

export interface AssuntoDoRelatorio {
  disciplinaId: Id | null;
  nome: string;
  concurso: string;
  estudadoSeg: number;
  /** Minutos dos blocos de estudo planejados para o assunto na semana (feitos ou não). */
  planejadoMin: number;
  feitas: number;
  acertos: number;
  faixa: Faixa | null;
  /** Tópicos com questões na semana: título, feitas, acertos. */
  topicos: { titulo: string; feitas: number; acertos: number; faixa: Faixa }[];
}

export interface BlocoDoRelatorio {
  dia: DiaISO;
  inicio: string;
  fim: string;
  assunto: string;
  topico: string;
  tipo: string;
  status: BlocoPlanejado['status'];
}

export interface RelatorioSemana {
  semana: DiaISO;
  fim: DiaISO;
  dias: DiaDoRelatorio[];
  totalSeg: number;
  pausadoSeg: number;
  metaDiariaSeg: number;
  metaSemanalSeg: number;
  diasComEstudo: number;
  diasNaMeta: number;
  semanaAnteriorSeg: number;
  plano: { blocos: number; feitos: number; parciais: number; pulados: number; naoFeitos: number; minutos: number };
  assuntos: AssuntoDoRelatorio[];
  questoes: { feitas: number; acertos: number };
  simulados: (Simulado & { concurso: string })[];
  /** Vales ganhos (atividades) e usados na semana, com o tempo líquido de cada uso. */
  vales: { ganhos: string[]; usados: { atividade: string; seg: number }[] };
  proximaSemana: BlocoDoRelatorio[];
  provas: { nome: string; dia: DiaISO; dias: number }[];
  /** Termômetro do objetivo central no dia do relatório, se houver objetivo. */
  objetivo: Prontidao | null;
}

export interface EntradaRelatorio {
  semana: DiaISO;
  agora: Date | number;
  sessoes: Sessao[];
  ativa: Sessao | null;
  registrosQuestoes: RegistroQuestoes[];
  blocos: BlocoPlanejado[];
  disciplinas: Disciplina[];
  concursos: Concurso[];
  simulados: Simulado[];
  config: Pick<Configuracao, 'metaDiariaMin' | 'metaSemanalMin'> & { vales?: ConfigVales | null; objetivo?: ObjetivoCentral | null };
  usosVales: UsoVale[];
  /** Plano da semana seguinte, se diferente de `blocos` (com os não feitos já passados para a frente). */
  blocosAFrente?: BlocoPlanejado[];
}

/** Segundos de cada intervalo que caem entre `de` e `ate` (ms), divididos pelo dia de SP do começo. */
function porDia(intervalos: [number, number][], de: number, ate: number): Map<DiaISO, number> {
  const mapa = new Map<DiaISO, number>();
  for (const [a0, z0] of intervalos) {
    let a = Math.max(a0, de);
    const z = Math.min(z0, ate);
    while (a < z) {
      const dia = diaSP(a);
      const fimDoDia = instanteSP(somarDias(dia, 1)).getTime();
      const ate2 = Math.min(z, fimDoDia);
      mapa.set(dia, (mapa.get(dia) ?? 0) + (ate2 - a) / 1000);
      a = ate2;
    }
  }
  return mapa;
}

export function relatorioDaSemana(e: EntradaRelatorio): RelatorioSemana {
  const fim = somarDias(e.semana, 6);
  const de = instanteSP(e.semana).getTime();
  const ate = Math.min(instanteSP(somarDias(e.semana, 7)).getTime(), Number(e.agora));
  const todas = [...e.sessoes, ...(e.ativa ? [e.ativa] : [])];
  const ativos = (s: Sessao) => intervalosAtivos(s, e.agora);
  const estudo = porDia(todas.flatMap(ativos), de, ate);
  const pausa = porDia(todas.flatMap((s) => intervalosDePausa(s, e.agora)), de, ate);
  const dias = Array.from({ length: 7 }, (_, i) => somarDias(e.semana, i)).map((dia) => ({
    dia,
    estudadoSeg: Math.round(estudo.get(dia) ?? 0),
    pausadoSeg: Math.round(pausa.get(dia) ?? 0),
  }));
  const totalSeg = dias.reduce((t, d) => t + d.estudadoSeg, 0);
  const metaDiariaSeg = e.config.metaDiariaMin * 60;
  const anterior = porDia(todas.flatMap(ativos), instanteSP(somarDias(e.semana, -7)).getTime(), de);

  // Planejado × realizado: os blocos de estudo da semana que ficaram no plano.
  const daSemana = e.blocos.filter((b) => blocoDeEstudo(b) && b.dia >= e.semana && b.dia <= fim);
  const conta = (s: BlocoPlanejado['status']) => daSemana.filter((b) => b.status === s).length;

  // Por assunto: horas líquidas, minutos planejados e questões.
  const nomeDisc = new Map(e.disciplinas.map((d) => [d.id, d]));
  const nomeConc = new Map(e.concursos.map((c) => [c.id, c.nome]));
  const topicoDe = (id: Id | null): Topico | undefined => (id ? e.disciplinas.find((d) => d.topicos[id])?.topicos[id] : undefined);
  const assuntos = new Map<string, AssuntoDoRelatorio>();
  const assunto = (disciplinaId: Id | null, gestao = false): AssuntoDoRelatorio => {
    const chave = gestao ? CHAVE_GESTAO : disciplinaId ?? '';
    let a = assuntos.get(chave);
    if (!a) {
      const d = disciplinaId ? nomeDisc.get(disciplinaId) : undefined;
      a = { disciplinaId, nome: gestao ? GESTAO_E_PLANEJAMENTO : d?.nome ?? (disciplinaId ? 'Disciplina removida' : 'Sem assunto'), concurso: d ? nomeConc.get(d.concursoId) ?? '' : '', estudadoSeg: 0, planejadoMin: 0, feitas: 0, acertos: 0, faixa: null, topicos: [] };
      assuntos.set(chave, a);
    }
    return a;
  };
  for (const s of todas) {
    const seg = [...porDia(ativos(s), de, ate).values()].reduce((t, x) => t + x, 0);
    if (seg > 0) assunto(s.tipo === 'gestao' ? null : s.disciplinaId, s.tipo === 'gestao').estudadoSeg += Math.round(seg);
  }
  for (const b of daSemana) assunto(b.disciplinaId).planejadoMin += minutos(b);
  const questoes = todasAsQuestoes(e.sessoes, e.registrosQuestoes).filter((q) => q.dia >= e.semana && q.dia <= fim);
  const porTopico = new Map<string, { titulo: string; feitas: number; acertos: number; disciplinaId: Id | null }>();
  for (const q of questoes) {
    const a = assunto(q.disciplinaId);
    a.feitas += q.feitas;
    a.acertos += q.acertos;
    const chave = `${q.disciplinaId ?? ''}|${q.topicoId ?? ''}`;
    const t = porTopico.get(chave) ?? { titulo: topicoDe(q.topicoId)?.titulo ?? 'Disciplina inteira', feitas: 0, acertos: 0, disciplinaId: q.disciplinaId };
    t.feitas += q.feitas;
    t.acertos += q.acertos;
    porTopico.set(chave, t);
  }
  for (const t of porTopico.values()) {
    assunto(t.disciplinaId).topicos.push({ titulo: t.titulo, feitas: t.feitas, acertos: t.acertos, faixa: faixaDoAcerto(t.acertos / t.feitas) });
  }
  for (const a of assuntos.values()) {
    if (a.feitas) a.faixa = faixaDoAcerto(a.acertos / a.feitas);
    a.topicos.sort((x, y) => x.acertos / x.feitas - y.acertos / y.feitas);
  }

  const vales = estadoDosVales(e.config.vales, e.sessoes, e.ativa, e.usosVales, e.agora);
  const naSemana = (iso: string) => {
    const t = Date.parse(iso);
    return t >= de && t < ate;
  };

  const seguinte = somarDias(e.semana, 7);
  const proximaSemana = (e.blocosAFrente ?? e.blocos)
    .filter((b) => b.status === 'planejado' && b.dia >= seguinte && b.dia <= somarDias(seguinte, 6) && b.motivo !== 'rotina' && b.motivo !== 'gestao')
    .sort((a, b) => `${a.dia}${a.inicio}`.localeCompare(`${b.dia}${b.inicio}`))
    .map((b) => {
      const d = b.disciplinaId ? nomeDisc.get(b.disciplinaId) : undefined;
      const revisoes = (b.revisoes ?? []).map((id) => topicoDe(id)?.titulo).filter(Boolean) as string[];
      return {
        dia: b.dia,
        inicio: b.inicio,
        fim: b.fim,
        assunto: b.titulo || (b.motivo === 'simulado' ? 'Simulado' : d?.nome ?? (b.tipo === 'revisao' ? 'Revisões' : 'Estudo')),
        topico: topicoDe(b.topicoId)?.titulo ?? (revisoes.length ? revisoes.join(' · ') : b.motivo === 'simulado' ? nomeConc.get(b.concursoId ?? '') ?? '' : 'Disciplina inteira'),
        tipo: b.motivo === 'revisao_atrasada' ? 'Revisão atrasada' : b.motivo,
        status: b.status,
      };
    });

  const hoje = diaSP(e.agora);
  return {
    semana: e.semana,
    fim,
    dias,
    totalSeg,
    pausadoSeg: dias.reduce((t, d) => t + d.pausadoSeg, 0),
    metaDiariaSeg,
    metaSemanalSeg: e.config.metaSemanalMin * 60,
    diasComEstudo: dias.filter((d) => d.estudadoSeg >= 60).length,
    diasNaMeta: dias.filter((d) => metaDiariaSeg > 0 && d.estudadoSeg >= metaDiariaSeg).length,
    semanaAnteriorSeg: Math.round([...anterior.values()].reduce((t, x) => t + x, 0)),
    plano: { blocos: daSemana.length, feitos: conta('feito'), parciais: conta('parcial'), pulados: conta('pulado'), naoFeitos: conta('planejado'), minutos: daSemana.reduce((t, b) => t + minutos(b), 0) },
    assuntos: [...assuntos.values()].filter((a) => a.estudadoSeg > 0 || a.planejadoMin > 0 || a.feitas > 0).sort((a, b) => b.estudadoSeg - a.estudadoSeg || b.planejadoMin - a.planejadoMin),
    questoes: { feitas: questoes.reduce((t, q) => t + q.feitas, 0), acertos: questoes.reduce((t, q) => t + q.acertos, 0) },
    simulados: e.simulados.filter((s) => s.dia >= e.semana && s.dia <= fim).map((s) => ({ ...s, concurso: nomeConc.get(s.concursoId) ?? '' })),
    vales: { ganhos: vales.ganhos.filter((v) => naSemana(v.ganhoEm)).map((v) => v.atividade), usados: e.usosVales.filter((u) => naSemana(u.inicio)).map((u) => ({ atividade: u.atividade, seg: segundosDoVale(u, e.agora) })) },
    proximaSemana,
    provas: e.concursos
      .filter((c) => c.dataProva && c.dataProva >= hoje)
      .map((c) => ({ nome: c.nome, dia: c.dataProva as DiaISO, dias: Math.round((instanteSP(c.dataProva as DiaISO).getTime() - instanteSP(hoje).getTime()) / 86_400_000) }))
      .sort((a, b) => a.dia.localeCompare(b.dia)),
    objetivo: e.config.objetivo
      ? prontidao(e.config.objetivo, {
          concursos: e.concursos,
          disciplinas: e.disciplinas,
          sessoes: e.sessoes,
          ativa: e.ativa,
          registrosQuestoes: e.registrosQuestoes,
          simulados: e.simulados,
          hoje,
          agora: e.agora,
        })
      : null,
  };
}
