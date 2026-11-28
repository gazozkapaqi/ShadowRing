import * as THREE from 'three';
import { World } from './world.js';
import { FX } from './fx.js';
import { Game } from './game.js';
import { UI } from './ui.js';
import { AudioManager } from './audio.js';
import { HEROES, LEVELS } from './data.js';
import { loadModels } from './assets.js';

// ---------- kalıcı profil (Unity'deki PlayerProfile'ın karşılığı) ----------
const KEY = 'golgehalka_web_v1';
const coarse = matchMedia('(pointer: coarse)').matches;
const profile = Object.assign(
  { unlocked: 1, stars: [], lang: (navigator.language || 'en').startsWith('tr') ? 'tr' : 'en', quality: coarse ? 'medium' : 'high' },
  JSON.parse(localStorage.getItem(KEY) || '{}'));
const save = () => localStorage.setItem(KEY, JSON.stringify(profile));
const params = new URLSearchParams(location.search);
if (params.get('q')) profile.quality = params.get('q');

const MODELS = [
  ...HEROES.flatMap(h => [h.id, h.id + '_attack']),
  'void_spawn', 'wolfrider', 'bloodclaw', 'sky_terror', 'stone_behemoth', 'shroud_king', 'molgroth', 'malketh', 'morwen', 'zarok',
  'tier1_base', 'tier2_base', 'tier3_base', 'act1_watchtower', 'act2_gate', 'act3_rocks', 'act3_spire',
];

const isNative = !!window.Capacitor;

/** Telefonda: tam ekran + yatay kilit (tarayıcı izin verirse). Uygulama kabuğunda bunu yerel taraf yapar. */
function goFullscreen() {
  if (!coarse || isNative) return;
  const el = document.documentElement;
  const req = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!document.fullscreenElement && req) {
    Promise.resolve(req.call(el, { navigationUI: 'hide' })).then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
  }
}

// Çevrimdışı açılış için service worker (yalnızca yayınlanmış web sürümünde)
if ('serviceWorker' in navigator && import.meta.env.PROD && !isNative && location.protocol === 'https:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
document.documentElement.classList.toggle('touch', coarse);

async function boot() {
  const canvas = document.getElementById('game');
  const ui = new UI(profile, save);
  await ui.setLang(profile.lang);
  const loadText = document.getElementById('load-text'), loadFill = document.getElementById('load-fill');
  loadText.textContent = ui.t('web.loading');

  const world = new World(canvas, profile.quality);
  await Promise.all([
    loadModels(MODELS, (d, n) => { loadFill.style.width = (d / n * 100).toFixed(0) + '%'; }),
    world.init(),
    document.fonts?.load('20px Cinzel').catch(() => {}),
  ]);
  world.resize();
  const fx = new FX(world.scene);
  const audio = new AudioManager();
  const game = new Game(world, fx, audio, ui);

  let speed = 1, paused = false, inMenu = true;
  const actions = {
    play(index) {
      goFullscreen();
      inMenu = false; paused = false;
      world.controls.autoRotate = false;
      game.startLevel(index, false);
      ui.cache = {}; ui.setSpeed(1); ui.show('hud');
    },
    menu() {
      inMenu = true; paused = false; speed = 1;
      game.startLevel(Math.min(profile.unlocked, LEVELS.length) - 1, true);
      world.controls.autoRotate = true; world.controls.autoRotateSpeed = 0.35;
      // sinematik alçak açı
      world.camera.position.set(-13, 9.5, 19); world.controls.target.set(0, 0, -0.5); world.controls.update();
      ui.show('menu');
    },
    pause(p) { if (inMenu) return; paused = p; ui.show(p ? 'pause' : 'hud'); },
    setSpeed(s) { speed = s; },
    setQuality(q) { profile.quality = q; save(); world.setQuality(q); fx.setViewport(world.viewH, world.camera.fov); },
    won(index, stars) {
      profile.stars[index] = Math.max(profile.stars[index] || 0, stars);
      profile.unlocked = Math.max(profile.unlocked, Math.min(LEVELS.length, index + 2));
      save();
    },
    resetProgress() { profile.unlocked = 1; profile.stars = []; save(); },
  };

  // Kahraman portreleri (ortam ışığı hazır olsun diye ilk bölüm kurulduktan sonra)
  game.startLevel(0, true);
  const portraits = {};
  for (const h of HEROES) portraits[h.id] = world.portrait(h.id);
  ui.build(game, world, audio, actions, portraits);
  actions.menu();
  fx.setViewport(world.viewH, world.camera.fov);
  document.getElementById('loading').classList.add('done');
  setTimeout(() => document.getElementById('loading').remove(), 900);

  // ---------- girdi ----------
  const ndc = new THREE.Vector2();
  let down = null, hoverDirty = false;
  const toNdc = e => { const r = canvas.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); };
  canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, b: e.button, t: performance.now() }; });
  canvas.addEventListener('pointerup', e => {
    if (!down || down.b !== 0 || inMenu || paused) { down = null; return; }
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    if (moved < 7 && performance.now() - down.t < 600) { toNdc(e); game.click(ndc); }
    down = null;
  });
  canvas.addEventListener('pointermove', e => { toNdc(e); hoverDirty = e.pointerType === 'mouse'; });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  window.addEventListener('keydown', e => {
    if (inMenu) return;
    if (e.code === 'Space') { e.preventDefault(); game.startNextWave(); }
    else if (e.code === 'Escape') { if (game.selectedNode || game.selectedHero) { game.selectedHero = null; game.select(null); } else actions.pause(!paused); }
    else if (e.code === 'KeyP') actions.pause(!paused);
    else if (e.code === 'KeyU' && game.selectedTower) game.upgrade(game.selectedTower);
    else if (/^Digit[1-9]$/.test(e.code)) game.setHero(HEROES[+e.code.slice(5) - 1].id);
  });
  window.addEventListener('resize', () => { world.resize(); fx.setViewport(world.viewH, world.camera.fov); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && !inMenu && game.state === 'wave') actions.pause(true);
    // uygulama arka plana geçince müzik sussun
    if (document.hidden) audio.music.pause(); else if (!audio.muted && audio.ctx) audio.music.play().catch(() => {});
  });

  // ---------- döngü ----------
  let lastT = performance.now();
  let real = 0, fpsT = 0, fpsN = 0, lastDrop = 0;
  function frame() {
    requestAnimationFrame(frame);
    const now = performance.now(), dtReal = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    real += dtReal;
    if (!paused) {
      const steps = inMenu ? 1 : speed;
      for (let i = 0; i < steps; i++) { game.update(dtReal); fx.update(dtReal); }
    }
    if (hoverDirty && !inMenu && !paused) { hoverDirty = false; canvas.style.cursor = game.hover(ndc) ? 'pointer' : ''; }
    world.update(dtReal, real);
    game.frame(real);
    ui.sync(game, dtReal);
    world.render();
    // otomatik kalite: kare hızı uzun süre düşükse bir kademe indir
    fpsT += dtReal; fpsN++;
    if (fpsT >= 4) {
      const fps = fpsN / fpsT; fpsT = 0; fpsN = 0;
      if (fps < (coarse ? 28 : 24) && real - lastDrop > 10 && real > 8 && profile.quality !== 'low' && !params.get('q')) {
        lastDrop = real;
        const q = profile.quality === 'high' ? 'medium' : 'low';
        actions.setQuality(q);
        const sel = document.getElementById('m-quality'); if (sel) sel.value = q;
      }
    }
  }
  frame();
  window.__game = { game, world, ui, actions, fx };
}

boot().catch(err => {
  console.error(err);
  const t = document.getElementById('load-text');
  if (t) t.textContent = 'Error: ' + err.message;
});
