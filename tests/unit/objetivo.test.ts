import { describe, expect, it } from 'vitest';
import { prontidao } from '../../src/dominio/objetivo';
import type { Concurso, Disciplina, ObjetivoCentral, RegistroQuestoes, Sessao, Simulado, Topico } from '../../src/dominio/tipos';

const HOJE = '2026-12-07';
const OBJ: ObjetivoCentral = { concursoId: 'trf3', titulo: '1º lugar no TRF3', prontoAte: '2027-09-30' };

const topico = (id: string, extra: Partial<Topico> = {}): Topico => ({
  id, paiId: null, titulo: id, ordem: 0, status: 'nao_iniciado', autoavaliacao: null, incidencia: null, grupoEquivalenciaId: null, ...extra,
});
const disciplina = (id: string, concursoId: string, topicos: Topico[], extra: Partial<Disciplina> = {}): Disciplina => ({
  id, concursoId, editalId: null, nome: id, peso: 1, numQuestoes: 10, tipo: 'especifica', ordem: 0, cor: '#000',
  topicos: Object.fromEntries(topicos.map((t) => [t.id, t])), ...extra,
});
const concurso = (id: string, notaCorte: number | null = null): Concurso => ({
  id, nome: id, orgao: id, banca: 'Vunesp', cargo: '', area: '', dataProva: null, status: 'previsto', link: '', notaCorte, prioridade: 5, criadoEm: '2026-12-07T00:00:00Z',
});
const registro = (topicoId: string | null, disciplinaId: string, dia: string, feitas: number, acertos: number): RegistroQuestoes => ({
  id: `${topicoId}-${dia}-${feitas}`, concursoId: null, disciplinaId, topicoId, dia, feitas, acertos, fonte: '',
});
const simulado = (dia: string, nota: number, maximo = 60): Simulado => ({
  id: dia, concursoId: 'trf3', titulo: dia, dia, duracaoMin: 240, notas: [], notaTotal: nota, notaMaxima: maximo, observacoes: '',
});
const sessao = (disciplinaId: string, inicio: string, min: number): Sessao => ({
  id: `${disciplinaId}-${inicio}`, concursoId: 'trf3', disciplinaId, topicoId: null, tipo: 'teoria', inicio,
  fim: new Date(Date.parse(inicio) + min * 60_000).toISOString(), pausas: [], segundosLiquidos: min * 60,
  questoesFeitas: 0, acertos: 0, paginas: 0, anotacoes: '', origem: 'manual', concluiuTeoria: false,
});

describe('objetivo central: prontidão', () => {
  const base = { concursos: [concurso('trf3'), concurso('camara')], sessoes: [], registrosQuestoes: [], simulados: [], hoje: HOJE };

  it('sem dados, nada cumprido; conta os dias até a data', () => {
    const p = prontidao(OBJ, { ...base, disciplinas: [disciplina('ee', 'trf3', [topico('a'), topico('b')])] });
    expect(p.dias).toBe(297);
    expect(p.criterios.map((c) => c.id)).toEqual(['teoria', 'acerto', 'simulados']);
    expect(p.cumpridos).toBe(0);
    expect(p.pronto).toBe(false);
    expect(p.criterios[0].detalhe).toBe('0 de 2 tópicos com a teoria concluída');
  });

  it('pronto quando a teoria acabou, o acerto está na meta em todas as disciplinas e os 3 últimos simulados também', () => {
    const disciplinas = [
      disciplina('ee', 'trf3', [topico('a', { status: 'revisado' }), topico('b', { status: 'dominado' })]),
      disciplina('pt', 'trf3', [topico('p', { status: 'teoria_concluida' })], { tipo: 'basica' }),
    ];
    const registrosQuestoes = [registro('a', 'ee', '2026-12-01', 20, 19), registro('p', 'pt', '2026-12-05', 10, 9)];
    const simulados = [simulado('2026-11-01', 40), simulado('2026-11-15', 55), simulado('2026-11-22', 56), simulado('2026-12-01', 57)];
    const p = prontidao(OBJ, { ...base, disciplinas, registrosQuestoes, simulados });
    expect(p.criterios.every((c) => c.cumprido)).toBe(true);
    expect(p.pronto).toBe(true);
  });

  it('acerto: só a janela de 30 dias, cada disciplina com 10+ questões e 85%+; tópicos vinculados de outro concurso contam', () => {
    const disciplinas = [
      disciplina('ee', 'trf3', [topico('a', { grupoEquivalenciaId: 'g1' })]),
      disciplina('pt', 'trf3', [topico('p')]),
      disciplina('cam', 'camara', [topico('ca', { grupoEquivalenciaId: 'g1' })]),
    ];
    const registrosQuestoes = [
      registro('ca', 'cam', '2026-12-02', 20, 19), // Câmara, vinculado a 'a': conta para 'ee'
      registro('p', 'pt', '2026-12-03', 8, 8), // poucas questões: Português fora da meta
      registro('p', 'pt', '2026-10-01', 50, 10), // fora da janela
    ];
    const acerto = prontidao(OBJ, { ...base, disciplinas, registrosQuestoes }).criterios.find((c) => c.id === 'acerto')!;
    expect(acerto.detalhe).toBe('96% em 28 questões · 1 de 2 disciplinas com 10+ questões e 85%+');
    expect(acerto.cumprido).toBe(false);
  });

  it('simulados: conta os seguidos a partir do último; a nota de corte do concurso vence os 90%', () => {
    const disciplinas = [disciplina('ee', 'trf3', [topico('a')])];
    const simulados = [simulado('2026-11-15', 58), simulado('2026-11-22', 50), simulado('2026-12-01', 56)];
    const s1 = prontidao(OBJ, { ...base, disciplinas, simulados }).criterios.find((c) => c.id === 'simulados')!;
    expect(s1.progresso).toBeCloseTo(1 / 3);
    const s2 = prontidao(OBJ, { ...base, concursos: [concurso('trf3', 50)], disciplinas, simulados }).criterios.find((c) => c.id === 'simulados')!;
    expect(s2.cumprido).toBe(true);
  });

  it('discursiva só entra se o concurso tem: 4 sessões em 4 semanas', () => {
    const disciplinas = [disciplina('ee', 'trf3', [topico('a')]), disciplina('disc', 'trf3', [], { tipo: 'discursiva' })];
    const sessoes = ['2026-11-12', '2026-11-19', '2026-11-26', '2026-12-03'].map((d) => sessao('disc', `${d}T23:00:00Z`, 60));
    const p = prontidao(OBJ, { ...base, disciplinas, sessoes });
    const d = p.criterios.find((c) => c.id === 'discursiva')!;
    expect(d.detalhe).toBe('4 nas últimas 4 semanas');
    expect(d.cumprido).toBe(true);
    // A disciplina discursiva não conta na teoria nem no acerto.
    expect(p.criterios[0].detalhe).toBe('0 de 1 tópicos com a teoria concluída');
  });
});
