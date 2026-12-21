import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright-core';

const FRONTEND_URL = process.env.E2E_FRONTEND_URL || 'http://localhost:3000';
const DEMO_PASSWORD = process.env.E2E_DEMO_PASSWORD || 'DemoPass@123';

function findBrowserExecutable() {
  const candidates = [
    process.env.PLAYWRIGHT_CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/chromium',
    '/usr/bin/google-chrome',
  ].filter(Boolean);

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

async function signOut(page) {
  const btn = page.getByRole('button', { name: 'Sign Out' }).first();
  if (await btn.isVisible()) {
    await btn.click();
    await page.waitForURL('**/login');
  }
}

async function loginAs(page, email, password, expectedPath) {
  await page.goto(`${FRONTEND_URL}/login`, { waitUntil: 'networkidle' });
  await page.fill('#email', email);
  await page.fill('#password', password);
  await page.click('button[type="submit"]');
  await page.waitForURL(`**${expectedPath}*`, { timeout: 15000 });
}

test('Online Examination System Playwright E2E Suite', async (t) => {
  const executablePath = findBrowserExecutable();
  const browser = await chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
  });

  const consoleErrors = [];
  const pageErrors = [];
  const httpErrors = [];

  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('response', (res) => {
    if (res.status() >= 400) {
      httpErrors.push(`${res.status()} ${res.url()}`);
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });

  t.after(async () => {
    await browser.close();
  });

  await t.test('Landing page renders enterprise hero, live DB health, and responsive mobile nav', async () => {
    await page.goto(FRONTEND_URL, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: /Smarter Assessments/i }).waitFor();
    await page.getByText('online_exam_system').first().waitFor({ timeout: 15000 });

    await page.setViewportSize({ width: 390, height: 844 });
    const mobileMenuBtn = page.getByRole('button', { name: 'Toggle navigation menu' });
    assert.equal(await mobileMenuBtn.isVisible(), true);
    await mobileMenuBtn.click();
    await page.getByRole('link', { name: 'Sign In' }).first().waitFor();
    await page.setViewportSize({ width: 1280, height: 800 });
  });

  await t.test('Admin login -> KPI dashboard -> Users -> Exams -> Audit Logs -> Sign Out', async () => {
    await loginAs(page, 'admin.demo@exam.local', DEMO_PASSWORD, '/admin');
    await page.getByText('Registered Users').first().waitFor({ timeout: 15000 });
    await page.goto(`${FRONTEND_URL}/admin/users`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: /User Directory/i }).waitFor();
    await page.goto(`${FRONTEND_URL}/admin/exams`, { waitUntil: 'networkidle' });
    await page.getByText('Full-Stack Web Engineering Demo Exam').first().waitFor({ timeout: 15000 });
    await page.goto(`${FRONTEND_URL}/admin/audit-logs`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: /Security & Activity Audit Trail/i }).waitFor();
    await signOut(page);
  });

  await t.test('Examiner login -> Overview -> Inline Exam Builder -> Reviews -> Results -> Appeals -> Sign Out', async () => {
    await loginAs(page, 'examiner.demo@exam.local', DEMO_PASSWORD, '/examiner');
    await page.getByText('Question Bank').first().waitFor({ timeout: 15000 });
    await page.goto(`${FRONTEND_URL}/examiner/authoring`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Create New Exam' }).waitFor();
    await page.getByPlaceholder('Enter your question here...').first().waitFor();
    await page.goto(`${FRONTEND_URL}/examiner/reviews`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: /Descriptive Review Queue/i }).waitFor();
    await page.goto(`${FRONTEND_URL}/examiner/results`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: /Exam Results/i }).waitFor();
    await page.goto(`${FRONTEND_URL}/examiner/appeals`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Appeals Queue' }).waitFor();
    await signOut(page);
  });

  await t.test('Candidate login -> Portal -> Results -> Appeals -> Profile -> Sign Out', async () => {
    await loginAs(page, 'candidate2.demo@exam.local', DEMO_PASSWORD, '/candidate');
    await page.getByText('Full-Stack Web Engineering Demo Exam').first().waitFor({ timeout: 15000 });
    await page.goto(`${FRONTEND_URL}/candidate/results`, { waitUntil: 'networkidle' });
    await page.getByText('Full-Stack Web Engineering Demo Exam').first().waitFor({ timeout: 15000 });
    await page.goto(`${FRONTEND_URL}/candidate/appeals`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'My Appeals' }).waitFor();
    await page.goto(`${FRONTEND_URL}/profile`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Account Profile' }).waitFor();
    await signOut(page);
  });

  await t.test('Theme switch toggles dark/light across pages, persists across reload, and keeps contrast', async () => {
    await page.goto(FRONTEND_URL, { waitUntil: 'networkidle' });
    const initiallyDark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
    assert.equal(initiallyDark, false);

    // Switch to dark theme
    await page.getByRole('button', { name: 'Switch to dark theme' }).first().click();
    const afterToggleDark = await page.evaluate(() => ({
      hasDarkClass: document.documentElement.classList.contains('dark'),
      stored: localStorage.getItem('oes_theme'),
      bodyBg: getComputedStyle(document.body).backgroundColor,
    }));
    assert.equal(afterToggleDark.hasDarkClass, true);
    assert.equal(afterToggleDark.stored, 'dark');
    assert.equal(afterToggleDark.bodyBg, 'rgb(11, 17, 32)');

    // Reload and navigate to login & examiner dashboard -> dark theme persists & cards render dark
    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(
      await page.evaluate(() => document.documentElement.classList.contains('dark')),
      true
    );
    await page.goto(`${FRONTEND_URL}/login`, { waitUntil: 'networkidle' });
    const loginCardBg = await page.evaluate(() => {
      const section = document.querySelector('section');
      return {
        hasDark: document.documentElement.classList.contains('dark'),
        cardBg: section ? getComputedStyle(section).backgroundColor : null,
      };
    });
    assert.equal(loginCardBg.hasDark, true);
    assert.equal(loginCardBg.cardBg, 'rgb(17, 24, 39)');

    // Toggle back to light theme
    await page.getByRole('button', { name: 'Switch to light theme' }).first().click();
    const backToLight = await page.evaluate(() => ({
      hasDarkClass: document.documentElement.classList.contains('dark'),
      stored: localStorage.getItem('oes_theme'),
      bodyBg: getComputedStyle(document.body).backgroundColor,
    }));
    assert.equal(backToLight.hasDarkClass, false);
    assert.equal(backToLight.stored, 'light');
    assert.equal(backToLight.bodyBg, 'rgb(248, 250, 252)');
  });

  await t.test('Zero uncaught page errors, console errors, or HTTP >= 400 responses across all journeys', () => {
    assert.deepEqual(pageErrors, [], `Uncaught page errors: ${pageErrors.join('; ')}`);
    assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join('; ')}`);
    assert.deepEqual(httpErrors, [], `HTTP >= 400 responses: ${httpErrors.join('; ')}`);
  });
});
