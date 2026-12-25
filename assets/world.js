// The setting: world.html?g=<game>. The World tab's rows are entries:
// Kind = category, Name = title, Value = text (markup), Notes = who added it.
// NPCs show inside the entry their faction names (any entry: a faction is a World entry, matched by
// name), and the rest under Other NPCs. The GM sees and edits their own NPCs (the GM tab: npc rows,
// Value = tags, Notes = notes; track | <npc> its harm; faction | <npc> | <entry name>); the crew see
// what the GM shared of them (the NPCs tab, see session-model.js) and keep their own notes on them.
import { bootstrap } from './games.js';
import { GameClient } from './api.js';
import { md } from './markup.js';
import { pictureHTML, showPictures } from './pictures.js';
import { shareButtonHTML, wireShare } from './share.js';
import { parseSession, isNewWorld, SESSION_TAB, NPCS_TAB, parseNpcs, joinRef } from './session-model.js';
import { parseTrack, formatTrack, rowKey } from './codec.js';
import { gameRules, TABS as RULE_TABS } from './rules.js';
import { systemOf, characterTypes, sum } from './system.js';
import { staticPips } from './cards.js';
import { tagsHTML, tagListHTML, addTag, removeTag } from './tags.js';
import { splitTags } from './crew.js';
import { esc, escTxt, ICON, armed, deletedToast, pipClass, pageShell, refreshNav, readOnlyHTML, whenIdle, debounce, fitText, noGame, freeName, toEntries, toRows, sameRows, typingIn } from './core.js';

const app = document.getElementById('app');
const game = bootstrap();
if (!game) noGame(app, 'world');

const client = new GameClient(game);
pageShell(app, client, 'world');
const store = client.tab('World');
const main = document.createElement('main');
app.append(main);
showPictures(main, client);

let entries = toEntries(store.rows);
let base = toRows(entries);
let editing = false;
let query = '';
let cat = 'all';
let R = gameRules(client);

// The GM's NPCs live in the GM tab, beside its notes, secrets and clocks (gm.js), which stay as they are.
const gmStore = client.tab('GM');
const npcStore = client.tab(NPCS_TAB);
let gmEntries = toEntries(gmStore.rows, true);
let gmBase = toRows(gmEntries);
const isGm = () => client.role === 'gm';
function gmChanged() { const next = toRows(gmEntries); gmStore.change(gmBase, next); gmBase = next; }


function changed() {
  const next = toRows(entries);
  store.change(base, next);
  base = next;
}

const busy = () => typingIn(main);
// Someone else's change, held while this page is typing (see whenIdle).
const later = whenIdle(main, busy);
function adopt() {
  const ne = toEntries(store.rows);
  if (sameRows(toRows(ne), base) && main.dataset.ready) return;
  entries = ne;
  base = toRows(ne);
  render();
}
store.on(e => {
  if (e.missing) { render(); return; }
  if (e.fromServer) later(adopt);
});
function adoptGm() {
  const ne = toEntries(gmStore.rows, true);
  if (sameRows(toRows(ne), gmBase)) return;
  gmEntries = ne;
  gmBase = toRows(ne);
  render();
}
gmStore.on(e => { if (e.fromServer) later(adoptGm); });
npcStore.on(() => later(render));
for (const t of RULE_TABS) client.tab(t).on(() => { R = gameRules(client); later(render); });
// Anyone signed in as a character (or the GM) edits World entries.
const canEdit = () => client.canEdit('World');
let couldEdit = canEdit();
client.on(e => {
  if (e.list) refreshNav(client, 'world');
  if ((e.me || e.list || e.key || e.auth) && canEdit() !== couldEdit) { couldEdit = canEdit(); if (!couldEdit) editing = false; render(); }
  else if (e.me || e.auth || e.key) later(render); // signing in or out changes who may write the crew's notes
});

/* ---------- NPCs ---------- */
const low = s => String(s ?? '').trim().toLowerCase();
// NPC sizes from the System tab: choice | npc | Mook | | size=1 (harm boxes).
const npcSizes = () => R.by('choice', 'npc').map(c => [c.name, sum(c.meta.size)]);
const harmName = () => systemOf(R, 'npc').name('harm') || systemOf(R, characterTypes(R)[0]).name('harm') || 'Harm';
const tagGroup = () => (R.by('tag', 'npc').length ? 'npc' : '');
const gmRow = (kind, name) => gmEntries.find(e => e.kind === kind && low(e.name) === low(name));
const uniqueNpc = name => freeName(name, n => gmEntries.some(e => e.kind === 'npc' && low(e.name) === n));
// The NPCs this page shows: the GM's own, or what the crew were shown. i: the GM's npc entry.
function npcs() {
  const shared = parseNpcs(npcStore.rows);
  if (!isGm()) return shared.map(n => ({ ...n, shared: n }));
  return gmEntries.map((e, i) => ({ e, i })).filter(x => x.e.kind === 'npc').map(({ e, i }) => ({
    i, name: e.name, tags: e.value, notes: e.notes,
    harm: gmRow('track', e.name)?.value || '', faction: gmRow('faction', e.name)?.value?.trim() || '',
    shared: shared.find(n => low(n.name) === low(e.name)),
  }));
}
// The entry an NPC goes under: the first whose title is its faction.
const entryOf = n => (n.faction ? entries.findIndex(e => low(e.name) === low(n.faction)) : -1);
const npcText = n => `${n.name} ${n.tags} ${n.notes} ${n.faction} ${n.shared?.crew || ''}`.toLowerCase();

function setRow(kind, name, value) {
  const r = gmRow(kind, name);
  if (r) { if (value) r.value = value; else gmEntries.splice(gmEntries.indexOf(r), 1); }
  else if (value) gmEntries.push({ kind, name, value, notes: '' });
}
function setHarm(name, fn) {
  const p = parseTrack(gmRow('track', name)?.value || '');
  fn(p);
  setRow('track', name, formatTrack(p));
}
const gmPips = (n, arr) => arr.map((v, j) => `<button class="pip${pipClass(v)}" data-npip="${esc(n.name)}" data-j="${j}" aria-label="${esc(`${n.name} ${harmName()} ${j + 1}`)}" aria-pressed="${v === 1}"></button>`).join('');
const npcTags = n => tagsHTML(n.tags, { R, group: tagGroup(), game: client.game, edit: editing, key: `npc-${n.i}`, list: 'npc-tags' });
function addNpcTag(i) {
  const e = gmEntries[i];
  const el = document.getElementById(`newtag-npc-${i}`);
  if (!e || !el) return;
  const next = addTag(e.value, el.value);
  if (next !== e.value) { e.value = next; gmChanged(); }
  render();
  document.getElementById(`newtag-npc-${i}`)?.focus();
}
// The faction picker: every World entry, by category.
function factionSelect(n) {
  const cats = categories();
  const has = !n.faction || entries.some(e => low(e.name) === low(n.faction));
  return `<select class="in" data-nf="faction" data-ni="${n.i}" aria-label="Faction of ${esc(n.name)}"><option value="">No faction</option>
    ${has ? '' : `<option value="${esc(n.faction)}" selected>${escTxt(n.faction)} (not in World)</option>`}
    ${cats.map(c => `<optgroup label="${esc(c)}">${entries.filter(e => e.kind === c).map(e => `<option value="${esc(e.name)}"${low(e.name) === low(n.faction) ? ' selected' : ''}>${escTxt(e.name)}</option>`).join('')}</optgroup>`).join('')}</select>`;
}
const crewNotesHTML = (n, edit) => (edit
  ? `<div class="lbl">The crew’s notes</div><textarea class="in rtext" data-crew="${esc(n.name)}" aria-label="The crew’s notes on ${esc(n.name)}">${escTxt(n.crew)}</textarea>`
  : n.crew ? `<div class="lbl">The crew’s notes</div><div class="rich">${md(n.crew)}</div>` : '');

function npcHTML(n) {
  const harm = parseTrack(n.harm);
  if (!isGm()) {
    return `<section class="card npc"><div class="shead"><h2>${escTxt(n.name)}</h2></div>
      ${n.tags ? `<div class="tagtext">${escTxt(n.tags)}</div>` : ''}
      ${harm.length ? `<div class="cc-row"><span class="lbl">${escTxt(harmName())}</span><span class="pips harm">${staticPips(harm)}</span></div>` : ''}
      ${n.notes ? `<div class="rich">${md(n.notes)}</div>` : ''}
      ${crewNotesHTML(n, client.canEdit(NPCS_TAB)) || '<div class="lbl">The crew’s notes</div><div class="note">None yet.</div>'}</section>`;
  }
  if (editing) {
    return `<section class="card npc"><div class="shead">
        <input class="in st" data-nf="name" data-ni="${n.i}" value="${esc(n.name)}" aria-label="Name">
        <button class="mini del" data-act="rm-npc" data-ni="${n.i}" aria-label="Delete ${esc(n.name)}">×</button></div>
      <label class="field"><span class="lbl">Faction</span>${factionSelect(n)}</label>
      ${npcTags(n)}
      <div class="cc-row"><span class="lbl">${escTxt(harmName())}</span><span class="pips harm">${gmPips(n, harm)}</span>
        <span class="pm"><button class="mini" data-act="harm-" data-name="${esc(n.name)}" aria-label="Less">−</button><button class="mini" data-act="harm+" data-name="${esc(n.name)}" aria-label="More">+</button></span></div>
      <textarea class="in rtext" data-nf="notes" data-ni="${n.i}" aria-label="Notes">${escTxt(n.notes)}</textarea></section>`;
  }
  return `<section class="card npc"><div class="shead"><h2>${escTxt(n.name)}</h2>${n.shared ? '<span class="pill" title="The crew have seen this NPC">Shared</span>' : ''}<span class="grow"></span>${shareButtonHTML({ type: 'npc', ref: n.name, i: n.i })}</div>
    ${npcTags(n)}
    ${harm.length ? `<div class="cc-row"><span class="lbl">${escTxt(harmName())}</span><span class="pips harm">${gmPips(n, harm)}</span></div>` : ''}
    ${n.notes ? `<div class="rich">${md(n.notes)}</div>` : ''}
    ${n.shared ? crewNotesHTML(n.shared, false) : ''}</section>`;
}
// The GM's Add buttons, one per NPC size; faction: the entry the new NPC goes under.
const addNpcHTML = (faction = '') => (isGm() && editing
  ? `<div class="prow npcadd"><span class="lbl">Add NPC</span>${(npcSizes().length ? npcSizes() : [['NPC', 0]]).map(([l, k]) => `<button class="pbtn" data-act="add-npc" data-harm="${k}" data-faction="${esc(faction)}">${escTxt(l)}</button>`).join('')}</div>` : '');


const categories = () => [...new Set(entries.map(e => e.kind))];
const unique = (kind, name) => freeName(name, n => entries.some(e => e.kind.toLowerCase() === kind.toLowerCase() && e.name.toLowerCase() === n));

const search = debounce(() => {
  const box = document.getElementById('results');
  if (!box) return;
  box.innerHTML = resultsHTML();
  fitText(box.querySelectorAll('textarea'), 70);
});
function render() {
  search.cancel();
  main.dataset.ready = store.loaded ? '1' : '';
  if (store.missing) { main.innerHTML = '<div class="empty-page"><p>This game’s sheet has no World tab.</p></div>'; return; }
  if (!store.loaded) { main.innerHTML = '<div class="empty">Loading…</div>'; return; }
  const cats = categories();
  main.innerHTML = `
    <div class="mtools">
      <input type="search" class="in search" id="q" placeholder="Search the world" value="${esc(query)}" aria-label="Search the world" autocomplete="off">
      <div class="cats">${[['all', 'All'], ...cats.map(c => [c, c])].map(([k, l]) => `<button data-act="cat" data-cat="${esc(k)}" aria-pressed="${cat === k}" class="${cat === k ? 'on' : ''}">${escTxt(l)}</button>`).join('')}</div>
      ${canEdit() ? `<button class="ic${editing ? ' on' : ''}" data-act="edit" title="Edit" aria-pressed="${editing}">${ICON.pen}</button>` : ''}
    </div>
    ${canEdit() ? '' : readOnlyHTML(client, 'World')}
    <datalist id="world-cats">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist>${isGm() && editing ? tagListHTML(R, tagGroup(), 'npc-tags') : ''}
    <div id="results">${resultsHTML(cats)}</div>`;
  fitText(main.querySelectorAll('textarea'), 70);
}

// The entries that match the search and category, with their NPCs: all a search redraws.
// An entry with NPCs takes the page's width, its NPCs in columns inside it.
function resultsHTML(cats = categories()) {
  const q = query.trim().toLowerCase();
  const all = npcs();
  const under = new Map();
  const other = [];
  for (const n of all) { const k = entryOf(n); if (k < 0) other.push(n); else under.set(k, [...(under.get(k) || []), n]); }
  const hit = e => !q || `${e.kind} ${e.name} ${e.value} ${e.notes}`.toLowerCase().includes(q);
  // Entries matching the search show all their NPCs; others show only the NPCs that match.
  const npcsOf = (e, i) => (under.get(i) || []).filter(n => hit(e) || npcText(n).includes(q));
  const shown = entries.map((e, i) => ({ e, i, ns: npcsOf(e, i) })).filter(({ e, ns }) => (cat === 'all' || e.kind === cat) && (hit(e) || ns.length));
  // Categories that hold NPCs offer the GM an Add NPC row in each of their entries while editing.
  const npcCats = new Set([...under.keys()].map(k => entries[k]?.kind));
  const groups = cats.filter(c => cat === 'all' || c === cat);
  const body = groups.map(c => {
    const items = shown.filter(x => x.e.kind === c);
    if (!items.length) return '';
    const runs = [];
    for (const x of items) {
      const wide = x.ns.length > 0;
      if (wide || !runs.length || runs[runs.length - 1].wide) runs.push({ wide, xs: [x] });
      else runs[runs.length - 1].xs.push(x);
    }
    return `<div class="mgroup"><h3>${escTxt(c)}</h3>${runs.map(r => (r.wide ? entryHTML(r.xs[0].e, r.xs[0].i, r.xs[0].ns, true)
      : `<div class="cols">${r.xs.map(({ e, i }) => entryHTML(e, i, [], npcCats.has(c))).join('')}</div>`)).join('')}</div>`;
  }).join('');
  const others = cat === 'all' ? other.filter(n => !q || npcText(n).includes(q)) : [];
  const otherHTML = others.length || (isGm() && editing && cat === 'all')
    ? `<div class="mgroup"><h3>${under.size ? 'Other NPCs' : 'NPCs'}</h3>${others.length ? `<div class="cols">${others.map(npcHTML).join('')}</div>` : ''}${addNpcHTML()}</div>` : '';
  return (body + otherHTML || '<div class="empty">Nothing here yet.</div>') +
    (editing ? '<button class="add" data-act="add">+ Entry</button>' : '');
}

// ns: the entry's NPCs; adds: whether the GM gets an Add NPC row in it while editing.
function entryHTML(e, i, ns = [], adds = false) {
  const npcPart = (ns.length ? `<div class="npcs"><div class="lbl">NPCs</div><div class="cols">${ns.map(npcHTML).join('')}</div></div>` : '') + (adds ? addNpcHTML(e.name) : '');
  const wide = ns.length ? ' wide' : '';
  if (!editing) {
    const img = store.imageOf(e.kind, e.name);
    const gm = client.role === 'gm';
    const isNew = isNewWorld(parseSession(client.tab(SESSION_TAB).rows), e.kind, e.name);
    return `<section class="card${wide}"><div class="shead"><h2>${escTxt(e.name)}</h2>${isNew ? '<span class="pill in" title="Shared this session">New</span>' : ''}<span class="grow"></span>
        ${gm ? shareButtonHTML({ type: 'world', ref: joinRef(e.kind, e.name), title: e.name }) : ''}${gm && img ? shareButtonHTML({ type: 'picture', ref: joinRef('World', e.kind, e.name), title: `${e.name} (picture)` }, 'Share picture') : ''}</div>
      ${e.notes ? `<div class="note">${escTxt(e.notes)}</div>` : ''}
      ${e.value ? `<div class="rich">${md(e.value)}</div>` : ''}${pictureHTML('World', img, e.name, 'rimg')}${npcPart}</section>`;
  }
  return `<section class="card${wide}"><div class="shead">
      <input class="in st" data-f="name" data-i="${i}" value="${esc(e.name)}" aria-label="Title">
      <button class="mini del" data-act="rm" data-i="${i}" aria-label="Delete">×</button></div>
    <div class="prow"><input class="in" data-f="kind" data-i="${i}" value="${esc(e.kind)}" list="world-cats" aria-label="Category" placeholder="Category">
      <input class="in" data-f="notes" data-i="${i}" value="${esc(e.notes)}" aria-label="Added by" placeholder="Added by"></div>
    <textarea class="in rtext" data-f="value" data-i="${i}" aria-label="Text">${escTxt(e.value)}</textarea>${npcPart}</section>`;
}

// An NPC's Share button: its parts to pick from.
wireShare(main, client, spec => {
  const e = spec.type === 'npc' && gmEntries[spec.i];
  if (!e) return spec;
  return { type: 'npc', ref: e.name, npc: { tags: e.value, harm: gmRow('track', e.name)?.value || '', notes: e.notes, faction: gmRow('faction', e.name)?.value?.trim() || '' } };
});
client.tab(SESSION_TAB).on(() => { if (!editing) later(render); });
main.addEventListener('click', e => {
  const pip = e.target.closest('[data-npip]');
  if (pip && isGm()) {
    const j = +pip.dataset.j;
    setHarm(pip.dataset.npip, p => { p[j] = p[j] === 1 ? 0 : 1; });
    gmChanged(); render();
    return;
  }
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act;
  if (isGm()) npcClick(b, act);
  if (act === 'edit') { editing = !editing && canEdit(); render(); }
  if (act === 'cat') { cat = b.dataset.cat; render(); }
  if (act === 'add' && canEdit()) {
    const kind = cat !== 'all' ? cat : categories()[0] || 'Notes';
    entries.push({ kind, name: unique(kind, 'New entry'), value: '', notes: '' });
    changed();
    render();
  }
  if (act === 'rm' && canEdit() && armed(b)) {
    const [gone] = entries.splice(+b.dataset.i, 1);
    if (!gone) return;
    // gone from here now, from the sheet in a few seconds unless undone (TabStore.hideGone)
    const undo = store.hideGone(base, toRows(entries));
    changed(); render();
    deletedToast(gone.name, () => { if (undo()) later(adopt); });
  }
});

function npcClick(b, act) {
  if (act === 'add-npc') {
    const name = uniqueNpc('New NPC');
    gmEntries.push({ kind: 'npc', name, value: '', notes: '' });
    setHarm(name, p => { p.push(...Array(Math.max(0, +b.dataset.harm || 0)).fill(0)); }); // harm boxes by NPC size
    setRow('faction', name, b.dataset.faction || '');
    gmChanged(); render();
  }
  if (act === 'add-tag' && b.dataset.tags.startsWith('npc-')) addNpcTag(+b.dataset.tags.slice(4));
  if (act === 'rm-tag' && b.dataset.tags.startsWith('npc-')) {
    const en = gmEntries[+b.dataset.tags.slice(4)];
    if (!en) return;
    const was = en.value;
    en.value = removeTag(was, +b.dataset.k);
    gmChanged(); render();
    deletedToast(splitTags(was)[+b.dataset.k], () => {
      const x = gmRow('npc', en.name);
      if (x) { x.value = was; gmChanged(); render(); }
    });
  }
  if (act === 'harm+' || act === 'harm-') { setHarm(b.dataset.name, p => (act === 'harm+' ? p.push(0) : p.pop())); gmChanged(); render(); }
  if (act === 'rm-npc' && armed(b)) {
    const gone = gmEntries[+b.dataset.ni];
    if (!gone || gone.kind !== 'npc') return;
    gmEntries = gmEntries.filter(x => !(['npc', 'track', 'faction'].includes(x.kind) && low(x.name) === low(gone.name)));
    // gone from here now, from the sheet in a few seconds unless undone (TabStore.hideGone)
    const undo = gmStore.hideGone(gmBase, toRows(gmEntries));
    gmChanged(); render();
    deletedToast(gone.name, () => { if (undo()) later(adoptGm); });
  }
}

// The crew's notes on an NPC (the NPCs tab's crew rows), saved as they type.
const saveCrew = debounce(t => {
  const name = t.dataset.crew;
  const next = npcStore.rows.filter(r => rowKey(r[0], r[1]) !== rowKey('crew', name));
  if (t.value.trim()) next.push(['crew', name, t.value, '']);
  npcStore.change(npcStore.rows, next);
}, 400);

main.addEventListener('keydown', e => {
  const m = e.target.id?.match(/^newtag-npc-(\d+)$/);
  if (e.key === 'Enter' && m && isGm()) { e.preventDefault(); addNpcTag(+m[1]); }
});

main.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'q') { query = t.value; search(); return; }
  if (t.dataset.crew && client.canEdit(NPCS_TAB)) { fitText([t], 70); saveCrew(t); return; }
  if (t.dataset.nf === 'notes' && isGm()) {
    const en = gmEntries[+t.dataset.ni];
    if (!en) return;
    en.notes = t.value;
    fitText([t], 70);
    gmChanged();
    return;
  }
  if (t.dataset.f === 'value' || t.dataset.f === 'notes') {
    entries[+t.dataset.i][t.dataset.f] = t.value;
    if (t.tagName === 'TEXTAREA') fitText([t], 70);
    changed();
  }
});
// An NPC's name is its rows' key (npc, track and faction move together); its faction applies at once.
function npcChange(t) {
  const en = gmEntries[+t.dataset.ni];
  if (!en || en.kind !== 'npc') return;
  if (t.dataset.nf === 'faction') { setRow('faction', en.name, t.value.trim()); gmChanged(); render(); return; }
  const v = t.value.trim();
  if (!v) { render(); return; }
  const nn = low(v) === low(en.name) ? v : uniqueNpc(v);
  for (const k of ['track', 'faction']) { const r = gmRow(k, en.name); if (r && !gmRow(k, nn)) r.name = nn; }
  en.name = nn;
  gmChanged(); render();
}

// Title and category are the row's key, so they apply when you leave the field.
main.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.nf === 'name' || t.dataset.nf === 'faction') { if (isGm()) npcChange(t); return; }
  if (t.dataset.f !== 'name' && t.dataset.f !== 'kind') return;
  const en = entries[+t.dataset.i];
  const v = t.value.trim();
  if (!v) { render(); return; }
  const was = en.name;
  if (t.dataset.f === 'name') en.name = unique(en.kind, v) === v || v.toLowerCase() === en.name.toLowerCase() ? v : unique(en.kind, v);
  else { en.name = entries.some(x => x !== en && x.kind.toLowerCase() === v.toLowerCase() && x.name.toLowerCase() === en.name.toLowerCase()) ? unique(v, en.name) : en.name; en.kind = v; }
  // The GM's NPCs in a renamed entry follow it.
  if (isGm() && en.name !== was) {
    let moved = false;
    for (const r of gmEntries) if (r.kind === 'faction' && low(r.value) === low(was)) { r.value = en.name; moved = true; }
    if (moved) gmChanged();
  }
  changed();
  render();
});

render();
client.watch('World', NPCS_TAB, 'GM'); // the crew can't read the GM tab: it stays empty for them
client.read([...RULE_TABS, ...client.watched]).catch(() => render());
client.startPolling();
