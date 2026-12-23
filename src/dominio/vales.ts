// Vales de descanso (27/11/2026, a pedido do usuário): a cada `estudoMin` de estudo de verdade
// (cronômetro, registro manual, prática com IA) ganha-se um vale da próxima atividade da lista,
// sempre na mesma ordem e sem recomeçar a cada dia (o que sobra num dia vale no seguinte). O vale
// fica guardado até ser usado; usar abre uma contagem de `minutos`.
//
// Desde 01/12 (a pedido do usuário: "usar os vales antes do previsto, como numa aula de música"),
// dá para usar um vale antes de ganhar ou registrar um uso que já aconteceu: o saldo é por atividade
// (ganhos − usados) e pode ficar negativo; os próximos vales daquela atividade quitam a dívida.
//
// Desde 09/12 (a pedido do usuário: "o tempo dos vales deve ser cronometrado, com pause e tudo"), o
// uso é um cronômetro com pausas e o saldo é em TEMPO: minutos ganhos − tempo líquido usado. Parar
// antes guarda a sobra para a próxima vez; ao chegar no limite do uso (o saldo, ou um vale inteiro
// quando adiantado), o vale apita e para sozinho.
//
// Desde 23/12 (a pedido do usuário: "se eu mudar as horas de se obter um vale, que isso mude a partir
// daquele tempo, sem mexer nos vales e contabilização já passada"), mudar o `estudoMin` guarda a regra
// antiga em `regrasAnteriores`: o estudo de antes continua contado por ela, e o vale que estava pela
// metade completa-se pela regra nova, contando o que já foi estudado para ele.

import { intervalosAtivos } from './cronometro';
import type { ConfigVales, Sessao, UsoVale } from './tipos';

const tempoDo = (u: UsoVale) => ({ inicio: u.inicio, fim: u.fim, pausas: u.pausas ?? [] });

/** Tempo líquido usado num vale (sem as pausas), em segundos, até o limite do uso. */
export function segundosDoVale(u: UsoVale, agora: Date | number): number {
  const ms = intervalosAtivos(tempoDo(u), agora).reduce((t, [a, b]) => t + (b - a), 0);
  return Math.min(u.minutos * 60, Math.floor(ms / 1000));
}

/** Instante em que o uso acabou: o fim marcado ou o momento em que o limite foi atingido; `null` = ainda correndo. */
export function fimDoVale(u: UsoVale, agora: Date | number): number | null {
  let resta = u.minutos * 60_000;
  for (const [a, b] of intervalosAtivos(tempoDo(u), agora)) {
    if (b - a >= resta) return a + resta;
    resta -= b - a;
  }
  return u.fim ? Date.parse(u.fim) : null;
}

/** O uso está pausado agora (a última pausa ainda não terminou). */
export const valePausado = (u: UsoVale) => Boolean(u.pausas?.length && !u.pausas[u.pausas.length - 1].fim);

export const VALES_PADRAO: Omit<ConfigVales, 'desde'> = {
  estudoMin: 120,
  atividades: [
    { nome: 'Música', minutos: 60 },
    { nome: 'Exercícios físicos', minutos: 60 },
  ],
};

/**
 * Itens do treino de uma atividade (05/12/2026, a pedido do usuário: o vale de exercícios com os testes
 * do TAF da PRF): um por linha, sem linhas vazias nem marcadores ("-", "•", "1.") no começo.
 */
export function itensDoTreino(treino: string | null | undefined): string[] {
  return (treino ?? '')
    .split('\n')
    .map((l) => l.trim().replace(/^(?:[-–—•*·]|\d+[.)])\s*/, '').trim())
    .filter(Boolean);
}

/** A configuração com um novo "um vale a cada", valendo a partir de `agora` (a regra de antes fica guardada). */
export function comNovoEstudoMin(cfg: ConfigVales, estudoMin: number, agora: Date | number): ConfigVales {
  if (estudoMin === cfg.estudoMin) return cfg;
  const ate = new Date(Math.max(Number(agora), Date.parse(cfg.desde))).toISOString();
  return { ...cfg, estudoMin, regrasAnteriores: [...(cfg.regrasAnteriores ?? []), { ate, estudoMin: cfg.estudoMin }] };
}

export interface Vale {
  /** Ordem do vale desde o começo da contagem (0, 1, 2…): define a atividade. */
  numero: number;
  atividade: string;
  minutos: number;
  /** Quando as horas de estudo que o pagam se completaram. */
  ganhoEm: string;
}

/** Situação de uma atividade: tempo ganho, tempo usado e o que falta estudar para quitar a dívida. */
export interface SaldoVale {
  atividade: string;
  /** Duração de um vale da atividade. */
  minutos: number;
  /** Vales ganhos (quantidade). */
  ganhos: number;
  /** Usos registrados (quantidade). */
  usados: number;
  /** Tempo ganho − tempo líquido usado, em segundos: negativo = usado antes de ganhar. */
  saldoSeg: number;
  /** Com saldo negativo: estudo que falta até o vale que zera a dívida. */
  quitaEmSeg: number | null;
}

export interface EstadoVales {
  /** Segundos de estudo desde o começo da contagem. */
  estudadoSeg: number;
  ganhos: Vale[];
  /** Por atividade da lista, na ordem dela. */
  saldos: SaldoVale[];
  /** O vale em uso agora (cronômetro correndo ou pausado), se houver. */
  emUso: (UsoVale & { usadoSeg: number; restaSeg: number; pausado: boolean }) | null;
  /** O próximo vale: qual atividade, quanto falta e a parte já estudada (0 a 1). */
  proximo: { atividade: string; minutos: number; faltaSeg: number; progresso: number } | null;
}

const VAZIO: EstadoVales = { estudadoSeg: 0, ganhos: [], saldos: [], emUso: null, proximo: null };

/** Vales ganhos, saldos em tempo, o vale em uso e o próximo, a partir das sessões (inclusive a em andamento). */
export function estadoDosVales(cfg: ConfigVales | null | undefined, sessoes: Sessao[], ativa: Sessao | null, usos: UsoVale[], agora: Date | number): EstadoVales {
  const atividades = (cfg?.atividades ?? []).filter((a) => a.nome.trim() && a.minutos > 0).map((a) => ({ nome: a.nome.trim(), minutos: a.minutos }));
  const passo = (cfg?.estudoMin ?? 0) * 60;
  if (!cfg || !atividades.length || !(passo > 0)) return VAZIO;
  const desde = Date.parse(cfg.desde);
  const agoraMs = Number(agora);
  // Trechos de estudo depois do começo da contagem, na ordem do relógio.
  const trechos = [...sessoes, ...(ativa ? [ativa] : [])]
    .flatMap((s) => intervalosAtivos(s, agoraMs))
    .map(([a, z]): [number, number] => [Math.max(a, desde), Math.min(z, agoraMs)])
    .filter(([a, z]) => z > a)
    .sort((x, y) => x[0] - y[0]);
  // Cada regra de antes vale até o seu `ate`; depois da última, vale a atual.
  const regras = (cfg.regrasAnteriores ?? [])
    .map((r) => ({ ate: Date.parse(r.ate), passo: r.estudoMin * 60 }))
    .filter((r) => r.passo > 0 && Number.isFinite(r.ate))
    .sort((x, y) => x.ate - y.ate);
  const passoEm = (t: number) => regras.find((r) => t < r.ate)?.passo ?? passo;
  // Os trechos são cortados nas mudanças de regra, e cada mudança entra como um instante (trecho vazio):
  // baixar a regra com mais estudo feito do que a nova pede dá o vale ali mesmo.
  const cortes = regras.map((r) => r.ate).filter((t) => t > desde && t <= agoraMs);
  const pedacos: [number, number][] = cortes.map((t): [number, number] => [t, t]);
  for (const [a, z] of trechos) {
    let inicio = a;
    for (const c of cortes) if (c > inicio && c < z) (pedacos.push([inicio, c]), (inicio = c));
    pedacos.push([inicio, z]);
  }
  pedacos.sort((x, y) => x[0] - y[0] || x[1] - y[1]);

  const ganhos: Vale[] = [];
  let acumulado = 0;
  /** Estudo feito para o vale que está sendo ganho. */
  let feito = 0;
  const ganhar = (t: number, p: number) => {
    const atividade = atividades[ganhos.length % atividades.length];
    ganhos.push({ numero: ganhos.length, atividade: atividade.nome, minutos: atividade.minutos, ganhoEm: new Date(t).toISOString() });
    feito = Math.max(0, feito - p);
  };
  for (const [a, z] of pedacos) {
    const p = passoEm(a);
    while (feito >= p - 1e-6) ganhar(a, p);
    let inicio = a;
    while (inicio < z) {
      const ate = Math.min(z, inicio + (p - feito) * 1000);
      feito += (ate - inicio) / 1000;
      acumulado += (ate - inicio) / 1000;
      inicio = ate;
      if (feito >= p - 1e-6) ganhar(ate, p);
    }
  }

  // Saldo de cada atividade em tempo: o que os vales dela renderam menos o tempo líquido usado.
  const usadoSegPor = new Map<string, number>();
  const usosPor = new Map<string, number>();
  for (const u of usos) {
    const a = u.atividade.trim();
    usadoSegPor.set(a, (usadoSegPor.get(a) ?? 0) + segundosDoVale(u, agoraMs));
    usosPor.set(a, (usosPor.get(a) ?? 0) + 1);
  }

  // Estudo que falta até o vale de número n (contando os que ainda vão ser ganhos).
  const faltaAte = (n: number) => Math.max(0, Math.ceil((n - ganhos.length + 1) * passo - feito));
  const saldos = atividades.map((a) => {
    const g = ganhos.filter((v) => v.atividade === a.nome).length;
    const saldoSeg = g * a.minutos * 60 - (usadoSegPor.get(a.nome) ?? 0);
    let quitaEmSeg: number | null = null;
    if (saldoSeg < 0) {
      // O k-ésimo próximo vale desta atividade cobre a dívida.
      let falta = Math.ceil(-saldoSeg / (a.minutos * 60));
      for (let n = ganhos.length; falta > 0; n++) if (atividades[n % atividades.length].nome === a.nome && --falta === 0) quitaEmSeg = faltaAte(n);
    }
    return { atividade: a.nome, minutos: a.minutos, ganhos: g, usados: usosPor.get(a.nome) ?? 0, saldoSeg, quitaEmSeg };
  });

  const emUsoBruto = usos.find((u) => !u.fim && Date.parse(u.inicio) <= agoraMs && fimDoVale(u, agoraMs) === null) ?? null;
  const emUso = emUsoBruto
    ? (() => {
        const usadoSeg = segundosDoVale(emUsoBruto, agoraMs);
        return { ...emUsoBruto, usadoSeg, restaSeg: Math.max(0, Math.ceil(emUsoBruto.minutos * 60 - usadoSeg)), pausado: valePausado(emUsoBruto) };
      })()
    : null;
  const seguinte = atividades[ganhos.length % atividades.length];
  return {
    estudadoSeg: Math.floor(acumulado),
    ganhos,
    saldos,
    emUso,
    proximo: { atividade: seguinte.nome, minutos: seguinte.minutos, faltaSeg: Math.max(0, Math.ceil(passo - feito)), progresso: Math.min(1, Math.max(0, feito / passo)) },
  };
}
