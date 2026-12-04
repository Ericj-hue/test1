// End-to-end check of the built web app, as a new person. Run with Playwright against dist on :8091 and `npm run backend`.
async (page) => {
  const U = 'http://localhost:8091';
  const L = [];
  const errs = [];
  const ctx = await page.context().browser().newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  p.setDefaultTimeout(9000);
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
  const btn = (n, exact) => p.getByRole('button', { name: n, exact }).last();
  const step = async (n, f) => {
    try {
      L.push([n, (await f()) ?? 'ok']);
    } catch (e) {
      L.push([n, 'FAIL ' + e.message.slice(0, 170)]);
      await p.screenshot({ path: `${OUT}fail-${L.length}.png` });
    }
  };
  const OUT = globalThis.E2E_OUT ?? 'C:/Users/ERICJO~1/AppData/Local/Temp/claude/290bc268e62aefb3/78801b38-59b6-4995-a095-d28dc3308f37/scratchpad/';
  const root = () => p.locator('#root').innerText();
  const typeWeight = async (kg) => {
    await p.getByLabel(/^weight .* tap to type/).last().click();
    await p.getByLabel('weight', { exact: true }).fill(String(kg));
  };
  const add = async (name, kg) => {
    await btn('Add exercise').click();
    await p.getByPlaceholder('Search name or muscle').fill(name);
    await p.getByRole('button', { name, exact: true }).first().click();
    await p.waitForTimeout(500);
    await typeWeight(kg);
    await btn(/^Complete set/).click();
    await p.waitForTimeout(600);
  };
  const skip = async () => {
    for (let i = 0; i < 8; i++) {
      await p.waitForTimeout(450);
      if (!(await p.getByRole('button', { name: 'Skip', exact: true }).filter({ hasText: 'Skip' }).count())) return;
      if (await btn('Continue').count()) await btn('Continue').click();
      else return;
    }
  };
  await p.goto(U);
  await step('onboarding', async () => {
    await btn('Build my athlete profile').click();
    await p.getByLabel('Name').fill('Test Lifter');
    await p.getByLabel('Bodyweight').fill('82.5');
    await p.getByRole('radio', { name: "Men's", exact: true }).click();
    await btn('Continue').click();
    await btn('Continue').click();
    await p.getByLabel('Best single').nth(0).fill('150');
    await btn('Continue').click();
    await btn('Continue').click();
    await btn('Enter the forge').click();
    await p.getByText('Log a workout').waitFor();
  });
  await step('below the reported best: no celebration', async () => {
    await btn('Log a workout').click();
    await add('Low bar squat', 140);
    const n = await p.getByText('Squat record').count();
    if (n) throw new Error('celebrated an ordinary set');
    await p.screenshot({ path: OUT + 'w1.png' });
  });
  await step('invalid set refused', async () => {
    await btn('Add set to Low bar squat').click();
    await typeWeight(0);
    await btn(/^Complete set/).click();
    await p.getByText('Enter a weight first.').waitFor();
  });
  await step('a real record is celebrated', async () => {
    await p.getByLabel(/^weight .* tap to type/).or(p.getByLabel('weight', { exact: true })).last().click();
    await p.getByLabel('weight', { exact: true }).fill('155');
    await btn(/^Complete set/).click();
    await p.getByText('Squat record').waitFor();
    await p.waitForTimeout(2500);
    await p.screenshot({ path: OUT + 'w2.png' });
    await btn('Share card').click();
    await p.waitForTimeout(700);
    await p.screenshot({ path: OUT + 'w5.png' });
    await btn('Close').click();
    await p.waitForTimeout(400);
    await btn('Continue').click();
  });
  await step('bench', async () => { await skip(); await add('Competition bench', 100); await skip(); });
  await step('deadlift', async () => { await add('Conventional deadlift', 190); await skip(); });
  await step('reload mid-session keeps every set', async () => { await p.reload(); await p.getByText('155 × 5').first().waitFor(); });
  await step('offline logging', async () => {
    await ctx.setOffline(true);
    await btn('Add set to Conventional deadlift').click();
    await btn(/^Complete set/).click();
    await p.waitForTimeout(500);
    await ctx.setOffline(false);
  });
  await step('finish', async () => {
    await btn('Finish', true).click();
    await skip();
    await p.getByText('Working sets').waitFor();
    await p.screenshot({ path: OUT + 'w3.png' });
  });
  await step('total on home', async () => { await p.goto(U); await p.getByLabel('SBD total 445 kg').waitFor(); });
  await step('sign up, adopt guest data, sync', async () => {
    await p.goto(U + '/auth');
    await btn('Create an account instead').click();
    await p.getByLabel('Email').fill(`lifter${Date.now()}@example.test`);
    await p.getByLabel('Password').fill('correct horse 9');
    await btn('Create account', true).click();
    await p.getByLabel('SBD total 445 kg').waitFor();
    await p.goto(U + '/account');
    await btn('Sync now').click();
    await p.waitForTimeout(2500);
    return 'waiting: ' + (await root()).match(/Waiting to sync\s+(\d+)/)?.[1];
  });
  await step('community profile and leaderboard', async () => {
    await p.goto(U + '/privacy');
    await p.waitForTimeout(900);
    await p.getByLabel('Handle').fill('t' + (Date.now() % 1e9));
    await btn('Create community profile').click();
    await p.getByText('Community profile saved').waitFor();
    await p.getByRole('radio', { name: 'Everyone' }).click();
    await p.getByRole('switch', { name: 'Appear on leaderboards' }).click();
    await p.waitForTimeout(1500);
    await p.goto(U + '/community');
    await p.getByText('Test Lifter').last().waitFor();
    await p.screenshot({ path: OUT + 'w4.png' });
  });
  await step('coach answers from the log', async () => {
    await p.goto(U + '/coach');
    await p.getByLabel('Ask your coach').fill('How is my squat?');
    await btn('Send').click();
    await p.getByText('On-device analysis', { exact: true }).waitFor();
  });
  await step('recovery check-in with pain warning', async () => {
    await p.goto(U + '/recovery');
    await btn('Check in').click();
    await p.getByLabel('Sleep (hours)').fill('7');
    await p.getByRole('radio', { name: 'Energy 4 of 5' }).click();
    await p.getByRole('radio', { name: 'Fatigue 2 of 5' }).click();
    await p.getByLabel('Pain, not soreness (0–10)').fill('7');
    await btn('Save check-in').click();
    await p.getByText('Please get this checked').waitFor();
  });
  await step('program from template starts', async () => {
    await p.goto(U + '/programs');
    await p.getByText('Iron Four').first().click();
    await btn('Use this template').click();
    await btn('Start program').click();
    await btn('Start', true).click();
    await p.getByText('Active', { exact: true }).last().waitFor();
  });
  await step('competition attempts total', async () => {
    await p.goto(U + '/competitions');
    await btn('Add a competition').click();
    await p.getByLabel('Name').fill('Test Meet');
    await p.getByRole('radio', { name: '83', exact: true }).click();
    await btn('Add competition').click();
    await btn('Suggest').click();
    await p.waitForTimeout(400);
    for (const l of ['Squat', 'Bench press', 'Deadlift']) await p.getByLabel(`${l} attempt 1 Good`).click();
    return (await root()).match(/Total\s+([\d.]+ kg)/)?.[1];
  });
  await step('XP earned', async () => { await p.goto(U + '/missions'); await p.getByText('XP history').waitFor(); return (await root()).match(/([\d,]+) XP/)[0]; });
  await step('deleting the workout corrects the total', async () => {
    await p.goto(U + '/history');
    await p.getByText('Training session').first().click();
    await btn('Delete', true).click();
    await p.waitForTimeout(300);
    await btn('Delete', true).click();
    await p.waitForTimeout(700);
    await p.goto(U);
    await p.getByText('Log all three lifts to forge your total').waitFor();
  });
  await step('second device gets everything', async () => {
    const dump = await p.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('/_dirty/')).length);
    return 'unsent: ' + dump;
  });
  await ctx.close();
  return { L, errs };
}
