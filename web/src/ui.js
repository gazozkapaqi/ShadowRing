import * as THREE from 'three';
import { HEROES, LEVELS, EXTRA_STRINGS } from './data.js';
import { BASE } from './assets.js';

const LANGS = [['tr', 'Türkçe'], ['en', 'English'], ['de', 'Deutsch'], ['ru', 'Русский'], ['zh-Hans', '中文'], ['hi', 'हिन्दी'], ['ar', 'العربية']];
const $ = (sel, root = document) => root.querySelector(sel);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const V = new THREE.Vector3();

export class UI {
  constructor(profile, save) {
    this.profile = profile; this.save = save;
    this.strings = {}; this.fallback = {};
    this.root = $('#ui');
    this.cache = {};
    this.floats = [];
  }

  // ---------- dil ----------
  async setLang(lang) {
    const load = l => fetch(`${BASE}locales/${l}.json`).then(r => r.json()).then(j => j).catch(() => ({ strings: {} }));
    const [cur, en] = await Promise.all([load(lang), this.fallback.loaded ? { strings: this.fallback } : load('en')]);
    this.fallback = Object.assign(en.strings, { loaded: true });
    this.strings = cur.strings || {};
    this.lang = lang;
    document.documentElement.lang = lang;
    document.documentElement.dir = cur.direction === 'rtl' ? 'rtl' : 'ltr';
    this.profile.lang = lang; this.save();
    this.relabel();
  }
  t(key) {
    return this.strings[key] ?? EXTRA_STRINGS[this.lang]?.[key] ?? EXTRA_STRINGS.en[key] ?? this.fallback[key] ?? key;
  }
  relabel() {
    for (const n of document.querySelectorAll('[data-t]')) n.textContent = this.t(n.dataset.t);
    document.title = this.t('game.title');
    if (this.game) { this.buildHeroBar(); this.buildLevels(); this.onSelection(this.game); this.cache = {}; }
  }

  // ---------- kurulum ----------
  build(game, world, audio, actions, portraits) {
    this.game = game; this.world = world; this.audio = audio; this.actions = actions; this.portraits = portraits;
    this.root.innerHTML = `
      <div id="menu" class="screen">
        <div class="menu-card">
          <h1 class="title">Gölgehalka</h1>
          <div class="subtitle" data-t="web.tagline"></div>
          <button class="btn big primary" id="m-play" data-t="menu.play"></button>
          <button class="btn big" id="m-levels" data-t="web.levels"></button>
          <div class="row opts">
            <label><span data-t="settings.language"></span><select id="m-lang">${LANGS.map(([c, n]) => `<option value="${c}">${n}</option>`).join('')}</select></label>
            <label><span data-t="web.quality"></span><select id="m-quality">
              <option value="high" data-t="web.q.high"></option><option value="medium" data-t="web.q.medium"></option><option value="low" data-t="web.q.low"></option></select></label>
          </div>
          <div class="row">
            <button class="btn small" id="m-credits" data-t="web.credits"></button>
            <button class="btn small" id="m-reset" data-t="ui.reset_progress"></button>
          </div>
        </div>
      </div>
      <div id="levels" class="screen hidden"><div class="panel wide"><div class="level-grid" id="level-grid"></div>
        <button class="btn" id="l-back" data-t="ui.close"></button></div></div>
      <div id="credits" class="screen hidden"><div class="panel"><h2 data-t="web.credits"></h2>
        <p><b>Umut KINIK</b> — Gölgehalka: The Sundered Realm</p>
        <p>Music: “Heroic Age” — Kevin MacLeod (incompetech.com), CC BY 4.0</p>
        <p>3D models: Meshy AI · Textures: Poly Haven (CC0) · Fonts: Cinzel (OFL)</p>
        <p>Engine: three.js</p>
        <button class="btn" id="c-back" data-t="ui.close"></button></div></div>
      <div id="hud" class="hidden">
        <div class="topbar">
          <div class="stat gold"><i class="ic coin"></i><b id="h-gold">0</b></div>
          <div class="stat lives"><i class="ic heart"></i><b id="h-lives">20</b></div>
          <div class="stat"><span data-t="hud.wave"></span> <b id="h-wave">0/0</b></div>
          <div class="stat level" id="h-level"></div>
          <div class="spacer"></div>
          <div class="seg" id="h-speed"><button data-s="1" class="on">1×</button><button data-s="2">2×</button><button data-s="3">3×</button></div>
          <button class="btn icon" id="h-sound" title="Sound">♪</button>
          <button class="btn icon" id="h-pause" title="Pause">❚❚</button>
        </div>
        <div id="boss" class="hidden"><div class="boss-name" id="boss-name"></div><div class="boss-bar"><div id="boss-fill"></div></div></div>
        <div id="banner"></div>
        <div id="toasts"></div>
        <div id="tower" class="panel side hidden"></div>
        <div class="bottombar">
          <button class="btn primary wave" id="h-next"><span data-t="hud.next_wave"></span><small id="h-next-info"></small></button>
          <div class="heroes" id="heroes"></div>
        </div>
        <div id="hint"></div>
      </div>
      <div id="pause" class="screen hidden"><div class="panel"><h2 data-t="hud.pause"></h2>
        <button class="btn big primary" id="p-resume" data-t="web.resume"></button>
        <button class="btn big" id="p-retry" data-t="web.retry"></button>
        <button class="btn big" id="p-menu" data-t="web.menu"></button></div></div>
      <div id="result" class="screen hidden"><div class="panel"><h1 id="r-title"></h1><div id="r-stars"></div><p id="r-note"></p>
        <button class="btn big primary" id="r-main"></button>
        <button class="btn big" id="r-menu" data-t="web.menu"></button></div></div>
      <div id="floats"></div>`;

    $('#m-lang').value = this.lang; $('#m-quality').value = this.profile.quality;
    $('#m-play').onclick = () => actions.play(Math.min(this.profile.unlocked, LEVELS.length) - 1);
    $('#m-levels').onclick = () => this.show('levels');
    $('#l-back').onclick = () => this.show('menu');
    $('#m-credits').onclick = () => this.show('credits');
    $('#c-back').onclick = () => this.show('menu');
    $('#m-reset').onclick = () => { if (confirm(this.t('ui.reset_progress') + '?')) { actions.resetProgress(); this.buildLevels(); } };
    $('#m-lang').onchange = e => this.setLang(e.target.value);
    $('#m-quality').onchange = e => actions.setQuality(e.target.value);
    $('#h-next').onclick = () => game.startNextWave();
    $('#h-pause').onclick = () => actions.pause(true);
    $('#p-resume').onclick = () => actions.pause(false);
    $('#p-retry').onclick = () => { actions.pause(false); actions.play(game.levelIndex); };
    $('#p-menu').onclick = () => { actions.pause(false); actions.menu(); };
    $('#r-menu').onclick = () => actions.menu();
    $('#h-sound').onclick = () => { audio.setMuted(!audio.muted); $('#h-sound').classList.toggle('off', audio.muted); };
    $('#h-sound').classList.toggle('off', audio.muted);
    for (const b of document.querySelectorAll('#h-speed button')) b.onclick = () => this.setSpeed(+b.dataset.s);
    for (const b of document.querySelectorAll('.btn')) b.addEventListener('click', () => audio.play('click', 0.5));
    this.buildHeroBar(); this.buildLevels(); this.relabel();
  }

  setSpeed(s) {
    this.actions.setSpeed(s);
    for (const b of document.querySelectorAll('#h-speed button')) b.classList.toggle('on', +b.dataset.s === s);
  }

  show(name) {
    for (const id of ['menu', 'levels', 'credits', 'pause', 'result']) $('#' + id).classList.toggle('hidden', id !== name);
    $('#hud').classList.toggle('hidden', !(name === 'hud' || name === 'pause' || name === 'result'));
    if (name === 'levels') this.buildLevels();
  }

  buildHeroBar() {
    const box = $('#heroes'); box.innerHTML = '';
    this.heroBtns = {};
    HEROES.forEach((h, i) => {
      const b = el('button', 'hero', `<img src="${this.portraits[h.id] || ''}" alt=""><span class="hn">${this.t('hero.' + h.id)}</span><span class="hc"><i class="ic coin"></i>${h.tiers[0].cost}</span><kbd>${i + 1}</kbd>`);
      b.onclick = () => { this.audio.play('click', 0.5); this.game.setHero(h.id); };
      b.onmouseenter = () => this.hint(`<b>${this.t('hero.' + h.id)}</b> — ${this.t('role.' + h.id)} · ${this.t('stat.damage')} ${h.tiers[0].damage} · ${this.t('stat.range')} ${h.tiers[0].range} · ${this.t('stat.rate')} ${h.tiers[0].fireRate}`);
      b.onmouseleave = () => this.hint('');
      box.appendChild(b); this.heroBtns[h.id] = b;
    });
  }

  buildLevels() {
    const grid = $('#level-grid'); if (!grid) return;
    grid.innerHTML = '';
    for (let a = 0; a < 3; a++) {
      grid.appendChild(el('h3', 'act', this.t(`campaign.act${a + 1}.title`)));
      const row = el('div', 'act-row');
      for (let i = a * 6; i < a * 6 + 6; i++) {
        const locked = i + 1 > this.profile.unlocked, s = this.profile.stars[i] || 0;
        const c = el('button', 'level-card' + (locked ? ' locked' : ''), `<b>${i + 1}</b><span>${locked ? '🔒' : '★'.repeat(s) + '☆'.repeat(3 - s)}</span>`);
        if (!locked) c.onclick = () => this.actions.play(i);
        row.appendChild(c);
      }
      grid.appendChild(row);
    }
  }

  hint(html) { this.hintOverride = html; }

  // ---------- oyun geri bildirimleri ----------
  toast(keyOrText, cls = '', secs = 2.2, raw = false) {
    const t = el('div', 'toast ' + cls, raw ? keyOrText : this.t(keyOrText));
    $('#toasts').appendChild(t);
    setTimeout(() => t.classList.add('out'), secs * 1000);
    setTimeout(() => t.remove(), secs * 1000 + 400);
  }
  banner(key, boss) {
    const b = $('#banner');
    b.textContent = this.t(key); b.className = boss ? 'show boss' : 'show';
    clearTimeout(this.bannerT); this.bannerT = setTimeout(() => { b.className = ''; }, 2200);
  }
  floatText(world, text, cls) {
    if (this.floats.length > 40) return;
    const n = el('div', 'float ' + cls, text);
    $('#floats').appendChild(n);
    this.floats.push({ n, p: world.clone(), t: 0 });
  }

  onSelection(g) {
    if (!this.heroBtns) return;
    for (const h of HEROES) this.heroBtns[h.id]?.classList.toggle('sel', g.selectedHero === h);
    const box = $('#tower'), tw = g.selectedTower;
    box.classList.toggle('hidden', !tw);
    if (!tw) return;
    const h = tw.hero, st = tw.stats, nx = tw.canUpgrade ? h.tiers[tw.tier + 1] : null;
    const row = (k, a, b) => `<tr><td>${this.t(k)}</td><td>${a}</td><td class="up">${b != null && b !== a ? '→ ' + b : ''}</td></tr>`;
    box.innerHTML = `<div class="tw-head"><img src="${this.portraits[h.id] || ''}" alt=""><div><h3>${this.t('hero.' + h.id)}</h3>
      <div class="tier">${this.t('web.tier')} ${'◆'.repeat(tw.tier + 1)}${'◇'.repeat(2 - tw.tier)}</div></div></div>
      <p class="role">${this.t('role.' + h.id)}</p>
      <table>${row('stat.damage', st.damage, nx?.damage)}${row('stat.range', st.range, nx?.range)}${row('stat.rate', st.fireRate, nx?.fireRate)}</table>
      <button class="btn primary" id="tw-up" ${nx ? '' : 'disabled'}>${nx ? `${this.t('shop.upgrade')} <i class="ic coin"></i>${nx.cost}` : this.t('web.max')}</button>
      <button class="btn" id="tw-sell">${this.t('shop.sell')} <i class="ic coin"></i>+${tw.refund}</button>`;
    $('#tw-up').onclick = () => g.upgrade(tw);
    $('#tw-sell').onclick = () => g.sell(tw);
    this.cache.up = null;
  }

  result(g, victory) {
    this.setSpeed(1);
    const last = g.levelIndex === LEVELS.length - 1;
    if (victory) this.actions.won(g.levelIndex, g.stars);
    setTimeout(() => {
      $('#r-title').textContent = this.t(victory ? 'game.victory' : 'game.defeat');
      $('#r-title').className = victory ? 'win' : 'lose';
      $('#r-stars').textContent = victory ? '★'.repeat(g.stars) + '☆'.repeat(3 - g.stars) : '';
      $('#r-note').textContent = victory ? (last ? this.t('web.campaign_done') : this.t('game.level_complete')) : '';
      const b = $('#r-main');
      if (victory && !last) { b.textContent = this.t('web.next_level'); b.onclick = () => this.actions.play(g.levelIndex + 1); }
      else if (victory) { b.textContent = this.t('web.menu'); b.onclick = () => this.actions.menu(); }
      else { b.textContent = this.t('web.retry'); b.onclick = () => this.actions.play(g.levelIndex); }
      this.show('result');
    }, victory ? 1400 : 900);
  }

  set(id, v) { if (this.cache[id] !== v) { this.cache[id] = v; $('#' + id).textContent = v; } }

  /** Her karede: yalnızca değişen değerleri DOM'a yazar. */
  sync(g, dt) {
    if (g.demo) return;
    this.set('h-gold', g.gold); this.set('h-lives', g.lives);
    this.set('h-wave', `${Math.min(g.wave + (g.state === 'wave' ? 1 : 0), g.level.waves.length)}/${g.level.waves.length}`);
    this.set('h-level', `${this.t('web.level')} ${g.level.no} · ${this.t(`campaign.act${g.level.act + 1}.title`)}`);
    const canWave = (g.state === 'preparing' || g.state === 'between') && g.wave < g.level.waves.length;
    if (this.cache.canWave !== canWave) { this.cache.canWave = canWave; $('#h-next').disabled = !canWave; $('#h-next').classList.toggle('pulse', canWave); }
    if (canWave) {
      const w = g.level.waves[g.wave], counts = {};
      for (const e of w.entries) counts[e.enemy] = (counts[e.enemy] || 0) + e.count;
      this.set('h-next-info', Object.entries(counts).map(([id, n]) => `${n}× ${this.t('enemy.' + id)}`).join(' · '));
    } else this.set('h-next-info', '');
    for (const h of HEROES) {
      const dis = g.gold < h.tiers[0].cost, k = 'dis_' + h.id;
      if (this.cache[k] !== dis) { this.cache[k] = dis; this.heroBtns[h.id].classList.toggle('poor', dis); }
    }
    if (g.selectedTower) {
      const can = g.selectedTower.canUpgrade && g.gold >= g.selectedTower.upgradeCost;
      if (this.cache.up !== can) { this.cache.up = can; const b = $('#tw-up'); if (b && g.selectedTower.canUpgrade) b.classList.toggle('poor', !can); }
    }
    const boss = g.boss && g.boss.alive ? g.boss : null;
    if (this.cache.boss !== boss) { this.cache.boss = boss; $('#boss').classList.toggle('hidden', !boss); if (boss) $('#boss-name').textContent = this.t('enemy.' + boss.def.id); }
    if (boss) $('#boss-fill').style.width = Math.max(0, boss.hp / boss.maxHp * 100).toFixed(1) + '%';
    let hint = this.hintOverride;
    if (!hint) hint = g.selectedHero || (g.selectedNode && !g.selectedNode.tower) ? this.t('game.tap_to_place') : g.towers.length === 0 ? this.t('web.pick_hero') : this.t(document.documentElement.classList.contains('touch') ? 'web.controls_touch' : 'web.controls');
    if (this.cache.hint !== hint) { this.cache.hint = hint; $('#hint').innerHTML = hint; }
    // dünya konumuna bağlı uçan yazılar (+altın, kritik)
    const cam = this.world.camera, w = window.innerWidth, h = window.innerHeight;
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i]; f.t += dt;
      if (f.t > 1) { f.n.remove(); this.floats.splice(i, 1); continue; }
      V.copy(f.p).project(cam);
      f.n.style.transform = `translate(${((V.x + 1) / 2 * w).toFixed(1)}px, ${((1 - V.y) / 2 * h - f.t * 46).toFixed(1)}px) translate(-50%, -50%)`;
      f.n.style.opacity = Math.min(1, (1 - f.t) * 2.5);
    }
  }
}
