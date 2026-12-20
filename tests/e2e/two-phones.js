const { chromium } = require(process.env.PW);
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const mk = async (name, lat, lng) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, geolocation: { latitude: lat, longitude: lng }, permissions: ['geolocation'], serviceWorkers: 'block' });
    await ctx.route(/tile\.openstreetmap/, r => r.abort());
    await ctx.route(/config\.js/, r => r.fulfill({ contentType: 'text/javascript', body: 'window.FARM_CONFIG={supabaseUrl:"http://localhost:54321",supabaseKey:"sb_publishable_test",farmLoginEmail:"farm@example.com",dataPath:"data/"}' }));
    await ctx.addInitScript(n => localStorage.setItem('pvf-name', n), name);
    const p = await ctx.newPage(); p.errs = [];
    p.on('pageerror', e => p.errs.push(e.message));
    p.on('console', m => m.type() === 'error' && !/websocket|realtime|ERR_FAILED|ERR_CONNECTION/i.test(m.text()) && p.errs.push(m.text()));
    await p.goto('http://localhost:8765/');
    await p.waitForSelector('#login:not([hidden])');
    await p.fill('#login-form input', 'wrong'); await p.click('#login-form button'); await p.waitForTimeout(400);
    const wrong = await p.textContent('#login-error');
    await p.fill('#login-form input', 'right'); await p.click('#login-form button');
    await p.waitForSelector('.card');
    console.log(name, 'wrong pw msg:', wrong, '| cards', await p.locator('.card').count());
    return { p, ctx };
  };
  const A = await mk('Hana', 38.9489, -77.2861), B = await mk('Crew', 39.2051, -77.6801);
  // A checks in Dooley
  await A.p.locator('.card', { hasText: 'Dooley' }).locator('button').click();
  await A.p.waitForFunction(() => document.querySelector('#ci-gps').textContent.includes('GPS'));
  await A.p.selectOption('#checkin-form select[name=to]', 'wheatland');
  await A.p.locator('#ci-cargo label', { hasText: 'Empty' }).click();
  await A.p.click('#checkin-form button[value=save]'); await A.p.waitForTimeout(500);
  console.log('A card:', (await A.p.locator('.card', { hasText: 'Dooley' }).innerText()).split('\n').slice(1, 5).join(' | '));
  // B sees it after refresh (realtime not emulated locally)
  await B.p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await B.p.waitForTimeout(500);
  console.log('B sees:', (await B.p.locator('.card', { hasText: 'Dooley' }).innerText()).split('\n').slice(2, 4).join(' | '));
  // B marks Odyssey 2 dead battery
  await B.p.locator('.card', { hasText: 'Odyssey 2' }).locator('button').click();
  await B.p.waitForFunction(() => document.querySelector('#ci-gps').textContent.includes('GPS'));
  await B.p.selectOption('#checkin-form select[name=status]', 'dead_battery');
  await B.p.click('#checkin-form button[value=save]'); await B.p.waitForTimeout(500);
  console.log('B status:', (await B.p.locator('.card', { hasText: 'Odyssey 2' }).innerText()).split('\n')[1]);
  // plans
  await A.p.click('nav button[data-tab=plan]'); await A.p.click('#template-btn'); await A.p.waitForTimeout(800);
  console.log('A plans:', await A.p.locator('.plan').count(), 'banner:', await A.p.textContent('#banner'));
  await A.p.click('#template-btn'); await A.p.waitForTimeout(400);
  console.log('again:', await A.p.textContent('#banner'));
  await A.p.locator('.plan button.link').first().click(); await A.p.waitForTimeout(500);
  console.log('after remove:', await A.p.locator('.plan').count());
  // fix place
  await B.p.click('nav button[data-tab=map]'); await B.p.click('#fix-place summary');
  await B.p.selectOption('#fix-place select', 'wheatland'); await B.p.click('#fix-btn');
  await B.p.waitForFunction(() => /Saved|Not/.test(document.querySelector('#fix-msg').textContent));
  console.log('fix place:', await B.p.textContent('#fix-msg'));
  // offline check-in keeps its original time
  await B.p.click('nav button[data-tab=vehicles]');
  await B.ctx.setOffline(true);
  await B.p.locator('.card', { hasText: 'Schubert' }).locator('button').click();
  await B.p.waitForFunction(() => document.querySelector('#ci-gps').textContent.includes('GPS'));
  await B.p.click('#checkin-form button[value=save]'); await B.p.waitForTimeout(600);
  console.log('offline banner:', await B.p.textContent('#banner'), 'hidden', await B.p.isHidden('#banner'), 'queue', await B.p.evaluate(() => localStorage.getItem('pvf-pending-checkins')), 'card', (await B.p.locator('.card', { hasText: 'Schubert' }).innerText()).split('\n').slice(2,4).join(' | '));
  await B.p.waitForTimeout(3000);
  await B.ctx.setOffline(false); await B.p.waitForTimeout(1500);
  console.log('banner hidden after online:', await B.p.isHidden('#banner'));
  // reopen the app with no signal: should show last-seen data
  await B.ctx.setOffline(true);
  await B.p.reload().catch(() => {});
  await B.p.waitForTimeout(1500);
  console.log('offline reopen (no SW in test, page load fails expected):', B.p.url());
  await B.ctx.setOffline(false);
  // sign out
  await A.p.click('#who'); await A.p.click('#signout-btn'); await A.p.waitForSelector('#login:not([hidden])');
  console.log('signed out -> login shown');
  console.log('errors A', A.p.errs, 'B', B.p.errs);
  await b.close();
})();
