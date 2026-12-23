import { Dumbbell, Music, Pause, Play, Plus, Square, Ticket, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AreaTexto, Botao, BotaoIcone, CabecalhoTela, Campo, Cartao, Entrada, Modal, Selecao, useAoAbrir } from '../componentes/ui';
import { diaSP, formatarData, formatarDuracao, formatarHora, instanteSP } from '../dominio/datas';
import type { ConfigVales } from '../dominio/tipos';
import { comNovoEstudoMin, estadoDosVales, fimDoVale, itensDoTreino, segundosDoVale, VALES_PADRAO } from '../dominio/vales';
import type { EstadoVales, SaldoVale } from '../dominio/vales';
import { useApp } from '../estado';
import { prepararAudio, tocarAlerta } from '../plataforma';

/** Ícone da atividade: nota para música, haltere para exercícios, vale para o resto. */
export function IconeVale({ nome, size = 18 }: { nome: string; size?: number }) {
  const n = nome.toLowerCase();
  if (n.includes('músic') || n.includes('music')) return <Music size={size} aria-hidden />;
  if (n.includes('exerc') || n.includes('físic') || n.includes('treino')) return <Dumbbell size={size} aria-hidden />;
  return <Ticket size={size} aria-hidden />;
}

const relogio = (seg: number) => {
  const s = Math.max(0, seg);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return `${h ? `${h}:` : ''}${String(m).padStart(h ? 2 : 1, '0')}:${String(r).padStart(2, '0')}`;
};

/** O estado dos vales, recalculado a cada `passoMs` (a sessão em andamento e a contagem andam). */
export function useVales(passoMs = 1000): EstadoVales {
  const { dados } = useApp();
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), passoMs);
    return () => clearInterval(t);
  }, [passoMs]);
  return estadoDosVales(dados.config.vales, dados.sessoes, dados.ativa, dados.usosVales, agora);
}

/** Barra do próximo vale (Home e tela Vales). */
export function ProximoVale({ estado }: { estado: EstadoVales }) {
  const p = estado.proximo;
  if (!p) return null;
  const pct = Math.round(p.progresso * 100);
  return (
    <div className="grid grid-cols-1 gap-1.5">
      <p className="flex items-center gap-2 font-bold">
        <IconeVale nome={p.atividade} /> Próximo vale: {p.atividade} ({formatarDuracao(p.minutos * 60)})
      </p>
      <div
        role="progressbar"
        aria-label={`Estudo para o vale de ${p.atividade}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        className="h-3 overflow-hidden rounded-full bg-superficie-2"
      >
        <div className="h-full rounded-full bg-verde" style={{ width: `${pct}%` }} />
      </div>
      <p className="text-sm text-suave">Faltam {formatarDuracao(p.faltaSeg)} de estudo.</p>
    </div>
  );
}

/** O treino (roteiro) de uma atividade, um item por linha. */
function ListaTreino({ itens, className }: { itens: string[]; className?: string }) {
  return (
    <ol className={`grid list-decimal grid-cols-1 gap-1 pl-5 text-sm ${className ?? ''}`}>
      {itens.map((t, i) => (
        <li key={i}>{t}</li>
      ))}
    </ol>
  );
}

/** Menos de 1 min de saldo conta como nada guardado. */
const temSaldo = (s: SaldoVale) => s.saldoSeg >= 60;

/** Quanto tempo a atividade tem: guardado, nada ou devendo (usado antes de ganhar). */
function textoDoSaldo(s: SaldoVale): string {
  if (temSaldo(s)) return `${formatarDuracao(s.saldoSeg)} guardado`;
  if (s.saldoSeg > -60) return 'nada guardado';
  return `devendo ${formatarDuracao(-s.saldoSeg)}`;
}

/** Registrar um vale que já foi usado (uma aula de música, um treino): dia, início e duração. */
function ModalJaUsei({ saldo, aoFechar }: { saldo: SaldoVale | null; aoFechar: () => void }) {
  const { repo, executar } = useApp();
  const [dia, setDia] = useState('');
  const [hora, setHora] = useState('');
  const [minutos, setMinutos] = useState(60);
  useAoAbrir(
    Boolean(saldo),
    () => {
      const m = saldo?.minutos ?? 60;
      const inicio = Date.now() - m * 60_000;
      setDia(diaSP(inicio));
      setHora(formatarHora(inicio));
      setMinutos(m);
    },
    saldo?.atividade,
  );
  if (!saldo) return null;
  const hoje = diaSP(Date.now());
  const fica = saldo.saldoSeg - minutos * 60;
  return (
    <Modal aberto aoFechar={aoFechar} titulo={`Registrar ${saldo.atividade} já feita`}>
      <form
        className="grid grid-cols-1 gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          const ok = await executar(
            () => repo.usarVale({ atividade: saldo.atividade, minutos, inicio: instanteSP(dia, hora).toISOString(), jaFeito: true }),
            `${saldo.atividade}: vale registrado.`,
          );
          if (ok) aoFechar();
        }}
      >
        <p className="text-sm text-suave">
          Para quando a atividade aconteceu fora do cronômetro (uma aula, um treino). A duração é descontada do saldo
          {fica <= -60 ? `, que fica devendo ${formatarDuracao(-fica)}: os próximos vales de ${saldo.atividade} quitam a diferença.` : '.'}
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Campo rotulo="Dia">{(id) => <Entrada id={id} type="date" max={hoje} required value={dia} onChange={(e) => setDia(e.target.value)} />}</Campo>
          <Campo rotulo="Começou às">{(id) => <Entrada id={id} type="time" required value={hora} onChange={(e) => setHora(e.target.value)} />}</Campo>
          <Campo rotulo="Duração">
            {(id) => (
              <Selecao id={id} value={minutos} onChange={(e) => setMinutos(Number(e.target.value))}>
                {[15, 20, 30, 45, 60, 90, 120, 180].map((m) => (
                  <option key={m} value={m}>
                    {formatarDuracao(m * 60)}
                  </option>
                ))}
              </Selecao>
            )}
          </Campo>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Botao type="button" variante="secundario" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao type="submit" disabled={!dia || !hora}>
            Registrar
          </Botao>
        </div>
      </form>
    </Modal>
  );
}

function Configurar({ cfg }: { cfg: ConfigVales }) {
  const { dados, repo, executar } = useApp();
  const [rascunho, setRascunho] = useState(cfg);
  const gravado = JSON.stringify(cfg);
  useEffect(() => setRascunho(JSON.parse(gravado) as ConfigVales), [gravado]);
  const mudar = (atividades: ConfigVales['atividades']) => setRascunho({ ...rascunho, atividades });
  const valido = rascunho.atividades.length > 0 && rascunho.atividades.every((a) => a.nome.trim() && a.minutos > 0);
  return (
    <Cartao titulo="Como os vales são ganhos">
      <div className="grid grid-cols-1 gap-3">
        <Campo rotulo="Um vale a cada">
          {(id) => (
            <Selecao id={id} value={rascunho.estudoMin} onChange={(e) => setRascunho({ ...rascunho, estudoMin: Number(e.target.value) })}>
              {[30, 45, 60, 90, 120, 150, 180].map((m) => (
                <option key={m} value={m}>
                  {formatarDuracao(m * 60)} de estudo
                </option>
              ))}
            </Selecao>
          )}
        </Campo>
        <p className="text-sm text-suave">Os vales saem nesta ordem e a lista continua de um dia para o outro.</p>
        <ol className="grid grid-cols-1 gap-2">
          {rascunho.atividades.map((a, i) => (
            <li key={i} className="flex flex-wrap items-center gap-2">
              <span className="numeros w-5 shrink-0 font-bold text-suave">{i + 1}.</span>
              <Entrada
                aria-label={`Vale ${i + 1}: atividade`}
                className="w-40 min-w-0 flex-1"
                placeholder="Atividade"
                value={a.nome}
                onChange={(e) => mudar(rascunho.atividades.map((x, k) => (k === i ? { ...x, nome: e.target.value } : x)))}
              />
              <Selecao
                aria-label={`Vale ${i + 1}: duração`}
                className="w-28"
                value={a.minutos}
                onChange={(e) => mudar(rascunho.atividades.map((x, k) => (k === i ? { ...x, minutos: Number(e.target.value) } : x)))}
              >
                {[15, 20, 30, 45, 60, 90, 120].map((m) => (
                  <option key={m} value={m}>
                    {formatarDuracao(m * 60)}
                  </option>
                ))}
              </Selecao>
              <BotaoIcone rotulo={`Remover o vale ${i + 1}`} onClick={() => mudar(rascunho.atividades.filter((_, k) => k !== i))}>
                <Trash2 size={16} />
              </BotaoIcone>
              <AreaTexto
                aria-label={`Vale ${i + 1}: treino (um item por linha)`}
                className="min-h-20 basis-full text-sm"
                placeholder="Treino ou roteiro (opcional), um item por linha"
                value={a.treino ?? ''}
                onChange={(e) => mudar(rascunho.atividades.map((x, k) => (k === i ? { ...x, treino: e.target.value } : x)))}
              />
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap gap-2">
          <Botao tamanho="pequeno" variante="fantasma" onClick={() => mudar([...rascunho.atividades, { nome: '', minutos: 60 }])}>
            <Plus size={15} /> Atividade
          </Botao>
          <Botao
            tamanho="pequeno"
            disabled={!valido}
            onClick={() =>
              void executar(
                () =>
                  repo.salvarConfig({
                    ...dados.config,
                    vales: {
                      ...comNovoEstudoMin(cfg, rascunho.estudoMin, new Date()),
                      atividades: rascunho.atividades.map((a) => ({ nome: a.nome.trim(), minutos: a.minutos, ...(a.treino?.trim() ? { treino: a.treino.trim() } : {}) })),
                    },
                  }),
                'Vales atualizados.',
              )
            }
          >
            Salvar
          </Botao>
          <Botao tamanho="pequeno" variante="secundario" onClick={() => void executar(() => repo.salvarConfig({ ...dados.config, vales: null }), 'Vales desligados.')}>
            Desligar os vales
          </Botao>
        </div>
        <p className="text-xs text-suave">
          Contando o estudo desde {formatarData(new Date(cfg.desde))}. Mudar o "um vale a cada" vale a partir do momento em que você salva: o
          estudo de antes continua contado pela regra da época, e o vale que está pela metade completa-se pela regra nova.
          {cfg.regrasAnteriores?.length
            ? ` Antes: ${cfg.regrasAnteriores.map((r) => `um vale a cada ${formatarDuracao(r.estudoMin * 60)} até ${formatarData(new Date(r.ate))}, ${formatarHora(new Date(r.ate))}`).join('; ')}.`
            : ''}
        </p>
      </div>
    </Cartao>
  );
}

export function Vales() {
  const { dados, repo, executar } = useApp();
  const estado = useVales();
  const cfg = dados.config.vales ?? null;
  const [jaUsei, setJaUsei] = useState<SaldoVale | null>(null);
  // Bipe quando o tempo de um vale acaba com a tela aberta.
  const emUsoAntes = useRef<string | null>(null);
  useEffect(() => {
    const atual = estado.emUso?.id ?? null;
    if (emUsoAntes.current && !atual && dados.usosVales.some((u) => u.id === emUsoAntes.current && !u.fim)) tocarAlerta();
    emUsoAntes.current = atual;
  }, [estado.emUso?.id, dados.usosVales]);

  const emUso = estado.emUso;
  const pausarOuRetomar = () => {
    if (!emUso) return;
    if (emUso.pausado) {
      prepararAudio();
      void executar(() => repo.retomarVale(emUso.id));
    } else void executar(() => repo.pausarVale(emUso.id));
  };
  // Atalho no teclado: espaço pausa ou retoma o vale em uso (fora de campos, botões e modais).
  const alternar = useRef(pausarOuRetomar);
  alternar.current = pausarOuRetomar;
  const temEmUso = Boolean(emUso);
  useEffect(() => {
    if (!temEmUso) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const alvo = e.target as HTMLElement | null;
      if (alvo?.closest('input, textarea, select, button, a, summary, [contenteditable="true"], dialog[open]') || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      alternar.current();
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [temEmUso]);

  if (!cfg) {
    return (
      <>
        <CabecalhoTela titulo="Vales" subtitulo="Horas de estudo viram vales para música, exercícios ou o que você quiser." />
        <Cartao>
          <p className="mb-3">
            A cada 2 h de estudo você ganha um vale de 1 h: primeiro Música, depois Exercícios físicos, e assim por diante. Conta o cronômetro, o
            registro manual e a prática com IA.
          </p>
          <Botao onClick={() => void executar(() => repo.salvarConfig({ ...dados.config, vales: { ...VALES_PADRAO, desde: new Date().toISOString() } }), 'Vales ligados.')}>
            <Ticket size={18} /> Ligar os vales
          </Botao>
        </Cartao>
      </>
    );
  }

  const ordem = cfg.atividades.map((a) => a.nome).join(', depois ');
  const treinoDe = (atividade: string) => itensDoTreino(cfg.atividades.find((a) => a.nome.trim() === atividade.trim())?.treino);
  const treinoEmUso = emUso ? treinoDe(emUso.atividade) : [];
  return (
    <>
      <CabecalhoTela
        titulo="Vales"
        subtitulo={`A cada ${formatarDuracao(cfg.estudoMin * 60)} de estudo, um vale: ${ordem}, e assim por diante.`}
      />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_22rem]">
        <div className="grid grid-cols-1 content-start gap-4">
          {emUso && (
            <Cartao titulo="Vale em uso">
              <div className="grid grid-cols-1 gap-3">
                <p className="flex flex-wrap items-center gap-2 text-lg font-extrabold">
                  <IconeVale nome={emUso.atividade} size={22} /> {emUso.atividade}
                  {emUso.pausado && <span className="rounded-full bg-alerta/15 px-2 text-sm text-alerta">pausado</span>}
                </p>
                <p className={`numeros text-4xl font-extrabold ${emUso.pausado ? 'text-suave' : 'text-verde-forte'}`} aria-live="off">
                  {relogio(emUso.restaSeg)}
                </p>
                <p className="text-sm text-suave">
                  Usado: {formatarDuracao(emUso.usadoSeg)} de {formatarDuracao(Math.round(emUso.minutos * 60))} · começou às {formatarHora(emUso.inicio)}
                  {emUso.pausado ? '. Pausado, o vale não gasta.' : `; termina às ${formatarHora(Date.now() + emUso.restaSeg * 1000)} se não pausar.`}
                </p>
                {treinoEmUso.length > 0 && (
                  <div className="grid grid-cols-1 gap-1.5">
                    <h3 className="font-bold">Treino</h3>
                    <ListaTreino itens={treinoEmUso} />
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  <Botao onClick={pausarOuRetomar}>
                    {emUso.pausado ? <Play size={16} /> : <Pause size={16} />} {emUso.pausado ? 'Retomar' : 'Pausar'}
                  </Botao>
                  <Botao variante="secundario" onClick={() => void executar(() => repo.terminarVale(emUso.id), 'Vale terminado: o tempo que sobrou fica guardado.')}>
                    <Square size={15} /> Terminar agora
                  </Botao>
                  <Botao variante="fantasma" onClick={() => void executar(() => repo.desfazerVale(emUso.id), 'Desfeito: o tempo voltou para o saldo.')}>
                    Desfazer (usei sem querer)
                  </Botao>
                </div>
                <p className="text-xs text-suave">No computador, a barra de espaço pausa e retoma.</p>
              </div>
            </Cartao>
          )}

          <Cartao titulo="Seus vales">
            <ul className="grid grid-cols-1 gap-2">
              {estado.saldos.map((sv) => {
                const guardado = temSaldo(sv);
                const treino = treinoDe(sv.atividade);
                return (
                  <li key={sv.atividade} className="flex flex-wrap items-center gap-3 rounded-lg bg-superficie-2 px-3 py-2">
                    <IconeVale nome={sv.atividade} />
                    <span className="min-w-0 flex-1 basis-44">
                      <span className="flex flex-wrap items-center gap-2 font-bold">
                        {sv.atividade} · {formatarDuracao(sv.minutos * 60)} por vale
                        <span
                          className={
                            guardado
                              ? 'rounded-full bg-verde-suave px-2 text-xs text-verde-forte'
                              : sv.saldoSeg <= -60
                                ? 'rounded-full bg-alerta/15 px-2 text-xs text-alerta'
                                : 'rounded-full bg-superficie px-2 text-xs text-suave'
                          }
                        >
                          {textoDoSaldo(sv)}
                        </span>
                      </span>
                      {sv.saldoSeg <= -60 && sv.quitaEmSeg !== null && (
                        <span className="block text-sm text-suave">Quita com mais {formatarDuracao(sv.quitaEmSeg)} de estudo.</span>
                      )}
                      {!guardado && sv.saldoSeg > -60 && <span className="block text-sm text-suave">Dá para usar antes de ganhar: o saldo fica negativo.</span>}
                    </span>
                    <span className="flex flex-wrap gap-2">
                      <Botao
                        tamanho="pequeno"
                        variante={guardado ? 'primario' : 'secundario'}
                        disabled={Boolean(emUso)}
                        onClick={() => {
                          prepararAudio();
                          void executar(
                            () => repo.usarVale({ atividade: sv.atividade }),
                            guardado ? `Bom proveito: ${sv.atividade}.` : `${sv.atividade} adiantada: o saldo fica negativo até você estudar mais.`,
                          );
                        }}
                      >
                        {guardado ? `Usar (até ${formatarDuracao(sv.saldoSeg)})` : `Usar adiantado (${formatarDuracao(sv.minutos * 60)})`}
                      </Botao>
                      <Botao tamanho="pequeno" variante="fantasma" onClick={() => setJaUsei(sv)}>
                        Já usei
                      </Botao>
                    </span>
                    {treino.length > 0 && (
                      <details className="basis-full">
                        <summary className="cursor-pointer text-sm font-bold">
                          Treino ({treino.length} {treino.length === 1 ? 'item' : 'itens'})
                        </summary>
                        <ListaTreino itens={treino} className="mt-1.5" />
                      </details>
                    )}
                  </li>
                );
              })}
            </ul>
          </Cartao>

          <Cartao>
            <ProximoVale estado={estado} />
            <p className="mt-2 text-sm text-suave">
              Estudo contado desde {formatarData(new Date(cfg.desde))}: {formatarDuracao(estado.estudadoSeg)} · {estado.ganhos.length}{' '}
              {estado.ganhos.length === 1 ? 'vale ganho' : 'vales ganhos'}.
            </p>
          </Cartao>

          <Cartao titulo="Vales usados">
            {dados.usosVales.length === 0 ? (
              <p className="text-suave">Nenhum ainda.</p>
            ) : (
              <ul className="grid grid-cols-1 gap-1 text-sm">
                {dados.usosVales.slice(0, 30).map((u) => {
                  const agora = Date.now();
                  const fim = fimDoVale(u, agora);
                  const usado = segundosDoVale(u, agora);
                  const pausado = Math.max(0, Math.floor(((fim ?? agora) - Date.parse(u.inicio)) / 1000) - usado);
                  return (
                    <li key={u.id} className="flex flex-wrap items-center gap-2">
                      <IconeVale nome={u.atividade} size={15} />
                      <span className="font-bold">{u.atividade}</span>
                      {u.adiantado && <span className="rounded-full bg-alerta/15 px-2 text-xs font-bold text-alerta">antes de ganhar</span>}
                      <span className="numeros text-suave">
                        {formatarData(new Date(u.inicio))} · {formatarHora(u.inicio)}–{fim === null ? 'agora' : formatarHora(fim)} · {formatarDuracao(usado)} usados
                        {pausado >= 60 ? ` (${formatarDuracao(pausado)} pausado)` : ''}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Cartao>
        </div>
        <Configurar cfg={cfg} />
      </div>
      <ModalJaUsei saldo={jaUsei} aoFechar={() => setJaUsei(null)} />
    </>
  );
}
