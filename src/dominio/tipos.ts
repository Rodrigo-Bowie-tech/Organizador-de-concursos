// Modelo de dados do app. Os documentos vivem no banco do Artifact (claude.ai),
// um banco de documentos JSON com limite de 5.000 documentos e 256 KiB por documento.
// Por isso alguns registros ficam agrupados (ver CLAUDE.md, "Banco de dados"):
// - tópicos ficam dentro do documento da disciplina;
// - sessões ficam em documentos semanais (`sessoes/<domingo da semana>`);
// - pausas ficam dentro da sessão.

export type Id = string;
/** Instante em UTC, formato ISO 8601 (`2026-09-27T13:05:00.000Z`). */
export type InstanteISO = string;
/** Dia civil no fuso de São Paulo, formato `AAAA-MM-DD`. */
export type DiaISO = string;

// ---------------------------------------------------------------- Fase 1

export type StatusConcurso = 'previsto' | 'edital_aberto' | 'inscrito' | 'prova_feita';

export interface Concurso {
  id: Id;
  nome: string;
  orgao: string;
  banca: string;
  cargo: string;
  area: string;
  dataProva: DiaISO | null;
  status: StatusConcurso;
  link: string;
  notaCorte: number | null;
  /** 1 (baixa) a 5 (alta). */
  prioridade: number;
  criadoEm: InstanteISO;
  /** Meta de nota nos simulados e os primeiros colocados de provas parecidas (tela Simulados). */
  meta?: MetaConcurso | null;
}

/**
 * Meta de nota (25/12/2026, a pedido do usuário, a partir da comparação com os primeiros colocados em
 * Engenharia Elétrica): `percentual` é a fração da nota máxima (0,62 = 62%), líquida nas provas de certo ou
 * errado e de acertos nas de múltipla escolha.
 */
export interface MetaConcurso {
  percentual: number;
  /** Como chegar lá, em uma frase (ex.: "marcar 72 itens, com 64 certos e 8 errados"). */
  texto?: string;
  /** Notas do 1º, 2º e 3º colocados em provas parecidas, na escala de `maximo`. */
  colocados?: { prova: string; maximo: number; notas: number[]; detalhe?: string }[];
  /** Observação sobre os colocados (de onde vem a meta, por exemplo). */
  sobreColocados?: string;
}

export type TipoDisciplina = 'basica' | 'especifica' | 'discursiva';

export type StatusTopico =
  | 'nao_iniciado'
  | 'em_estudo'
  | 'teoria_concluida'
  | 'revisado'
  | 'dominado';

export interface Topico {
  id: Id;
  /** Tópico pai, para subtópicos. `null` na raiz da disciplina. */
  paiId: Id | null;
  titulo: string;
  ordem: number;
  status: StatusTopico;
  /** Autoavaliação de 1 a 5. */
  autoavaliacao: number | null;
  /** Quantas vezes o assunto caiu nessa banca, se souber. */
  incidencia: number | null;
  /** Tópicos equivalentes em editais diferentes compartilham o grupo (Fases 2 e 3). */
  grupoEquivalenciaId: Id | null;
  /** Quando a teoria foi concluída (alimenta a projeção de cobertura). */
  concluidoEm?: InstanteISO | null;
  /** Agenda de revisões espaçadas; existe a partir da teoria concluída. */
  revisao?: EstadoRevisao | null;
  /** Cortado do plano (edital não fecha até a prova). Continua no edital, fora do planejador. */
  cortado?: boolean;
  /** Blocos de teoria que o tópico pede, no total (vazio = 2). Ver dominio/teoria.ts. */
  blocosTeoria?: number | null;
  /** Estimativa antes de o app mudá-la (mais blocos pedidos ou ajuste do assunto); mede o ritmo do assunto. */
  blocosTeoriaOriginal?: number | null;
  /** Blocos a mais pedidos na pergunta "terminou a teoria?" (acima da estimativa original). */
  blocosTeoriaPedidos?: number | null;
}

/** Estado da repetição espaçada de um tópico (ver dominio/revisoes.ts). */
export interface EstadoRevisao {
  proxima: DiaISO;
  ultima: DiaISO | null;
  /** Dias entre a última revisão (ou a conclusão) e a próxima. */
  intervalo: number;
  /** 1,3 a 3,0: quanto maior, mais rápido os intervalos crescem. */
  facilidade: number;
  /** Revisões seguidas sem errar. */
  repeticoes: number;
  /** Quantas vezes errou e recomeçou a escada. */
  lapsos: number;
}

export type AvaliacaoRevisao = 'errei' | 'dificil' | 'bom' | 'facil';

/** Histórico de revisões feitas, agrupado por semana em `revisoes/<domingo>`. */
export interface RegistroRevisao {
  id: Id;
  concursoId: Id | null;
  disciplinaId: Id;
  topicoId: Id;
  dia: DiaISO;
  avaliacao: AvaliacaoRevisao;
  /** Intervalo agendado a partir desta revisão, em dias. */
  intervalo: number;
}

export type TipoMaterial = 'pdf' | 'video' | 'link' | 'livro' | 'resumo';

/** Material da biblioteca, em `biblioteca/<disciplinaId>`. */
export interface Material {
  id: Id;
  disciplinaId: Id;
  /** `null` = material da disciplina inteira. */
  topicoId: Id | null;
  tipo: TipoMaterial;
  titulo: string;
  url: string;
  /** PDF enviado para o armazenamento do app (id do recurso `assets`). */
  arquivoId: string | null;
  arquivoNome: string | null;
  /** Ex.: "p. 45–80", "aula 3, 12:30". */
  trecho: string;
  observacao: string;
  criadoEm: InstanteISO;
}

export interface Disciplina {
  id: Id;
  concursoId: Id;
  /** Edital de origem, quando importada (Fase 2). Cadastro manual deixa `null`. */
  editalId: Id | null;
  nome: string;
  peso: number;
  numQuestoes: number | null;
  tipo: TipoDisciplina;
  ordem: number;
  /** Cor usada no calendário e nos gráficos. */
  cor: string;
  topicos: Record<Id, Topico>;
}

/** "gestao" = gestão e planejamento dos estudos (fechamento, concursos, organizar o plano): conta como tempo, sem assunto. */
export type TipoSessao = 'teoria' | 'questoes' | 'revisao' | 'lei_seca' | 'resumo' | 'simulado' | 'gestao';

export interface Pausa {
  inicio: InstanteISO;
  /** `null` enquanto a pausa está em andamento. */
  fim: InstanteISO | null;
  motivo?: string;
}

export interface Sessao {
  id: Id;
  concursoId: Id | null;
  disciplinaId: Id | null;
  topicoId: Id | null;
  tipo: TipoSessao;
  inicio: InstanteISO;
  /** `null` enquanto a sessão está em andamento. */
  fim: InstanteISO | null;
  pausas: Pausa[];
  /** Calculado ao finalizar. Enquanto roda, o tempo vem de `inicio` e `pausas`. */
  segundosLiquidos: number | null;
  questoesFeitas: number;
  acertos: number;
  paginas: number;
  anotacoes: string;
  origem: 'cronometro' | 'manual' | 'pratica_ia';
  /** Marcado no fechamento: "concluí a teoria deste tópico". */
  concluiuTeoria: boolean;
  /**
   * Bloco do plano que a sessão cumpre (começada pelo bloco ou ligada no cronômetro): ao terminar,
   * é o primeiro que ela risca, em qualquer dia, e vai para o horário em que foi feito.
   */
  blocoId?: Id | null;
}

export interface ConfigPomodoro {
  ativo: boolean;
  focoMin: number;
  pausaCurtaMin: number;
  pausaLongaMin: number;
  /** Quantos ciclos de foco até a pausa longa. */
  ciclosAtePausaLonga: number;
}

export type Tema = 'sistema' | 'claro' | 'escuro';

export interface Configuracao {
  metaDiariaMin: number;
  metaSemanalMin: number;
  metaMensalMin: number;
  pomodoro: ConfigPomodoro;
  tema: Tema;
  /** Fase 4: planejar com a média real dos últimos 14 dias quando ela fica abaixo da disponibilidade. */
  usarCapacidadeReal: boolean;
  /**
   * Teoria em rodízio entre as N disciplinas (assuntos) de maior prioridade: cada bloco vai para a
   * estudada há mais tempo. 0 ou 1 = desligado (no máximo 2 blocos seguidos da mesma disciplina).
   */
  intercalarAssuntos: number;
  /**
   * Plano mantido (25/11, a pedido do usuário): o app não refaz o plano sozinho (nem põe nem tira
   * blocos); na virada do dia, os blocos de estudo não feitos vão para o dia seguinte e empurram os
   * demais, na mesma ordem. Refazer o plano só quando você pede.
   */
  planoMantido?: boolean;
  /** Vales de descanso ganhos com horas de estudo (tela Vales); ausente ou `null` = desligados. */
  vales?: ConfigVales | null;
  /** Objetivo central (topo da Home e fechamento semanal); ausente ou `null` = sem objetivo. */
  objetivo?: ObjetivoCentral | null;
}

/** O concurso que é o objetivo central, a frase dele e o dia em que você quer estar pronto. */
export interface ObjetivoCentral {
  concursoId: Id;
  /** Ex.: "1º lugar em Engenharia Elétrica no TRF3". */
  titulo: string;
  prontoAte: DiaISO;
}

/** A cada `estudoMin` de estudo, um vale da próxima atividade da lista, contando desde `desde`. */
export interface ConfigVales {
  estudoMin: number;
  /** `treino`: roteiro da atividade, um item por linha (opcional); aparece no vale em uso e na lista. */
  atividades: { nome: string; minutos: number; treino?: string }[];
  /** Instante ISO em que a contagem começou. */
  desde: string;
  /**
   * Regras de antes (23/12/2026, a pedido do usuário): até `ate`, um vale a cada `estudoMin`. Mudar o
   * "um vale a cada" vale só dali em diante; o estudo de antes continua contado pela regra da época.
   */
  regrasAnteriores?: { ate: string; estudoMin: number }[];
}

/** Um vale usado, em `estado/vales` (`itens`). */
export interface UsoVale {
  id: Id;
  /** O número do vale ganho que foi usado (usos antigos); `null` nos novos, que gastam tempo do saldo. */
  numero: number | null;
  atividade: string;
  /** Tempo líquido máximo deste uso, em minutos (pode ser fracionário): ao chegar nele, o vale para sozinho. */
  minutos: number;
  inicio: string;
  /** Terminado antes da hora (ou registrado depois de feito); `null` = a contagem vai até o fim. */
  fim: string | null;
  /** Usado antes de ganhar: o saldo da atividade ficou negativo. */
  adiantado?: boolean;
  /** Pausas do cronômetro do vale (09/12): o tempo pausado não gasta o vale. */
  pausas?: Pausa[];
}

// ------------------------------------------------- Fases seguintes (tipos já definidos)

/** Fase 2: edital importado de PDF ou texto colado, em `editais/<id>`. */
export interface Edital {
  id: Id;
  concursoId: Id;
  /** PDF guardado no armazenamento de arquivos do app (recurso `assets`). */
  arquivoId: string | null;
  arquivoNome: string | null;
  cargo: string;
  /** Trecho do conteúdo programático usado na importação (até 150 mil caracteres). */
  trecho: string;
  importadoEm: InstanteISO;
  dataPublicacao: DiaISO | null;
}

/** Fases 2 e 3: tópicos equivalentes entre editais contam juntos. */
export interface GrupoEquivalencia {
  id: Id;
  rotulo: string;
}

/** Fase 5: questões lançadas fora de uma sessão (QConcursos, CSV...), em `questoes/<domingo>`. */
export interface RegistroQuestoes {
  id: Id;
  concursoId: Id | null;
  disciplinaId: Id | null;
  topicoId: Id | null;
  dia: DiaISO;
  feitas: number;
  acertos: number;
  /** Livre: "QConcursos", "prova FCC 2023"... */
  fonte: string;
}

export type MotivoErro = 'falta_conteudo' | 'pegadinha' | 'desatencao' | 'interpretacao';

/** Fase 5: caderno de erros, em `erros/<disciplinaId>`. Revisões em D+3 e D+14. */
export interface ErroCaderno {
  id: Id;
  disciplinaId: Id;
  topicoId: Id | null;
  /** Enunciado ou resumo da questão. */
  enunciado: string;
  minhaResposta: string;
  respostaCerta: string;
  motivo: MotivoErro;
  comentario: string;
  fonte: string;
  criadoEm: DiaISO;
  /** `null` quando as duas revisões foram feitas sem errar de novo. */
  proximaRevisao: DiaISO | null;
  revisoesFeitas: DiaISO[];
  /** Explicação gerada pela IA, se pedida. */
  explicacaoIA: string;
}

export interface BlocoHorario {
  /** `HH:mm` no fuso de São Paulo. */
  inicio: string;
  fim: string;
  rotulo?: string;
}

/** Plantão, viagem, folga: blocos daquele dia no lugar da grade (lista vazia = sem estudo). */
export interface ExcecaoDisponibilidade {
  blocos: BlocoHorario[];
  motivo: string;
}

/** Fase 3: grade semanal e exceções, em `disponibilidade/geral`. */
export interface Disponibilidade {
  /** Chave "0" (domingo) a "6" (sábado). */
  dias: Record<string, BlocoHorario[]>;
  excecoes: Record<DiaISO, ExcecaoDisponibilidade>;
  /** Duração de cada bloco de estudo, em minutos. */
  blocoMin: number;
  /** Horário semanal para cuidar dos concursos; `null` = desligado. */
  gestao?: GestaoSemanal | null;
  /** Pausas da rotina entre os trechos de estudo; ausente ou `null` = sem pausas. */
  rotina?: RotinaDoDia | null;
}

/**
 * Rotina do dia: depois de cada `estudoMin` de estudo vem a próxima atividade da lista, sempre na
 * mesma ordem (a lista recomeça a cada dia). As atividades empurram o resto do estudo para depois:
 * as janelas da disponibilidade continuam sendo o tempo de estudo.
 */
export interface RotinaDoDia {
  estudoMin: number;
  atividades: { nome: string; minutos: number }[];
}

/** Um horário por semana para editais, outros concursos, inscrições, planejamento e resultados. */
export interface GestaoSemanal {
  /** "0" (domingo) a "6" (sábado). */
  dia: string;
  /** `HH:mm` no fuso de São Paulo. */
  inicio: string;
  minutos: number;
}

export type StatusBloco = 'planejado' | 'feito' | 'parcial' | 'pulado';

/** Fase 3: bloco do calendário com o tópico planejado, em `plano/<domingo>`. */
export interface BlocoPlanejado {
  id: Id;
  dia: DiaISO;
  /** `HH:mm` no fuso de São Paulo. */
  inicio: string;
  fim: string;
  concursoId: Id | null;
  disciplinaId: Id | null;
  topicoId: Id | null;
  /** O tipo de estudo; "gestao" no bloco semanal de cuidar dos concursos e "rotina" nas pausas da rotina (não viram sessão). */
  tipo: TipoSessao | 'rotina';
  status: StatusBloco;
  /**
   * Por que o planejador escolheu este bloco ("simulado": marcado por você no cronograma;
   * "gestao": o horário semanal de cuidar dos concursos; "rotina": uma pausa da rotina, como música
   * ou exercícios; nenhum dos dois é estudo).
   */
  motivo: 'teoria' | 'revisao' | 'revisao_atrasada' | 'questoes' | 'simulado' | 'gestao' | 'rotina';
  /** Pausa da rotina: o nome da atividade ("Música"). */
  atividade?: string;
  /** Nome dado ao bloco (ex.: uma revisão preparada fora do app); aparece no lugar do nome do assunto. */
  titulo?: string;
  /** Movido por você: replanejar não mexe nele. */
  fixo?: boolean;
  /** Bloco de revisão que junta vários tópicos (cerca de 20 min cada); o primeiro fica em `topicoId` se for só um. */
  revisoes?: Id[];
  /** Bloco de gestão: tarefas da lista já feitas (ids de `TAREFAS_GESTAO`). */
  tarefas?: string[];
}

/** Fase 5: simulado, em `simulados/<id>`. */
export interface Simulado {
  id: Id;
  concursoId: Id;
  titulo: string;
  dia: DiaISO;
  duracaoMin: number;
  notas: { disciplinaId: Id | null; nome: string; nota: number; maximo: number }[];
  notaTotal: number;
  notaMaxima: number;
  observacoes: string;
  /** Itens marcados certos, errados e deixados em branco (opcional): quanto marcou e quanto acertou do que marcou. */
  itens?: { certos: number; errados: number; brancos: number } | null;
}

/** Fase 6: concurso aberto ou previsto, em `oportunidades/<UF>` (itens por id). */
export interface Oportunidade {
  /** Derivado do link (ou do órgão + cargos) para não duplicar entre coletas. */
  id: Id;
  titulo: string;
  orgao: string;
  banca: string;
  cargos: string[];
  /** Maior salário anunciado, em reais. */
  salario: number | null;
  vagas: number | null;
  /** Sigla da UF ou "BR" para nacional. */
  uf: string;
  inscricoesAte: DiaISO | null;
  link: string;
  /** "PCI Concursos", "texto colado", "manual"... */
  fonte: string;
  coletadoEm: InstanteISO;
  /** Escondida por você no radar. */
  ignorada?: boolean;
}

/** Fase 6: filtro salvo do radar (já criado no seed). */
export interface FiltroRadar {
  id: Id;
  nome: string;
  areas: string[];
  ufs: string[];
  bancas: string[];
  salarioMinimo: number | null;
}

/** Fase 7: questão de uma prova anterior, já ligada a um tópico do edital. */
export interface QuestaoProva {
  id: Id;
  numero: number;
  enunciado: string;
  /** Texto das alternativas, sem a letra ("Certo"/"Errado" nas provas de certo ou errado). */
  alternativas: string[];
  /** Índice da alternativa do gabarito, a partir de 0; `null` se o gabarito não foi informado. */
  correta: number | null;
  disciplinaId: Id | null;
  topicoId: Id | null;
  anulada: boolean;
  /** Número como aparece no caderno ("01.D2"); sem ele, vale `numero`. */
  rotulo?: string;
  /** Parte do caderno para refazer por partes ("Bloco 01 · Diagnóstico"). */
  grupo?: string;
  /** Comentário do gabarito, mostrado depois de responder. */
  comentario?: string;
}

/** Fase 7: prova anterior importada, em `provas/<id>` (questões dentro). */
export interface ProvaAnterior {
  id: Id;
  /** Concurso cujo edital foi usado para ligar as questões aos tópicos. */
  concursoId: Id;
  /**
   * Caderno de estudo (questões de várias bancas e autorais, por bloco): refaz-se como uma prova,
   * mas fica fora da incidência, que mede só as provas da banca.
   */
  caderno?: boolean;
  titulo: string;
  banca: string;
  orgao: string;
  ano: number | null;
  cargo: string;
  arquivoId: string | null;
  arquivoNome: string | null;
  importadaEm: InstanteISO;
  questoes: Record<Id, QuestaoProva>;
}
