// Objetivo central: cartão no topo da Home (com o termômetro de prontidão) e o formulário em
// Configurações. Ver dominio/objetivo.ts.
import { Check, Circle, Target } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { formatarData } from '../dominio/datas';
import { prontidao } from '../dominio/objetivo';
import { useApp } from '../estado';
import { Botao, Campo, Cartao, Entrada, Progresso, Selecao } from './ui';

export function CartaoObjetivo({ hoje, agora }: { hoje: string; agora: Date }) {
  const { dados, irPara } = useApp();
  const o = dados.config.objetivo;
  // O minuto basta: o termômetro não muda a cada segundo do cronômetro.
  const minuto = Math.floor(agora.getTime() / 60_000);
  const p = useMemo(
    () =>
      o
        ? prontidao(o, {
            concursos: dados.concursos,
            disciplinas: dados.disciplinas,
            sessoes: dados.sessoes,
            ativa: dados.ativa,
            registrosQuestoes: dados.registrosQuestoes,
            simulados: dados.simulados,
            hoje,
            agora: minuto * 60_000,
          })
        : null,
    [o, dados.concursos, dados.disciplinas, dados.sessoes, dados.ativa, dados.registrosQuestoes, dados.simulados, hoje, minuto],
  );
  if (!o || !p) return null;
  return (
    <Cartao
      titulo={
        <span className="flex items-center gap-2">
          <Target size={18} aria-hidden /> Objetivo central
        </span>
      }
      acao={
        <Botao tamanho="pequeno" variante="fantasma" onClick={() => irPara('configuracoes')}>
          Editar
        </Botao>
      }
    >
      <div className="grid grid-cols-1 gap-3">
        <div>
          <p className="text-lg font-extrabold">{o.titulo}</p>
          <p className="text-sm text-suave">
            {p.pronto
              ? 'Pronto! Agora é manter (revisões e questões) e fazer outros concursos até sair o edital.'
              : `Pronto até ${formatarData(o.prontoAte)} · ${p.dias >= 0 ? `faltam ${p.dias} dias` : `${-p.dias} dias depois da data`}`}
            {' · '}
            {p.cumpridos} de {p.criterios.length} critérios cumpridos
            {p.concurso ? '' : ' · concurso não encontrado'}
          </p>
        </div>
        <ul className="grid grid-cols-1 gap-3">
          {p.criterios.map((c) => (
            <li key={c.id} className="grid grid-cols-1 gap-1">
              <span className="flex items-center gap-2 text-sm font-bold">
                {c.cumprido ? <Check size={16} className="shrink-0 text-verde-forte" aria-hidden /> : <Circle size={16} className="shrink-0 text-suave" aria-hidden />}
                <span className="sr-only">{c.cumprido ? 'Cumprido:' : 'A cumprir:'}</span>
                {c.nome}
              </span>
              <Progresso fracao={c.progresso} rotulo={c.nome} />
              <span className="text-xs text-suave">{c.detalhe}</span>
            </li>
          ))}
        </ul>
      </div>
    </Cartao>
  );
}

export function FormularioObjetivo() {
  const { dados, repo, executar } = useApp();
  const o = dados.config.objetivo;
  const [form, setForm] = useState({ concursoId: '', titulo: '', prontoAte: '' });
  useEffect(() => {
    setForm({ concursoId: o?.concursoId ?? dados.concursos[0]?.id ?? '', titulo: o?.titulo ?? '', prontoAte: o?.prontoAte ?? '' });
    // Só quando o objetivo gravado muda, para não apagar o que está sendo digitado.
  }, [o?.concursoId, o?.titulo, o?.prontoAte]);
  const valido = Boolean(form.concursoId && form.titulo.trim() && /^\d{4}-\d{2}-\d{2}$/.test(form.prontoAte));
  return (
    <Cartao titulo="Objetivo central">
      <form
        className="grid grid-cols-1 gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!valido) return;
          void executar(
            () => repo.salvarConfig({ ...dados.config, objetivo: { concursoId: form.concursoId, titulo: form.titulo.trim(), prontoAte: form.prontoAte } }),
            'Objetivo salvo.',
          );
        }}
      >
        <p className="text-sm text-suave">
          Fica no topo da Home e no fechamento semanal, com o termômetro de prontidão: edital inteiro estudado, acerto de 90% nos últimos 30 dias (85% em
          cada disciplina), 3 simulados seguidos na meta e, se houver, uma discursiva por semana.
        </p>
        <Campo rotulo="Concurso">
          {(id) => (
            <Selecao id={id} value={form.concursoId} onChange={(e) => setForm({ ...form, concursoId: e.target.value })}>
              {dados.concursos.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </Selecao>
          )}
        </Campo>
        <Campo rotulo="Objetivo">
          {(id) => <Entrada id={id} value={form.titulo} placeholder="1º lugar em Engenharia Elétrica no TRF3" onChange={(e) => setForm({ ...form, titulo: e.target.value })} />}
        </Campo>
        <Campo rotulo="Pronto até">
          {(id) => <Entrada id={id} type="date" value={form.prontoAte} onChange={(e) => setForm({ ...form, prontoAte: e.target.value })} />}
        </Campo>
        <div className="flex flex-wrap gap-2">
          <Botao type="submit" disabled={!valido}>
            Salvar objetivo
          </Botao>
          {o && (
            <Botao type="button" variante="fantasma" onClick={() => void executar(() => repo.salvarConfig({ ...dados.config, objetivo: null }), 'Objetivo retirado.')}>
              Tirar objetivo
            </Botao>
          )}
        </div>
      </form>
    </Cartao>
  );
}
