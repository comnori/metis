import { uiCommand } from './ui-command.mjs';
import { electron } from './test-electron.mjs';
import executablePath from 'electron';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const root = path.resolve(import.meta.dirname, '..'), run = path.join(root, '.pre04-runs', `m4-07-${Date.now()}`), fixture = path.join(run, 'workspace');
await mkdir(fixture, { recursive: true }); const original = '= Access\n\nBody'; await writeFile(path.join(fixture, 'note.adoc'), original);
const env = { ...process.env, METIS_USER_DATA: path.join(run, 'profile') }; delete env.ELECTRON_RUN_AS_NODE;
const packaged = process.argv[2], checks = [];
const app = await electron.launch({ executablePath: packaged || executablePath, args: packaged ? ['--smoke'] : [path.join(root, 'apps/desktop'), '--smoke'], env });
try {
  const page = await app.firstWindow(); page.setDefaultTimeout(15000); page.on('dialog', d => { void d.dismiss().catch(() => {}); });
  await app.evaluate(({ BrowserWindow, dialog }, fixture) => { BrowserWindow.getAllWindows()[0].showInactive(); dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [fixture] }); dialog.showMessageBoxSync = () => 1; }, fixture);
  const contrast = await page.locator('.footer-status-text').evaluate(status => {
    function luminance(rgb) {
      const [r, g, b] = rgb.match(/\d+/g).map(Number).map(value => {
        const channel = value / 255;
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }
    const text = luminance(getComputedStyle(status).color);
    const background = luminance(getComputedStyle(status.closest('footer')).backgroundColor);
    return (Math.max(text, background) + 0.05) / (Math.min(text, background) + 0.05);
  });
  assert.ok(contrast >= 4.5, `Status text contrast: ${contrast}`);
  checks.push(`default status text contrast is ${contrast.toFixed(2)}:1`);
  await page.getByRole('button', { name: '폴더 열기', exact: true }).first().click(); await page.getByRole('button', { name: '≡note.adoc', exact: true }).click();
  const editor = page.locator('.editor-panel:not([hidden]) .cm-content'); await editor.waitFor();
  await page.getByRole('button', { name: '편집기로 바로 이동', exact: true }).focus(); await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.activeElement?.matches('.editor-panel:not([hidden]) .cm-content')); await page.keyboard.press('ControlOrMeta+End'); await page.keyboard.insertText('\nUnsaved');
  await page.getByRole('button', { name: '검색', exact: true }).click(); await page.getByRole('searchbox', { name: '검색어' }).waitFor(); await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === '탐색');
  checks.push('skip action focuses editor; search Escape returns focus to invoking button and retains dirty buffer');
  await uiCommand(page, '보기 설정'); const settings = page.getByRole('dialog', { name: '설정' });
  await settings.getByRole('searchbox').fill('파일'); assert.equal(await settings.getByRole('group', { name: '우측 사이드바' }).count(), 0);
  await settings.getByRole('button', { name: '좌측 사이드바', exact: false }).click();
  const width = settings.getByRole('group', { name: '좌측 사이드바' }).getByRole('slider'); await width.focus(); await page.keyboard.press('ArrowRight'); assert.equal(await width.inputValue(), '290');
  await settings.getByRole('button', { name: '이 범주 기본값 복원', exact: true }).click(); assert.equal(await width.inputValue(), '280');
  await settings.getByRole('button', { name: '직전 변경 되돌리기', exact: true }).click(); assert.equal(await width.inputValue(), '290');
  await settings.getByRole('searchbox').fill('없는항목'); await settings.getByRole('status').filter({ hasText: '일치하는 설정' }).waitFor();
  await settings.getByRole('searchbox').fill('');
  for (let i = 0; i < 14; i++) { await page.keyboard.press(i % 2 ? 'Shift+Tab' : 'Tab'); assert.equal(await page.evaluate(() => !!document.activeElement?.closest('dialog[open]')), true); }
  await page.keyboard.press('Escape'); await page.waitForFunction(() => document.activeElement?.hasAttribute('data-focus-home'));
  assert.ok((await editor.textContent()).includes('Unsaved')); assert.equal(await readFile(path.join(fixture, 'note.adoc'), 'utf8'), original);
  checks.push('settings filter, keyboard range, reset and undo work; modal contains focus and fallback restores palette entry');
  await page.getByRole('button', { name: '명령 팔레트', exact: true }).click(); const palette = page.getByRole('dialog', { name: '명령 팔레트' });
  await palette.getByRole('combobox').fill('빠른 열기'); assert.equal(await palette.locator('kbd').textContent(), process.platform === 'darwin' ? 'Cmd+P' : 'Ctrl+P'); await page.keyboard.press('Escape');
  await uiCommand(page, '복구 사본'); const recovery = page.getByRole('tabpanel', { name: '복구 사본' }); await recovery.waitFor(); await page.keyboard.press('Escape'); assert.equal(await recovery.isVisible(), true); await recovery.getByRole('button', { name: '닫기', exact: true }).click(); await page.waitForFunction(() => document.activeElement?.getAttribute('role') === 'tab' || document.activeElement?.hasAttribute('data-focus-home'));
  checks.push('Windows shortcut label uses Ctrl; recovery dialog Escape restores a usable keyboard entry');
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
  await app.evaluate(({ BrowserWindow }) => { const win = BrowserWindow.getAllWindows()[0]; win.setContentSize(800, 600); win.webContents.setZoomFactor(2); });
  await uiCommand(page, '보기 설정'); await settings.waitFor();
  await settings.getByRole('button', { name: '닫기', exact: true }).focus();
  assert.ok(await settings.evaluate(e => e.scrollWidth <= e.clientWidth + 2));
  assert.equal(await page.evaluate(() => matchMedia('(forced-colors: active)').matches && matchMedia('(prefers-reduced-motion: reduce)').matches), true);
  assert.equal(await settings.getByRole('button', { name: '닫기', exact: true }).evaluate(e => getComputedStyle(e).outlineStyle), 'solid');
  assert.equal(await settings.getByRole('button', { name: '닫기', exact: true }).evaluate(e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; }), true);
  const capture = await app.evaluate(async ({ BrowserWindow }) => (await BrowserWindow.getAllWindows()[0].capturePage()).toPNG().toString('base64'));
  await writeFile(path.join(run, 'accessible-settings.png'), Buffer.from(capture, 'base64')); await page.keyboard.press('Escape');
  checks.push('200% narrow forced-colors and reduced-motion settings retain scrollable controls and visible focus');
  await writeFile(path.join(run, 'results.json'), JSON.stringify({ packaged: !!packaged, checks }, null, 2)); console.log(JSON.stringify({ run, checks }, null, 2));
} catch (error) { console.error('Completed:', checks); throw error; }
finally { await app.close(); }
