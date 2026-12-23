import { describe, expect, it } from 'vitest';
import { comNovoEstudoMin, estadoDosVales, fimDoVale, itensDoTreino, segundosDoVale, VALES_PADRAO } from '../../src/dominio/vales';
import type { Sessao, UsoVale } from '../../src/dominio/tipos';

const cfg = { ...VALES_PADRAO, desde: '2026-11-27T03:00:00.000Z' }; // 27/11, 00:00 em SP

function sessao(id: string, inicio: string, fim: string | null, pausas: Sessao['pausas'] = []): Sessao {
  return {
    id, concursoId: null, disciplinaId: null, topicoId: null, tipo: 'teoria', inicio, fim, pausas, segundosLiquidos: null,
    questoesFeitas: 0, acertos: 0, paginas: 0, concluiuTeoria: false, anotacoes: '', origem: 'cronometro',
  } as Sessao;
}

describe('vales de descanso', () => {
  it('a cada 2 h de estudo um vale, alternando música e exercícios, sem recomeçar a cada dia', () => {
    const sessoes = [
      sessao('a', '2026-11-27T23:00:00Z', '2026-11-28T01:00:00Z'), // 27/11 20h–22h
      sessao('b', '2026-11-28T12:00:00Z', '2026-11-28T13:30:00Z'), // 28/11 9h–10h30
    ];
    const e = estadoDosVales(cfg, sessoes, null, [], new Date('2026-11-28T15:00:00Z'));
    expect(e.ganhos.map((v) => `${v.numero} ${v.atividade} ${v.ganhoEm}`)).toEqual(['0 Música 2026-11-28T01:00:00.000Z']);
    expect(e.proximo).toMatchObject({ atividade: 'Exercícios físicos', faltaSeg: 30 * 60, progresso: 0.75 });
    const mais = [...sessoes, sessao('c', '2026-11-28T16:00:00Z', '2026-11-28T18:30:00Z')];
    const e2 = estadoDosVales(cfg, mais, null, [], new Date('2026-11-28T19:00:00Z'));
    // 2 h + 1,5 h + 2,5 h = 6 h: Música, Exercícios e Música de novo.
    expect(e2.ganhos.map((v) => v.atividade)).toEqual(['Música', 'Exercícios físicos', 'Música']);
    expect(e2.ganhos[1].ganhoEm).toBe('2026-11-28T16:30:00.000Z');
    expect(e2.ganhos[2].ganhoEm).toBe('2026-11-28T18:30:00.000Z');
    expect(e2.proximo).toMatchObject({ atividade: 'Exercícios físicos', faltaSeg: 2 * 3600, progresso: 0 });
  });

  it('pausas não contam, o estudo antes do começo da contagem não conta e a sessão em andamento conta', () => {
    const antes = sessao('x', '2026-11-26T12:00:00Z', '2026-11-26T18:00:00Z');
    const pausada = sessao('p', '2026-11-27T12:00:00Z', '2026-11-27T15:00:00Z', [{ inicio: '2026-11-27T13:00:00Z', fim: '2026-11-27T14:00:00Z' }]);
    const ativa = sessao('agora', '2026-11-27T23:00:00Z', null);
    const e = estadoDosVales(cfg, [antes, pausada], ativa, [], new Date('2026-11-27T23:30:00Z'));
    expect(e.estudadoSeg).toBe(2.5 * 3600);
    expect(e.ganhos).toHaveLength(1);
    expect(e.proximo?.faltaSeg).toBe(1.5 * 3600);
  });

  it('usar um vale gasta tempo do saldo; parado antes, a sobra fica guardada; no limite, para sozinho', () => {
    const sessoes = [sessao('a', '2026-11-27T12:00:00Z', '2026-11-27T16:00:00Z')]; // 4 h: Música e Exercícios
    const uso: UsoVale = { id: 'u', numero: null, atividade: 'Música', minutos: 60, inicio: '2026-11-27T17:00:00Z', fim: null };
    const e = estadoDosVales(cfg, sessoes, null, [uso], new Date('2026-11-27T17:20:00Z'));
    expect(e.emUso).toMatchObject({ id: 'u', usadoSeg: 20 * 60, restaSeg: 40 * 60, pausado: false });
    expect(e.saldos.map((s) => `${s.atividade} ${s.saldoSeg / 60}`)).toEqual(['Música 40', 'Exercícios físicos 60']);
    // Chegou a 1 h de uso: o vale para sozinho e o saldo de Música zera.
    const depois = estadoDosVales(cfg, sessoes, null, [uso], new Date('2026-11-27T18:01:00Z'));
    expect(depois.emUso).toBeNull();
    expect(depois.saldos[0].saldoSeg).toBe(0);
    expect(fimDoVale(uso, new Date('2026-11-27T18:01:00Z'))).toBe(Date.parse('2026-11-27T18:00:00Z'));
    // Terminado com 30 min: os outros 30 ficam guardados.
    const cedo = { ...uso, fim: '2026-11-27T17:30:00Z' };
    const e2 = estadoDosVales(cfg, sessoes, null, [cedo], new Date('2026-11-27T17:40:00Z'));
    expect(e2.emUso).toBeNull();
    expect(e2.saldos[0]).toMatchObject({ saldoSeg: 30 * 60, usados: 1, ganhos: 1 });
    expect(estadoDosVales(null, sessoes, null, [], new Date()).proximo).toBeNull();
  });

  it('pausado, o vale não gasta: o tempo pausado fica fora e o fim anda junto', () => {
    const sessoes = [sessao('a', '2026-11-27T12:00:00Z', '2026-11-27T14:00:00Z')]; // 2 h: 1 h de Música
    const uso: UsoVale = { id: 'u', numero: null, atividade: 'Música', minutos: 60, inicio: '2026-11-27T17:00:00Z', fim: null, pausas: [{ inicio: '2026-11-27T17:10:00Z', fim: null }] };
    // Pausado desde 17:10: às 17:40 só 10 min foram usados.
    const pausado = estadoDosVales(cfg, sessoes, null, [uso], new Date('2026-11-27T17:40:00Z'));
    expect(pausado.emUso).toMatchObject({ usadoSeg: 10 * 60, restaSeg: 50 * 60, pausado: true });
    // Retomado às 17:30: 20 min de pausa, então o vale vai até 18:20.
    const retomado: UsoVale = { ...uso, pausas: [{ inicio: '2026-11-27T17:10:00Z', fim: '2026-11-27T17:30:00Z' }] };
    expect(estadoDosVales(cfg, sessoes, null, [retomado], new Date('2026-11-27T17:40:00Z')).emUso).toMatchObject({ usadoSeg: 20 * 60, pausado: false });
    expect(fimDoVale(retomado, new Date('2026-11-27T18:30:00Z'))).toBe(Date.parse('2026-11-27T18:20:00Z'));
    expect(segundosDoVale(retomado, new Date('2026-11-27T18:30:00Z'))).toBe(3600);
    expect(estadoDosVales(cfg, sessoes, null, [retomado], new Date('2026-11-27T18:30:00Z')).emUso).toBeNull();
  });

  it('usar antes de ganhar deixa o saldo da atividade negativo, e os próximos vales dela quitam', () => {
    // 1 h de estudo: nenhum vale ainda. Música usada adiantada (aula de música).
    const sessoes = [sessao('a', '2026-11-27T12:00:00Z', '2026-11-27T13:00:00Z')];
    const aula: UsoVale = { id: 'u', numero: null, atividade: 'Música', minutos: 60, inicio: '2026-11-27T20:00:00Z', fim: '2026-11-27T21:00:00Z', adiantado: true };
    const e = estadoDosVales(cfg, sessoes, null, [aula], new Date('2026-11-27T22:00:00Z'));
    expect(e.saldos.map((s) => `${s.atividade} ${s.saldoSeg / 60}`)).toEqual(['Música -60', 'Exercícios físicos 0']);
    expect(e.saldos[0].quitaEmSeg).toBe(3600); // falta 1 h para o 1º vale, que é de Música
    expect(e.emUso).toBeNull(); // registrada depois de feita: sem cronômetro
    // Depois de 2 h de estudo a Música está quitada; com mais 2 h, 1 h de Exercícios guardada.
    const mais = [...sessoes, sessao('b', '2026-11-28T12:00:00Z', '2026-11-28T16:00:00Z')];
    const e2 = estadoDosVales(cfg, mais, null, [aula], new Date('2026-11-28T17:00:00Z'));
    expect(e2.saldos.map((s) => s.saldoSeg)).toEqual([0, 3600]);
    // Duas Músicas adiantadas: a segunda só quita no 3º vale (Música, Exercícios, Música).
    const duas = [aula, { ...aula, id: 'u2', inicio: '2026-11-27T21:00:00Z', fim: '2026-11-27T22:00:00Z' }];
    expect(estadoDosVales(cfg, sessoes, null, duas, new Date('2026-11-27T22:00:00Z')).saldos[0]).toMatchObject({ saldoSeg: -7200, quitaEmSeg: 5 * 3600 });
    // Meia hora adiantada é quitada pelo primeiro vale de Música.
    const meia = { ...aula, minutos: 30, fim: '2026-11-27T20:30:00Z' };
    expect(estadoDosVales(cfg, sessoes, null, [meia], new Date('2026-11-27T22:00:00Z')).saldos[0]).toMatchObject({ saldoSeg: -1800, quitaEmSeg: 3600 });
  });

  it('treino da atividade: um item por linha, sem linhas vazias nem marcadores', () => {
    expect(itensDoTreino('  Aquecimento: 8 min \n\n- Barra fixa: 4 séries\n2. Shuttle run\n• Corrida de 12 min\n')).toEqual([
      'Aquecimento: 8 min',
      'Barra fixa: 4 séries',
      'Shuttle run',
      'Corrida de 12 min',
    ]);
    expect(itensDoTreino(undefined)).toEqual([]);
    // O treino não muda a contagem dos vales.
    const comTreino = { ...cfg, atividades: cfg.atividades.map((a, i) => (i === 1 ? { ...a, treino: 'Barra fixa' } : a)) };
    const s = [sessao('a', '2026-11-27T23:00:00Z', '2026-11-28T03:00:00Z')];
    expect(estadoDosVales(comTreino, s, null, [], new Date('2026-11-28T04:00:00Z')).ganhos.map((v) => v.atividade)).toEqual(['Música', 'Exercícios físicos']);
  });

  it('mudar o "um vale a cada" vale só dali em diante: o passado fica com a regra da época', () => {
    // 5 h de estudo com 2 h por vale: 2 vales e 1 h feita para o terceiro.
    const antes = [sessao('a', '2026-12-20T12:00:00Z', '2026-12-20T17:00:00Z')];
    const mudou = '2026-12-21T00:00:00Z';
    const tres = comNovoEstudoMin(cfg, 180, new Date(mudou));
    expect(tres.regrasAnteriores).toEqual([{ ate: '2026-12-21T00:00:00.000Z', estudoMin: 120 }]);
    expect(comNovoEstudoMin(tres, 180, new Date())).toBe(tres);
    const e = estadoDosVales(tres, antes, null, [], new Date('2026-12-21T01:00:00Z'));
    expect(e.ganhos.map((v) => v.ganhoEm)).toEqual(['2026-12-20T14:00:00.000Z', '2026-12-20T16:00:00.000Z']);
    // O terceiro completa-se pela regra nova (3 h), contando a 1 h já feita.
    expect(e.proximo).toMatchObject({ faltaSeg: 2 * 3600 });
    // A regra antiga recalculava tudo: 5 h ÷ 3 h = 1 vale só.
    expect(estadoDosVales({ ...cfg, estudoMin: 180 }, antes, null, [], new Date('2026-12-21T01:00:00Z')).ganhos).toHaveLength(1);
    const depois = [...antes, sessao('b', '2026-12-21T12:00:00Z', '2026-12-21T17:00:00Z')];
    const e2 = estadoDosVales(tres, depois, null, [], new Date('2026-12-21T18:00:00Z'));
    expect(e2.ganhos.map((v) => v.ganhoEm).slice(2)).toEqual(['2026-12-21T14:00:00.000Z', '2026-12-21T17:00:00.000Z']);
    expect(e2.proximo).toMatchObject({ faltaSeg: 3 * 3600 });
    // Uma sessão que atravessa a mudança: o trecho de antes conta pela regra de antes.
    const atravessa = [sessao('c', '2026-12-20T22:00:00Z', '2026-12-21T03:00:00Z')];
    expect(estadoDosVales(tres, atravessa, null, [], new Date('2026-12-21T04:00:00Z')).ganhos.map((v) => v.ganhoEm)).toEqual(['2026-12-21T00:00:00.000Z', '2026-12-21T03:00:00.000Z']);
  });

  it('baixar a regra com mais estudo feito do que a nova pede dá o vale na hora da mudança', () => {
    const tres = { ...cfg, estudoMin: 180 };
    const sessoes = [sessao('a', '2026-12-20T12:00:00Z', '2026-12-20T14:30:00Z')]; // 2,5 h de 3 h
    const dois = comNovoEstudoMin(tres, 120, new Date('2026-12-20T20:00:00Z'));
    const e = estadoDosVales(dois, sessoes, null, [], new Date('2026-12-20T21:00:00Z'));
    expect(e.ganhos.map((v) => v.ganhoEm)).toEqual(['2026-12-20T20:00:00.000Z']);
    expect(e.proximo).toMatchObject({ faltaSeg: 1.5 * 3600 });
  });
});
