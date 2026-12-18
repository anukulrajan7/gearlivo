import { addAsset, addModel, expect, test } from '../src/fixtures.ts';

test('SA-S02, SA-S03, SA-S06, SA-S07, SA-S09: propose an inspection from an asset, it is approved by policy, assign it, start it and see its typed steps', async ({ workspace }) => {
  const space = await workspace();
  const { page } = space.owner;
  await addModel(page, 'Dell', 'Latitude 5440');
  const detailUrl = await addAsset(page, 'Latitude 5440', `SA-${Date.now().toString(36).toUpperCase()}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Dell Latitude 5440' })).toBeVisible();

  const panel = page.getByRole('region', { name: 'Open actions' });
  await expect(panel).toContainText('No open actions.', { timeout: 45_000 });
  await panel.getByRole('link', { name: 'Propose inspection' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Propose an action' })).toBeVisible();
  await expect(page.getByRole('radio', { name: /Inspection/ })).toBeChecked();
  await expect(page.getByText('Will be created as approved.')).toBeVisible();
  await page.getByRole('combobox', { name: /Why inspect/ }).click();
  await page.getByRole('option', { name: 'Fault check' }).click();
  await page.getByRole('button', { name: 'Create' }).click();

  await expect(page).toHaveURL(/\/actions\/[0-9a-f-]{36}$/, { timeout: 45_000 });
  const header = page.locator('[data-record-header]');
  await expect(header).toContainText('Approved', { timeout: 45_000 });
  await expect(header.getByRole('button', { name: 'Assign' })).toBeVisible();

  await header.getByRole('button', { name: 'Assign' }).click();
  await page.getByRole('combobox', { name: /Assignee/ }).click();
  await page.getByRole('option').first().click();
  await page.getByLabel(/Due date and time/).fill('2035-01-02T10:00');
  await page.getByRole('dialog').getByRole('button', { name: 'Assign' }).click();
  await expect(header).toContainText('Assigned', { timeout: 45_000 });

  await header.getByRole('button', { name: 'Start' }).click();
  await expect(header).toContainText('In progress', { timeout: 45_000 });
  const steps = page.locator('[data-action-step-list]');
  await expect(steps).toContainText('Inspect the unit');
  await expect(steps.locator('[aria-current="step"]')).toContainText('Current step');
  await expect(header.getByRole('link', { name: 'Open inspection' })).toHaveAttribute('href', /\/assets\/[0-9a-f-]{36}\/inspection$/);
  await expect(page.getByRole('button', { name: 'Complete' })).toHaveCount(0);

  await page.goto('/actions');
  await expect(page.getByRole('heading', { level: 1, name: 'Actions' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Later (1)' })).toBeVisible({ timeout: 45_000 });
  await page.goto(detailUrl);
  await expect(page.getByRole('region', { name: 'Open actions' })).toContainText('Inspection', { timeout: 45_000 });
});
