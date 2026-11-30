import { describe, expect, it } from 'vitest';
import { faixaDoAcerto, relatorioDaSemana } from '../../src/dominio/relatorio';
import type { BlocoPlanejado, Disciplina, Sessao } from '../../src/dominio/tipos';

const disc: Disciplina = {
  id: 'spda', concursoId: 'embu', editalId: null, nome: 'SPDA', peso: 1, numQuestoes: 2, tipo: 'especifica', ordem: 0, cor: '#000',
  topicos: { s1: { id: 's1', paiId: null, titulo: 'Captação', ordem: 0, status: 'em_estudo', autoavaliacao: null, incidencia: null, grupoEquivalenciaId: null } },
};
const sessao = (id: string, inicio: string, fim: string, extra: Partial<Sessao> = {}): Sessao =>
  ({
    id, concursoId: 'embu', disciplinaId: 'spda', topicoId: 's1', tipo: 'questoes', inicio, fim, pausas: [], segundosLiquidos: null,
    questoesFeitas: 0, acertos: 0, paginas: 0, concluiuTeoria: false, anotacoes: '', origem: 'cronometro', ...extra,
  }) as Sessao;
const bloco = (id: string, dia: string, status: BlocoPlanejado['status']): BlocoPlanejado => ({
  id, dia, inicio: '20:00', fim: '21:00', concursoId: 'embu', disciplinaId: 'spda', topicoId: 's1', tipo: 'questoes', status, motivo: 'questoes',
});

describe('relatório da semana', () => {
  it('horas por dia contra a meta, planejado × realizado, questões com a regra de corte e o plano seguinte', () => {
    const r = relatorioDaSemana({
      semana: '2026-11-22',
      agora: new Date('2026-11-29T23:00:00Z'),
      sessoes: [
        // Terça 24/11, 20h–22h30 com 30 min de pausa: 2 h líquidas.
        sessao('a', '2026-11-24T23:00:00Z', '2026-11-25T01:30:00Z', { pausas: [{ inicio: '2026-11-25T00:00:00Z', fim: '2026-11-25T00:30:00Z' }], questoesFeitas: 10, acertos: 6 }),
        // Semana anterior: 1 h.
        sessao('b', '2026-11-17T23:00:00Z', '2026-11-18T00:00:00Z'),
      ],
      ativa: null,
      registrosQuestoes: [],
      blocos: [bloco('x', '2026-11-24', 'feito'), bloco('y', '2026-11-25', 'planejado'), bloco('z', '2026-11-30', 'planejado')],
      disciplinas: [disc],
      concursos: [{ id: 'embu', nome: 'Embu', orgao: '', banca: '', cargo: '', area: '', dataProva: '2026-12-06', status: 'inscrito', link: '', notaCorte: null, prioridade: 5, criadoEm: '' }],
      simulados: [],
      config: { metaDiariaMin: 120, metaSemanalMin: 840 },
      usosVales: [],
    });
    expect(r.dias.find((d) => d.dia === '2026-11-24')).toMatchObject({ estudadoSeg: 7200, pausadoSeg: 1800 });
    expect(r).toMatchObject({ totalSeg: 7200, diasNaMeta: 1, diasComEstudo: 1, semanaAnteriorSeg: 3600, metaSemanalSeg: 840 * 60 });
    expect(r.plano).toMatchObject({ blocos: 2, feitos: 1, naoFeitos: 1 });
    expect(r.assuntos[0]).toMatchObject({ nome: 'SPDA', estudadoSeg: 7200, planejadoMin: 120, feitas: 10, acertos: 6, faixa: 'critico' });
    expect(r.proximaSemana.map((b) => `${b.dia} ${b.assunto} ${b.topico}`)).toEqual(['2026-11-30 SPDA Captação']);
    expect(r.provas).toEqual([{ nome: 'Embu', dia: '2026-12-06', dias: 7 }]);
  });

  it('faixas da regra de corte', () => {
    expect([0.9, 0.85, 0.84, 0.7, 0.69].map(faixaDoAcerto)).toEqual(['consolidado', 'consolidado', 'atencao', 'atencao', 'critico']);
  });
});
