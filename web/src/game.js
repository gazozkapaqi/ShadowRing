import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HEROES, HERO_BY_ID, ENEMIES, LEVELS } from './data.js';
import { instantiate, getModel } from './assets.js';

const V = new THREE.Vector3(), V2 = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const ARMORED = { physical: true };

function disposeSkinned(obj) { obj.traverse(o => { if (o.isSkinnedMesh) o.skeleton.dispose(); }); }

/** Yürüyüş klibindeki kök ilerlemesini (x/z) sabitle — model yerinde yürüsün, yolu kod sürsün. */
const inPlaceCache = new Map();
function inPlace(clip) {
  if (inPlaceCache.has(clip)) return inPlaceCache.get(clip);
  const c = clip.clone();
  for (const t of c.tracks) {
    if (!t.name.endsWith('.position')) continue;
    for (let i = 3; i < t.values.length; i += 3) { t.values[i] = t.values[0]; t.values[i + 2] = t.values[2]; }
  }
  inPlaceCache.set(clip, c);
  return c;
}

// ---------- mermi görselleri (paylaşılan geometri/malzeme) ----------
function colored(geo, hex) {
  const g = geo.index ? geo.toNonIndexed() : geo, c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.deleteAttribute('uv');
  return g;
}
function shaftGeo(len, r, tipLen, tipR, wood, steel, fletch) {
  const parts = [];
  const s = new THREE.CylinderGeometry(r, r, len, 6); s.rotateX(Math.PI / 2); parts.push(colored(s, wood));
  const t = new THREE.ConeGeometry(tipR, tipLen, 6); t.rotateX(Math.PI / 2); t.translate(0, 0, len / 2 + tipLen / 2); parts.push(colored(t, steel));
  if (fletch) for (let i = 0; i < 3; i++) {
    const f = new THREE.BoxGeometry(0.004, 0.07, 0.14); f.translate(0, 0.04, -len / 2 + 0.08); f.rotateZ(i * 2.094); parts.push(colored(f, fletch));
  }
  return mergeGeometries(parts);
}
function axeGeo() {
  const h = new THREE.CylinderGeometry(0.025, 0.03, 0.6, 6);
  const b = new THREE.CylinderGeometry(0.22, 0.22, 0.035, 12, 1, false, -0.9, 1.8); b.rotateX(Math.PI / 2); b.translate(0.05, 0.2, 0);
  return mergeGeometries([colored(h, 0x4a3320), colored(b, 0xb9bcc6)]);
}
function slashGeo() {
  const g = new THREE.RingGeometry(0.55, 0.8, 20, 1, -0.9, 1.8); g.rotateX(-Math.PI / 2); g.rotateY(Math.PI / 2 + Math.PI); // yay +Z'ye bakar
  return g;
}
let PROJ = null;
function projAssets() {
  if (PROJ) return PROJ;
  const std = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.5 });
  const glow = hex => { const c = new THREE.Color(hex); return new THREE.MeshBasicMaterial({ color: c.multiplyScalar(3.2) }); };
  PROJ = {
    arrow: { geo: shaftGeo(0.75, 0.014, 0.09, 0.03, 0x6b4a2a, 0x9aa0aa, 0xe8e2d0), mat: std, arc: 0.11 },
    spear: { geo: shaftGeo(1.3, 0.024, 0.22, 0.05, 0x5a3d22, 0xb5b8c0, null), mat: std, arc: 0.08 },
    dagger: { geo: shaftGeo(0.16, 0.02, 0.26, 0.035, 0x2a2222, 0xcfd6e2, null), mat: std, arc: 0.04, spin: 22 },
    axe: { geo: axeGeo(), mat: std, arc: 0.1, spin: 16 },
    stone: { geo: new THREE.IcosahedronGeometry(0.085, 1), mat: new THREE.MeshStandardMaterial({ color: 0x77736a, roughness: 0.9 }), arc: 0.22 },
    bolt: { geo: new THREE.SphereGeometry(0.13, 12, 8), glow: true, arc: 0 },
    poison: { geo: new THREE.SphereGeometry(0.11, 12, 8), glow: true, arc: 0.06 },
    slash: { geo: slashGeo(), glow: true, arc: 0, double: true },
    glowMat: new Map(),
    glowFor(hex, double) {
      const k = hex + (double ? 'd' : '');
      if (!this.glowMat.has(k)) { const m = glow(hex); if (double) { m.side = THREE.DoubleSide; m.transparent = true; m.opacity = 0.85; m.depthWrite = false; } this.glowMat.set(k, m); }
      return this.glowMat.get(k);
    },
  };
  return PROJ;
}

// ---------- can çubuğu ----------
const hpMatBg = new THREE.SpriteMaterial({ color: 0x0c0a10, depthTest: false, transparent: true, opacity: 0.85, toneMapped: false });
const hpMats = { red: 0xd93a2e, boss: 0xc8261e };
function hpFillMat(boss) { return new THREE.SpriteMaterial({ color: boss ? hpMats.boss : hpMats.red, depthTest: false, toneMapped: false }); }

class Enemy {
  constructor(game, def, hpScale = 1) {
    this.game = game; this.def = def;
    this.maxHp = def.hp * hpScale; this.hp = this.maxHp;
    this.dist = 0; this.alive = true; this.seg = { seg: 0 };
    this.lateral = def.boss ? 0 : (Math.random() - 0.5) * 0.8;
    this.slowT = 0; this.slowF = 1; this.poison = 0; this.poisonT = 0; this.poisonTick = 0;
    this.phase = Math.random() * 6.28; this.spawnT = 0; this.stepT = 0;
    this.pos = new THREE.Vector3();
    const root = this.obj = def.wide ? instantiate(def.id, { maxDim: def.size }) : instantiate(def.id, { height: def.size });
    this.inner = root.userData.inner; this.innerY = this.inner.position.y;
    this.height = root.userData.height; this.radius = root.userData.radius;
    const m = getModel(def.id);
    if (m.animations.length) {
      this.mixer = new THREE.AnimationMixer(this.inner);
      const a = this.mixer.clipAction(inPlace(m.animations[0]));
      a.timeScale = THREE.MathUtils.clamp(def.speed / 1.6, 0.6, 1.3) * (0.95 + Math.random() * 0.15);
      a.play();
    }
    this.heavy = def.boss && def.speed < 1.3 && !this.mixer;
    // can çubuğu
    this.barW = def.boss ? 2.4 : 0.95;
    this.bar = new THREE.Sprite(hpMatBg); this.bar.scale.set(this.barW + 0.08, 0.17, 1);
    this.fill = new THREE.Sprite(hpFillMat(def.boss)); this.fill.center.set(0, 0.5);
    this.bar.renderOrder = 30; this.fill.renderOrder = 31;
    this.bar.visible = this.fill.visible = false;
    game.hud3d.add(this.bar, this.fill);
    game.world.scene.add(root);
    this.place(0);
    root.scale.setScalar(0.01);
  }

  center(out) { return out.copy(this.pos).setY(this.pos.y + this.height * 0.55); }

  place(dt) {
    const g = this.game, s = g.world.path.sample(this.dist, this.seg);
    const x = s.x - s.dz * this.lateral, z = s.z + s.dx * this.lateral;
    const fly = this.def.flying ? 2.5 + Math.sin(g.time * 2.1 + this.phase) * 0.35 : 0;
    this.pos.set(x, g.world.heightAt(x, z) + fly, z);
    this.obj.position.copy(this.pos);
    const want = Math.atan2(s.dx, s.dz);
    let d = want - this.obj.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
    this.obj.rotation.y += d * Math.min(1, dt * 9 || 1);
  }

  update(dt) {
    const g = this.game, def = this.def;
    // durum etkileri
    if (this.slowT > 0) { this.slowT -= dt; if (this.slowT <= 0) this.slowF = 1; }
    if (this.poison > 0) {
      this.poisonT -= dt; this.poisonTick -= dt;
      if (this.poisonTick <= 0) {
        this.poisonTick = 0.5;
        this.damage(this.poison * 3 * 0.5, 'poison');
        if (!this.alive) return;
        g.fx.puff(this.center(V), 0x55ff44, 0.22, 0.5, { rise: 0.8, intensity: 1.2 });
      }
      if (this.poisonT <= 0) this.poison = 0;
    }
    const sp = def.speed * this.slowF * (g.quakeT > 0 ? 0.35 : 1);
    this.dist += sp * dt;
    this.place(dt);
    if (this.spawnT < 1) { this.spawnT = Math.min(1, this.spawnT + dt * 2.6); this.obj.scale.setScalar(this.spawnT * (2 - this.spawnT)); }
    if (this.mixer) this.mixer.update(dt * (sp / def.speed));
    else {
      // iskeletsiz modeller: prosedürel yürüyüş (Unity sürümündeki salınımın karşılığı)
      const rate = this.heavy ? 2.4 : def.flying ? 3 : 4 + def.speed * 2.5;
      const t = g.time * rate * (sp / def.speed * 0.7 + 0.3) + this.phase, inner = this.inner;
      if (def.flying) { inner.rotation.z = Math.sin(t * 0.6) * 0.22; inner.rotation.x = Math.sin(t * 0.45) * 0.1; }
      else {
        inner.rotation.z = Math.sin(t) * (this.heavy ? 0.075 : 0.1);
        inner.rotation.x = this.heavy ? Math.sin(t * 0.5) * 0.05 : 0.06;
        inner.position.y = this.innerY + Math.abs(Math.sin(t)) * (this.heavy ? 0.16 : 0.08) * (this.height / 1.6);
        if (this.heavy) {
          this.stepT -= dt;
          if (this.stepT <= 0) { this.stepT = Math.PI / rate; g.fx.burst(V.copy(this.pos).setY(this.pos.y + 0.15), 0x8c7f66, { count: 7, speed: 1.4, size: 0.5, life: 0.8, gravity: -0.2, smoke: true, alpha: 0.5 }); g.world.shake = Math.max(g.world.shake, 0.08); }
        }
      }
    }
    if (this.slowT > 0 && Math.random() < dt * 6) g.fx.puff(this.center(V), 0xbfe6ff, 0.14, 0.4, { rise: -0.3, intensity: 1.1 });
    if (this.dist >= g.world.path.length) g.leak(this);
  }

  updateBar(right) {
    if (!this.bar.visible) return;
    const y = this.pos.y + this.height + (this.def.flying ? 0.5 : 0.3);
    this.bar.position.set(this.pos.x, y, this.pos.z);
    const k = Math.max(0, this.hp / this.maxHp);
    this.fill.scale.set(this.barW * k, 0.1, 1);
    this.fill.position.set(this.pos.x - right.x * this.barW / 2, y - right.y * this.barW / 2, this.pos.z - right.z * this.barW / 2);
  }

  damage(amount, type, pen = 0) {
    if (!this.alive) return;
    const armor = ARMORED[type] ? this.def.armor * (1 - pen) : 0;
    this.hp -= amount * (1 - armor);
    if (this.hp < this.maxHp * 0.999) this.bar.visible = this.fill.visible = true;
    if (this.hp <= 0) this.game.kill(this);
  }

  dispose() {
    this.game.hud3d.remove(this.bar, this.fill);
    this.fill.material.dispose();
    this.game.world.scene.remove(this.obj);
    disposeSkinned(this.obj);
  }
}

class Tower {
  constructor(game, node, hero) {
    this.game = game; this.node = node; this.hero = hero;
    this.tier = 0; this.spent = hero.tiers[0].cost; this.cd = 0.3; this.buff = 1; this.idleT = 0; this.attacking = false;
    this.group = new THREE.Group();
    this.group.position.set(node.x, game.world.heightAt(node.x, node.z) - 0.1, node.z);
    this.heroObj = instantiate(hero.id);
    this.heroObj.rotation.y = Math.random() * 6.28;
    this.group.add(this.heroObj);
    const m = getModel(hero.id), atk = getModel(hero.id + '_attack');
    this.mixer = new THREE.AnimationMixer(this.heroObj.userData.inner);
    this.idle = this.mixer.clipAction(m.animations[0]); this.idle.play();
    this.mixer.update(Math.random() * 3);
    if (atk && atk.animations[0]) { this.attack = this.mixer.clipAction(atk.animations[0]); this.attack.setEffectiveWeight(0); this.attack.play(); }
    this.setPlatform();
    game.world.scene.add(this.group);
    this.pos = new THREE.Vector3(node.x, this.group.position.y, node.z);
  }
  get stats() { return this.hero.tiers[this.tier]; }
  get canUpgrade() { return this.tier < 2; }
  get upgradeCost() { return this.canUpgrade ? this.hero.tiers[this.tier + 1].cost : 0; }
  get refund() { return Math.round(this.spent * 0.6); }

  setPlatform() {
    if (this.platform) this.group.remove(this.platform);
    const name = `tier${this.tier + 1}_base`;
    this.platform = instantiate(name, { maxDim: 1.55 });
    this.group.add(this.platform);
    this.heroObj.position.y = this.game.platformTop(name);
    this.muzzleY = this.heroObj.position.y + this.heroObj.userData.height * 0.72;
  }

  update(dt) {
    const g = this.game, st = this.stats;
    this.cd -= dt;
    // en ilerideki hedef ("First" önceliği)
    let best = null, bestD = -1;
    const r2 = st.range * st.range;
    for (const e of g.enemies) {
      if (e.def.flying && !this.hero.canTargetFlying) continue;
      const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z;
      if (dx * dx + dz * dz > r2) continue;
      if (e.dist > bestD) { bestD = e.dist; best = e; }
    }
    if (best) {
      this.idleT = 0.7;
      const want = Math.atan2(best.pos.x - this.pos.x, best.pos.z - this.pos.z);
      let d = want - this.heroObj.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
      this.heroObj.rotation.y += d * Math.min(1, dt * 10);
      if (this.cd <= 0) { this.cd = 1 / st.fireRate; g.fire(this, best); }
    } else this.idleT -= dt;
    // idle ↔ saldırı geçişi
    if (this.attack) {
      const w = this.attack.getEffectiveWeight(), target = this.idleT > 0 ? 1 : 0, nw = w + Math.sign(target - w) * Math.min(Math.abs(target - w), dt * 6);
      this.attack.setEffectiveWeight(nw); this.idle.setEffectiveWeight(1 - nw);
      this.attack.timeScale = 1.5;
    }
    this.mixer.update(dt);
  }

  dispose() { this.game.world.scene.remove(this.group); disposeSkinned(this.group); }
}

export class Game {
  constructor(world, fx, audio, ui) {
    this.world = world; this.fx = fx; this.audio = audio; this.ui = ui;
    this.hud3d = new THREE.Group(); world.scene.add(this.hud3d);
    this.enemies = []; this.dying = []; this.towers = []; this.projectiles = []; this.nodes = []; this.tasks = []; this.runners = [];
    this.pick = []; this.pickGeo = new THREE.CylinderGeometry(0.95, 0.95, 2.8, 10); this.pickGeo.translate(0, 1.2, 0);
    this.pickMat = new THREE.MeshBasicMaterial();
    this.ray = new THREE.Raycaster();
    this.time = 0; this.state = 'idle'; this.gold = 0; this.lives = 0; this.wave = 0; this.level = null;
    this.selectedHero = null; this.selectedNode = null; this.selectedTower = null; this.hoverNode = null;
    this.quakeT = 0; this.eventT = 40; this.eventBusy = false; this.boss = null; this.tops = {};
    this.bolts = [];
    // seçim/menzil halkaları
    this.ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.7, 0.6), transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
    this.rangeRing = new THREE.Mesh(new THREE.BufferGeometry(), this.ringMat); this.rangeRing.visible = false; this.rangeRing.renderOrder = 5; this.rangeRing.frustumCulled = false;
    this.selRing = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.045, 6, 40), this.ringMat); this.selRing.rotation.x = Math.PI / 2; this.selRing.visible = false;
    this.hovRing = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.03, 6, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 1.4, 1.4), transparent: true, opacity: 0.6, depthWrite: false })); this.hovRing.rotation.x = Math.PI / 2; this.hovRing.visible = false;
    world.scene.add(this.rangeRing, this.selRing, this.hovRing);
    this.boltMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.5, 4, 6), transparent: true, depthWrite: false });
  }

  // ---------- bölüm ----------
  clear() {
    for (const e of [...this.enemies, ...this.dying]) e.dispose();
    for (const t of this.towers) t.dispose();
    for (const p of this.projectiles) this.world.scene.remove(p.mesh);
    for (const n of this.nodes) { this.world.scene.remove(n.visual); this.world.scene.remove(n.pick); }
    for (const b of this.bolts) { this.world.scene.remove(b.mesh); b.mesh.geometry.dispose(); }
    for (const r of this.runners) r.cleanup && r.cleanup();
    this.enemies = []; this.dying = []; this.towers = []; this.projectiles = []; this.nodes = []; this.tasks = []; this.runners = []; this.pick = []; this.bolts = [];
    this.fx.clear();
    this.select(null);
    this.selectedHero = null; this.boss = null; this.quakeT = 0; this.eventBusy = false;
  }

  startLevel(index, demo = false) {
    this.clear();
    const L = this.level = LEVELS[index];
    this.levelIndex = index; this.demo = demo;
    this.world.buildLevel(L);
    this.gold = L.startGold; this.lives = L.startLives; this.wave = 0; this.livesLost = 0;
    this.state = 'preparing'; this.spawnDone = true; this.time = 0;
    this.eventT = 28 + Math.random() * 27;
    for (const n of L.nodes) {
      const y = this.world.heightAt(n.x, n.z);
      const visual = instantiate('tier1_base', { maxDim: 1.3 });
      visual.position.set(n.x, y - 0.2, n.z);
      const pick = new THREE.Mesh(this.pickGeo, this.pickMat);
      pick.position.set(n.x, y, n.z); pick.visible = false;
      const node = { x: n.x, z: n.z, y, visual, pick, tower: null };
      pick.userData.node = node;
      this.world.scene.add(visual, pick);
      this.nodes.push(node); this.pick.push(pick);
    }
    this.world.scene.updateMatrixWorld(true);
    if (demo) this.setupDemo();
  }

  /** Ana menü arka planı: birkaç kule + sonsuz düşman akışı. */
  setupDemo() {
    const picks = ['faelyn', 'elwin', 'borin', 'sylwen', 'kael', 'ravox'];
    this.nodes.slice(0, 6).forEach((n, i) => this.placeTower(n, HERO_BY_ID[picks[i]], true));
    const loop = () => {
      if (!this.demo) return;
      const pool = ['void_spawn', 'void_spawn', 'void_spawn', 'wolfrider', 'bloodclaw'];
      this.spawn(pool[Math.floor(Math.random() * pool.length)]);
      this.after(0.9 + Math.random() * 1.2, loop);
    };
    this.after(0.5, loop);
    this.state = 'wave';
  }

  /** Platformun kahramanın basacağı üst yüzeyi (bayrak/sütun çıkıntılarını atlar). */
  platformTop(name) {
    if (this.tops[name] != null) return this.tops[name];
    const obj = instantiate(name, { maxDim: 1.55 }), h = obj.userData.height, hits = [];
    obj.updateMatrixWorld(true);
    for (const [ox, oz] of [[0, 0], [0.12, 0.1], [-0.1, 0.12], [0.1, -0.12], [-0.12, -0.1]]) {
      this.ray.set(V.set(ox, h + 1, oz), V2.set(0, -1, 0));
      const hit = this.ray.intersectObject(obj, true)[0];
      if (hit) hits.push(hit.point.y);
    }
    hits.sort((x, y) => x - y);
    return (this.tops[name] = hits.length ? hits[Math.floor(hits.length / 2)] : h * 0.6);
  }

  // ---------- zamanlayıcılar ----------
  after(delay, fn) { this.tasks.push({ t: this.time + delay, fn }); }
  run(fn, cleanup) { const r = { fn, cleanup }; this.runners.push(r); return r; }

  // ---------- ekonomi / inşa ----------
  canAfford(c) { return this.gold >= c; }
  placeTower(node, hero, free = false) {
    if (node.tower) return false;
    const cost = hero.tiers[0].cost;
    if (!free) { if (this.gold < cost) { this.ui.toast('shop.not_enough_gold', 'warn'); this.audio.play('click'); return false; } this.gold -= cost; }
    const t = new Tower(this, node, hero);
    node.tower = t; node.visual.visible = false;
    this.towers.push(t);
    this.recalcBuffs();
    if (!free) {
      this.audio.play('build');
      this.fx.burst(V.set(node.x, node.y + 0.3, node.z), 0xc9b48a, { count: 14, speed: 2, size: 0.6, life: 0.9, gravity: 0.5, smoke: true, alpha: 0.55 });
      this.fx.burst(V.set(node.x, node.y + 1, node.z), 0xffd27a, { count: 18, speed: 2.5, size: 0.16, life: 0.6 });
    }
    return true;
  }
  upgrade(t) {
    if (!t.canUpgrade) return;
    const c = t.upgradeCost;
    if (this.gold < c) { this.ui.toast('shop.not_enough_gold', 'warn'); return; }
    this.gold -= c; t.spent += c; t.tier++;
    t.setPlatform();
    this.audio.play('upgrade');
    this.fx.burst(V.set(t.pos.x, t.pos.y + 1.2, t.pos.z), 0xffe08a, { count: 34, speed: 3.2, size: 0.2, life: 0.8, gravity: -1.5, up: 1.2 });
    this.fx.flash(V.set(t.pos.x, t.pos.y + 1.5, t.pos.z), 0xffd27a, 30, 0.5, 9);
    this.select(t.node);
  }
  sell(t) {
    this.gold += t.refund;
    t.node.tower = null; t.node.visual.visible = true;
    this.towers.splice(this.towers.indexOf(t), 1);
    this.fx.burst(V.set(t.pos.x, t.pos.y + 0.6, t.pos.z), 0xb0a48c, { count: 16, speed: 2, size: 0.6, life: 0.9, gravity: 0.3, smoke: true, alpha: 0.5 });
    t.dispose();
    this.audio.play('coin');
    this.recalcBuffs();
    this.select(null);
  }
  recalcBuffs() {
    for (const t of this.towers) {
      t.buff = 1;
      for (const k of this.towers) if (k !== t && k.hero.aura && k.pos.distanceTo(t.pos) < 4.2) { t.buff = 1 + k.hero.aura; break; }
    }
  }

  // ---------- seçim ----------
  select(node) {
    this.selectedNode = node; this.selectedTower = node ? node.tower : null;
    this.selRing.visible = !!node;
    if (node) this.selRing.position.set(node.x, node.y + 0.12, node.z);
    this.refreshRange();
    this.ui.onSelection(this);
  }
  setHero(id) {
    const hero = id ? HERO_BY_ID[id] : null;
    if (hero && this.selectedNode && !this.selectedNode.tower) {
      if (this.placeTower(this.selectedNode, hero)) this.select(null);
      return;
    }
    this.selectedHero = this.selectedHero === hero ? null : hero;
    this.refreshRange();
    this.ui.onSelection(this);
  }
  refreshRange() {
    const n = this.selectedNode || this.hoverNode;
    let r = 0;
    if (this.selectedTower) r = this.selectedTower.stats.range;
    else if (n && !n.tower && this.selectedHero) r = this.selectedHero.tiers[0].range;
    else if (this.hoverNode && this.hoverNode.tower && !this.selectedNode) r = this.hoverNode.tower.stats.range;
    const c = this.selectedTower ? this.selectedNode : n;
    this.rangeRing.visible = r > 0 && !!c;
    if (!this.rangeRing.visible) return;
    const key = `${c.x},${c.z},${r}`;
    if (this.rangeKey === key) return;
    this.rangeKey = key;
    const N = 96, pos = new Float32Array((N + 1) * 6), idx = [];
    for (let i = 0; i <= N; i++) {
      const a = i / N * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      for (let k = 0; k < 2; k++) {
        const rr = r - k * 0.09, x = c.x + ca * rr, z = c.z + sa * rr;
        pos.set([x, Math.max(0, this.world.heightAt(x, z)) + 0.09, z], (i * 2 + k) * 3);
      }
      if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = this.rangeRing.geometry;
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
  }
  nodeAt(ndc) {
    this.ray.setFromCamera(ndc, this.world.camera);
    const hit = this.ray.intersectObjects(this.pick, false)[0];
    return hit ? hit.object.userData.node : null;
  }
  click(ndc) {
    if (this.demo || this.state === 'victory' || this.state === 'defeat') return;
    const node = this.nodeAt(ndc);
    this.audio.play('click', 0.5);
    if (!node) { this.selectedHero = null; this.select(null); return; }
    if (!node.tower && this.selectedHero) { if (this.placeTower(node, this.selectedHero)) { this.select(null); } return; }
    this.select(node === this.selectedNode ? null : node);
  }
  hover(ndc) {
    if (this.demo) return null;
    const node = this.nodeAt(ndc);
    if (node !== this.hoverNode) {
      this.hoverNode = node;
      this.hovRing.visible = !!node;
      if (node) this.hovRing.position.set(node.x, node.y + 0.1, node.z);
      this.rangeKey = null; this.refreshRange();
    }
    return node;
  }

  // ---------- dalgalar ----------
  startNextWave() {
    if (this.demo || (this.state !== 'preparing' && this.state !== 'between')) return;
    if (this.wave >= this.level.waves.length) return;
    const w = this.level.waves[this.wave];
    this.state = 'wave'; this.spawnDone = false;
    let t = 0, boss = false;
    for (const e of w.entries) {
      t += e.delay;
      for (let i = 0; i < e.count; i++) { const id = e.enemy; this.after(t, () => this.spawn(id)); t += e.interval; }
      if (ENEMIES[e.enemy].boss) boss = true;
    }
    this.after(t, () => { this.spawnDone = true; });
    this.ui.banner(boss ? 'game.boss_incoming' : 'game.wave_incoming', boss);
    if (boss) this.audio.play('roar', 0.8);
    if (w.entries.some(e => ENEMIES[e.enemy].flying) && !this.towers.some(tw => tw.hero.canTargetFlying)) this.ui.toast('web.flying_only', 'warn', 5);
  }
  spawn(id) {
    const e = new Enemy(this, ENEMIES[id]);
    this.enemies.push(e);
    const p = this.world.portalPos;
    this.fx.burst(V.set(p.x, p.y, p.z), 0x9b4dff, { count: e.def.boss ? 40 : 10, speed: e.def.boss ? 5 : 2.5, size: 0.3, life: 0.6, gravity: 0 });
    if (e.def.boss) { this.boss = e; this.world.shake = Math.max(this.world.shake, 0.5); this.fx.flash(p, 0xa050ff, 60, 0.8, 16); }
    return e;
  }
  kill(e) {
    if (!e.alive) return;
    e.alive = false;
    this.enemies.splice(this.enemies.indexOf(e), 1);
    if (!this.demo) { this.gold += e.def.gold; this.ui.floatText(e.center(V), '+' + e.def.gold, 'gold'); }
    const c = e.center(V), boss = e.def.boss;
    this.fx.burst(c, 0x8c33d9, { count: boss ? 70 : 18, speed: boss ? 6 : 3.4, size: boss ? 0.5 : 0.3, life: boss ? 1.1 : 0.55, gravity: 1 });
    this.fx.burst(c, 0x1c1024, { count: boss ? 26 : 6, speed: 1.5, size: boss ? 1.4 : 0.6, life: 1.1, gravity: -0.6, smoke: true, alpha: 0.6 });
    if (boss) { this.fx.flash(c, 0xb060ff, 90, 0.9, 18); this.world.shake = 0.8; this.audio.play('roar', 0.6, 0.7); }
    this.audio.play('die', boss ? 0.9 : 0.35, 0.9 + Math.random() * 0.3);
    if (!this.demo) this.audio.play('coin', 0.25);
    e.deathT = 0; this.dying.push(e);
    e.bar.visible = e.fill.visible = false;
    if (this.boss === e) this.boss = this.enemies.find(x => x.def.boss) || null;
  }
  leak(e) {
    e.alive = false;
    this.enemies.splice(this.enemies.indexOf(e), 1);
    e.dispose();
    if (this.boss === e) this.boss = this.enemies.find(x => x.def.boss) || null;
    this.fx.burst(this.world.endPos, 0xff5533, { count: 16, speed: 3, size: 0.3, life: 0.5 });
    if (this.demo) return;
    this.lives = Math.max(0, this.lives - e.def.lives); this.livesLost += e.def.lives;
    this.world.damage = 1; this.world.shake = Math.max(this.world.shake, 0.35);
    this.audio.play('hit', 0.9, 0.5);
    if (this.lives <= 0 && this.state !== 'defeat') { this.state = 'defeat'; this.audio.play('defeat'); this.ui.result(this, false); }
  }
  checkWaveEnd() {
    if (this.demo || this.state !== 'wave' || !this.spawnDone || this.enemies.length) return;
    const w = this.level.waves[this.wave];
    let reward = w.reward;
    const pips = this.towers.filter(t => t.hero.goldBonus).length;
    if (pips) reward = Math.round(reward * (1 + 0.1 * pips));
    this.gold += reward; this.wave++;
    this.audio.play('coin', 0.7);
    if (this.wave >= this.level.waves.length) {
      this.state = 'victory';
      this.stars = this.livesLost === 0 ? 3 : this.lives >= 15 ? 2 : 1;
      this.audio.play('victory'); this.ui.result(this, true);
    } else { this.state = 'between'; this.ui.toast(`+${reward}`, 'gold', 2, true); }
  }

  // ---------- savaş ----------
  fire(tower, target) {
    const h = tower.hero, st = tower.stats, A = projAssets(), def = A[h.style];
    const mesh = new THREE.Mesh(def.geo, def.glow ? A.glowFor(h.color, def.double) : def.mat);
    mesh.castShadow = !def.glow;
    const from = V.set(tower.pos.x, tower.pos.y + tower.muzzleY, tower.pos.z);
    const dir = V2.set(target.pos.x - tower.pos.x, 0, target.pos.z - tower.pos.z).normalize();
    from.addScaledVector(dir, 0.35);
    mesh.position.copy(from);
    this.world.scene.add(mesh);
    const dest = target.center(new THREE.Vector3());
    this.projectiles.push({ mesh, def, hero: h, tower, target, dest, base: from.clone(), total: Math.max(0.1, from.distanceTo(dest)), speed: h.projSpeed, dmg: st.damage * tower.buff, tier: tower.tier, spin: 0, trail: 0 });
    const magic = h.style === 'bolt' || h.style === 'poison';
    this.audio.play(magic ? 'magic' : 'arrow', magic ? 0.22 : 0.2, 0.9 + Math.random() * 0.25);
    if (h.style === 'bolt') this.fx.burst(from, h.color, { count: 5, speed: 1.2, size: 0.18, life: 0.25, gravity: 0 });
  }

  updateProjectile(p, dt) {
    if (p.target && p.target.alive) p.target.center(p.dest); else p.target = null;
    const to = V.copy(p.dest).sub(p.base), len = to.length(), step = p.speed * dt;
    const hit = len <= step;
    if (hit) p.base.copy(p.dest); else p.base.addScaledVector(to, step / len);
    const m = p.mesh, prog = 1 - Math.min(1, len / p.total);
    const px = m.position.x, py = m.position.y, pz = m.position.z;
    m.position.copy(p.base); m.position.y += Math.sin(prog * Math.PI) * p.def.arc * p.total;
    if (!hit) {
      V2.set(m.position.x * 2 - px, m.position.y * 2 - py, m.position.z * 2 - pz);
      if (V2.distanceToSquared(m.position) > 1e-8) m.lookAt(V2);
      if (p.def.spin) { p.spin += p.def.spin * dt; m.rotateX(p.spin); }
      const st = p.hero.style;
      if (st === 'slash') m.scale.setScalar(0.6 + prog * 0.9);
      p.trail -= dt;
      if (p.trail <= 0) {
        if (st === 'bolt') { p.trail = 0.018; this.fx.puff(m.position, p.hero.color, 0.22, 0.32, { jitter: 0.3 }); }
        else if (st === 'poison') { p.trail = 0.03; this.fx.puff(m.position, p.hero.color, 0.17, 0.45, { jitter: 0.2, gravity: 2, intensity: 1.2 }); }
        else if (st === 'slash') { p.trail = 0.03; this.fx.puff(m.position, p.hero.color, 0.2, 0.2, { jitter: 0.5 }); }
      }
      return false;
    }
    this.impact(p);
    return true;
  }

  impact(p) {
    const h = p.hero, e = p.target, at = p.dest;
    const magic = h.style === 'bolt' || h.style === 'poison';
    this.fx.burst(at, magic || h.style === 'slash' ? h.color : 0xffd9a0, { count: magic ? 14 : 7, speed: magic ? 3 : 2.2, size: magic ? 0.22 : 0.1, life: magic ? 0.4 : 0.25 });
    if (magic) this.fx.flash(at, h.color, 9, 0.2, 5);
    this.audio.play('hit', 0.16, 0.85 + Math.random() * 0.4);
    if (!e || !e.alive) return;
    let dmg = p.dmg, crit = false;
    if (h.crit && Math.random() < h.crit) { dmg *= 3; crit = true; }
    if (h.flyingBonus && e.def.flying) dmg *= h.flyingBonus;
    const pen = h.penByTier ? h.penByTier[p.tier] : (h.armorPen || 0);
    if (h.slow) { e.slowT = 1.6; e.slowF = Math.min(e.slowF, 1 - h.slow[p.tier]); }
    if (h.poison) { e.poison = Math.min(5, e.poison + 1); e.poisonT = 5; }
    if (crit) { this.ui.floatText(at, Math.round(dmg) + '!', 'crit'); this.fx.burst(at, 0xffffff, { count: 10, speed: 4, size: 0.14, life: 0.3 }); }
    if (ARMORED[h.damageType] && e.def.armor > 0.01 && pen < 0.3 && Math.random() < 0.5) this.fx.burst(at, 0xffe9b0, { count: 4, speed: 4, size: 0.07, life: 0.2 }); // zırhtan seken kıvılcım
    e.damage(dmg, h.damageType, pen);
    if (h.chain) {
      // zincir şimşek: en yakın düşmanlara sıçrar, her sıçrama %50 hasar
      let from = e, hitSet = new Set([e]), cd = dmg * 0.5;
      const fromPos = new THREE.Vector3().copy(at);
      for (let i = 0; i < h.chain[p.tier]; i++) {
        let next = null, nd = 3.2 * 3.2;
        for (const o of this.enemies) { if (hitSet.has(o)) continue; const d = o.pos.distanceToSquared(from.pos); if (d < nd) { nd = d; next = o; } }
        if (!next) break;
        const np = next.center(new THREE.Vector3());
        this.lightning(fromPos, np, 0.03, 0.16, 0.5);
        this.fx.burst(np, h.color, { count: 6, speed: 2.5, size: 0.16, life: 0.25 });
        hitSet.add(next); next.damage(cd, 'magic'); from = next; fromPos.copy(np); cd *= 0.5;
      }
    }
  }

  /** Kırık çizgili şimşek (zincir büyü ve fırtına için). */
  lightning(a, b, width, life, jag) {
    const N = Math.max(4, Math.ceil(a.distanceTo(b) / 0.7)), pts = [];
    const cam = this.world.camera.position;
    for (let i = 0; i <= N; i++) {
      const t = i / N, p = new THREE.Vector3().lerpVectors(a, b, t);
      if (i && i < N) { p.x += (Math.random() - 0.5) * jag; p.y += (Math.random() - 0.5) * jag * 0.6; p.z += (Math.random() - 0.5) * jag; }
      pts.push(p);
    }
    const pos = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const dir = V.subVectors(pts[Math.min(N, i + 1)], pts[Math.max(0, i - 1)]).normalize();
      const side = V2.subVectors(cam, pts[i]).cross(dir).normalize().multiplyScalar(width * (0.6 + Math.random() * 0.8));
      pos.push(pts[i].x + side.x, pts[i].y + side.y, pts[i].z + side.z, pts[i].x - side.x, pts[i].y - side.y, pts[i].z - side.z);
      if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const mesh = new THREE.Mesh(g, this.boltMat); mesh.frustumCulled = false; mesh.renderOrder = 12;
    mesh.material.side = THREE.DoubleSide;
    this.world.scene.add(mesh);
    this.bolts.push({ mesh, t: life });
  }

  damageArea(c, radius, dmg, type) {
    for (const e of [...this.enemies]) {
      const dx = e.pos.x - c.x, dz = e.pos.z - c.z;
      if (dx * dx + dz * dz < radius * radius) e.damage(dmg, type);
    }
  }

  // ---------- ortam olayları (doğa da Boşluk'a karşı savaşır) ----------
  ambient(dt) {
    if (this.demo || this.eventBusy || this.state !== 'wave') return;
    this.eventT -= dt;
    if (this.eventT > 0) return;
    this.eventBusy = true;
    const done = () => { this.eventBusy = false; this.eventT = 28 + Math.random() * 27; };
    const r = Math.random();
    if (r < 0.35) this.evDragon(done); else if (r < 0.6) this.evStorm(done); else if (r < 0.85) this.evFireRain(done); else this.evQuake(done);
  }
  evDragon(done) {
    this.ui.toast('web.event.dragon', 'event', 3);
    const ltr = Math.random() < 0.5, z = -6 + Math.random() * 11;
    const from = new THREE.Vector3(ltr ? -24 : 24, 6, z), to = new THREE.Vector3(-from.x, 6, z + (Math.random() - 0.5) * 4);
    const d = instantiate('sky_terror', { maxDim: 7.5 });
    d.position.copy(from); this.world.scene.add(d);
    this.audio.play('roar');
    const dir = new THREE.Vector3().subVectors(to, from).normalize(), yaw = Math.atan2(dir.x, dir.z);
    let fire = 0, wing = 0;
    const light = this.fx.flash(from, 0xff7a2a, 45, 99, 14, d);
    const r = this.run(dt => {
      d.position.addScaledVector(dir, 6 * dt);
      d.position.y = 6 + Math.sin(this.time * 1.3) * 0.6;
      d.rotation.set(Math.sin(this.time * 2.2) * 0.1, yaw, Math.sin(this.time * 1.7) * 0.2, 'YXZ');
      wing -= dt; if (wing <= 0) { wing = 0.75; this.audio.play('wing', 0.6); }
      // alev nefesi: ağızdan yere akan ateş
      const mouth = V.copy(d.position).addScaledVector(dir, 2.6).setY(d.position.y - 0.4);
      for (let i = 0; i < 3; i++) this.fx.glow.spawn(mouth.x, mouth.y, mouth.z, dir.x * 3 + (Math.random() - 0.5) * 2, -9 - Math.random() * 3, dir.z * 3 + (Math.random() - 0.5) * 2, 3.2, 1.3 + Math.random(), 0.25, 0.9, 0.6, 0.35, 0.9, 2, 0.2);
      fire -= dt;
      if (fire <= 0) {
        fire = 0.3;
        const g = V2.copy(d.position).addScaledVector(dir, 4.5); g.y = this.world.heightAt(g.x, g.z) + 0.2;
        this.damageArea(g, 2.1, 30, 'fire');
        this.fx.burst(g, 0xff8a2a, { count: 22, speed: 3.6, size: 0.55, life: 0.6, gravity: -2.5, up: 1 });
        this.fx.burst(g, 0x33291f, { count: 5, speed: 1.2, size: 1.1, life: 1.4, gravity: -1, smoke: true, alpha: 0.5 });
        this.audio.play('flame', 0.5);
      }
      if (Math.abs(d.position.x) > 24.5 && Math.sign(d.position.x) === Math.sign(to.x)) { r.cleanup(); done(); return false; }
    }, () => { this.world.scene.remove(d); light.userData.follow = null; light.userData.t = 0; });
  }
  evStorm(done) {
    this.ui.toast('web.event.storm', 'event', 3);
    const n = 3 + Math.floor(Math.random() * 3);
    const strike = i => {
      if (i >= n) { done(); return; }
      const e = this.enemies[Math.floor(Math.random() * this.enemies.length)];
      if (!e) { this.after(0.4, () => strike(i + 1)); return; }
      const hit = new THREE.Vector3(e.pos.x, this.world.heightAt(e.pos.x, e.pos.z) + 0.1, e.pos.z);
      const top = new THREE.Vector3(hit.x + (Math.random() - 0.5) * 6, 26, hit.z - 4);
      this.audio.play('thunder');
      this.lightning(top, hit, 0.14, 0.14, 1.6); this.after(0.09, () => this.lightning(top, hit, 0.08, 0.16, 1.9));
      this.fx.flash(V.copy(hit).setY(hit.y + 2), 0xcfdcff, 160, 0.3, 24);
      this.world.flashAmt = 0.22; this.world.shake = Math.max(this.world.shake, 0.3);
      this.damageArea(hit, 1.6, 90, 'magic');
      this.fx.burst(hit, 0xbfd9ff, { count: 26, speed: 5, size: 0.22, life: 0.45 });
      this.fx.burst(hit, 0x555049, { count: 6, speed: 1.4, size: 0.9, life: 1.1, gravity: -0.6, smoke: true, alpha: 0.5 });
      this.after(0.4 + Math.random() * 0.45, () => strike(i + 1));
    };
    strike(0);
  }
  evFireRain(done) {
    this.ui.toast('web.event.fire', 'event', 3);
    const n = 6 + Math.floor(Math.random() * 4);
    const rockGeo = new THREE.IcosahedronGeometry(0.3, 1), A = projAssets();
    for (let i = 0; i < n; i++) this.after(i * (0.25 + Math.random() * 0.25), () => {
      const e = this.enemies[Math.floor(Math.random() * this.enemies.length)];
      const c = e ? new THREE.Vector3(e.pos.x + (Math.random() - 0.5) * 6, 0, e.pos.z + (Math.random() - 0.5) * 6) : new THREE.Vector3((Math.random() - 0.5) * 18, 0, (Math.random() - 0.5) * 12);
      c.y = this.world.heightAt(c.x, c.z) + 0.1;
      const m = new THREE.Mesh(rockGeo, A.glowFor(0xff6a1a)), start = new THREE.Vector3(c.x + 3, c.y + 22, c.z - 2);
      m.position.copy(start); this.world.scene.add(m);
      if (i % 2 === 0) this.audio.play('flame', 0.6);
      let t = 0;
      const r = this.run(dt => {
        t += dt * 1.8;
        m.position.lerpVectors(start, c, Math.min(1, t * t));
        this.fx.puff(m.position, 0xff7a22, 0.6, 0.5, { jitter: 0.4 });
        if (Math.random() < 0.5) this.fx.puff(m.position, 0x2e2622, 0.6, 0.9, { smoke: true, alpha: 0.45 });
        if (t >= 1) {
          r.cleanup();
          this.damageArea(c, 1.8, 25, 'fire');
          this.fx.burst(c, 0xff8022, { count: 30, speed: 5, size: 0.5, life: 0.6, gravity: 4, up: 1.3 });
          this.fx.burst(c, 0x2e2620, { count: 8, speed: 1.6, size: 1.2, life: 1.5, gravity: -0.8, smoke: true, alpha: 0.55 });
          this.fx.flash(V.copy(c).setY(c.y + 1), 0xff7a2a, 50, 0.35, 12);
          this.world.shake = Math.max(this.world.shake, 0.25);
          this.audio.play('hit', 0.6, 0.4);
          return false;
        }
      }, () => this.world.scene.remove(m));
    });
    this.after(n * 0.5 + 1.2, () => { rockGeo.dispose(); done(); });
  }
  evQuake(done) {
    this.ui.toast('web.event.quake', 'event', 3);
    this.audio.play('quake');
    this.quakeT = 3; this.world.shake = 1.1;
    for (const e of this.enemies) if (Math.random() < 0.6) this.fx.burst(e.pos, 0x99897a, { count: 8, speed: 1.6, size: 0.7, life: 1, gravity: -0.3, smoke: true, alpha: 0.5 });
    this.after(3.2, done);
  }

  // ---------- ana döngü ----------
  update(dt) {
    this.time += dt;
    if (this.quakeT > 0) this.quakeT -= dt;
    for (let i = this.tasks.length - 1; i >= 0; i--) if (this.tasks[i].t <= this.time) { const t = this.tasks.splice(i, 1)[0]; t.fn(); }
    for (let i = this.runners.length - 1; i >= 0; i--) if (this.runners[i].fn(dt) === false) this.runners.splice(i, 1);
    for (const e of [...this.enemies]) e.update(dt);
    for (const t of this.towers) t.update(dt);
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (this.updateProjectile(p, dt)) { this.world.scene.remove(p.mesh); this.projectiles.splice(i, 1); }
    }
    for (let i = this.dying.length - 1; i >= 0; i--) {
      const e = this.dying[i]; e.deathT += dt * 3;
      const k = Math.max(0, 1 - e.deathT);
      e.obj.scale.setScalar(k); e.obj.position.y -= dt * 0.8; e.obj.rotation.y += dt * 6;
      if (k <= 0) { e.dispose(); this.dying.splice(i, 1); }
    }
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i]; b.t -= dt;
      if (b.t <= 0) { this.world.scene.remove(b.mesh); b.mesh.geometry.dispose(); this.bolts.splice(i, 1); }
    }
    // kapıdan sızan boşluk enerjisi
    if (Math.random() < dt * 14 && this.world.portalPos) {
      const p = this.world.portalPos;
      this.fx.puff(V.set(p.x + (Math.random() - 0.5) * 2, p.y - 0.6 + Math.random() * 2, p.z + (Math.random() - 0.5) * 2), 0x8a3dff, 0.16, 1.1, { rise: 0.7, jitter: 0.5, intensity: 1.3 });
    }
    this.ambient(dt);
    this.checkWaveEnd();
  }

  /** Oyun hızından bağımsız (gerçek zamanlı) görsel güncellemeler. */
  frame(realTime) {
    const cam = this.world.camera, right = V.setFromMatrixColumn(cam.matrixWorld, 0);
    for (const e of this.enemies) e.updateBar(right);
    const pulse = 1 + Math.sin(realTime * 5) * 0.04;
    this.selRing.scale.setScalar(pulse);
    this.ringMat.opacity = 0.7 + Math.sin(realTime * 4) * 0.15;
  }
}
