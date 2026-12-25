import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { AreaTexto, Botao, BotaoIcone, CabecalhoTela, Campo, Cartao, Confirmar, Entrada, Etiqueta, Modal, Vazio } from '../componentes/ui';
import { distanciaCorte, evolucaoSimulados, faltaParaMeta, marcacao, mediasDosColocados, metaEmPontos, percentual, simuladosPorAssunto } from '../dominio/desempenho';
import { formatarData, formatarDuracao } from '../dominio/datas';
import { hojeSP } from '../dominio/painel';
import type { Concurso, MetaConcurso, Simulado } from '../dominio/tipos';
import { useApp } from '../estado';

const num = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const pct = (f: number) => `${Math.round(f * 100)}%`;

type Linha = { disciplinaId: string | null; nome: string; nota: string; maximo: string };

function ModalSimulado({ inicial, aoFechar }: { inicial: Simulado | null; aoFechar: () => void }) {
  const { concursoAtivo, disciplinas, dados, repo, executar } = useApp();
  const concursoId = inicial?.concursoId ?? concursoAtivo?.id ?? '';
  const [titulo, setTitulo] = useState(inicial?.titulo ?? `Simulado ${dados.simulados.filter((s) => s.concursoId === concursoId).length + 1}`);
  const [dia, setDia] = useState(inicial?.dia ?? hojeSP());
  const [duracao, setDuracao] = useState(String(inicial?.duracaoMin ?? 240));
  const [obs, setObs] = useState(inicial?.observacoes ?? '');
  const [itens, setItens] = useState({
    certos: inicial?.itens ? String(inicial.itens.certos) : '',
    errados: inicial?.itens ? String(inicial.itens.errados) : '',
    brancos: inicial?.itens ? String(inicial.itens.brancos) : '',
  });
  const comItens = itens.certos !== '' || itens.errados !== '' || itens.brancos !== '';
  const [linhas, setLinhas] = useState<Linha[]>(
    inicial
      ? inicial.notas.map((n) => ({ disciplinaId: n.disciplinaId, nome: n.nome, nota: String(n.nota), maximo: String(n.maximo) }))
      : disciplinas.map((d) => ({ disciplinaId: d.id, nome: d.nome, nota: '', maximo: d.numQuestoes ? String(d.numQuestoes * d.peso) : '' })),
  );
  const validas = linhas.filter((l) => l.nota !== '' && Number(l.maximo) > 0);
  const total = validas.reduce((t, l) => t + Number(l.nota), 0);
  const maximo = validas.reduce((t, l) => t + Number(l.maximo), 0);
  const ok = Boolean(titulo.trim() && dia && validas.length && validas.every((l) => Number(l.nota) >= -Number(l.maximo) && Number(l.nota) <= Number(l.maximo)));

  async function salvar() {
    const id = await executar(
      () =>
        repo.salvarSimulado({
          id: inicial?.id,
          concursoId,
          titulo: titulo.trim(),
          dia,
          duracaoMin: Math.max(0, Number(duracao) || 0),
          notas: validas.map((l) => ({ disciplinaId: l.disciplinaId, nome: l.nome, nota: Number(l.nota), maximo: Number(l.maximo) })),
          notaTotal: Math.round(total * 100) / 100,
          notaMaxima: Math.round(maximo * 100) / 100,
          observacoes: obs.trim(),
          itens: comItens ? { certos: Math.max(0, Number(itens.certos) || 0), errados: Math.max(0, Number(itens.errados) || 0), brancos: Math.max(0, Number(itens.brancos) || 0) } : null,
        }),
      inicial ? 'Simulado atualizado.' : 'Simulado registrado.',
    );
    if (id) aoFechar();
  }

  return (
    <Modal
      aberto
      aoFechar={aoFechar}
      titulo={inicial ? 'Editar simulado' : 'Registrar simulado'}
      largo
      rodape={
        <>
          <Botao variante="secundario" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao disabled={!ok} onClick={() => void salvar()}>
            Salvar
          </Botao>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Campo rotulo="Título" className="sm:col-span-3">
            {(id) => <Entrada id={id} value={titulo} onChange={(e) => setTitulo(e.target.value)} />}
          </Campo>
          <Campo rotulo="Dia">
            {(id) => <Entrada id={id} type="date" value={dia} onChange={(e) => setDia(e.target.value)} />}
          </Campo>
          <Campo rotulo="Duração (min)">
            {(id) => <Entrada id={id} type="number" min={0} value={duracao} onChange={(e) => setDuracao(e.target.value)} />}
          </Campo>
        </div>
        <div>
          <p className="mb-2 text-sm font-bold text-suave">Nota por disciplina (deixe em branco o que não caiu; no certo ou errado, a nota líquida pode ser negativa)</p>
          <div className="grid grid-cols-1 gap-2">
            {linhas.map((l, i) => (
              <div key={i} className="grid grid-cols-[1fr_5.5rem_5.5rem] items-center gap-2">
                <span className="truncate text-sm font-bold">{l.nome}</span>
                <Entrada aria-label={`Nota em ${l.nome}`} type="number" min={-(Number(l.maximo) || 0)} step="0.01" placeholder="nota" value={l.nota} onChange={(e) => setLinhas(linhas.map((x, k) => (k === i ? { ...x, nota: e.target.value } : x)))} />
                <Entrada aria-label={`Máximo em ${l.nome}`} type="number" min={0} step="0.01" placeholder="de" value={l.maximo} onChange={(e) => setLinhas(linhas.map((x, k) => (k === i ? { ...x, maximo: e.target.value } : x)))} />
              </div>
            ))}
          </div>
          <p className="numeros mt-2 font-bold">
            Total: {num(total)} de {num(maximo)} {maximo > 0 && `(${Math.round((total / maximo) * 100)}%)`}
          </p>
        </div>
        <div>
          <p className="mb-2 text-sm font-bold text-suave">Itens (opcional): mostra quanto você marcou e quanto acertou do que marcou</p>
          <div className="grid grid-cols-3 gap-2">
            {(['certos', 'errados', 'brancos'] as const).map((k) => (
              <Campo key={k} rotulo={k === 'certos' ? 'Certos' : k === 'errados' ? 'Errados' : 'Em branco'}>
                {(id) => <Entrada id={id} type="number" min={0} step="1" value={itens[k]} onChange={(e) => setItens({ ...itens, [k]: e.target.value })} />}
              </Campo>
            ))}
          </div>
        </div>
        <Campo rotulo="Observações">
          {(id) => <AreaTexto id={id} className="min-h-16" value={obs} onChange={(e) => setObs(e.target.value)} />}
        </Campo>
      </div>
    </Modal>
  );
}

/** Itens abaixo disso num assunto: amostra pequena. */
const AMOSTRA_PEQUENA = 10;

/** Meta de nota do concurso: onde cada simulado está, os assuntos somados e os primeiros colocados de provas parecidas. */
function CartaoMeta({ concurso, meta, simulados }: { concurso: Concurso; meta: MetaConcurso; simulados: Simulado[] }) {
  const doConcurso = evolucaoSimulados(simulados, concurso.id).map((e) => e.simulado);
  const assuntos = simuladosPorAssunto(simulados, concurso.id, meta.percentual);
  const colocados = meta.colocados ?? [];
  const medias = mediasDosColocados(colocados);
  const posicoes = Math.max(0, ...colocados.map((c) => c.notas.length));
  const barra = (f: number) => (
    <div className="relative h-2 rounded-full bg-superficie-2 ring-1 ring-borda ring-inset" aria-hidden>
      <div className="h-full rounded-r bg-grafico-tempo" style={{ width: `${Math.max(0, Math.min(1, f)) * 100}%` }} />
      <div className="absolute -top-1 -bottom-1 w-0.5 bg-texto" style={{ left: `${meta.percentual * 100}%` }} />
    </div>
  );
  return (
    <Cartao titulo="Meta e primeiros colocados">
      <div className="grid grid-cols-1 gap-5">
        <p>
          <strong>Meta: {pct(meta.percentual)} da nota máxima</strong>
          {meta.texto ? ` · ${meta.texto}` : ''}
        </p>

        {doConcurso.length > 0 && (
          <section className="grid grid-cols-1 gap-2" aria-label="Simulados e a meta">
            <h3 className="text-sm font-bold text-suave">Onde você está (a linha escura é a meta)</h3>
            {doConcurso.map((s) => {
              const falta = faltaParaMeta(s.notaTotal, s.notaMaxima, meta.percentual);
              const m = marcacao(s);
              return (
                <div key={s.id} className="grid grid-cols-1 gap-1">
                  <div className="numeros flex flex-wrap justify-between gap-x-3 text-sm">
                    <span className="font-bold">
                      {s.titulo} · {formatarData(s.dia)}
                    </span>
                    <span>
                      {num(s.notaTotal)} de {num(s.notaMaxima)} ({pct(percentual(s))}) · meta {metaEmPontos(s.notaMaxima, meta.percentual)} ·{' '}
                      <strong>{falta === 0 ? 'na meta' : `faltam ${falta}`}</strong>
                    </span>
                  </div>
                  {barra(percentual(s))}
                  {m && (
                    <p className="text-xs text-suave">
                      Marcou {pct(m.marcou)} dos itens e acertou {pct(m.acertoMarcados)} do que marcou.
                    </p>
                  )}
                </div>
              );
            })}
          </section>
        )}

        {assuntos.length > 0 && (
          <section className="grid grid-cols-1 gap-2" aria-label="Assuntos e a meta">
            <h3 className="text-sm font-bold text-suave">
              Por assunto, {doConcurso.length > 1 ? `os ${doConcurso.length} simulados somados` : 'no simulado'}: quanto falta para {pct(meta.percentual)}
            </h3>
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {assuntos.map((a) => (
                <li key={a.chave} className="grid grid-cols-1 gap-1">
                  <div className="numeros flex justify-between gap-2 text-sm">
                    <span className="truncate">{a.nome}</span>
                    <span className="shrink-0">
                      {num(a.nota)} de {num(a.maximo)} ({pct(a.percentual)}) · <strong>{a.falta === 0 ? 'na meta' : `faltam ${a.falta}`}</strong>
                    </span>
                  </div>
                  {barra(a.percentual)}
                  {a.maximo < AMOSTRA_PEQUENA && <p className="text-xs text-suave">Amostra pequena ({num(a.maximo)} itens).</p>}
                </li>
              ))}
            </ul>
          </section>
        )}

        {colocados.length > 0 && (
          <section className="grid grid-cols-1 gap-2" aria-label="Primeiros colocados">
            <h3 className="text-sm font-bold text-suave">Primeiros colocados em provas parecidas</h3>
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Tabela dos primeiros colocados">
              <table className="numeros w-full text-sm">
                <thead>
                  <tr className="text-left text-suave">
                    <th className="py-1 pr-3 font-bold">Prova</th>
                    {Array.from({ length: posicoes }, (_, i) => (
                      <th key={i} className="py-1 pr-3 text-right font-bold">
                        {i + 1}º
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {colocados.map((c, k) => (
                    <tr key={k} className="border-t border-borda align-top">
                      <td className="py-1.5 pr-3">
                        {c.prova}
                        <span className="text-suave"> · de {num(c.maximo)}</span>
                        {c.detalhe && <span className="block text-xs text-suave">{c.detalhe}</span>}
                      </td>
                      {Array.from({ length: posicoes }, (_, i) => (
                        <td key={i} className="py-1.5 pr-3 text-right whitespace-nowrap">
                          {c.notas[i] !== undefined ? (
                            <>
                              {num(c.notas[i])} <span className="text-suave">({pct(c.notas[i] / c.maximo)})</span>
                            </>
                          ) : (
                            '–'
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                  <tr className="border-t-2 border-borda font-bold">
                    <td className="py-1.5 pr-3">Média</td>
                    {medias.map((f, i) => (
                      <td key={i} className="py-1.5 pr-3 text-right">
                        {pct(f)}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
            {meta.sobreColocados && <p className="text-sm text-suave">{meta.sobreColocados}</p>}
          </section>
        )}
      </div>
    </Cartao>
  );
}

/** Evolução da nota total, com a linha da nota de corte. */
function GraficoEvolucao({ pontos, corte }: { pontos: { rotulo: string; valor: number; maximo: number }[]; corte: number | null }) {
  const L = 560;
  const A = 200;
  const m = { e: 40, d: 16, t: 14, b: 28 };
  const topo = Math.max(corte ?? 0, ...pontos.map((p) => p.maximo), ...pontos.map((p) => p.valor)) || 1;
  const x = (i: number) => m.e + (pontos.length === 1 ? (L - m.e - m.d) / 2 : (i / (pontos.length - 1)) * (L - m.e - m.d));
  const y = (v: number) => m.t + (1 - v / topo) * (A - m.t - m.b);
  const grade = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(topo * f));
  return (
    <svg viewBox={`0 0 ${L} ${A}`} className="h-auto w-full" role="img" aria-label="Evolução da nota total nos simulados">
      {grade.map((g) => (
        <g key={g}>
          <line x1={m.e} x2={L - m.d} y1={y(g)} y2={y(g)} stroke="var(--borda)" strokeWidth={1} />
          <text x={m.e - 6} y={y(g) + 4} textAnchor="end" fontSize={11} fill="var(--texto-suave)">
            {g}
          </text>
        </g>
      ))}
      {corte !== null && (
        <g>
          <line x1={m.e} x2={L - m.d} y1={y(corte)} y2={y(corte)} stroke="var(--alerta)" strokeWidth={2} strokeDasharray="6 4" />
          <text x={L - m.d} y={y(corte) - 6} textAnchor="end" fontSize={11} fontWeight={700} fill="var(--texto)">
            Nota de corte {num(corte)}
          </text>
        </g>
      )}
      <polyline points={pontos.map((p, i) => `${x(i)},${y(p.valor)}`).join(' ')} fill="none" stroke="var(--grafico-tempo)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      {pontos.map((p, i) => (
        <g key={i}>
          <circle cx={x(i)} cy={y(p.valor)} r={5} fill="var(--grafico-tempo)" stroke="var(--superficie)" strokeWidth={2}>
            <title>{`${p.rotulo}: ${num(p.valor)} de ${num(p.maximo)}`}</title>
          </circle>
          <text x={x(i)} y={A - 8} textAnchor="middle" fontSize={11} fill="var(--texto-suave)">
            {p.rotulo}
          </text>
        </g>
      ))}
      {pontos.length > 0 && (
        <text x={x(pontos.length - 1)} y={y(pontos[pontos.length - 1].valor) - 10} textAnchor="middle" fontSize={12} fontWeight={700} fill="var(--texto)">
          {num(pontos[pontos.length - 1].valor)}
        </text>
      )}
    </svg>
  );
}

export function Simulados() {
  const { dados, concursoAtivo, repo, executar, irPara } = useApp();
  const [editando, setEditando] = useState<Simulado | null | 'novo'>(null);
  const [excluir, setExcluir] = useState<Simulado | null>(null);

  if (!concursoAtivo) {
    return (
      <>
        <CabecalhoTela titulo="Simulados" />
        <Vazio titulo="Nenhum concurso" texto="Cadastre um concurso para registrar simulados." acao={<Botao onClick={() => irPara('concursos')}>Ir para Concursos</Botao>} />
      </>
    );
  }

  const evolucao = evolucaoSimulados(dados.simulados, concursoAtivo.id);
  const lista = [...evolucao].reverse().map((e) => e.simulado);
  const corte = concursoAtivo.notaCorte;
  const meta = concursoAtivo.meta ?? null;

  return (
    <>
      <CabecalhoTela
        titulo="Simulados"
        subtitulo={`${concursoAtivo.nome}${corte !== null ? ` · nota de corte histórica ${num(corte)}` : ' · cadastre a nota de corte em Concursos para comparar'}`}
        acoes={
          <Botao onClick={() => setEditando('novo')}>
            <Plus size={18} /> Registrar simulado
          </Botao>
        }
      />
      {!lista.length ? (
        <div className="grid grid-cols-1 gap-4">
        {meta && <CartaoMeta concurso={concursoAtivo} meta={meta} simulados={dados.simulados} />}
        <Vazio titulo="Nenhum simulado" texto="Registre as notas por disciplina de cada simulado para acompanhar a evolução e a distância até a nota de corte." acao={<Botao onClick={() => setEditando('novo')}>Registrar simulado</Botao>} />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {meta && <CartaoMeta concurso={concursoAtivo} meta={meta} simulados={dados.simulados} />}
          {evolucao.length > 1 && (
            <Cartao titulo="Evolução da nota total">
              <GraficoEvolucao pontos={evolucao.map((e) => ({ rotulo: formatarData(e.simulado.dia).slice(0, 5), valor: e.simulado.notaTotal, maximo: e.simulado.notaMaxima }))} corte={corte} />
            </Cartao>
          )}
          {lista.map((s) => {
            const dist = distanciaCorte(s, corte);
            const m = marcacao(s);
            const falta = meta ? faltaParaMeta(s.notaTotal, s.notaMaxima, meta.percentual) : null;
            return (
              <Cartao
                key={s.id}
                titulo={s.titulo}
                acao={
                  <span className="flex items-center gap-1">
                    {falta !== null && <Etiqueta tom={falta === 0 ? 'verde' : 'alerta'}>{falta === 0 ? 'na meta' : `faltam ${num(falta)} para a meta`}</Etiqueta>}
                    {dist !== null && <Etiqueta tom={dist >= 0 ? 'verde' : 'alerta'}>{dist >= 0 ? `${num(dist)} acima do corte` : `faltam ${num(-dist)} para o corte`}</Etiqueta>}
                    <BotaoIcone rotulo={`Editar ${s.titulo}`} onClick={() => setEditando(s)}>
                      <Pencil size={16} />
                    </BotaoIcone>
                    <BotaoIcone rotulo={`Excluir ${s.titulo}`} onClick={() => setExcluir(s)}>
                      <Trash2 size={16} />
                    </BotaoIcone>
                  </span>
                }
              >
                <p className="numeros mb-3 text-suave">
                  {formatarData(s.dia)} · {formatarDuracao(s.duracaoMin * 60)} ·{' '}
                  <strong className="text-texto">
                    {num(s.notaTotal)} de {num(s.notaMaxima)} ({Math.round(percentual(s) * 100)}%)
                  </strong>
                  {s.itens && ` · ${s.itens.certos} certos, ${s.itens.errados} errados, ${s.itens.brancos} em branco`}
                  {m && ` · marcou ${pct(m.marcou)} e acertou ${pct(m.acertoMarcados)} do que marcou`}
                </p>
                <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {s.notas.map((n, i) => (
                    <li key={i} className="grid grid-cols-1 gap-1">
                      <div className="numeros flex justify-between gap-2 text-sm">
                        <span className="truncate">{n.nome}</span>
                        <span className="font-bold">
                          {num(n.nota)}/{num(n.maximo)}
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-superficie-2 ring-1 ring-borda ring-inset" aria-hidden>
                        <div className="h-full rounded-r bg-grafico-tempo" style={{ width: `${Math.max(0, Math.min(1, n.nota / n.maximo)) * 100}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
                {s.observacoes && <p className="mt-3 text-sm whitespace-pre-line text-suave">{s.observacoes}</p>}
              </Cartao>
            );
          })}
        </div>
      )}
      {editando && <ModalSimulado inicial={editando === 'novo' ? null : editando} aoFechar={() => setEditando(null)} />}
      <Confirmar
        aberto={Boolean(excluir)}
        aoFechar={() => setExcluir(null)}
        titulo="Excluir simulado?"
        texto={excluir && `${excluir.titulo} (${formatarData(excluir.dia)}) sai do histórico de simulados.`}
        rotuloAcao="Excluir"
        aoConfirmar={() => excluir && void executar(() => repo.excluirSimulado(excluir.id), 'Simulado excluído.')}
      />
    </>
  );
}
