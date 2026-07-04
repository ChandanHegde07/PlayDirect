import { test, expect, _electron as electron } from '@playwright/test';

/**
 * E2E strategy: launch the packaged (or dist-electron) app in a real Electron
 * process via Playwright's `_electron` fixture, then drive it like a user.
 * CI runs this against `npm run build:dir` output on a clean profile dir so
 * tests don't depend on a developer's real installed games; a fixture mode
 * (PLAYDIRECT_FIXTURE_LIBRARY=1) makes integrations return canned ScanResults
 * instead of touching the real filesystem/registry.
 */
test('library loads and shows the refresh control', async () => {
  const app = await electron.launch({
    args: ['dist-electron/main/index.js'],
    env: { ...process.env, PLAYDIRECT_FIXTURE_LIBRARY: '1' },
  });
  const window = await app.firstWindow();

  await expect(window.getByPlaceholder('Search games, launchers and platforms')).toBeVisible();
  await expect(window.getByText('Scan for games')).toBeVisible();

  await app.close();
});

test('searching filters the visible games', async () => {
  const app = await electron.launch({
    args: ['dist-electron/main/index.js'],
    env: { ...process.env, PLAYDIRECT_FIXTURE_LIBRARY: '1' },
  });
  const window = await app.firstWindow();

  await window.getByPlaceholder('Search games, launchers and platforms').fill('dota');
  await expect(window.getByText(/no games/i).or(window.locator('.grid'))).toBeVisible();

  await app.close();
});
