import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { menu, preparar } from './apoio';

test('objetivo central: definido em Configurações, fica no topo da Home com o termômetro de prontidão', async ({ page }) => {
  await preparar(page);
  await expect(page.getByRole('heading', { name: 'Objetivo central' })).toHaveCount(0);

  await menu(page, 'Configurações');
  const cartao = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Objetivo central' }) });
  await cartao.getByLabel('Concurso').selectOption('ff');
  await cartao.getByLabel('Objetivo').fill('1º lugar em Engenharia Elétrica');
  await cartao.getByLabel('Pronto até').fill('2027-09-30');
  await cartao.getByRole('button', { name: 'Salvar objetivo' }).click();
  await expect(page.getByText('Objetivo salvo.')).toBeVisible();

  await menu(page, 'Home');
  const home = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Objetivo central' }) });
  await expect(home.getByText('1º lugar em Engenharia Elétrica')).toBeVisible();
  await expect(home.getByText(/Pronto até 30\/09\/2027 · faltam \d+ dias · 0 de 3 critérios cumpridos/)).toBeVisible();
  await expect(home.getByRole('progressbar', { name: 'Edital inteiro estudado' })).toBeVisible();
  await expect(home.getByText(/tópicos com a teoria concluída/)).toBeVisible();

  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(r.violations.map((v) => v.id)).toEqual([]);

  // Tirar o objetivo some com o cartão.
  await home.getByRole('button', { name: 'Editar' }).click();
  await page.getByRole('button', { name: 'Tirar objetivo' }).click();
  await menu(page, 'Home');
  await expect(page.getByRole('heading', { name: 'Objetivo central' })).toHaveCount(0);
});
