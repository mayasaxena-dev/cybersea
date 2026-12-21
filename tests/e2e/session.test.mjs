// Browser tests for the Session page, the GM's Share buttons and the crew's NPCs on the World page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { harness, invite, polls, signIn, until } from './harness.mjs';
import { KEYS } from '../fixtures/game.mjs';

const low = s => String(s ?? '').toLowerCase();
const rowsOf = (rows, kind) => rows.filter(r => low(r[0]) === kind);

let h;
let api;
test.before(async () => { h = await harness(); [api] = h.srv.apis; });
test.after(async () => { await h.close(); });

async function gm(page) {
  const p = await h.page({ width: 1300 });
  await p.goto(`${h.srv.site}/${page}#join=${invite(api.url, KEYS.GM_KEY)}`);
  return p;
}
async function player(page = 'session.html', as = 'Testa') {
  const p = await h.page({ width: 1300 });
  await p.goto(`${h.srv.site}/${page}#join=${invite(api.url)}`);
  if (as) await signIn(p, as);
  return p;
}
const sessionRows = () => h.tab(api, 'Session');

// Shares with the dialog a Share button opens, into a folder.
async function shareTo(p, button, folder) {
  await p.click(button);
  await p.waitForSelector('[role="dialog"] [data-go]');
  const has = await p.$eval('[role="dialog"] [data-folder]', (s, f) => [...s.options].some(o => o.value === f), folder);
  if (has) await p.selectOption('[role="dialog"] [data-folder]', folder);
  else {
    await p.selectOption('[role="dialog"] [data-folder]', '');
    await p.fill('[role="dialog"] [data-newfolder]', folder);
  }
  await p.click('[role="dialog"] [data-go]');
  await p.waitForSelector('[role="dialog"]', { state: 'detached' });
}

test('the Session page has no way to the GM page, even for the GM', async () => {
  for (const p of [await gm('session.html'), await player()]) {
    await p.waitForSelector('.sbanner');
    assert.equal(await p.$('.gnav a[href*="gm.html"]'), null, 'no GM link');
    assert.equal(await p.$('text=Copy GM link'), null);
    assert.match(await p.textContent('.sbanner'), /No session running/);
    await p.close();
  }
});

test('starting a session: the folder, the lit Session link, the prompt, one tap, undo, and the GM’s ticks', async () => {
  const g = await gm('gm.html');
  await g.click('[data-tab="session"]');
  await g.fill('#ses-title', 'Session 1: Rain');
  await g.click('[data-act="ses-start"]');
  await g.waitForSelector('[data-act="ses-end"]');
  assert.ok((await sessionRows()).some(r => r[0] === 'session' && r[1] === 'Session 1: Rain' && r[2] && !r[3]));
  assert.ok(await until(() => g.$('.gnav a.live[href*="session.html"]')), 'the Session link is lit');

  const p = await player();
  await p.waitForSelector('.prompt');
  assert.match(await p.textContent('.sbanner'), /Session 1: Rain · running/);
  assert.match(await p.textContent('.explorer .addr'), /Session 1: Rain/, 'the explorer opens on the running session');
  assert.match(await p.title(), /^● Session/);
  await p.click('.prompt [data-run]');
  await p.waitForSelector('[role="dialog"] [data-run]');
  await p.click('[role="dialog"] [data-run]');
  await p.waitForSelector('.prompt', { state: 'detached' });
  assert.ok(await until(async () => (await sessionRows()).some(r => r[0] === 'done' && r[1] === 'session-begin:Testa')), 'a done row');
  assert.ok(await until(async () => (await h.tab(api, 'Testa')).some(r => r.join(' ').includes('Session Begins'))), 'it ran on the sheet');

  await g.click('[data-tab="session"]');
  assert.ok(await until(async () => /✓ Testa/.test(await g.textContent('.gmview'))), 'the GM sees Testa has done it');

  // Undo puts it back.
  await p.click('.toast button:has-text("Undo")');
  await p.waitForSelector('.prompt');
  assert.ok(await until(async () => !(await sessionRows()).some(r => r[0] === 'done')));
  assert.ok(await until(async () => !(await h.tab(api, 'Testa')).some(r => r.join(' ').includes('Session Begins'))));
  await p.close();
  await g.close();
});

test('a place the GM shows is on the Map app, which the GM opens for everyone', async () => {
  const g = await gm('map.html');
  await g.waitForSelector('.card.loc:has(h2:text-is("Scrap Town")) [data-to="on"]');
  assert.equal(await g.$('.card.loc [data-share]'), null, 'no Share on a place: showing it shares it');
  await g.click('.card.loc:has(h2:text-is("Scrap Town")) [data-to="on"]');
  assert.ok(await until(async () => (await h.tab(api, 'Map')).find(r => r[1] === 'Scrap Town' && !r[2])?.[6] === 'on'), 'Scrap Town is shown');

  const p = await player();
  const s = await gm('session.html');
  await s.waitForSelector('.dicons [data-app="map"]');
  await s.$eval('.dicons [data-app="map"]', b => b.click());
  // The Map app opens for everyone: the crew's map, even on the GM's screen.
  for (const x of [s, p]) await x.waitForSelector('.desktop .win[data-win="map"] .mapapp :text("Scrap Town")');
  const shown = await s.textContent('.desktop .win[data-win="map"]');
  assert.doesNotMatch(shown, /Hidden Dock|Dark Vault|Sharks below|Someone is listening/, 'nothing the crew can’t see, even for the GM');
  assert.equal(!!(await s.$('.mapapp [data-share], .mapapp [data-edit], .mapapp [data-arrange], .mapapp [data-to]')), false, 'and none of the GM’s tools');
  assert.equal(!!(await p.$('.desktop [data-win] [data-wclose]')), false, 'players can’t close it');
  assert.equal(!!(await p.$('.desktop [data-win] [data-drag]')), false, 'or move it');

  // The GM moves it; everyone's follows.
  // Measured in the page in one go: a redraw can swap the element between a find and a measure.
  const b = await until(() => s.evaluate(() => { const r = document.querySelector('.desktop .win[data-win="map"] .wbar')?.getBoundingClientRect(); return r?.width ? { x: r.x, y: r.y } : null; }));
  await s.mouse.move(b.x + 40, b.y + 8);
  await s.mouse.down();
  await s.mouse.move(b.x + 140, b.y + 108, { steps: 5 });
  await s.mouse.up();
  const box = async q => q.$eval('.desktop .win[data-win]', w => w.style.left);
  assert.match(await box(p), /%$/, 'windows sit where the GM put them');
  const moved = await until(async () => { const x = rowsOf(await sessionRows(), 'window')[0]?.[2].split(' ')[0]; return x !== '4' && x; });
  assert.ok(moved, 'the move is kept');
  assert.ok(await until(async () => (await box(p)) === `${moved}%`), 'the player’s window moved too');

  await s.click('.desktop [data-wclose]');
  await p.waitForSelector('.desktop .win[data-win]', { state: 'detached' });
  assert.equal(rowsOf(await sessionRows(), 'window').length, 0);
  await p.close();
  await s.close();
  await g.close();
});

test('a shared World entry is new while the session runs; a shared secret goes on the World page', async () => {
  const g = await gm('world.html');
  await g.waitForSelector('[data-share*="Gull Harbor"]');
  await shareTo(g, '[data-share*="Gull Harbor"]:not(:has-text("picture"))', 'Session 1: Rain');
  const p = await player('world.html');
  await p.waitForSelector('text=Gull Harbor');
  assert.ok(await until(() => p.$(':has-text("Gull Harbor") >> .pill:has-text("New")')), 'marked new');

  const gp = await gm('gm.html');
  await gp.click('[data-tab="notes"]');
  await gp.waitForSelector('[data-share*="secret"]');
  await shareTo(gp, '[data-share*="secret"]', 'Session 1: Rain');
  assert.ok(await until(async () => (await h.tab(api, 'World')).some(r => r[0] === 'Revealed' && r[1] === 'Twist' && r[2] === 'The map is fake.')));
  assert.ok(await until(async () => rowsOf(await sessionRows(), 'share').some(r => r[3] === 'world: Revealed / Twist')));
  await p.reload();
  await p.waitForSelector('text=The map is fake.');
  for (const x of [p, g, gp]) await x.close();
});

test('NPCs: the GM shares ticked parts, re-sharing merges, and the crew keep notes on them', async () => {
  const g = await gm('world.html');
  await g.waitForSelector('[data-share*="Captain Vex"]');
  // Tags only, first.
  await g.click('[data-share*="Captain Vex"]');
  await g.uncheck('[role="dialog"] [data-part="notes"]');
  await g.selectOption('[role="dialog"] [data-folder]', 'Session 1: Rain');
  await g.click('[role="dialog"] [data-go]');
  await g.waitForSelector('[role="dialog"]', { state: 'detached' });
  let npcs = await until(async () => { const t = await h.tab(api, 'NPCs'); return t.length && t; });
  assert.deepEqual(npcs.find(r => r[0] === 'npc').slice(1, 4), ['Captain Vex', 'jumpy, loud', '']);

  const p = await player('world.html');
  await p.waitForSelector('.card.npc:has-text("Captain Vex")');
  assert.doesNotMatch(await p.textContent('.card.npc'), /Owes the crew money/);
  await p.fill('textarea[data-crew="Captain Vex"]', 'Do not trust.');
  assert.ok(await until(async () => (await h.tab(api, 'NPCs')).some(r => r[0] === 'crew' && r[2] === 'Do not trust.')));

  // Then the notes: the tags and the crew's notes stay.
  await g.click('[data-share*="Captain Vex"]');
  await g.uncheck('[role="dialog"] [data-part="tags"]');
  await g.click('[role="dialog"] [data-go]');
  await g.waitForSelector('[role="dialog"]', { state: 'detached' });
  npcs = await until(async () => { const t = await h.tab(api, 'NPCs'); return t.find(r => r[0] === 'npc')?.[3] && t; });
  assert.deepEqual(npcs.find(r => r[0] === 'npc').slice(1, 4), ['Captain Vex', 'jumpy, loud', 'Owes the crew money.']);
  assert.ok(npcs.some(r => r[0] === 'crew' && r[2] === 'Do not trust.'));
  await p.click('h2:has-text("Captain Vex")'); // done typing: the page catches up
  assert.ok(await until(async () => /Owes the crew money/.test(await p.textContent('.card.npc'))));

  // A faction the GM gives an NPC reaches the crew only once shared: then it sits in that World entry.
  const gmRows = (await h.tab(api, 'GM')).map(r => r.slice(0, 4));
  await h.setTab(api, 'GM', [['Kind', 'Name', 'Value', 'Notes'], ...gmRows, ['faction', 'Captain Vex', 'Gull Harbor', '']]);
  await g.waitForSelector('.card.wide:has-text("A rainy port.") [data-share*="Captain Vex"]');
  await polls(p);
  assert.equal(await p.$('.card.wide .card.npc'), null, 'not shared yet');
  await g.click('[data-share*="Captain Vex"]');
  for (const part of ['tags', 'harm', 'notes']) if (await g.$(`[role="dialog"] [data-part="${part}"]:checked`)) await g.uncheck(`[role="dialog"] [data-part="${part}"]`);
  await g.click('[role="dialog"] [data-go]');
  await g.waitForSelector('[role="dialog"]', { state: 'detached' });
  await p.waitForSelector('.card.wide:has-text("A rainy port.") .card.npc:has-text("Captain Vex")');
  await h.setTab(api, 'GM', [['Kind', 'Name', 'Value', 'Notes'], ...gmRows]);
  await p.close();
  await g.close();
});

test('notes: players add, edit and delete their own; only the GM puts them on the desktop', async () => {
  const p = await player();
  await p.waitForSelector('[data-act="note"]');
  await p.click('[data-act="note"]');
  await p.fill('[role="dialog"] [data-text]', 'Ask about the limes.');
  await p.click('[role="dialog"] [data-save]');
  await p.waitForSelector('.preview:has-text("Ask about the limes.")');
  assert.ok(await until(async () => rowsOf(await sessionRows(), 'note').some(r => r[3] === 'note: Testa\nAsk about the limes.')));
  await p.click('[data-edit]');
  await p.fill('[role="dialog"] [data-text]', 'Ask about the crates.');
  await p.click('[role="dialog"] [data-save]');
  assert.ok(await until(async () => rowsOf(await sessionRows(), 'note').some(r => r[3] === 'note: Testa\nAsk about the crates.')));
  assert.equal(rowsOf(await sessionRows(), 'note').length, 1);
  assert.equal(await p.$('.desktop .win[data-win]'), null, 'not on the desktop yet');

  // Anyone else can read it, but not change it.
  const q = await player('session.html', null);
  await q.click('.file:has-text("Note from Testa")');
  await q.waitForSelector('.preview:has-text("Ask about the crates.")');
  assert.equal(await q.$('.preview [data-edit]'), null);
  assert.equal(await q.$('.preview [data-del]'), null);

  await p.click('.preview [data-del]');
  await p.click('[role="dialog"] [data-here]');
  assert.ok(await until(async () => !rowsOf(await sessionRows(), 'note').length));
  await p.close();
  await q.close();
});

test('the GM deletes a share from its folder only, or everywhere', async () => {
  const s = await gm('session.html');
  await s.waitForSelector('.file:has-text("Gull Harbor")');
  await s.click('.file:has-text("Gull Harbor")');
  await s.click('.preview [data-open]');
  assert.ok(await until(() => s.$('.desktop .win .strips span')), 'its picture glitches now and then');
  await s.click('.preview [data-del]');
  await s.click('[role="dialog"] [data-here]');
  assert.ok(await until(async () => !rowsOf(await sessionRows(), 'share').some(r => r[3] === 'world: Place / Gull Harbor' || r[3].endsWith('/ Gull Harbor'))));
  assert.ok((await h.tab(api, 'World')).some(r => r[1] === 'Gull Harbor'), 'still on the World page');

  await s.close();
});

test('folders, scene cards, a live clock, and the rolls a session keeps when it ends', async () => {
  const s = await gm('session.html');
  await s.waitForSelector('[data-act="scene"]');
  await s.click('[data-act="scene"]');
  await s.fill('[role="dialog"] [data-title]', 'Three days later');
  await s.fill('[role="dialog"] [data-text]', 'The storm has passed.');
  await s.click('[role="dialog"] [data-save]');
  const p = await player();
  await p.waitForSelector('.desktop .win:has-text("Three days later")');

  await s.click('.file.up');
  await s.click('[data-act="mkdir"]');
  await s.fill('[role="dialog"] [data-name]', 'Vega Station');
  await s.click('[role="dialog"] [data-save]');
  await s.waitForSelector('.addr:has-text("Vega Station")');
  assert.ok(await until(async () => (await sessionRows()).some(r => r[0] === 'folder' && r[1] === 'Vega Station')));

  // A clock shared from the GM page follows it.
  const gmTab = await h.tab(api, 'GM');
  await h.setTab(api, 'GM', [...gmTab.map(r => r.slice(0, 4)), ['clock', 'Storm', '○○○○', '']]);
  const g = await gm('gm.html');
  await g.click('[data-tab="notes"]');
  await g.waitForSelector('[data-share*="Storm"]');
  await shareTo(g, '[data-share*="Storm"]', 'Vega Station');
  assert.ok(await until(async () => rowsOf(await sessionRows(), 'share').some(r => r[3] === 'clock: Storm\n○○○○')));
  await g.click('.card:has-text("Storm") [data-gpip][data-j="0"]');
  assert.ok(await until(async () => rowsOf(await sessionRows(), 'share').some(r => r[3] === 'clock: Storm\n●○○○')), 'the shared clock ticked too');

  // A roll shows in the session's rolls; when the session ends, its folder keeps them.
  const r = await player('sheet.html?c=Testa');
  await r.click('[data-act="roll-stat"][data-i="3"]');
  await r.click('#toast .roll-go');
  await p.waitForSelector('.drolls li');
  await g.click('[data-tab="session"]');
  await g.click('[data-act="ses-end"]');
  await g.click('[data-act="ses-end"]');
  assert.ok(await until(async () => rowsOf(await sessionRows(), 'rolls').some(x => x[1] === 'Session 1: Rain' && x[2])));
  await p.waitForSelector('.prompt:has-text("Session Ends")');
  assert.match(await p.textContent('.sbanner'), /No session running/);
  assert.match(await p.textContent('.explorer .addr'), /Session 1: Rain\s*ended/);
  await p.waitForSelector('.drolls .klist li:has-text("Spitfire")');
  for (const x of [p, r, s, g]) await x.close();
  assert.deepEqual(h.errors, []);
});

test('the GM shares a crew card from the card itself, or a sheet from its menu', async () => {
  const g = await gm('gm.html');
  await g.waitForSelector('.crewcard');
  assert.equal(await g.$('text=Share a card'), null, 'no separate row of share buttons');
  assert.ok(await g.$('.crewcard:has-text("Testa") [data-share*="\\"crew\\""]'), 'each crew card has its own');
  assert.ok(await g.$('.crewcard[href*="ship.html"] [data-share*="\\"ship\\""]'), 'and so does the ship');
  await shareTo(g, '.crewcard:has-text("Testa") [data-share]', 'Vega Station');
  assert.equal(await g.url().includes('gm.html'), true, 'sharing doesn’t follow the card’s link');
  assert.ok(await until(async () => rowsOf(await sessionRows(), 'share').some(r => r[2] === 'Vega Station' && r[3] === 'crew: Testa')));

  const s = await gm('ship.html');
  await s.click('[data-act="sheet-menu"]');
  await s.click('[role="dialog"] [data-s="share"]');
  await s.waitForSelector('[role="dialog"] [data-go]');
  await s.selectOption('[role="dialog"] [data-folder]', 'Vega Station');
  await s.click('[role="dialog"] [data-go]');
  assert.ok(await until(async () => rowsOf(await sessionRows(), 'share').some(r => r[2] === 'Vega Station' && r[3].startsWith('ship'))));

  const p = await player('sheet.html?c=Testa');
  await p.click('[data-act="sheet-menu"]');
  assert.equal(await p.$('[role="dialog"] [data-s="share"]'), null, 'players don’t get Share');
  for (const x of [g, s, p]) await x.close();
});

test('the desktop’s Files and Map icons open apps of the viewer’s own', async () => {
  const p = await player();
  await p.waitForSelector('.dicons [data-app="files"]');
  assert.ok(await p.evaluate(() => { const z = e => Number(getComputedStyle(e).zIndex) || 0; const i = document.querySelector('.dicons'); return [...document.querySelectorAll('.desktop .win')].every(w => z(w) > z(i)); }), 'windows sit over the icons');
  assert.equal(!!(await p.$('.dside .explorer')), false, 'no Files sidebar');
  await p.waitForSelector('[data-app-win="files"] .explorer, [data-app-win="files"].explorer');
  await p.click('[data-aclose="files"]');
  await p.waitForSelector('[data-app-win="files"]', { state: 'detached' });
  await p.$eval('.dicons [data-app="files"]', b => b.click()); // a shared window may sit over it
  await p.waitForSelector('[data-app-win="files"] .addr');

  const before = rowsOf(await sessionRows(), 'window').length;
  await p.$eval('.dicons [data-app="map"]', b => b.click()); // a shared window may sit over it
  await p.waitForSelector('[data-app-win="map"] .mapapp');
  assert.equal(rowsOf(await sessionRows(), 'window').length, before, 'nobody else’s desktop changes');

  // A player moves their own.
  const b = await until(() => p.evaluate(() => { const r = document.querySelector('[data-app-win="map"] .wbar')?.getBoundingClientRect(); return r?.width ? { x: r.x, y: r.y } : null; }));
  const left = await p.$eval('[data-app-win="map"]', w => w.style.left);
  await p.mouse.move(b.x + 40, b.y + 8);
  await p.mouse.down();
  await p.mouse.move(b.x + 120, b.y + 60, { steps: 4 });
  await p.mouse.up();
  assert.ok(await until(async () => (await p.$eval('[data-app-win="map"]', w => w.style.left)) !== left), 'it moved');
  await p.reload();
  await p.waitForSelector('[data-app-win="map"] .mapapp');
  assert.notEqual(await p.$eval('[data-app-win="map"]', w => w.style.left), left, 'and stays where it was put');
  // A redraw keeps where the map is scrolled to (opening Files redraws the desktop, as a read does).
  await p.setViewportSize({ width: 1300, height: 500 });
  const top = await until(() => p.$eval('[data-app-win="map"] .wbody', b => { b.scrollTop = 120; return b.scrollTop; }));
  assert.ok(top > 0, 'the map scrolls in its window');
  await p.$eval('.dicons [data-app="files"]', b => b.click());
  await until(() => p.$eval('[data-app-win="files"]', w => Number(w.style.zIndex) > Number(document.querySelector('[data-app-win="map"]').style.zIndex)));
  assert.equal(await p.$eval('[data-app-win="map"] .wbody', b => b.scrollTop), top, 'the map stays scrolled after a redraw');
  // Reads that change nothing don't redraw (the fixture game has no NPCs or Rolls tab, so those are missing at every read).
  await p.$eval('.desktop', d => { d.dataset.same = '1'; });
  await polls(p, 4);
  assert.equal(await p.$eval('.desktop', d => d.dataset.same || ''), '1', 'no redraw on reads with no changes');
  // The page itself never scrolls; only what's in the windows does.
  for (const size of [{ width: 1300, height: 700 }, { width: 390, height: 760 }]) {
    await p.setViewportSize(size);
    assert.ok(await until(() => p.evaluate(() => document.scrollingElement.scrollHeight <= innerHeight + 1)), `no page scroll at ${size.width}px`);
  }
  await p.close();
});
