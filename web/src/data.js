// Oyun verisi — Unity projesindeki PrototypeSceneBuilder.cs + balance-v1.md ile birebir.
// Koordinatlar Unity (x, z) düzlemindedir; dünya kurulurken three.js'e (x, -z) olarak çevrilir.

const T = (c1, d1, r1, f1, c2, d2, r2, f2, c3, d3, r3, f3) => [
  { cost: c1, damage: d1, range: r1, fireRate: f1 },
  { cost: c2, damage: d2, range: r2, fireRate: f2 },
  { cost: c3, damage: d3, range: r3, fireRate: f3 },
];

// damageType: physical zırhtan etkilenir; magic/poison/fire zırhı deler.
export const HEROES = [
  { id: 'borin', style: 'axe', color: 0xb8b8c8, damageType: 'physical', armorPen: 0.4, projSpeed: 14,
    tiers: T(110, 25, 4.5, 0.7, 130, 42, 5, 0.8, 210, 70, 5.5, 0.9), penByTier: [0.4, 0.6, 0.8] },
  { id: 'faelyn', style: 'arrow', color: 0xd1ad6b, damageType: 'physical', canTargetFlying: true, projSpeed: 22,
    tiers: T(100, 12, 6, 1.5, 120, 20, 6.5, 1.6, 200, 34, 7, 1.8), flyingBonus: 1.5 },
  { id: 'elwin', style: 'bolt', color: 0x73ccff, damageType: 'magic', projSpeed: 16,
    tiers: T(150, 15, 5, 0.8, 180, 25, 5.2, 0.85, 280, 42, 5.5, 0.9), chain: [2, 3, 5] },
  { id: 'kael', style: 'slash', color: 0xffd966, damageType: 'physical', armorPen: 0.1, projSpeed: 16,
    tiers: T(120, 18, 3.5, 1, 140, 30, 4, 1.05, 220, 50, 4.5, 1.1), aura: 0.1 },
  { id: 'baldric', style: 'spear', color: 0xd9994d, damageType: 'physical', projSpeed: 14,
    tiers: T(90, 10, 2.5, 0.9, 110, 16, 2.8, 0.95, 180, 28, 3.2, 1) },
  { id: 'milo', style: 'dagger', color: 0xccd9eb, damageType: 'physical', projSpeed: 18,
    tiers: T(100, 14, 3, 1.2, 120, 24, 3.4, 1.3, 200, 40, 3.8, 1.4), crit: 0.2 },
  { id: 'pip', style: 'stone', color: 0x9a9488, damageType: 'physical', projSpeed: 14,
    tiers: T(80, 6, 3, 1, 100, 10, 3.3, 1.05, 160, 16, 3.6, 1.1), goldBonus: 0.1 },
  { id: 'sylwen', style: 'bolt', color: 0xe8f2ff, damageType: 'magic', projSpeed: 16,
    tiers: T(140, 8, 5.5, 0.8, 170, 14, 5.8, 0.85, 260, 22, 6.2, 0.9), slow: [0.25, 0.35, 0.5] },
  { id: 'ravox', style: 'poison', color: 0x6be652, damageType: 'poison', projSpeed: 18,
    tiers: T(130, 16, 4, 1.1, 150, 26, 4.4, 1.15, 240, 44, 4.8, 1.2), poison: 3 },
];
export const HERO_BY_ID = Object.fromEntries(HEROES.map(h => [h.id, h]));

// size: hedef yükseklik (dünya birimi); wide: en büyük boyuta göre ölçekle (örümcek, ejderha)
export const ENEMIES = {
  void_spawn: { hp: 45, speed: 2.2, armor: 0, gold: 4, lives: 1, size: 1.15 },
  wolfrider: { hp: 60, speed: 4, armor: 0, gold: 6, lives: 1, size: 1.75 },
  bloodclaw: { hp: 180, speed: 1.6, armor: 0.35, gold: 12, lives: 1, size: 1.95 },
  sky_terror: { hp: 90, speed: 2.8, armor: 0, gold: 10, lives: 1, size: 2.3, wide: true, flying: true },
  stone_behemoth: { hp: 1400, speed: 0.9, armor: 0.3, gold: 80, lives: 5, size: 3.1, boss: true },
  shroud_king: { hp: 900, speed: 1.4, armor: 0.2, gold: 100, lives: 5, size: 2.7, boss: true },
  molgroth: { hp: 2600, speed: 1.2, armor: 0.25, gold: 150, lives: 10, size: 3.5, boss: true },
  malketh: { hp: 3200, speed: 1.0, armor: 0.15, gold: 200, lives: 20, size: 3.0, boss: true },
  morwen: { hp: 4000, speed: 1.1, armor: 0.3, gold: 250, lives: 20, size: 4.4, wide: true, boss: true },
  zarok: { hp: 6000, speed: 1.0, armor: 0.3, gold: 500, lives: 20, size: 4.4, boss: true },
};
for (const [id, e] of Object.entries(ENEMIES)) e.id = id;

// 6 temel yol düzeni (Unity x,z çiftleri)
const LP = [
  [-10, 5, -2, 5, 1, 2, -3, -1, 2, -4, 10, -4], // S-kıvrımı
  [-10, 6, 6, 6, 6, 2, -6, 2, -6, -2, 6, -2, 6, -6, -10, -6], // Yılan
  [-10, -5, 3, -5, 3, 0, -3, 0, -3, 5, -10, 5], // U dönüşü
  [-10, 6, -3, 6, -3, -6, 4, -6, 4, 6, 10, 6], // Tarak
  [-10, 0, -4, 0, -4, 5, 2, 5, 2, -5, 8, -5, 8, 0, 10, 0], // Çift viraj
  [-10, -6, 6, -6, 6, 6, -6, 6, -6, 0, 2, 0, 2, -3], // Kale kuşatması
];
const LN = [
  [-7, 3.2, -4, 6.8, 1.5, 4.2, -3.5, 1.2, 0.5, -1.2, -5, -3, 4, -2.2, 6, -5.8],
  [-8, 4, -4, 4, 2, 4, -2, 0, 3, 0, 8.5, 0, -4, -4, 2, -4],
  [0, -2.8, 5.5, -2.5, -6, -2.8, 0, 2.3, -6, 2.5, 1, 5.2, -1, -7, 5.5, 2],
  [-5.5, 4, -1, 3, -1, -3, 1, -4.2, 6.5, 3, 6.5, -3, 1, 0, -5.5, -3],
  [-7, 2, -6.5, -2.5, -1, 2.8, 0, 7, 4.5, 2, 4.5, -2.8, -0.5, -3, 10, -2.5],
  [-2, -3.5, 3.8, -3.6, 8.5, 0, 3, 3, -3, 3, -8.5, 3, -4.5, -2, -8, -3.5],
];

// Dalga girdisi: [düşman, adet, aralık=0.8, gecikme=0.5] — girdiler sırayla işlenir
const vs = 'void_spawn', wr = 'wolfrider', bc = 'bloodclaw', st = 'sky_terror', sb = 'stone_behemoth',
  sk = 'shroud_king', mg = 'molgroth', mk = 'malketh', mw = 'morwen', zk = 'zarok';
const WAVES = [
  // ACT I
  [[[vs, 5]], [[vs, 7]], [[vs, 9]], [[vs, 11]], [[vs, 14]]],
  [[[vs, 8]], [[vs, 10]], [[vs, 12, 0.6]], [[vs, 14]], [[vs, 16, 0.6]], [[vs, 18, 0.5]]],
  [[[vs, 8], [wr, 3, 0.6, 3]], [[vs, 10], [wr, 4, 0.6, 3]], [[wr, 6, 0.5]], [[vs, 12], [wr, 5, 0.5, 2]],
    [[vs, 14], [wr, 6, 0.5, 2]], [[wr, 8, 0.4], [vs, 8, 0.8, 4]]],
  [[[vs, 12]], [[vs, 14], [wr, 5, 0.5, 3]], [[wr, 8, 0.5]], [[sb, 1, 1, 1], [vs, 8, 0.8, 3]],
    [[vs, 16], [wr, 6, 0.5, 3]], [[vs, 18, 0.6], [wr, 8, 0.4, 4]], [[vs, 20, 0.5], [wr, 10, 0.4, 3]]],
  [[[bc, 4, 1.2], [vs, 10, 0.7, 3]], [[bc, 6, 1]], [[wr, 8, 0.5], [bc, 4, 1, 4]], [[vs, 16, 0.6], [bc, 6, 1, 3]],
    [[bc, 8, 0.9]], [[sb, 1, 1, 1], [bc, 4, 1, 4]], [[bc, 10, 0.8], [wr, 8, 0.4, 5]]],
  [[[vs, 14, 0.6]], [[wr, 8, 0.5], [vs, 10, 0.7, 3]], [[bc, 6, 1], [wr, 6, 0.5, 4]], [[sb, 1, 1, 1], [vs, 12, 0.6, 3]],
    [[bc, 8, 0.9], [vs, 12, 0.6, 4]], [[wr, 12, 0.4]], [[bc, 10, 0.8], [wr, 8, 0.4, 5]],
    [[sk, 1, 1, 1], [vs, 15, 0.5, 3], [bc, 6, 1, 6]]],
  // ACT II
  [[[vs, 16, 0.6]], [[st, 4, 0.8], [vs, 10, 0.7, 3]], [[st, 6, 0.7]], [[bc, 6, 1], [st, 4, 0.8, 4]],
    [[vs, 18, 0.5], [wr, 8, 0.4, 3]], [[st, 8, 0.6], [bc, 6, 1, 4]]],
  [[[bc, 6, 1], [vs, 12, 0.6, 3]], [[wr, 10, 0.45]], [[bc, 8, 0.9]], [[st, 6, 0.7], [bc, 4, 1, 4]],
    [[bc, 10, 0.8]], [[sb, 1, 1, 1], [bc, 6, 1, 3]], [[vs, 20, 0.5], [st, 6, 0.7, 4]]],
  [[[vs, 16, 0.6], [wr, 6, 0.5, 3]], [[bc, 8, 0.9]], [[st, 8, 0.6]], [[mg, 1, 1, 1], [vs, 10, 0.7, 3]],
    [[bc, 8, 0.9], [st, 4, 0.8, 4]], [[wr, 12, 0.4]], [[bc, 10, 0.8], [st, 6, 0.7, 5]]],
  [[[bc, 8, 0.9], [wr, 8, 0.45, 3]], [[st, 10, 0.55]], [[sb, 1, 1, 1], [bc, 6, 1, 3]], [[vs, 24, 0.4]],
    [[bc, 10, 0.8]], [[st, 8, 0.6], [bc, 8, 0.9, 4]], [[sb, 2, 2.5, 1], [vs, 12, 0.6, 4]]],
  [[[wr, 14, 0.4]], [[bc, 12, 0.75]], [[st, 10, 0.55], [vs, 14, 0.6, 3]], [[sb, 1, 1, 1], [st, 6, 0.7, 3]],
    [[bc, 12, 0.75], [wr, 10, 0.4, 4]], [[mg, 1, 1, 1], [bc, 8, 0.9, 4]], [[vs, 30, 0.35]]],
  [[[vs, 20, 0.5]], [[bc, 10, 0.8], [st, 6, 0.7, 4]], [[wr, 14, 0.4]], [[sb, 2, 2.5, 1]], [[bc, 12, 0.75]],
    [[st, 12, 0.5]], [[mk, 1, 1, 1], [bc, 8, 0.9, 4], [vs, 12, 0.6, 7]]],
  // ACT III
  [[[vs, 24, 0.4]], [[sk, 1, 1, 1], [vs, 12, 0.6, 3]], [[bc, 12, 0.75]], [[sk, 2, 3, 1]], [[st, 12, 0.5]],
    [[sk, 2, 3, 1], [bc, 8, 0.9, 5]]],
  [[[vs, 28, 0.35]], [[sk, 2, 3, 1], [wr, 12, 0.4, 4]], [[bc, 14, 0.7]], [[sb, 2, 2.5, 1], [sk, 1, 1, 3]],
    [[st, 14, 0.45]], [[sk, 3, 2.5, 1]]],
  [[[bc, 12, 0.75], [st, 8, 0.6, 4]], [[sk, 2, 3, 1]], [[sb, 2, 2.5, 1]], [[mw, 1, 1, 1], [vs, 16, 0.55, 3]],
    [[sk, 3, 2.5, 1]], [[bc, 16, 0.65]]],
  [[[wr, 18, 0.35]], [[sk, 3, 2.5, 1], [st, 10, 0.55, 4]], [[bc, 16, 0.65]], [[mg, 1, 1, 1], [sk, 2, 3, 3]],
    [[vs, 32, 0.3]], [[sb, 3, 2, 1]]],
  [[[sk, 4, 2, 1]], [[bc, 18, 0.6], [st, 12, 0.5, 5]], [[mw, 1, 1, 1], [bc, 8, 0.9, 4]],
    [[sk, 3, 2.5, 1], [wr, 14, 0.4, 4]], [[sb, 2, 2.5, 1], [mg, 1, 1, 5]], [[vs, 36, 0.28]]],
  [[[vs, 24, 0.4], [bc, 10, 0.8, 5]], [[sk, 3, 2.5, 1]], [[sb, 2, 2.5, 1], [st, 12, 0.5, 4]],
    [[mg, 1, 1, 1], [sk, 2, 3, 3]], [[mw, 1, 1, 1], [bc, 12, 0.75, 4]], [[sk, 4, 2, 1], [wr, 16, 0.35, 5]],
    [[zk, 1, 1, 2], [sk, 2, 3, 5], [vs, 20, 0.4, 8]]],
];

function pairs(arr, mx, mz) {
  const out = [];
  // three.js: x aynı, z = -unityZ (kamera güneyden bakar). Act II ayna-X, Act III ayna-Z.
  for (let i = 0; i < arr.length; i += 2) out.push({ x: arr[i] * (mx ? -1 : 1), z: -arr[i + 1] * (mz ? -1 : 1) });
  return out;
}

export const LEVELS = WAVES.map((waves, i) => {
  const no = i + 1, act = Math.floor(i / 6), layout = i % 6;
  return {
    no, act, layout,
    startGold: no <= 3 ? 200 : no <= 6 ? 250 : no <= 12 ? 280 : 320,
    startLives: 20,
    waypoints: pairs(LP[layout], act === 1, act === 2),
    nodes: pairs(LN[layout], act === 1, act === 2),
    waves: waves.map((entries, w) => ({
      reward: 25 + 5 * (w + 1),
      entries: entries.map(([enemy, count, interval = 0.8, delay = 0.5]) => ({ enemy, count, interval, delay })),
    })),
  };
});

// Perde temaları — ışık, gökyüzü, zemin ve atmosfer
export const THEMES = [
  { // Act I — Yeşiloluk: altın saat, canlı çayır
    name: 'greenhollow',
    sun: { elevation: 34, azimuth: 300, color: 0xffe2b8, intensity: 9 },
    sky: { turbidity: 5, rayleigh: 1.6, mie: 0.006, mieG: 0.85 },
    exposure: 0.95, envIntensity: 1.25, env: [0x5a8fdc, 0xd6e4ee, 0x4a5a34],
    fog: { color: 0xa9bfd0, density: 0.0115 },
    grassTint: [0.82, 1.0, 0.62], dirtTint: [0.86, 0.8, 0.6], rockTint: [0.85, 0.83, 0.8],
    grassDensity: 1, grassColor: [0.9, 1.05, 0.6], lava: 0, snow: 0,
    trees: { pine: 150, leaf: 110, dead: 0 }, rocks: 46,
    motes: { color: 0xfff2b0, count: 260, size: 0.07, mode: 'float' },
    bloom: 0.28,
  },
  { // Act II — İkiz Kaleler: soğuk, puslu yayla, kırağı
    name: 'twinkeeps',
    sun: { elevation: 24, azimuth: 55, color: 0xdfe8ff, intensity: 6 },
    sky: { turbidity: 9, rayleigh: 0.9, mie: 0.012, mieG: 0.8 },
    exposure: 0.7, envIntensity: 1.0, env: [0x8fa3b8, 0xd8e0e8, 0x8a9099],
    fog: { color: 0xb7c2cc, density: 0.012 },
    grassTint: [0.72, 0.8, 0.74], dirtTint: [0.78, 0.76, 0.76], rockTint: [0.8, 0.82, 0.86],
    grassDensity: 0.05, grassColor: [1, 1, 1], frost: 0.85, lava: 0, snow: 1,
    trees: { pine: 190, leaf: 0, dead: 20 }, rocks: 80,
    motes: { color: 0xffffff, count: 520, size: 0.06, mode: 'snow' },
    bloom: 0.25,
  },
  { // Act III — Emberwaste: yanık kül diyarı, kor ışığı
    name: 'emberwaste',
    sun: { elevation: 24, azimuth: 285, color: 0xffab78, intensity: 7 },
    sky: { turbidity: 16, rayleigh: 3.2, mie: 0.02, mieG: 0.9 },
    exposure: 1.05, envIntensity: 1.15, env: [0x4f3a48, 0xd28a58, 0x3d2a20],
    fog: { color: 0x6a4236, density: 0.015 },
    grassTint: [0.52, 0.4, 0.34], dirtTint: [0.62, 0.5, 0.42], rockTint: [0.45, 0.4, 0.4],
    grassDensity: 0.05, grassColor: [1.3, 0.8, 0.5], lava: 1, snow: 0,
    trees: { pine: 0, leaf: 0, dead: 90 }, rocks: 90,
    motes: { color: 0xff7a2a, count: 420, size: 0.07, mode: 'ember' },
    bloom: 0.32,
  },
];

// Unity lokalizasyon tablolarında olmayan web'e özel metinler (TR + EN; diğer diller EN'e düşer)
export const EXTRA_STRINGS = {
  tr: {
    'hero.kael': 'Kael', 'hero.faelyn': 'Faelyn', 'hero.borin': 'Borin', 'hero.elwin': 'Elwin', 'hero.baldric': 'Baldric',
    'hero.milo': 'Milo', 'hero.pip': 'Pip', 'hero.sylwen': 'Sylwen', 'hero.ravox': 'Ravox',
    'role.kael': 'Kılıç ustası — yakındaki kahramanlara +%10 hasar', 'role.faelyn': 'Okçu — uçanları vurabilen tek kahraman',
    'role.borin': 'Baltacı — zırh deler', 'role.elwin': 'Büyücü — zincir şimşek',
    'role.baldric': 'Muhafız — ucuz ön hat', 'role.milo': 'Hırsız — %20 kritik ×3',
    'role.pip': 'Sapancı — dalga sonu +%10 altın', 'role.sylwen': 'Işık hanımı — düşmanı yavaşlatır',
    'role.ravox': 'Suikastçı — zehir, zırhı yok sayar',
    'enemy.void_spawn': 'Boşluk Yavrusu', 'enemy.wolfrider': 'Kurtbinici', 'enemy.bloodclaw': 'Kanpençe',
    'enemy.sky_terror': 'Gök Dehşeti', 'enemy.stone_behemoth': 'Taş Behemot', 'enemy.shroud_king': 'Kefen Kralı',
    'enemy.molgroth': 'Molgroth', 'enemy.malketh': 'Malketh', 'enemy.morwen': 'Morwen', 'enemy.zarok': 'Zarok, Boşluk Efendisi',
    'web.levels': 'Bölümler', 'web.level': 'Bölüm', 'web.credits': 'Krediler', 'web.quality': 'Kalite',
    'web.q.high': 'Yüksek', 'web.q.medium': 'Orta', 'web.q.low': 'Düşük', 'web.menu': 'Ana Menü', 'web.retry': 'Tekrar Dene',
    'web.next_level': 'Sonraki Bölüm', 'web.tier': 'Kademe', 'web.max': 'Azami kademe', 'web.loading': 'Diyar hazırlanıyor…',
    'web.pick_hero': 'Bir kahraman seç, sonra taş platforma tıkla', 'web.flying_only': 'Uçan düşmanları yalnızca Faelyn vurabilir!',
    'web.controls': 'Sürükle: kaydır · Tekerlek: yakınlaş · Sağ tık sürükle: döndür · Boşluk: dalga',
    'web.controls_touch': 'Sürükle: kaydır · İki parmak: yakınlaş ve döndür',
    'web.event.dragon': 'Bir ejderha yardıma geldi!', 'web.event.storm': 'Yıldırım fırtınası!',
    'web.event.fire': 'Ateş yağmuru!', 'web.event.quake': 'Deprem! Düşmanlar yavaşladı',
    'web.sound': 'Ses', 'web.resume': 'Devam', 'web.campaign_done': 'Diyar kurtuldu! Zarok yenildi.',
    'web.tagline': 'Dokuz kahraman. On sekiz savaş. Bir diyar.',
  },
  en: {
    'hero.kael': 'Kael', 'hero.faelyn': 'Faelyn', 'hero.borin': 'Borin', 'hero.elwin': 'Elwin', 'hero.baldric': 'Baldric',
    'hero.milo': 'Milo', 'hero.pip': 'Pip', 'hero.sylwen': 'Sylwen', 'hero.ravox': 'Ravox',
    'role.kael': 'Swordmaster — nearby heroes deal +10% damage', 'role.faelyn': 'Archer — the only hero who can hit flyers',
    'role.borin': 'Axe thrower — pierces armor', 'role.elwin': 'Wizard — chain lightning',
    'role.baldric': 'Guardian — cheap front line', 'role.milo': 'Rogue — 20% crit ×3',
    'role.pip': 'Slinger — +10% end-of-wave gold', 'role.sylwen': 'Lady of light — slows enemies',
    'role.ravox': 'Assassin — poison ignores armor',
    'enemy.void_spawn': 'Void Spawn', 'enemy.wolfrider': 'Wolfrider', 'enemy.bloodclaw': 'Bloodclaw',
    'enemy.sky_terror': 'Sky Terror', 'enemy.stone_behemoth': 'Stone Behemoth', 'enemy.shroud_king': 'Shroud King',
    'enemy.molgroth': 'Molgroth', 'enemy.malketh': 'Malketh', 'enemy.morwen': 'Morwen', 'enemy.zarok': 'Zarok, the Void Lord',
    'web.levels': 'Levels', 'web.level': 'Level', 'web.credits': 'Credits', 'web.quality': 'Quality',
    'web.q.high': 'High', 'web.q.medium': 'Medium', 'web.q.low': 'Low', 'web.menu': 'Main Menu', 'web.retry': 'Retry',
    'web.next_level': 'Next Level', 'web.tier': 'Tier', 'web.max': 'Max tier', 'web.loading': 'Preparing the realm…',
    'web.pick_hero': 'Pick a hero, then click a stone platform', 'web.flying_only': 'Only Faelyn can hit flying enemies!',
    'web.controls': 'Drag: pan · Wheel: zoom · Right-drag: rotate · Space: next wave',
    'web.controls_touch': 'Drag: pan · Two fingers: zoom and rotate',
    'web.event.dragon': 'A dragon comes to your aid!', 'web.event.storm': 'Lightning storm!',
    'web.event.fire': 'Rain of fire!', 'web.event.quake': 'Earthquake! Enemies slowed',
    'web.sound': 'Sound', 'web.resume': 'Resume', 'web.campaign_done': 'The realm is saved! Zarok has fallen.',
    'web.tagline': 'Nine heroes. Eighteen battles. One realm.',
  },
};
