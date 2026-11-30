import { describe, expect, it } from 'vitest';
import { nomeDoBloco } from '../../src/dominio/rotulos';

describe('nome do bloco', () => {
  it('o título dado ao bloco vem antes do nome do assunto', () => {
    expect(nomeDoBloco({ tipo: 'revisao', disciplinaId: null, titulo: 'Revisão para o Simulado 4' })).toBe('Revisão para o Simulado 4');
    expect(nomeDoBloco({ tipo: 'teoria', disciplinaId: 'x', titulo: 'Semana de foco' }, { nome: 'SPDA' })).toBe('Semana de foco');
    expect(nomeDoBloco({ tipo: 'teoria', disciplinaId: 'x' }, { nome: 'SPDA' })).toBe('SPDA');
    expect(nomeDoBloco({ tipo: 'revisao', disciplinaId: null })).toBe('Revisões');
    expect(nomeDoBloco({ tipo: 'rotina', disciplinaId: null, atividade: 'Música' })).toBe('Música');
  });
});
