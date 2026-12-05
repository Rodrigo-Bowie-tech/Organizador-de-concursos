// Vales de descanso (27/11/2026, a pedido do usuário): a cada `estudoMin` de estudo de verdade
// (cronômetro, registro manual, prática com IA) ganha-se um vale da próxima atividade da lista,
// sempre na mesma ordem e sem recomeçar a cada dia (o que sobra num dia vale no seguinte). O vale
// fica guardado até ser usado; usar abre uma contagem de `minutos`.
//
// Desde 01/12 (a pedido do usuário: "usar os vales antes do previsto, como numa aula de música"),
// dá para usar um vale antes de ganhar ou registrar um uso que já aconteceu: o saldo é por atividade
// (ganhos − usados) e pode ficar negativo; os próximos vales daquela atividade quitam a dívida.

import { intervalosAtivos } from './cronometro';
import type { ConfigVales, Sessao, UsoVale } from './tipos';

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

export interface Vale {
  /** Ordem do vale desde o começo da contagem (0, 1, 2…): define a atividade. */
  numero: number;
  atividade: string;
  minutos: number;
  /** Quando as horas de estudo que o pagam se completaram. */
  ganhoEm: string;
}

/** Situação de uma atividade: vales ganhos, usados e o que falta estudar para quitar a dívida. */
export interface SaldoVale {
  atividade: string;
  minutos: number;
  ganhos: number;
  usados: number;
  /** Ganhos − usados: negativo = vales usados antes de ganhar. */
  saldo: number;
  /** Com saldo negativo: estudo que falta até o vale que zera a dívida. */
  quitaEmSeg: number | null;
}

export interface EstadoVales {
  /** Segundos de estudo desde o começo da contagem. */
  estudadoSeg: number;
  ganhos: Vale[];
  /** Ganhos e ainda não usados, do mais antigo para o mais novo. */
  disponiveis: Vale[];
  /** Por atividade da lista, na ordem dela. */
  saldos: SaldoVale[];
  /** O vale em uso agora (contagem correndo), se houver. */
  emUso: (UsoVale & { restaSeg: number }) | null;
  /** O próximo vale: qual atividade, quanto falta e a parte já estudada (0 a 1). */
  proximo: { atividade: string; minutos: number; faltaSeg: number; progresso: number } | null;
}

const VAZIO: EstadoVales = { estudadoSeg: 0, ganhos: [], disponiveis: [], saldos: [], emUso: null, proximo: null };

/** Vales ganhos, disponíveis, saldos e o próximo, a partir das sessões (inclusive a em andamento). */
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
  const ganhos: Vale[] = [];
  let acumulado = 0;
  for (const [a, z] of trechos) {
    let inicio = a;
    while (inicio < z) {
      const proximaMarca = (ganhos.length + 1) * passo;
      const ate = Math.min(z, inicio + (proximaMarca - acumulado) * 1000);
      acumulado += (ate - inicio) / 1000;
      inicio = ate;
      if (acumulado >= proximaMarca - 1e-6) {
        const atividade = atividades[ganhos.length % atividades.length];
        ganhos.push({ numero: ganhos.length, atividade: atividade.nome, minutos: atividade.minutos, ganhoEm: new Date(ate).toISOString() });
      }
    }
  }

  // Cada uso consome o vale ganho mais antigo da mesma atividade; o que sobra está disponível.
  const usadosPor = new Map<string, number>();
  for (const u of usos) usadosPor.set(u.atividade.trim(), (usadosPor.get(u.atividade.trim()) ?? 0) + 1);
  const disponiveis: Vale[] = [];
  for (const a of atividades) disponiveis.push(...ganhos.filter((v) => v.atividade === a.nome).slice(usadosPor.get(a.nome) ?? 0));
  disponiveis.sort((x, y) => x.numero - y.numero);

  // Estudo que falta até o vale de número n (contando os que ainda vão ser ganhos).
  const faltaAte = (n: number) => Math.max(0, Math.ceil((n + 1) * passo - acumulado));
  const saldos = atividades.map((a) => {
    const g = ganhos.filter((v) => v.atividade === a.nome).length;
    const u = usadosPor.get(a.nome) ?? 0;
    let quitaEmSeg: number | null = null;
    if (u > g) {
      // O (u − g)-ésimo próximo vale desta atividade zera a dívida.
      let falta = u - g;
      for (let n = ganhos.length; falta > 0; n++) if (atividades[n % atividades.length].nome === a.nome && --falta === 0) quitaEmSeg = faltaAte(n);
    }
    return { atividade: a.nome, minutos: a.minutos, ganhos: g, usados: u, saldo: g - u, quitaEmSeg };
  });

  const emUsoBruto = usos.find((u) => !u.fim && Date.parse(u.inicio) <= agoraMs && Date.parse(u.inicio) + u.minutos * 60_000 > agoraMs) ?? null;
  const emUso = emUsoBruto ? { ...emUsoBruto, restaSeg: Math.ceil((Date.parse(emUsoBruto.inicio) + emUsoBruto.minutos * 60_000 - agoraMs) / 1000) } : null;
  const seguinte = atividades[ganhos.length % atividades.length];
  const feito = acumulado - ganhos.length * passo;
  return {
    estudadoSeg: Math.floor(acumulado),
    ganhos,
    disponiveis,
    saldos,
    emUso,
    proximo: { atividade: seguinte.nome, minutos: seguinte.minutos, faltaSeg: Math.max(0, Math.ceil(passo - feito)), progresso: Math.min(1, Math.max(0, feito / passo)) },
  };
}
