// Deixa o Node rodar os .ts de src/ direto (imports sem extensão, como o Vite aceita):
//   node --import ./scripts/resolver-ts.mjs scripts/relatorio-semanal.ts
import { registerHooks } from 'node:module';

registerHooks({
  resolve(especificador, contexto, proximo) {
    try {
      return proximo(especificador, contexto);
    } catch (erro) {
      if (/^\.{1,2}\//.test(especificador) && !/\.[cm]?[jt]sx?$/.test(especificador)) {
        for (const fim of ['.ts', '.tsx', '/index.ts']) {
          try {
            return proximo(especificador + fim, contexto);
          } catch {
            // tenta a próxima
          }
        }
      }
      throw erro;
    }
  },
});
