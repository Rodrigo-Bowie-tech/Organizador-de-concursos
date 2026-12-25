# CLAUDE.md

App pessoal de estudos para concursos (usuário único), chamado **Organizador diário** desde 27/11/2026
(antes "Organizador de Concursos"; o repositório e os endereços continuam com o nome antigo). A especificação completa está em
`SPEC_plataforma_estudos.md`; as referências visuais (Estudei) estão em `docs/referencias/`.

- Interface em português do Brasil, datas `dd/mm/aaaa`, fuso America/Sao_Paulo.
- Trabalhar em fases (seção 9 da SPEC). Antes de codar uma fase, apresentar o plano e esperar aprovação.
  Ao fim, rodar os testes, fazer commit e resumir o que ficou pronto e como testar.
- Na dúvida entre simples e elaborado, escolher o simples e anotar a ideia em `IDEIAS.md`.

## Onde o app roda

O app é um **Artifact privado do claude.ai**, aberto com o login do Claude no notebook, no desktop e no celular.

- Link: https://claude.ai/artifact/WaU6p8RVuBizYJRdFQ44LC
- Capacidades declaradas: `db` (banco de documentos), `downloads` (exportar backup), `sample` (IA do
  Claude, paga pelo plano de quem usa: prática com IA e, na Fase 2, editais) e `assets` (PDFs da biblioteca).
  Ao republicar, **omitir `capabilities`** mantém as atuais; um objeto novo substitui o conjunto inteiro:
  `{"db": {}, "downloads": true, "sample": {}, "assets": {}}`.
- Já foi confirmado em produção (27/09/2026): a página carrega o React do CDN e grava no banco.
- Para atualizar de outra conversa: `npm run build` e publicar `dist/organizador-de-concursos.html`
  com a ferramenta Artifact passando `url` = o link acima (senão cria outro artifact).

Também existe o **app instalável** (PWA, Fase 9) no GitHub Pages, com os dados no aparelho:

- Link: https://rodrigo-bowie-tech.github.io/Organizador-de-concursos/
- Publicado pelo CI a cada push no branch padrão, se os testes passarem (Settings > Pages > Source:
  GitHub Actions).
- **Sincroniza entre aparelhos pelo GitHub** (Configurações › Sincronizar com o GitHub): repositório
  privado `Rodrigo-Bowie-tech/organizador-dados` + token fine-grained (Contents: Read and write) que o
  usuário cola em cada aparelho. Com o Artifact do claude.ai **não** sincroniza (o Artifact não acessa
  sites de fora): levar com backup (exportar/importar).
- Sem IA, PDFs da biblioteca e radar automático (dependem do claude.ai ou de um servidor; IDEIAS.md).

## Comandos

| Comando | O que faz |
|---|---|
| `npm install` | instala as dependências |
| `npm run dev` | Vite em modo desenvolvimento (banco local no navegador) |
| `npm test` | testes unitários (Vitest) |
| `npm run typecheck` | checagem de tipos (TypeScript) |
| `npm run build` | tipos + build + monta `dist/organizador-de-concursos.html` (página publicada), `dist/preview.html` e o app instalável em `dist/web/` |
| `npm run preview` | serve `dist/preview.html` em http://localhost:4173 e `dist/web` em http://localhost:4173/Organizador-de-concursos/ |
| `node scripts/gerar-icones.mjs` | refaz os PNGs de `web/icones` a partir dos SVGs (só quando o desenho mudar) |
| `npm run radar:coletar` | coleta o PCI para `.cache/radar/oportunidades.json` (precisa da rede liberada) |
| `npm run radar:mesclar` | junta a coleta com o banco baixado e gera `.cache/radar/escritas/lote.json` |
| `npm run relatorio -- --dados ../organizador-dados/dados [--semana AAAA-MM-DD] [--analise arq.html]` | fechamento semanal: `.cache/relatorio/relatorio-<semana>.json`, `.html` e `.pdf` (A4, Playwright) |
| `npm run test:e2e` | Playwright (celular, desktop e `pwa`) sobre o build, com a varredura de acessibilidade do axe; rode `npm run build` antes. No container remoto: `PLAYWRIGHT_CHROMIUM=/opt/pw-browsers/chromium npm run test:e2e` |

O GitHub Actions (`.github/workflows/testes.yml`) roda tipos, unitários, build e Playwright a cada push
e, no branch padrão, publica `dist/web` no GitHub Pages (job `publicar`).

Não há `migrate`: o banco é de documentos JSON, sem esquema. O seed é aplicado pela ferramenta
ArtifactData (ver "Seed").

## Arquitetura

```
src/
  dominio/       lógica pura, sem React e sem banco (é o que os testes unitários cobrem)
    tipos.ts       modelo de dados completo (Fase 1 e tipos das fases seguintes)
    datas.ts       fuso de SP com Intl, formatação dd/mm/aaaa, semanas começando no domingo
    cronometro.ts  tempo líquido, tempo por dia (corta na meia-noite de SP), Pomodoro
    painel.ts      totais por período, sequência de dias, cobertura, contagem regressiva
    lote.ts        cadastro de tópicos em lote (numeração 1.1.1 ou recuo)
    topicos.ts     árvore de tópicos (achatar, descendentes, mover, caminho)
    revisoes.ts    repetição espaçada adaptativa (escada D+1/7/30/90 + facilidade estilo SM-2)
    pratica.ts     pedido de questões no estilo da banca e validação da resposta da IA
    balanco.ts     tempo × peso, disciplinas esquecidas, tópicos parados, projeção de cobertura
    edital.ts      importação: achar o conteúdo programático, dividir para a IA, validar/juntar, equivalências
    planejador.ts  núcleo (5.1/5.2/5.4): slots da disponibilidade, domínio, fila por prioridade, gerarPlano
    teoria.ts      blocos de teoria feitos por tópico, o que falta, "terminou a teoria?" e ritmo/ajuste do assunto
    gestao.ts      gestão semanal dos concursos: padrão, as 5 tarefas e o que pede atenção em cada uma
    adaptacao.ts   capacidade real (média de 14 dias por dia da semana) e viabilidade do edital com cortes
    desempenho.ts  questões (sessões + avulsas), CSV, caderno de erros (D+3/D+14), simulados, séries das estatísticas
    diagnostico.ts quanto estudar por assunto: relevância (incidência: questões × peso, por tópico), parte da
                   prova × parte do plano, desempenho como informação e "estudar logo"
    provas.ts      provas anteriores: dividir para a IA, pedido/validação, gabarito colado, incidência por tópico e banca
    exportacao.ts  planilhas CSV (sessões, questões) e regra do lembrete de backup
    vales.ts       vales de descanso: ganhos a cada N horas de estudo, saldo em tempo, cronômetro do vale (pausas) e o próximo
    relatorio.ts   fechamento semanal: horas por dia × meta, planejado × realizado, questões com a regra de corte
    objetivo.ts    objetivo central e termômetro de prontidão (teoria, acerto de 30 dias, simulados, discursiva)
  radar/         radar de concursos, sem React (roda também no Node pelo coletor)
    radar.ts       interface FonteConcursos, filtros (área por radical), id estável, junção com o banco
    pci.ts         parser das listagens do PCI Concursos (testado sobre HTML salvo) e leitor de robots.txt
    texto.ts       pedido à IA para extrair oportunidades de um texto colado + validação
  dados/
    store.ts       interface Store; ArtifactStore (claude.use("db")) e MemoriaStore (localStorage)
    aparelho.ts    banco do app instalável: BancoAparelho (memória + pendentes/bases/meta da
                   sincronização) e IndexedDBStore (IndexedDB, abas avisadas por BroadcastChannel)
    juntar.ts      junção de três vias (base, local, remoto) e formato dos arquivos do repositório
    github.ts      cliente da API Git Data (ref, árvore, blobs, commit sem force)
    sincronizacao.ts  Sincronizador: quando sincronizar, trazer/juntar/enviar, estado para a interface
    repositorio.ts espelho do banco via assinaturas + todas as gravações
  estado.tsx     contexto React: dados, concurso ativo, navegação, avisos
  telas/         Home, Concursos, Disciplinas, Edital, ImportarEdital, Planejamento, Disponibilidade,
                 Revisoes, Questoes, CadernoErros, Simulados, Historico, Estatisticas, Balanco, Biblioteca,
                 Provas, ImportarProva, Radar, Cronometro, Vales, Configuracoes
  componentes/   ui.tsx (botões, modal <dialog>, campos), campos/modais de sessão, botão flutuante,
                 Pomodoro, Materiais (biblioteca), PraticaIA, Alternativas (questão respondida com um clique),
                 QuestoesProva (revisão de assunto/gabarito/anulada das questões de uma prova),
                 Sincronizacao (indicador no topo e cartão em Configurações),
                 FimDaTeoria (pergunta "terminou a teoria?", ajuste do assunto, cartão da Home),
                 Gestao (lista de tarefas do bloco semanal de gestão),
                 HorasEPausas (Estatísticas: horas estudadas e pausadas no total, por dia e por assunto),
                 Diagnostico (Estatísticas: quanto estudar por assunto, parte da prova × parte do plano, tópicos),
                 Objetivo (cartão do objetivo central no topo da Home e formulário em Configurações)
  plataforma.ts  recursos do claude.ai (IA, arquivos, downloads), wake lock, bipes, localStorage,
                 app instalável (service worker, convite de instalação)
  globais.d.ts   __WEB__ (true só no build do app instalável)
  pdf.ts         texto de PDFs com pdf.js 3.11 (cdnjs, carregado sob demanda; worker na própria página)
scripts/
  montar-artifact.mjs  junta app.js + app.css numa página única (React via cdnjs, reserva no jsDelivr)
  montar-web.mjs       app instalável em dist/web: index.html, JS/CSS com hash, manifest, sw.js, ícones
  gerar-icones.mjs     PNGs dos ícones (Playwright) a partir de web/icones/*.svg
  servir-preview.mjs   servidor local do preview (React de node_modules) e de dist/web
  relatorio-semanal.ts PDF do fechamento semanal (Node com --experimental-transform-types e resolver-ts.mjs)
  resolver-ts.mjs      deixa o Node importar os .ts de src/ sem extensão
web/icones/      ícones do app instalável (SVG + PNGs gerados, versionados)
tests/github-falso.ts  GitHub em memória (mesmos SHAs do git) para os testes da sincronização
  radar/coletar.ts     coletor do PCI (Node 22, robots.txt, User-Agent, 1 req/4 s, cache do dia em .cache/radar)
  radar/mesclar.ts     junta a coleta com o banco e gera o lote de escritas para o ArtifactData
```

- **Build**: Vite 8 (Rolldown) em modo biblioteca IIFE. React 18.3.1 **fica fora do bundle** e vem do
  cdnjs como UMD (`React`/`ReactDOM` globais), como pedem as regras dos Artifacts. Por isso o JSX usa o
  runtime clássico (`oxc.jsx` + `jsxInject` no `vite.config.ts`): nunca importar `React` por padrão
  nos arquivos, só hooks nomeados. React 19 não tem UMD; não atualizar sem trocar essa estratégia.
- **App instalável** (`vite build --mode web`, `dist/web-build` → `scripts/montar-web.mjs` → `dist/web`):
  o React vai dentro do bundle e `__WEB__` liga o IndexedDB e o service worker. Caminhos relativos (roda
  em `/Organizador-de-concursos/`). O `sw.js` guarda o app na instalação (`cache: 'reload'`), serve a
  página da rede com prazo de 4 s e, sem internet, a guardada; JS/CSS do cache; fontes do Google
  guardadas na primeira vez. A versão do cache é o hash do build: publicar troca tudo de uma vez.
- **Página do Artifact**: sem `<!doctype>/<html>/<head>/<body>`; o claude.ai envolve a página nesse esqueleto.
  O `<title>` precisa estar nos primeiros 8 KB (fica no topo).
- **Tema**: tokens CSS em `src/estilos.css`. O claude.ai marca `data-theme` no `:root`; a escolha feita no
  app (Configurações > Tema) usa `data-tema` e vence.
- **Sem `alert/confirm/prompt`** (o claude.ai bloqueia): confirmações são modais (`Confirmar`).
- **Formulário de modal**: preparar com `useAoAbrir(aberto, preparar, chave)` (`ui.tsx`), nunca num
  `useEffect` que dependa dos dados: o efeito roda depois de o `<dialog>` aparecer e, quando o banco muda
  (outra aba, outro aparelho, replanejamento), apagava o que estava sendo digitado.
- **Downloads**: dentro do claude.ai só pelo recurso `downloads` (`plataforma.ts#salvarArquivo`).
- **Recursos do claude.ai** (`ia`, `arquivos`) são resolvidos em `main.tsx` e ficam em `useApp().recursos`;
  `null` fora do claude.ai. Telas escondem o que depende deles (ex.: `BotaoPraticar`).
- **IA (`sample`)**: chamar só em clique, nunca em laço; `cache: false` para gerar questões novas; erros
  viram mensagem por `mensagemErroIA`. O e2e simula `window.claude` só com `sample` (ver `melhorias.spec.ts`).
- **Contraste e acessibilidade** (Fase 8): todo texto passa de 4,5:1 nos dois temas. Nada de `text-white`
  fixo: sobre o verde use `bg-verde-botao text-sobre-verde`, sobre o vermelho `text-sobre-perigo`
  (`--verde` fica para barras e ícones). `tests/e2e/acessibilidade.spec.ts` roda o axe (WCAG 2.1 A/AA) em
  todas as telas e num modal; tela nova entra na lista `TELAS` dele. Área com rolagem horizontal leva
  `tabIndex={0}`, `role="region"` e `aria-label`; botão não fica dentro de `<summary>`. Grid de uma coluna
  leva `grid-cols-1` (senão um texto `truncate` ou o heatmap alargam a página no celular); o teste de
  acessibilidade também falha se alguma tela ficar mais larga que o celular. O `lang="pt-BR"`
  é posto em `main.tsx` (a página do Artifact não tem `<html>` próprio).
- **Gráficos**: tokens `--grafico-tempo`/`--grafico-peso` validados com o script do skill dataviz nos dois
  temas (contraste, daltonismo); `--grafico-pausa` (laranja, #eb6834 claro / #d95926 escuro) validado em par
  com `--grafico-tempo`, que é o par empilhado. Barras ≤ 24 px, ponta arredondada, legenda sempre presente.

## Banco de dados (Artifact `db`)

Limites: **5.000 documentos** no total e 256 KiB por documento. Por isso os registros são agrupados:

| Caminho | Conteúdo |
|---|---|
| `concursos/<id>` | Concurso |
| `disciplinas/<id>` | Disciplina **com os tópicos dentro** (`topicos: { <id>: Topico }`) |
| `sessoes/<AAAA-MM-DD>` | `{ semana, itens: { <id>: Sessao } }`, semana de domingo a sábado (dia de SP do início) |
| `estado/cronometro` | `{ sessao: Sessao \| null }`, a sessão em andamento (rodando ou pausada) |
| `config/geral` | Configuracao (metas, Pomodoro, tema). Ausente = `CONFIG_PADRAO` |
| `revisoes/<AAAA-MM-DD>` | `{ semana, itens: { <id>: RegistroRevisao } }`, histórico de revisões feitas |
| `biblioteca/<disciplinaId>` | `{ disciplinaId, itens: { <id>: Material } }`; PDFs no `assets`, id em `arquivoId` |
| `editais/<id>` | Edital importado (cargo, trecho usado, PDF em `arquivoId`) |
| `estado/vinculos` | `{ ignorados: string[] }` sugestões de tópicos equivalentes recusadas (`chavePar`) |
| `disponibilidade/geral` | Disponibilidade: `dias` ("0"–"6" → janelas), `excecoes` (dia → janelas + motivo), `blocoMin`, `gestao` (dia, início, minutos; ausente = padrão domingo 19h, 1h; `null` = desligada), `rotina` (`estudoMin` + `atividades` nome/minutos; ausente ou `null` = sem pausas) |
| `plano/<AAAA-MM-DD>` | `{ semana, itens: { <id>: BlocoPlanejado } }`, blocos do calendário por semana |
| `estado/planejamento` | `{ ultimoReplanejamento }`: dia do último replanejamento (o "de madrugada") |
| `questoes/<AAAA-MM-DD>` | `{ semana, itens: { <id>: RegistroQuestoes } }`, questões avulsas (lançamento rápido, CSV) |
| `erros/<disciplinaId>` | `{ disciplinaId, itens: { <id>: ErroCaderno } }`, caderno de erros |
| `simulados/<id>` | Simulado (notas por disciplina, total e máximo) |
| `oportunidades/<UF>` | `{ uf, itens: { <id>: Oportunidade } }`, radar ("BR" = nacional); id = hash do link |
| `radar_filtros/<id>` | FiltroRadar (áreas, UFs, bancas, salário mínimo; o `padrao` vem do seed) |
| `estado/radar` | `{ vistoAte }`: oportunidades coletadas depois disso são "novas" (alerta na Home) |
| `plano/<semana>` (fixos) | simulados marcados no cronograma: `tipo`/`motivo` `simulado`, sem disciplina, `fixo: true` |
| `plano/<semana>` (com título) | bloco com `titulo` (ex.: revisão preparada pelo Claude, `tipo`/`motivo` `revisao` com os tópicos em `revisoes`): o título aparece no lugar do assunto |
| `plano/<semana>` (gestão) | gestão semanal: `tipo`/`motivo` `gestao`, sem disciplina; `tarefas` marcadas (com alguma marcada, `fixo: true`) |
| `estado/vales` | `{ itens: { <id>: UsoVale } }`: vales usados (número do vale, atividade, minutos, início, fim antecipado) |
| `estado/backup` | `{ ultimoEm }`: último backup exportado (lembrete na Home depois de 30 dias, com ≥ 10 sessões) |
| `provas/<id>` | ProvaAnterior com as questões dentro (`questoes: { <id>: QuestaoProva }`); PDF em `arquivoId`. Com `caderno: true`, caderno de estudo (questões com `rotulo` "01.D2", `grupo` "Bloco 01 · Diagnóstico" e `comentario` do gabarito) |

- O estado da revisão de cada tópico fica no próprio tópico (`topico.revisao`), junto com `concluidoEm`.
  `atualizarTopico` agenda D+1 ao concluir e limpa ao voltar para "em estudo".

- Pausas ficam dentro da sessão. Questões feitas/acertos do fechamento ficam na própria sessão; registros
  avulsos de questões (Fase 5) terão documento próprio agrupado.
- `mesclar` (update) mescla objetos recursivamente e substitui arrays; exige documento existente.
  Remover uma chave de mapa = regravar o documento inteiro (`definir`).
- Uma gravação por vez por documento (fila em `ArtifactStore`), com uma nova tentativa em `unavailable`.
- Finalizar sessão: grava primeiro na semana e depois limpa `estado/cronometro`. Se a segunda gravação
  falhar, `reconciliarAtiva` limpa ao carregar, sem duplicar.
- Tempo líquido é sempre calculado de `inicio`, `fim` e `pausas`; `segundosLiquidos` gravado é só conveniência.
- Semana começa no **domingo** (igual ao calendário do Estudei).
- Fora do claude.ai (dev, testes) ou se `claude.use("db")` falhar, o app usa `MemoriaStore` com
  localStorage e mostra um aviso amarelo.

## Seed

`seed/seed.json` tem os dados iniciais da seção 6 (4 concursos de engenharia elétrica e o filtro do
radar SP/RJ). Já foi aplicado no banco do Artifact em 27/09/2026. Para reaplicar num banco vazio, use a
ferramenta ArtifactData com `action: "batch"` e uma escrita `set` por documento. O app nunca grava
seed sozinho.

## Decisões

- **App dentro do claude.ai** (Artifact) em vez de Vercel + Neon, a pedido do usuário: login do Claude,
  banco na nuvem do próprio Artifact, IA pelo plano do Claude.
  Custos aceitos: sem PWA/notificação com o app fechado; coletor do PCI (Fase 6) será uma rotina
  agendada do Claude Code gravando no banco; "replanejar de madrugada" vira "na primeira abertura do dia".
- Disciplina ligada ao concurso (`editalId` opcional) para permitir cadastro manual.
- Sessão pode ficar sem tópico (disciplina inteira) ou sem disciplina.
- Editar horário/duração de uma sessão gravada a transforma num trecho contínuo (pausas descartadas).
- Cobertura do edital = tópicos-folha com status teoria concluída, revisado ou dominado.
- Sequência de dias: dia conta com ≥ 1 min líquido; se hoje ainda não teve estudo, vale a sequência de ontem.
- Concurso ativo (seletor no topo) é preferência do navegador (localStorage), não vai para o banco.
- **Revisões adaptativas** (aprovadas como melhoria): com "bom" segue a escada da SPEC (D+1, D+7, D+30,
  D+90); "fácil" ×1,5 e aumenta a facilidade; "difícil" metade do intervalo e repete o degrau; "errei"
  volta para D+1 e recomeça. Facilidade entre 1,3 e 3,0. Revisar com "bom"/"fácil" muda o status para
  "revisado".
- **Prática com IA**: o resultado soma na sessão do cronômetro em andamento ou vira uma sessão de
  questões (`origem: 'pratica_ia'`) com o tempo da prática.
- **Projeção de cobertura**: ritmo = tópicos-folha concluídos nas últimas 4 semanas; data de conclusão
  vem de `concluidoEm` ou da sessão com "concluí a teoria".
- **Importação de edital** (Fase 2): pdf.js extrai o texto no navegador; o trecho do conteúdo
  programático é o mais longo entre "conteúdo programático" e o próximo "ANEXO"; a IA recebe partes de
  até 48 KB (uma chamada cada) e devolve disciplinas → tópicos → subtópicos (até 3 níveis). A tela de
  revisão é obrigatória; disciplinas com o mesmo nome de uma existente vão para ela por padrão.
- **Tópicos equivalentes**: sugestão por Jaccard das palavras-chave dos títulos (≥ 0,6) entre concursos
  diferentes. Vinculados compartilham `grupoEquivalenciaId`; status, conclusão e revisões se propagam no
  repositório (`aplicarEmTopicos`), e o Edital soma horas e questões do grupo.
- **Planejador** (Fase 3, `dominio/planejador.ts`, testes da seção 5.5 em `planejador.test.ts`):
  - janelas divididas em blocos de `blocoMin` (sobra ≥ 25 min vira bloco menor; menor que isso estica o último);
  - domínio = teoria (até 0,5) + autoavaliação (0,25) + acerto recente com meia-vida de 30 dias (0,25, a
    partir de 5 questões); prioridade = peso×questões normalizado × incidência (1 a 2) × (1 − domínio) ×
    urgência (cresce nos 120 dias antes da prova) × prioridade do concurso;
  - teoria: estimativa total em `topico.blocosTeoria` (campo do Edital; vazio = 2) e o plano reserva só o
    que falta pelos blocos feitos (`dominio/teoria.ts`); estimativa acabada sem a teoria concluída guarda
    1 bloco até a resposta; ao fim, o plano já agenda D+1 e D+7 e, a partir de D+7, o tópico entra nos
    blocos de questões (também quando a teoria acaba num bloco fixo, como os da semana de foco);
  - revisão atrasada entra no primeiro bloco livre; revisões juntam-se num bloco (20 min cada, até 3 por
    bloco de 60 min) e só viram bloco quando enchem ou quando alguma espera 2 dias; revisão/questões ocupam
    20% dos últimos 10 blocos, subindo até 60% nas últimas 3 semanas e 100% na última (sem conteúdo novo,
    se houver o que revisar); a viabilidade conta no máximo 60%;
  - teoria: sem rodízio, no máximo 2 blocos seguidos da mesma disciplina quando há outra. Com
    `config.intercalarAssuntos` = N, rodízio entre as N disciplinas de maior prioridade: cada bloco vai
    para a estudada há mais tempo (sessões de teoria e blocos feitos), nunca estudada antes, empate pela
    `ordem` da disciplina; quando uma acaba, a próxima por prioridade entra. Desempate da fila: ordem da
    disciplina e ordem do edital;
  - simulados dão o tom (`ajusteDosSimulados`): o último simulado em que a disciplina apareceu multiplica o
    peso dela por 1,7 − acerto (entre 0,5 e 1,5; 70% é neutro), com efeito proporcional a até 5 questões.
    Tópico "dominado" não ganha blocos de questões, a não ser que a disciplina tenha ficado abaixo de 70%;
  - **plano pela relevância** (o app sempre passa `relevancia`; sem ela vale o resto desta lista, que os
    testes antigos cobrem): o tempo de cada assunto segue a incidência na prova, a pedido do usuário. Cada
    horário vai para o assunto com menos estudo em relação ao peso: minutos dos últimos 14 dias
    (`usoRecente`; por dia, o maior entre cronômetro e blocos marcados) + o que o plano já pôs, contando
    revisões (divididas entre os assuntos do bloco) e blocos fixos futuros (contam desde o começo: a semana de
    foco não vira horas a mais nem fura a fila), ÷ peso. Empate (sem estudo recente): primeiro o "estudar logo"
    (menos de 50% no último simulado em que caiu, `URGENTE_ABAIXO`), depois o que mais cai, depois a ordem da
    prioridade (a pedido do usuário em 13/10: RL, só com questões, ficava para o fim da fila e começava dias
    depois de Português). Até 2 blocos seguidos do mesmo assunto quando há outro (mais só para quem merece
    mais de 2/3 do tempo: 80% → 4). Peso = relevância dos tópicos que ainda recebem estudo
    (`relevanciaPorTopico`; dominados e cortados não) × peso do concurso (prioridade ÷ 5 × (1 + proximidade
    da prova): um concurso distante com muitas questões não toma o tempo do mais próximo) × atraso da teoria
    (piso de cobertura: o assunto que não terminaria a teoria até uma semana antes da prova ganha peso na
    medida do atraso). **Pontos em risco** (13/11, a pedido do usuário: "acertar mais, pelos assuntos que
    tenho mais chance de errar ou esquecer", o que substitui o "só a incidência" de 12/10): o peso também
    multiplica por 0,5 + `chanceDeErro` do assunto (`dominio/diagnostico.ts`: acerto esperado pelo estado
    da teoria dos tópicos, nunca estudado 35%, dominado 85%, com peso de 2 questões, ajustado pelos
    simulados, 1 por questão, e pelas questões de treino, 0,5 cada, todos valendo metade a cada 30 dias:
    o que não se pratica volta a ser incerto). Questões entram também nos tópicos já estudados (pelo menos
    um bloco de teoria), não só nos concluídos. Na última semana antes da prova do assunto, nada de teoria
    nova: só questões e revisões, e o atraso da teoria deixa de pesar. Dentro do assunto: teoria com 20% de
    questões enquanto houver teoria, depois só
    questões (tópico de maior relevância × tempo desde as últimas questões, `ultimaQuestao`). Todos os
    assuntos entram ao mesmo tempo (o rodízio entre N, `intercalar`, não vale aqui; saiu de Configurações).
    Revisões saem quando o bloco enche ou alguma espera 2 dias, sem cota;
  - blocos `fixo` (movidos por você ou simulados marcados, `motivo: 'simulado'`, sem disciplina) ficam;
  - rotina do dia (`disponibilidade.rotina`, 25/11, a pedido do usuário: 2 h de estudo, 1 h de música, 2 h de
    estudo, 1 h de exercícios, sempre nessa ordem, sem pular; `aplicarRotina`): depois de cada `estudoMin` de
    estudo vem a próxima atividade da lista (recomeça a cada dia), empurrando o resto do estudo para depois, então
    as janelas continuam sendo o tempo de estudo (9h–13h vira 9–11, música, 12–14, exercícios até 15h). O último
    trecho do dia ganha a sua pausa; o simulado não é interrompido e vale como estudo (o de 4 h ganha as duas
    pausas logo depois). As pausas viram blocos `tipo`/`motivo` `rotina` com `atividade` (não são estudo, como a
    gestão); bloco fixo de estudo que caia numa pausa anda para o próximo horário de estudo livre do dia ao
    replanejar (`acomodarNaRotina`; não o ligado à sessão em andamento), e mover um bloco não toma o horário de
    uma pausa;
  - **vales** (`config.vales`, tela Vales e cartão na Home, `dominio/vales.ts`, 27/11, a pedido do usuário, no
    lugar das pausas no plano: "preciso de vales para poder estudar música ou fazer exercícios"): a cada
    `estudoMin` de estudo de verdade (sessões, inclusive a em andamento, só os trechos ativos e depois de
    `desde`) ganha-se um vale da próxima atividade da lista (padrão: 2 h → 1 h de Música, depois 1 h de
    Exercícios físicos), sem recomeçar a cada dia. Vales ficam guardados; "Usar vale" grava um `UsoVale` em
    `estado/vales` (`itens`) e abre a contagem de `minutos` (bipe no fim com a tela aberta); dá para terminar
    antes ou desfazer. Desde 01/12 (a pedido do usuário: "usar antes do previsto, como numa aula de música"), o
    saldo é por atividade (ganhos − usados, cada uso consome o vale ganho mais antigo da atividade) e pode ficar
    negativo: "Usar adiantado" sem vale guardado e "Já usei" (registra um uso que já aconteceu, com dia, início e
    duração, sem contagem); `UsoVale.adiantado` marca o uso feito antes de ganhar e a tela mostra quanto estudo
    falta para quitar (`quitaEmSeg`). Desde 05/12 (a pedido do usuário: "os vales de exercícios devem conter os
    exercícios exigidos pela PRF"), cada atividade pode ter um `treino` (texto, um item por linha; `itensDoTreino` tira
    linhas vazias e marcadores), editado em Configurar e mostrado no vale em uso e, recolhido, na lista dos vales; o de
    Exercícios físicos traz os 5 testes do TAF da PRF de 2021 (no `organizador-dados`). Desde 09/12 (a pedido do usuário: "o tempo dos vales deve ser
    cronometrado, com pause e tudo"), o uso é um cronômetro: Pausar/Retomar (`UsoVale.pausas`, também pela barra de
    espaço na tela Vales), Terminar e Desfazer; o tempo pausado não gasta. O saldo de cada atividade passa a ser em
    TEMPO (`saldoSeg` = minutos ganhos − tempo líquido usado, `segundosDoVale`): parar antes guarda a sobra, e o
    próximo uso começa por ela. "Usar" vai até o saldo (`minutos` do uso = saldo, pode ser fracionário); sem saldo
    (menos de 1 min), "Usar adiantado" vai até um vale inteiro. No limite, o vale apita e para sozinho (`fimDoVale`,
    sem gravar `fim`). Usos antigos terminados antes passam a gastar só o tempo que duraram. Desde 23/12 (a pedido do usuário: "se eu mudar as horas de se obter um vale, que isso mude a partir daquele tempo, sem mexer nos vales e contabilização já passada"), salvar outro "um vale a cada" guarda a regra antiga em `vales.regrasAnteriores` (`comNovoEstudoMin`): o estudo de antes conta pela regra da época e o vale pela metade completa-se pela nova, contando o que já foi feito para ele. O card "Rotina do dia" saiu da
    Disponibilidade (o `rotina` do planejador continua no código, desligado no Embu);
  - **plano mantido** (`config.planoMantido`, 25/11, a pedido do usuário: "o que não for feito no dia deve ser
    posto no dia seguinte, ajustando os demais, sem retirar nem pôr blocos, a não ser que eu peça"): nenhuma
    mudança replaneja sozinha (`replanejarSePuder` não faz nada); na primeira abertura do dia (e ao voltar
    para o app aberto num dia novo), `adiarNaoFeitos` põe os blocos de estudo ainda planejados de dias
    anteriores à frente dos de hoje e os seguintes andam o necessário, na mesma ordem, cada um com a sua
    duração (19/12: antes o bloco pegava o horário do seguinte e a agenda de 15/45/60 min da Câmara se
    desarrumou): cada bloco vai para o primeiro horário livre que caiba nele (horários dos próprios blocos e
    horários de estudo livres da disponibilidade), nunca antes do que estava, então uma folga no dia absorve
    o atraso e o resto do plano não anda; nada passa do dia da prova do concurso (20/12: se a fila não cabe até lá, os atrasados mais antigos ficam no passado, não feitos, e a agenda que vem não sai do lugar). Cada concurso anda na sua própria fila (07/12): o não feito de um concurso empurra só os blocos
    dele, e os que sobram vão para horários livres, sem tirar do lugar os de outro concurso. Pausas, simulados,
    gestão e marcados não andam, nem os blocos de um concurso cuja prova já passou (ficam no passado, sem
    empurrar os dos outros concursos). Mover um bloco não refaz nada (todos os
    blocos do dia ocupam). "Replanejar" no Planejamento e "Salvar e refazer" na Disponibilidade continuam
    refazendo tudo, porque são pedidos seus;
  - gestão semanal (`disponibilidade.gestao`): um bloco `motivo: 'gestao'` por semana no horário escolhido,
    se a semana ainda não tem um que fica (marcado, movido ou passado); o estudo não cai no horário, a
    viabilidade não o conta e ele fica fora da cota de revisão, do rodízio e do planejado × realizado;
  - tópicos vinculados entram uma vez só (prioridades somadas); horizonte até a última prova dos concursos
    com disciplinas (máximo 120 dias) ou 28 dias se faltar alguma data;
  - replanejar troca os blocos `planejado` que ainda não começaram e não foram movidos (`fixo`) e tira os de
    estudo que já acabaram sem ser marcados, movidos ou não (17/10, a pedido do usuário: o que não foi feito
    volta em dias novos, porque o plano conta só o estudo de verdade; simulado e gestão ficam); o do assunto
    em andamento no cronômetro espera a sessão terminar. Marcados ficam para sempre. O planejado × realizado
    das semanas passadas passa a contar só os blocos que ficaram (IDEIAS.md);
  - cada bloco no seu horário (`horarioLivre`): mover (arrastar para outro dia ou "Mover" no modal) para um
    horário que já tem um bloco que fica põe logo depois dele (o aviso diz o horário usado), nunca antes de
    agora nem num dia que já passou, e replaneja em seguida. Na tela, os blocos mostram início–fim e o dia
    lista blocos e sessões na ordem do relógio (revisões do dia, sem horário, no topo); o bloco de revisões
    mostra o horário de cada uma; o mini calendário e as agendas ficam ao lado só a partir de `2xl` (abaixo
    disso, embaixo), para a semana ter largura;
  - terminar uma sessão (cronômetro ou registro manual) risca os blocos planejados do mesmo assunto no dia
    dela (`blocosDaSessao`): os que caem no horário da sessão primeiro, depois o mesmo tópico, depois o mais
    perto; o tempo cobre um bloco por vez (≥ 75% feito, ≥ 25% parcial) e o bloco que estava em outro horário
    vai para o horário da sessão. O horário que ele liberou volta para o plano. A sessão pode ser ligada a um
    bloco (`Sessao.blocoId`: "Começar" no bloco ou "Trocar tópico, tipo ou bloco" no cronômetro, sem mexer no
    início nem nas pausas); o ligado vira `fixo`, é o primeiro riscado, de qualquer dia, e vem para o dia e o
    horário da sessão (12/11, a pedido do usuário: uma revisão de vários assuntos não tinha como ser riscada).
- **Adaptação** (Fase 4, `dominio/adaptacao.ts`): replaneja ao finalizar/registrar sessão, ao marcar bloco, ao
  lançar ou importar questões (inclusive prova ou caderno refeito), ao salvar ou excluir simulado e na primeira
  abertura do dia (`replanejarDoDia` em `main.tsx`). Capacidade real = média dos últimos 14 dias
  por dia da semana; com ≥ 14 dias de uso e real < 80% do declarado, o plano usa a média (mínimo 1 bloco) e
  avisa. Viabilidade: blocos de teoria necessários × os que cabem até a prova (descontada a cota de
  revisão); se não fecha, sugere cortar os de menor prioridade (`topico.cortado`, reversível no Edital).
- **Desempenho** (Fase 5): acerto = sessões + questões avulsas (`todasAsQuestoes`), usado no Edital, nas
  estatísticas e no domínio do planejador. CSV genérico (tópico, feitas, acertos, data, fonte; `;`, `,` ou tab)
  com o tópico achado por título/Jaccard e revisão antes de importar. Caderno de erros: D+3 e D+14 a partir
  da anotação; errar de novo recomeça em D+3; "Explicar com IA" guarda o texto no erro; da prática com IA dá
  para mandar as erradas para o caderno. Simulados: nota de corte do concurso na mesma escala da nota total.
- **Radar** (Fase 6): o app não acessa sites de fora (CSP do Artifact); as oportunidades chegam por três
  caminhos: a rotina diária (abaixo), "Colar página" (texto copiado do PCI ou de uma notícia → IA separa
  os concursos, com revisão antes de salvar) e cadastro manual. Filtro por área compara radicais de 6
  letras ("Engenharia Elétrica" acha "Engenheiro Eletricista"); UF "BR" passa em qualquer filtro de UF.
  Já conhecida (mesmo id) mantém a data em que apareceu e o "ignorada"; encerradas há mais de 30 dias
  saem do banco (`mesclarOportunidades`, a mesma regra no app e na rotina). Abrir a tela Radar marca tudo
  como visto. "Transformar em concurso" cria o concurso com status edital aberto, torna-o o ativo e abre
  Importar edital. QConcursos e sites com login: nunca raspar.
- **Provas anteriores** (Fase 7): o texto (PDF via pdf.js ou colado) vai para a IA em partes de até
  24 KB cortadas antes de uma linha que abre questão; o pedido leva o edital como códigos curtos (D1 =
  disciplina, T1 = tópico-folha com o caminho) e a resposta volta com o código, validado contra a lista.
  Gabarito colado ("1-A 2-C", X/* = anulada, ou a tabela oficial) é lido sem IA. Revisão obrigatória
  antes de salvar (assunto, gabarito, anulada). Incidência = questões não anuladas por tópico nas provas
  da **mesma banca** do concurso (sem banca: as importadas para ele); tópico vinculado de outro concurso
  conta pelo grupo. Ela é calculada na hora (`comIncidenciaDasProvas`) e entra no planejador e na
  viabilidade só onde `topico.incidencia` está vazio: o valor digitado no Edital vence. Refazer a prova
  grava um RegistroQuestoes por tópico (fonte = título da prova) e as erradas podem ir para o caderno.
  Prova com mais de ~240 KB de questões: importar em duas partes.
- **Polimento** (Fase 8, dentro do que o Artifact permite): planilhas CSV com `;`, vírgula decimal e BOM
  (abrem direto no Excel); lembrete de backup; espaço pausa/retoma o cronômetro no desktop (fora de
  campos, botões e modais). PWA, notificações com o app fechado e deploy próprio dependem da hospedagem
  própria (IDEIAS.md).
- **Cronograma de Embu** (07/10/2026, a pedido do usuário): concurso `embu-2026` (INEPAM, 06/12, 17h)
  com a específica dividida em 12 assuntos (disciplinas) cuja `numQuestoes` é a incidência estimada em 20
  questões (sem provas da INEPAM disponíveis; importar provas reais em Provas anteriores refina por
  tópico), Raciocínio Lógico (10) e Português (10, tópicos "dominado": entra só se um simulado ficar
  abaixo de 70%). `blocosTeoria` calibrado para caber em 1h nos dias úteis (20h) e 3h nos fins de semana
  (9h–12h), rodízio de 5 assuntos, simulados fixos em 11/10, 08/11 e 29/11. Documentos em
  `seed/embu-2026.json` (reaplicar com ArtifactData batch).
- **Replanejamento de Embu** (12/10/2026, depois do simulado diagnóstico: 32/40, RL 10/10, PT 8/10,
  específica 14/20 com luminotécnica, incêndio e BDI em branco): o app instalável vinha encolhendo o
  plano pela capacidade real (14 dias com pouco estudo) e o usuário aceitou 14 cortes em 11/10. Feito no
  repositório de dados (commit `01c13e4` do `organizador-dados`): `usarCapacidadeReal: false`, metas de
  2h/dia, dias úteis 20h–22h, fins de semana e feriados (02/11, 20/11) 9h–12h30, nenhum corte, mais
  blocos nos assuntos fracos (novo tópico de redes/ar/elevadores em sistemas prediais), RL `revisado`
  (só questões), PT classes de palavras e figuras em estudo, interpretação `revisado`, Simulado 1
  registrado em `simulados/embu-s1` (em questões, para o peso do planejador), simulados fixos em 25/10,
  15/11 e 29/11 e uma semana de foco (blocos fixos) em luminotécnica, BDI e incêndio. Teoria até 06/11,
  depois questões e revisões. O seed continua com a versão de 07/10. Simulados (página separada):
  https://claude.ai/artifact/TQMkszgP2AvubbvoKBvB1r (Embu 1 e 2, Câmara).
  Em 13/10 (commit `ebefe92` do `organizador-dados`), com o plano pela relevância (o tempo segue só a
  incidência), as estimativas de teoria voltaram às de 07/10 (o tópico novo de sistemas prediais ficou
  com 1) e a semana de foco ficou só com 13/10 (orçamento) e 14/10 (incêndio); a teoria vai até 23/11.
- **Mexer nos dados do app instalável** (o Claude, a pedido do usuário): clonar
  `Rodrigo-Bowie-tech/organizador-dados`, carregar `dados/**` num `MemoriaStore` com `caminhoDe` e
  `lerArquivoDados`, aplicar as mudanças pelo `Repositorio` (as mesmas regras do app), chamar
  `replanejar()` e gravar só os documentos mudados com `serializar({ em: agora, dado })` em
  `arquivoDe(caminho)`; commit e push normal (sem force) no `main`. Os aparelhos recebem na próxima
  sincronização; documento mudado também no aparelho é juntado e o app replaneja. Rodar o script como
  teste temporário do Vitest e não versioná-lo.
- **App instalável no GitHub Pages** (Fase 9, etapas 1 e 2, a pedido do usuário em 07/10/2026): o
  repositório já existia e é público. Banco no aparelho (IndexedDB) com a mesma semântica do Artifact;
  na primeira abertura traz o que houver no localStorage do modo local. Abas abertas se avisam pelo
  BroadcastChannel. `navigator.storage.persist()` pede para o navegador não apagar o banco. Sem banner
  amarelo (modo `aparelho`); Configurações explica que os dados ficam no aparelho e mostra "Instalar o
  app" (convite do navegador ou passo a passo do iPhone/Android/computador). Sincronização entre
  aparelhos, login e IA fora do claude.ai ficam para as etapas seguintes (Supabase; IDEIAS.md).
- **Sincronização pelo GitHub** (Fase 9, etapa 3, a pedido do usuário em 07/10/2026, no lugar do
  Supabase): cada documento vira `dados/<colecao>/<id>.json` (`{ em, dado }`, chaves em ordem) num
  repositório privado. O aparelho guarda `pendentes` (mudou aqui, com hora e versão), `bases` (última
  versão em comum, com o SHA do git) e `meta` (repositório, token, último commit) no IndexedDB; o token
  nunca vai para o repositório. Ciclo (`sincronizacao.ts`, com Web Lock entre abas): lê o ref do ramo
  (sem mudança e sem pendentes = 1 pedido só); se mudou, baixa só os arquivos cujo SHA difere da base;
  o que não mudou aqui é copiado, o que mudou dos dois lados é juntado (`juntar3`: campos comuns
  indivisíveis, mapas `itens`/`topicos`/`questoes`/`dias`/`excecoes` registro por registro, conflito =
  vale o mais novo pelo `em`); envia tudo num commit (árvore com `base_tree`, commit, PATCH do ref sem
  `force`); se o ramo andou, recomeça (até 3 vezes). Documento editado aqui no meio da sincronização não
  é sobrescrito (`versaoEsperada`) nem enviado sem juntar. Primeira vez num repositório: tudo deste
  aparelho vai junto, mas em conflito vale o que já estava no GitHub (`em` vazio). Quando sincroniza: ao
  abrir (antes do replanejamento do dia, esperando até 4 s), 3 s depois de cada gravação, a cada minuto
  com a tela visível, ao voltar a internet e no botão. Plano juntado dos dois lados soma os blocos dos
  dois: o app replaneja (`aoJuntar`). Repositório vazio começa com `LEIAME.md` pela API contents.
- **Fim da teoria** (11/10/2026, a pedido do usuário): blocos feitos por tópico = o maior entre (tempo
  das sessões de teoria ÷ `blocoMin`) e (blocos de teoria marcados; parcial = meio); vinculados somam
  juntos; 75% de um bloco já conta. Quando os previstos acabam e a teoria não foi concluída, o tópico
  fica "a confirmar": a pergunta abre sozinha (`VigiaTeoria`) só se a teoria dele foi mexida neste
  aparelho nos últimos 5 min (sessão fechada/registrada, bloco marcado: `repo.tocouATeoria`); o que
  chega pela sincronização ou já estava pendente fica no cartão da Home. "Terminei" = teoria concluída
  (revisão D+1). "Ainda não, +N" = `blocosTeoria` vira feitos + N, guardando `blocosTeoriaOriginal` e
  `blocosTeoriaPedidos`. Depois de qualquer resposta, se o assunto anda ≥ 1,25× o previsto (concluídos:
  blocos feitos; os que pediram mais: a estimativa nova; tudo contra a original), o app oferece ajustar
  os tópicos que ainda não começaram para original × ritmo. Editar a estimativa no Edital zera a
  original e os pedidos.
- **Horas estudadas e pausadas** (12/10/2026, a pedido do usuário, para ver quanto a procrastinação
  custa): primeiro cartão das Estatísticas. Pausa = tempo com a sessão aberta e pausada
  (`intervalosDePausa`, dividido por dia de SP como o estudo); pausa de mais de 2 h não conta
  (`PAUSA_ESQUECIDA_SEG`: é o cronômetro esquecido em pausa). Totais de todo o período (estudadas,
  pausadas, as duas somadas e a parte em pausa, esta só sobre as sessões do cronômetro, porque as
  manuais e as da prática com IA não têm pausas), colunas empilhadas dos últimos 14 dias e barras por
  assunto do concurso ativo (mais "Sem assunto" e "Outros concursos"). Menos de 1 min não aparece no
  gráfico. O tempo planejado que nem começou continua em "Planejado × realizado".
- **Quanto estudar por assunto e cadernos de questões** (12/10/2026, a pedido do usuário). O usuário
  corrigiu o primeiro desenho (um domínio composto de horas, questões e simulados decidia o tempo): **quanto
  estudar é a relevância, a incidência na prova, e só isso**; o desempenho só diz o que estudar primeiro.
  Relevância de um tópico (`relevanciaPorTopico`) = questões × peso da disciplina dividido entre os
  tópicos-folha não cortados (com a incidência de algum tópico conhecida, cada um pesa de 1 a 2, como na
  prioridade); dominado fica com a sua parte, que o plano não usa. O planejador usa isso no "plano pela
  relevância" (acima). Primeiro cartão das Estatísticas (`componentes/Diagnostico.tsx`): por assunto, do que
  mais cai para o que menos cai, a parte da prova ao lado da parte das horas do plano até a prova (duas
  barras, tokens `--grafico-peso` e `--grafico-tempo`), as horas no plano e, como informação, horas
  estudadas, teoria feita (inclusive a estudada na disciplina inteira, sem tópico), questões e simulados;
  "Estudar logo" = menos de 50% no último simulado em que o assunto caiu; desde 13/11 cada assunto mostra
  também a chance de errar hoje, que ajusta as horas. Mostra os 6 que mais caem e o resto
  num botão. Lançar ou importar questões e salvar simulado replanejam.
  Cadernos (Provas anteriores, seção própria): `caderno: true` fica fora da incidência (`provasDoConcurso`);
  Refazer por parte (`grupo`), começando pela primeira não feita, com o número do caderno e o comentário do
  gabarito depois de responder (aberto se errou); os registros levam `fonte` = "título · parte", e é por ela
  que a tela sabe as partes feitas. O caderno de RL (72 questões, 8 blocos, 4 de diagnóstico e 5 de questões
  cada) foi gravado em `provas/caderno-rl-embu` do `organizador-dados`, ligado aos tópicos `embu-rl-*`
  (01 → rl-1; 02, 03, 04 → rl-2; 05 → rl-4; 06 → rl-3; 07, 08 → rl-5), a partir dos PDFs do usuário
  (texto pelo pdf.js, gabarito rápido conferido com o comentado). O de Elétrica espera os PDFs.
- **Gestão semanal dos concursos** (11/10/2026, a pedido do usuário): ligada por padrão (domingo, 19:00,
  1 h, fora da grade de estudo do Embu), configurável ou desligável na Disponibilidade. O bloco não vai
  para o cronômetro: traz as 5 tarefas (analisar editais, pesquisar outros concursos, verificar
  inscrições, revisar o planejamento, conferir resultados) com o que pede atenção nos dados e um atalho
  para a tela; com as 5 marcadas, o bloco fica feito.
- **Fim das férias** (27/11/2026): 2 h por dia (dias úteis 20h–22h, fins de semana 9h–11h), metas de 2 h/dia,
  sem as exceções de férias de 27/11 a 04/12 (05/12 9h–11h e 06/12 sem estudo ficam), blocos fixos de estudo
  das férias soltos e plano refeito; os simulados fixos de 30/11 e 01/12 às 9h ficaram (a decidir com o usuário).
- **Gestão e planejamento** (20/12/2026, a pedido do usuário: "todo tempo conta"): tipo de sessão `gestao` no
  cronômetro e no registro manual, sem disciplina nem tópico (escolher o tipo limpa os dois). Conta como tempo do dia
  e para os vales, não risca blocos de estudo e aparece como "Gestão e planejamento" nas horas por assunto
  (Estatísticas e relatório, chave `CHAVE_GESTAO`). Nos fechamentos, sessões sem assunto nunca contam contra o Selo.
- **Blocos de 1 h ou mais** (20/12/2026, a pedido do usuário: "acabe com essa loucura de 15 min"): a agenda da
  Câmara não tem mais revisões de 15 min; cada revisão entra no começo do bloco de estudo do dia ("antes: revisão dos
  erros de ESP-xx") e os blocos enchem as janelas (20h–22h; 9h–12h com a discursiva às 9h). Nenhum bloco novo abaixo
  de 1 h.
- **Mentoria e fechamento semanal** (30/11/2026, a pedido do usuário): o Claude também faz o papel de mentor
  de concursos (metas semanais por tópico, regra de corte ≥ 85% consolidado / 70–84% atenção / < 70% crítico,
  Selo de Engajamento). O usuário não usa Tec Concursos: o desempenho vem só do app (questões criadas de provas
  antigas, lançadas como cadernos em Provas anteriores ou no lançamento rápido, e simulados). O fechamento é um
  PDF (`npm run relatorio`, números + análise do mentor em `--analise`) enviado por e-mail toda semana por uma
  tarefa agendada do Claude Code (domingo à noite, sessão nova; o e-mail e o texto do mentor ficam no prompt da
  tarefa, nunca neste repositório, que é público). Concursos: Embu (06/12) e depois Câmara dos Deputados
  (Cebraspe, Engenheiro · Elétrica, 17/01/2027, `camara-2027`, 14 disciplinas `camara-*` com os tópicos do
  Cargo 7; itens estimados em 120 específicos + 60 básicos até conferir o quadro de provas, discursiva de 3 questões
  de 20 pontos); Transpetro e Fundação Florestal saíram.
- **PRF** (05/12/2026, a pedido do usuário, depois da Câmara; em 07/12 saiu do plano, ver "Objetivo central: TRF3"): concurso `prf-2027` (Policial Rodoviário Federal,
  Cebraspe, `status: previsto`, prova estimada em 30/05/2027 até sair o edital), 15 disciplinas `prf-*` com os itens
  da prova de 2021 (Trânsito 30, Português 18, Inglês 8…; Discursiva com peso 8 para uma redação por semana) e 108
  tópicos da base de 2021 com `blocosTeoria` (143 no total). Todos os tópicos ficam `cortado` até a prova da Câmara;
  uma tarefa agendada (17/01/2027, 19h40) devolve os tópicos ao plano e replaneja. Simulação em 05/12: de 18/01 a
  16/05, teoria até meados de maio, Trânsito ~43 h e Português ~22 h.
- **Objetivo central: TRF3** (07/12/2026, a pedido do usuário: "ficar preparado para ser primeiro colocado de
  engenharia elétrica num futuro concurso do TRF3; depois de preparado, fazer outros concursos de nível superior em
  engenharia elétrica enquanto não sai o edital"). `config.objetivo` (`ObjetivoCentral`: concurso, frase, `prontoAte`)
  fica no topo da Home e no fechamento semanal com o termômetro de prontidão (`dominio/objetivo.ts`, metas em
  `PRONTIDAO`): todos os tópicos-folha com a teoria concluída (cortados também), acerto de 90% nos últimos 30 dias com
  10+ questões e 85%+ em cada disciplina (questões de tópicos vinculados de outro concurso contam), os 3 últimos
  simulados do concurso na meta (nota de corte do concurso, ou 90%) e, se houver disciplina discursiva, 4 sessões dela
  em 4 semanas. Tudo cumprido = "pronto": manter com revisões e questões e fazer outros concursos. Decisões do usuário:
  Câmara até 17/01/2027, depois a trilha do TRF3; a PRF sai do plano (a tarefa que a abriria em 17/01 foi desligada);
  pronto até 30/09/2027. O edital 01/2026 do TRF3 (Vunesp, prova 31/01/2027) não teve engenharia; o último com
  Engenharia Elétrica foi o de 2023 (Vunesp, 60 questões objetivas + discursiva), base do concurso `trf3-ee` (data =
  a meta de preparação) até sair o novo edital.
- **Plano calibrado da Câmara** (15/12/2026, a pedido do usuário, a partir de arquivos que ele preparou:
  `organizador_camara.json`, `plano_agenda.csv`, `plano_calibrado.*`): só Elétrica (P2 e P3; a P1, conhecimentos
  básicos, fica fora, com mínimo de 18 pontos). As 12 disciplinas `cam26-*` (incidência por tópico, `numQuestoes` =
  itens projetados) e a discursiva `cam26-dP3` entram no concurso `camara-2027`; as específicas antigas `camara-*`
  saíram (sessões, blocos e o caderno de certo ou errado foram repassados às novas) e as básicas ficaram com os
  tópicos cortados. A agenda de 15/12 a 16/01 está no plano como blocos fixos com título (`cam26-ag-*`: "ESP-03 ·
  … · questões 163–170 do caderno · leitura: Ficha 1…", revisões de 15 min, discursivas `cam26-disc-*` e simulados
  `cam26-sim-*` em 19/12 e 09/01). Disponibilidade: 20h–21h nos dias úteis e 9h–12h nos fins de semana (11 h/semana,
  metas 60 min/dia e 11 h/semana), exceções em 19/12, 09/01, 16/01 (9h–10h) e 17/01 (prova).
- **Meta e primeiros colocados** (25/12/2026, a pedido do usuário, a partir da comparação dele com os primeiros
  colocados em Engenharia Elétrica): `Concurso.meta` (`percentual` da nota máxima, `texto`, `colocados` com as notas do
  1º/2º/3º de provas parecidas e `sobreColocados`) aparece no topo da tela Simulados (cartão "Meta e primeiros
  colocados"): cada simulado contra a meta (meta em pontos = percentual × máximo, arredondado), os assuntos dos
  simulados do concurso somados com o que falta (`simuladosPorAssunto`; menos de 10 itens = amostra pequena) e a
  tabela dos colocados com a média de cada posição. `Simulado.itens` (certos, errados, brancos; opcional no
  formulário) mostra quanto marcou e quanto acertou do que marcou. Câmara: 62% líquidos (56 em 90); TRF3: 80% (32 em
  40). O termômetro do objetivo continua com a sua própria meta (`PRONTIDAO`).
- **Plano novo de 64 blocos** (25/12/2026, a pedido do usuário: "acrescente aos blocos já existentes a partir de
  amanhã, com uma hora o que já está lá, e uma hora desse plano novo… sempre pular pra frente se eu não marcar"):
  blocos `pn-01` a `pn-64` (1 h, `fixo`, `tipo`/`motivo` `questoes`, `concursoId: null` para formarem uma fila própria
  no `adiarNaoFeitos`, sem o limite da prova da Câmara), um por dia de 26/12/2026 a 01/03/2027 (16 e 17/01 livres):
  até 15/01 às 21h nos dias úteis e às 12h nos fins de semana (a agenda da Câmara ficou com 20h–21h nos dias úteis e
  9h–12h nos fins de semana); depois, 20h nos dias úteis e 9h nos fins de semana. Blocos 1–22 e os só da Câmara nas
  disciplinas `cam26-*`; os demais nas `trf3-*`. O título traz subtópicos, o que estudar, as questões, os itens dos
  simulados e o critério de consolidado (80% sem brancos). Metas por banca no texto da meta do TRF3 (Vunesp 33/40).
- **TRF3, edital de 2023** (Vunesp; o PDF foi enviado pelo usuário em 15/12): concurso `trf3-ee` com 15 disciplinas
  `trf3-*`: 11 de conhecimentos específicos (40 questões, peso 2; a divisão das 40 entre elas é estimativa), Língua
  Portuguesa 10, Matemática e Raciocínio Lógico 5, Noções de Direito e Gestão Pública 5 (peso 1) e a discursiva (2
  estudos de caso, 0–10 cada). Habilitação: 50% em gerais e em específicos e média ponderada ≥ 6; discursiva ≥ 10 de
  20, corrigida só para os mais bem classificados (30 na ampla concorrência em SP Capital, em 2023). Todos os tópicos
  ficam cortados até a prova da Câmara; a banca do próximo concurso ainda não está definida.
- **Rede do container**: o proxy bloqueia cdnjs, pciconcursos.com.br e github.io. A rotina do radar só funciona
  depois de liberar `www.pciconcursos.com.br` nas configurações de rede do ambiente.

## Radar: rotina diária

Uma rotina agendada do Claude Code (1 vez por dia, sessão nova a cada disparo, neste repositório):

1. `npm install` (se preciso) e `npm run radar:coletar`. Se sair com erro (rede bloqueada, HTTP 403), parar e avisar.
2. ArtifactData `list` da coleção `oportunidades` do app, com `out_dir` = `.cache/radar/banco`.
3. `npm run radar:mesclar`.
4. ArtifactData `batch` com `writes` = o conteúdo de `.cache/radar/escritas/lote.json` (até 50 por lote;
   cada `set` aponta `file_path` para o JSON da UF).
5. Responder com o resumo impresso pelo passo 3 (quantas novas).

Para testar o parser com a página real: `npm run radar:amostra` (troca o fixture; confira com `npm test`).

## Estado das fases

- [x] Fase 1: fundação (modelo, CRUD manual, cronômetro persistido, painel, backup JSON)
- [x] Melhorias: revisões adaptativas, biblioteca, prática com IA, balanço semanal, CI no GitHub
  (offline/PWA e editais compartilhados dependem da hospedagem própria; ver IDEIAS.md)
- [x] Fase 2: editais com IA (PDF ou texto, revisão editável, tópicos equivalentes entre editais)
- [x] Fase 3: disponibilidade (grade + exceções), Planejamento dia/semana/mês, planejador, blocos na Home
- [x] Fase 4: replanejamento automático, capacidade real, edital que não fecha com cortes, blocos fixos
- [x] Fase 5: questões avulsas e CSV, caderno de erros, simulados, estatísticas
- [x] Fase 6: radar (parser do PCI + rotina diária, colar página com IA, filtros, alerta, transformar em concurso)
- [x] Fase 7: provas anteriores (PDF/texto → questões por tópico com IA, gabarito, incidência no planejador, refazer)
- [x] Fase 8: polimento (CSV, lembrete de backup, contraste AA + teste axe, atalho no cronômetro; PWA,
  notificações e deploy próprio ficam para a hospedagem própria)
- [ ] Fase 9: hospedagem própria
  - [x] etapas 1 e 2: app instalável no GitHub Pages, offline, banco no aparelho, abas sincronizadas
  - [x] etapa 3: sincronização entre aparelhos por um repositório privado do GitHub
  - [ ] IA fora do claude.ai (função no servidor, chave como segredo), PDFs, notificações
