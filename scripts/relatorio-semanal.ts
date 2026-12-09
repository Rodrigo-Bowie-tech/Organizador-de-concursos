// Relatório da semana em PDF (fechamento semanal, enviado por e-mail pela rotina do Claude Code).
//
//   npm run relatorio -- --dados ../organizador-dados/dados [--semana AAAA-MM-DD] [--analise analise.html] [--saida .cache/relatorio]
//
// Lê os dados do app instalável (o repositório de dados clonado), calcula a semana de domingo a sábado
// (padrão: a última que já terminou) e grava em --saida:
//   relatorio-<semana>.json  os números, para o mentor escrever a análise
//   relatorio-<semana>.html  a página
//   relatorio-<semana>.pdf   o PDF (A4), com a análise de --analise (HTML) no topo, se houver
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { caminhoDe, lerArquivoDados } from '../src/dados/juntar.ts';
import { Repositorio } from '../src/dados/repositorio.ts';
import { MemoriaStore } from '../src/dados/store.ts';
import { diaSP, formatarData, formatarDuracao, formatarHora, inicioDaSemana, nomeDiaCurto, somarDias } from '../src/dominio/datas.ts';
import { adiarNaoFeitos, blocoDeEstudo } from '../src/dominio/planejador.ts';
import { relatorioDaSemana } from '../src/dominio/relatorio.ts';
import type { Faixa, RelatorioSemana } from '../src/dominio/relatorio.ts';

const args = new Map<string, string>();
for (let i = 2; i < process.argv.length; i += 2) args.set(process.argv[i].replace(/^--/, ''), process.argv[i + 1] ?? '');
const pastaDados = resolve(args.get('dados') ?? '../organizador-dados/dados');
const saida = resolve(args.get('saida') ?? '.cache/relatorio');
if (!existsSync(pastaDados)) throw new Error(`Pasta de dados não encontrada: ${pastaDados}`);


// ------------------------------------------------------------------ página

function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
}
const horas = (seg: number) => formatarDuracao(seg).replace('h00min', 'h');
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '—');
const ROTULO_FAIXA: Record<Faixa, string> = { consolidado: '≥ 85% consolidado', atencao: '70–84% atenção', critico: '< 70% crítico' };
const TIPO: Record<string, string> = { teoria: 'Teoria', questoes: 'Questões', revisao: 'Revisão', simulado: 'Simulado', 'Revisão atrasada': 'Revisão atrasada' };

function faixa(f: Faixa | null): string {
  return f ? `<span class="faixa ${f}">${ROTULO_FAIXA[f]}</span>` : '<span class="suave">sem questões</span>';
}

function grafico(r: RelatorioSemana): string {
  // Colunas empilhadas por dia: estudo líquido (verde) e pausa (laranja), com a linha da meta diária.
  const maximo = Math.max(r.metaDiariaSeg * 1.25, ...r.dias.map((x) => x.estudadoSeg + x.pausadoSeg), 3600);
  const alto = 150;
  const y = (seg: number) => (seg / maximo) * alto;
  const largura = 64;
  const colunas = r.dias
    .map((x, i) => {
      const cx = 40 + i * largura;
      const he = y(x.estudadoSeg);
      const hp = y(x.pausadoSeg);
      const topo = alto - he - hp;
      return `
      ${x.pausadoSeg ? `<rect x="${cx}" y="${20 + topo}" width="22" height="${Math.max(0, hp - (he ? 2 : 0))}" rx="4" fill="#eb6834"/>` : ''}
      ${x.estudadoSeg ? `<rect x="${cx}" y="${20 + alto - he}" width="22" height="${he}" rx="4" fill="#1a9a7f"/>` : ''}
      <text x="${cx + 11}" y="${14 + topo}" text-anchor="middle" class="valor">${x.estudadoSeg ? horas(x.estudadoSeg) : '0'}</text>
      <text x="${cx + 11}" y="${20 + alto + 16}" text-anchor="middle" class="eixo">${nomeDiaCurto(x.dia)} ${formatarData(x.dia).slice(0, 5)}</text>`;
    })
    .join('');
  const ym = 20 + alto - y(r.metaDiariaSeg);
  return `<svg viewBox="0 0 ${40 + 7 * largura} ${alto + 46}" role="img" aria-label="Horas líquidas por dia contra a meta diária" class="grafico">
    <line x1="30" x2="${30 + 7 * largura}" y1="${20 + alto}" y2="${20 + alto}" stroke="#b9c8c2"/>
    ${r.metaDiariaSeg ? `<line x1="30" x2="${30 + 7 * largura}" y1="${ym}" y2="${ym}" stroke="#5b6a65" stroke-dasharray="4 3"/><text x="${32 + 7 * largura}" y="${ym + 4}" class="eixo" text-anchor="end" dy="-6">meta ${horas(r.metaDiariaSeg)}</text>` : ''}
    ${colunas}
  </svg>
  <p class="legenda"><span class="ponto" style="background:#1a9a7f"></span>Estudo líquido <span class="ponto" style="background:#eb6834"></span>Pausado (sessão aberta) <span class="traco"></span>Meta diária</p>`;
}

function objetivo(r: RelatorioSemana): string {
  const p = r.objetivo;
  if (!p) return '';
  const quando = p.pronto ? 'pronto: agora é manter' : `pronto até ${formatarData(p.objetivo.prontoAte)} (${p.dias >= 0 ? `faltam ${p.dias} dias` : `${-p.dias} dias depois da data`})`;
  return `<div class="objetivo"><b>Objetivo central: ${esc(p.objetivo.titulo)}</b> <span class="suave">· ${quando} · ${p.cumpridos} de ${p.criterios.length} critérios</span>
  <ul>${p.criterios.map((c) => `<li>${c.cumprido ? '✔' : '○'} <b>${esc(c.nome)}</b>: ${esc(c.detalhe)}</li>`).join('')}</ul></div>`;
}

function pagina(r: RelatorioSemana, analise: string): string {
  const titulo = `Fechamento da semana · ${formatarData(r.semana)} a ${formatarData(r.fim)}`;
  const assuntos = r.assuntos
    .map(
      (a) => `<tr><th>${esc(a.nome)}${a.concurso ? `<span class="suave"> · ${esc(a.concurso.split(' · ')[0])}</span>` : ''}</th>
        <td class="n">${horas(a.estudadoSeg)}</td><td class="n">${horas(a.planejadoMin * 60)}</td>
        <td class="n">${a.feitas ? `${a.acertos}/${a.feitas} (${pct(a.acertos, a.feitas)})` : '—'}</td><td>${faixa(a.faixa)}</td></tr>`,
    )
    .join('');
  const topicos = r.assuntos
    .flatMap((a) => a.topicos.filter((t) => t.faixa !== 'consolidado').map((t) => ({ ...t, assunto: a.nome })))
    .map((t) => `<li><b>${esc(t.assunto)}</b> · ${esc(t.titulo)}: ${t.acertos}/${t.feitas} (${pct(t.acertos, t.feitas)}) ${faixa(t.faixa)}</li>`)
    .join('');
  const simulados = r.simulados
    .map((s) => `<li><b>${esc(s.titulo)}</b> (${formatarData(s.dia)}): ${s.notaTotal}/${s.notaMaxima} (${pct(s.notaTotal, s.notaMaxima)}) · ${s.notas.map((n) => `${esc(n.nome)} ${n.nota}/${n.maximo}`).join(' · ')}</li>`)
    .join('');
  const proxima = r.proximaSemana
    .map((b) => `<tr><td class="n">${nomeDiaCurto(b.dia)} ${formatarData(b.dia).slice(0, 5)}</td><td class="n">${b.inicio}–${b.fim}</td><th>${esc(b.assunto)}</th><td>${esc(b.topico)}</td><td>${TIPO[b.tipo] ?? esc(b.tipo)}</td></tr>`)
    .join('');
  const variacao = r.semanaAnteriorSeg ? `${r.totalSeg >= r.semanaAnteriorSeg ? '+' : '−'}${horas(Math.abs(r.totalSeg - r.semanaAnteriorSeg))} sobre a semana anterior (${horas(r.semanaAnteriorSeg)})` : 'sem estudo na semana anterior';
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(titulo)}</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; font: 10.5pt/1.45 "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; color: #33403c; }
  h1 { font-size: 18pt; margin: 0 0 2px; color: #0f6f5b; }
  h2 { font-size: 12.5pt; margin: 18px 0 6px; color: #0f6f5b; border-bottom: 1.5px solid #dde6e2; padding-bottom: 3px; break-after: avoid; }
  h3 { font-size: 11pt; margin: 12px 0 4px; }
  p, ul, ol { margin: 4px 0; }
  .suave { color: #5b6a65; }
  .topo { display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; border-bottom: 3px solid #22b495; padding-bottom: 8px; }
  .provas { text-align: right; font-size: 9.5pt; }
  .kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 12px; }
  .kpi { border: 1px solid #dde6e2; border-radius: 8px; padding: 7px 10px; }
  .kpi b { display: block; font-size: 15pt; color: #0f6f5b; }
  .kpi span { font-size: 9pt; color: #5b6a65; }
  table { width: 100%; border-collapse: collapse; font-size: 9.5pt; }
  th, td { text-align: left; padding: 4px 6px; border-bottom: 1px solid #e6ece9; vertical-align: top; }
  thead th { font-size: 8.5pt; text-transform: uppercase; letter-spacing: .03em; color: #5b6a65; background: #f6f9f8; }
  tbody th { font-weight: 600; }
  td.n { white-space: nowrap; font-variant-numeric: tabular-nums; }
  tr { break-inside: avoid; }
  .faixa { display: inline-block; border-radius: 5px; padding: 0 6px; font-size: 8.5pt; font-weight: 700; white-space: nowrap; }
  .faixa.consolidado { background: #e2f3e9; color: #1d5c3a; }
  .faixa.atencao { background: #fbf1df; color: #6e4506; }
  .faixa.critico { background: #fbe6e6; color: #8f2424; }
  .grafico { width: 100%; max-height: 210px; }
  .grafico .valor { font-size: 9px; fill: #33403c; font-weight: 700; }
  .grafico .eixo { font-size: 9px; fill: #5b6a65; }
  .legenda { font-size: 8.5pt; color: #5b6a65; display: flex; gap: 12px; align-items: center; }
  .ponto { display: inline-block; width: 9px; height: 9px; border-radius: 2px; margin-right: -8px; }
  .traco { display: inline-block; width: 16px; border-top: 1.5px dashed #5b6a65; margin-right: -8px; }
  .analise { margin-top: 6px; }
  .analise table { margin: 4px 0 8px; }
  .selo { display: inline-block; padding: 3px 10px; border-radius: 999px; font-weight: 800; }
  .selo.sim { background: #e2f3e9; color: #1d5c3a; }
  .selo.nao { background: #fbe6e6; color: #8f2424; }
  .objetivo { margin-top: 10px; border: 1.5px solid #22b495; border-radius: 8px; padding: 7px 10px; background: #f3fbf8; }
  .objetivo ul { list-style: none; padding: 0; margin: 4px 0 0; display: grid; grid-template-columns: 1fr 1fr; gap: 2px 14px; font-size: 9.5pt; }
  .rodape { margin-top: 18px; font-size: 8pt; color: #5b6a65; border-top: 1px solid #dde6e2; padding-top: 6px; }
</style></head><body>
<div class="topo">
  <div><h1>${esc(titulo)}</h1><p class="suave">Organizador diário · semana de domingo a sábado</p></div>
  <div class="provas">${r.provas.map((p) => `<div><b>${esc(p.nome)}</b>: ${formatarData(p.dia)} (${p.dias === 0 ? 'hoje' : `faltam ${p.dias} dias`})</div>`).join('')}</div>
</div>
${objetivo(r)}
<div class="kpis">
  <div class="kpi"><b>${horas(r.totalSeg)}</b><span>líquidas de ${horas(r.metaSemanalSeg)} da meta (${pct(r.totalSeg, r.metaSemanalSeg)}) · ${variacao}</span></div>
  <div class="kpi"><b>${r.diasNaMeta} de 7</b><span>dias na meta de ${horas(r.metaDiariaSeg)} · ${r.diasComEstudo} dias com estudo · pausado ${horas(r.pausadoSeg)}</span></div>
  <div class="kpi"><b>${r.plano.feitos}/${r.plano.blocos}</b><span>blocos do plano feitos (${r.plano.parciais} parciais, ${r.plano.pulados} pulados, ${r.plano.naoFeitos} sem fazer)</span></div>
  <div class="kpi"><b>${r.questoes.feitas ? `${pct(r.questoes.acertos, r.questoes.feitas)}` : '—'}</b><span>acerto em ${r.questoes.feitas} questões (${r.questoes.acertos} certas)</span></div>
  <div class="kpi"><b>${r.simulados.length}</b><span>simulado(s) na semana</span></div>
  <div class="kpi"><b>${r.vales.ganhos.length}</b><span>vale(s) ganho(s)${r.vales.ganhos.length ? `: ${esc(r.vales.ganhos.join(', '))}` : ''} · ${r.vales.usados.length} usado(s)${r.vales.usados.length ? `: ${esc(r.vales.usados.map((u) => `${u.atividade} ${horas(u.seg)}`).join(', '))}` : ''}</span></div>
</div>
<h2>Horas por dia</h2>
${grafico(r)}
${analise ? `<div class="analise">${analise}</div>` : ''}
<h2>Dados por assunto</h2>
<table><thead><tr><th>Assunto</th><th>Estudado</th><th>Planejado</th><th>Questões</th><th>Regra de corte</th></tr></thead><tbody>${assuntos || '<tr><td colspan="5" class="suave">Nada estudado nem planejado na semana.</td></tr>'}</tbody></table>
${topicos ? `<h3>Tópicos abaixo de 85% na semana</h3><ul>${topicos}</ul>` : ''}
${simulados ? `<h3>Simulados</h3><ul>${simulados}</ul>` : ''}
<h2>Plano do app para a próxima semana</h2>
<p class="suave">Como o app vai mostrar, com os blocos não feitos já passados para a frente.</p>
<table><thead><tr><th>Dia</th><th>Horário</th><th>Assunto</th><th>Tópico</th><th>Modalidade</th></tr></thead><tbody>${proxima || '<tr><td colspan="5" class="suave">Nenhum bloco planejado.</td></tr>'}</tbody></table>
<p class="rodape">Gerado em ${formatarData(new Date())} pelos dados sincronizados do app (cronômetro, registros manuais, questões, simulados e plano).</p>
</body></html>`;
}

// ------------------------------------------------------------- execução

// Carrega os documentos como o app (mesmo Repositorio, mesmas regras).
const store = new MemoriaStore();
for (const nome of readdirSync(pastaDados, { recursive: true }) as string[]) {
  if (!nome.endsWith('.json')) continue;
  const caminho = caminhoDe(`dados/${nome.replaceAll('\\', '/')}`);
  const arquivo = lerArquivoDados(readFileSync(join(pastaDados, nome), 'utf8'));
  if (caminho && arquivo) await store.definir(caminho, arquivo.dado);
}
const agora = new Date();
const repo = new Repositorio(store, () => agora);
repo.iniciar();
await repo.pronto();
const d = repo.atual;
const semana = args.get('semana') || somarDias(inicioDaSemana(diaSP(agora)), -7);
// Com o plano mantido, o app passa os não feitos para a frente na primeira abertura de amanhã: o plano
// da semana seguinte já sai assim, igual ao que o app vai mostrar. Os de hoje só contam como não feitos
// se já acabaram todos (a rotina roda no domingo à noite; rodando de dia, os de hoje ainda vêm).
const hoje = diaSP(agora);
const agoraHM = formatarHora(agora);
const hojeAindaTem = d.blocos.some((b) => b.dia === hoje && b.status === 'planejado' && blocoDeEstudo(b) && b.fim > agoraHM);
const diaDoAdiar = hojeAindaTem ? hoje : somarDias(hoje, 1);
const adiados = d.config.planoMantido ? adiarNaoFeitos(d.blocos, d.disponibilidade, diaDoAdiar, new Set(d.ativa?.blocoId ? [d.ativa.blocoId] : []), new Map(d.concursos.map((c) => [c.id, c.dataProva] as const))) : [];
const blocosAFrente = d.blocos.map((b) => adiados.find((x) => x.id === b.id) ?? b);
const r = relatorioDaSemana({ ...d, semana, agora, config: d.config, blocosAFrente });

mkdirSync(saida, { recursive: true });
const base = join(saida, `relatorio-${semana}`);
writeFileSync(`${base}.json`, JSON.stringify(r, null, 2));
const analise = args.get('analise') ? readFileSync(resolve(args.get('analise') as string), 'utf8') : '';
writeFileSync(`${base}.html`, pagina(r, analise));

const executavel = process.env.PLAYWRIGHT_CHROMIUM ?? (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const navegador = await chromium.launch(executavel ? { executablePath: executavel } : {});
const aba = await navegador.newPage();
await aba.setContent(readFileSync(`${base}.html`, 'utf8'), { waitUntil: 'load' });
await aba.pdf({ path: `${base}.pdf`, format: 'A4', printBackground: true, margin: { top: '14mm', bottom: '14mm', left: '12mm', right: '12mm' } });
await navegador.close();
process.stdout.write(`${base}.json\n${base}.html\n${base}.pdf\n`);
