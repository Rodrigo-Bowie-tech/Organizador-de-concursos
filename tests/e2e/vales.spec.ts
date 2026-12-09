import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { menu, preparar } from './apoio';

// Contando desde 25/09: a sessão do BANCO (25/09, 9h–12h) vale 3 h = 1 vale de Música e metade do próximo.
const VALES = {
  'config/geral': {
    vales: {
      estudoMin: 120,
      desde: '2026-09-25T03:00:00.000Z',
      atividades: [
        { nome: 'Música', minutos: 60 },
        { nome: 'Exercícios físicos', minutos: 60, treino: 'Aquecimento: 8 min\n- Barra fixa: 4 séries\nCorrida de 12 minutos' },
      ],
    },
  },
};

test('vales: ganhos com horas de estudo, cronômetro com pausa, sobra guardada, adiantar e registrar', async ({ page }) => {
  await preparar(page, { extras: VALES });
  await expect(page.getByText('Guardado:')).toBeVisible();
  await expect(page.getByText('Música 1h00min')).toBeVisible();
  await expect(page.getByText('Próximo vale: Exercícios físicos (1h00min)')).toBeVisible();

  await menu(page, 'Vales');
  const musica = page.getByRole('listitem').filter({ hasText: 'Música · 1h00min por vale' });
  const exercicios = page.getByRole('listitem').filter({ hasText: 'Exercícios físicos · 1h00min por vale' });
  await expect(musica.getByText('1h00min guardado')).toBeVisible();
  await expect(exercicios.getByText('nada guardado')).toBeVisible();
  await expect(page.getByRole('progressbar', { name: 'Estudo para o vale de Exercícios físicos' })).toHaveAttribute('aria-valuenow', '50');

  // Usar e desfazer (apertou sem querer): o tempo volta para o saldo.
  await musica.getByRole('button', { name: 'Usar (até 1h00min)' }).click();
  await expect(page.getByRole('heading', { name: 'Vale em uso' })).toBeVisible();
  await expect(page.getByText(/^(1:00:00|59:5\d)$/)).toBeVisible();
  await page.getByRole('button', { name: 'Desfazer (usei sem querer)' }).click();
  await expect(page.getByRole('heading', { name: 'Vale em uso' })).toHaveCount(0);
  await expect(musica.getByText('1h00min guardado')).toBeVisible();

  // Usar, pausar (pelo botão e pela barra de espaço), retomar e terminar antes: a sobra fica guardada.
  await musica.getByRole('button', { name: 'Usar (até 1h00min)' }).click();
  await page.getByRole('button', { name: 'Pausar' }).click();
  await expect(page.getByText('pausado', { exact: true })).toBeVisible();
  await expect(page.getByText(/Pausado, o vale não gasta/)).toBeVisible();
  await page.getByRole('button', { name: 'Retomar' }).click();
  await expect(page.getByRole('button', { name: 'Pausar' })).toBeVisible();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press('Space');
  await expect(page.getByRole('button', { name: 'Retomar' })).toBeVisible();
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(r.violations.map((v) => v.id)).toEqual([]);
  await page.getByRole('button', { name: 'Terminar agora' }).click();
  await expect(page.getByRole('heading', { name: 'Vale em uso' })).toHaveCount(0);
  await expect(musica.getByText(/^(0h59min|1h00min) guardado$/)).toBeVisible();
  await expect(page.getByText(/usados/).first()).toBeVisible();

  // Exercícios ainda não foi ganho: registrar um treino de ontem deixa o saldo negativo.
  await exercicios.getByRole('button', { name: 'Já usei' }).click();
  const modal = page.getByRole('dialog', { name: 'Registrar Exercícios físicos já feita' });
  await modal.getByLabel('Dia').fill('2026-09-26');
  await modal.getByLabel('Começou às').fill('18:00');
  await modal.getByRole('button', { name: 'Registrar' }).click();
  await expect(exercicios.getByText('devendo 1h00min')).toBeVisible();
  await expect(exercicios.getByText('Quita com mais 1h00min de estudo.')).toBeVisible();
  await expect(page.getByText('antes de ganhar')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Vale em uso' })).toHaveCount(0);

  // E dá para usar adiantado agora (um vale inteiro, a dívida cresce).
  await exercicios.getByRole('button', { name: 'Usar adiantado (1h00min)' }).click();
  await expect(page.getByRole('heading', { name: 'Vale em uso' })).toBeVisible();

  // O treino da atividade aparece no vale em uso e, recolhido, na lista.
  await expect(page.getByRole('heading', { name: 'Treino' })).toBeVisible();
  await expect(page.getByText('Barra fixa: 4 séries').first()).toBeVisible();
  await exercicios.getByText('Treino (3 itens)').click();
  await expect(exercicios.getByText('Corrida de 12 minutos')).toBeVisible();
  await expect(musica.getByText(/^Treino/)).toHaveCount(0);
  const r2 = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(r2.violations.map((v) => v.id)).toEqual([]);
});
