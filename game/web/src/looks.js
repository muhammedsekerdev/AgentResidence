// From answers to a drawing. The answers are kept, so the same person can be drawn again at any time.
import { lang, T } from './words.js';
export const choices = {
  gender: { kadin: 'Kadın', erkek: 'Erkek' },
  mood: { sakin: 'Sakin', neseli: 'Neşeli', ciddi: 'Ciddi', enerjik: 'Enerjik' },
  hair: { uzun: 'Uzun', perde: 'Perde kahküllü uzun', kut: 'Küt', topuz: 'Topuz', atkuyrugu: 'At kuyruğu', kisa: 'Kısa', kivircik: 'Kıvırcık', cokkisa: 'Çok kısa', kel: 'Kel', basortusu: 'Başörtüsü' },
  hairColor: { siyah: ['Siyah', '#23222a'], koyu: ['Koyu kahve', '#38211c'], kahve: ['Kahverengi', '#5f3b28'], kumral: ['Kumral', '#8f6440'], kumralsari: ['Uçları açık kumral', '#67574f', '#c9ab8a'], sari: ['Sarı', '#d2a862'], kizil: ['Kızıl', '#9a4326'], kir: ['Kır', '#a3a19f'] },
  skin: { acik: ['Açık', '#fae0d0'], bugday: ['Buğday', '#f0caaa'], esmer: ['Esmer', '#d29f78'], koyu: ['Koyu', '#8e5e42'] },
  eyes: { kahve: ['Kahverengi', '#6e4128'], koyukahve: ['Koyu kahve', '#4b2e23'], ela: ['Ela', '#7b6a34'], yesil: ['Yeşil', '#3f7350'], mavi: ['Mavi', '#2d5f8a'], siyah: ['Siyah', '#33262a'] },
  outfit: { ceket: 'Ceket', kazak: 'Kazak', gomlek: 'Gömlek' },
  color: { lacivert: ['Lacivert', '#2f4a5e'], hardal: ['Hardal', '#b98a55'], bordo: ['Bordo', '#7c3440'], yesil: ['Yeşil', '#40624f'], gri: ['Gri', '#6d7480'], siyah: ['Siyah', '#2b2c34'], krem: ['Krem', '#d8c8ad'], mavi: ['Mavi', '#6f96b8'], beyaz: ['Beyaz', '#f6f9ff'] },
  trousers: { siyah: ['Siyah', '#33343c'], lacivert: ['Lacivert', '#27324a'], gri: ['Gri', '#5b5f69'], bej: ['Bej', '#b8a488'] },
  beard: { yok: 'Yok', kirli: 'Kirli sakal', sakal: 'Sakal', biyik: 'Bıyık' },
};
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)), toHex = c => '#' + c.map(v => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join(''), mul = (hex, k) => toHex(rgb(hex).map(v => v * k)), to = (hex, other, t) => toHex(rgb(hex).map((v, i) => v + (rgb(other)[i] - v) * t));
const limits = { height: [145, 205], weight: [40, 150] }, within = (v, [a, b], other) => Number.isFinite(+v) && v !== '' ? Math.min(b, Math.max(a, +v)) : other;

/** Small changes of the face. These are the neutral values: only what an answer names is different. */
const plainFace = { jaw: 1, chin: 1, long: 1, eyeSize: 1, eyeWide: 1, eyeOpen: 1, eyeTilt: 0, browThick: 1, browArch: 0, browTilt: 0, browLow: 0, noseLong: 1, noseWide: 1, mouthWide: 1, mouthLow: 0, lipFull: 1, smile: 0, blush: 1 };
const faceOf = (f = {}) => Object.fromEntries(Object.entries(plainFace).map(([key, plain]) => [key, within(f?.[key] ?? '', plain ? [.4, 2.5] : [-1, 1], plain)]));

export const moods = { sakin: { smile: .3, brow: 0 }, neseli: { smile: .8, brow: .3 }, ciddi: { smile: 0, brow: -.25 }, enerjik: { smile: .55, brow: .5 } };
/** Fills every empty or wrong answer, so a drawing is always possible. */
export function complete(a = {}) {
  const gender = a.gender in choices.gender ? a.gender : 'kadin', man = gender === 'erkek', base = { gender, name: '', job: '', height: man ? 178 : 166, weight: man ? 78 : 61, mood: 'sakin', hair: man ? 'kisa' : 'uzun', hairColor: 'koyu', skin: 'bugday', eyes: 'kahve', outfit: 'gomlek', color: 'mavi', beard: 'yok', glasses: false, seed: 5 }, out = { ...base, ...a, gender };
  for (const key of Object.keys(choices)) if (!(out[key] in choices[key])) out[key] = base[key]; out.height = within(out.height, limits.height, base.height); out.weight = within(out.weight, limits.weight, base.weight); if (!man) out.beard = 'yok'; else if (out.hair === 'basortusu' || out.hair === 'perde') out.hair = 'kisa'; if (!out.trousers) delete out.trousers; out.seed = +out.seed || 5; return out;
}
/** What `makePerson` needs. */
export function lookOf(answers) {
  const a = complete(answers), man = a.gender === 'erkek', [, hair, tips] = choices.hairColor[a.hairColor], skin = choices.skin[a.skin][1], eye = choices.eyes[a.eyes][1], color = choices.color[a.color][1], [r, g, b] = rgb(skin), clear = a.fine ? to(skin, '#fff3ee', .5) : skin, bmi = a.weight / (a.height / 100) ** 2, dark = a.color === 'siyah' || a.color === 'lacivert';
  return {
    man, seed: a.seed, size: a.height / (man ? 175 : 173), girth: Math.min(1.42, Math.max(.86, 1 + (bmi - 22) * .024)), mood: moods[a.mood], style: { uzun: 'long', perde: 'curtain', kut: 'bob', topuz: 'bun', atkuyrugu: 'tail', kisa: 'short', kivircik: 'curly', cokkisa: 'buzz', kel: 'bald', basortusu: 'scarf' }[a.hair], hair, tips, brow: mul(hair, tips ? .42 : a.hairColor === 'sari' || a.hairColor === 'kir' ? .7 : 1.05), lash: mul(hair, tips ? .3 : .55), fine: !!a.fine, face: faceOf(a.face),
    skin: clear, shade: `${r * .78 | 0},${g * .55 | 0},${b * .5 | 0}`, blush: `${Math.min(255, r * .97) | 0},${g * .63 | 0},${b * .62 | 0}`, lips: `${r * .83 | 0},${g * .44 | 0},${b * .47 | 0}`, eyes: [mul(eye, .4), eye, to(eye, '#ffffff', .42)], beard: a.beard === 'yok' ? null : a.beard, glasses: a.glasses, scarf: to(color, '#f3e6d2', dark ? .45 : .25), leg: man ? .056 : .05,
    outfit: { kind: { ceket: 'blazer', kazak: 'jumper', gomlek: 'shirt' }[a.outfit], shirt: a.outfit === 'gomlek' ? to(color, '#ffffff', dark ? .12 : .3) : '#f5f1ea', jacket: a.outfit === 'gomlek' ? undefined : color, trousers: a.trousers ? choices.trousers[a.trousers][1] : dark ? '#4a4c56' : '#2b303c', shoes: man ? '#3a2a22' : a.trousers === 'siyah' ? '#24222a' : '#231c1c' },
  };
}

const names = { kadin: ['Selin', 'Elif', 'Zeynep', 'Defne', 'Ayşe', 'Derya', 'Naz', 'Melis', 'Ceren', 'Ebru', 'Gizem', 'İpek', 'Nehir', 'Pelin', 'Sude', 'Yasemin'], erkek: ['Deniz', 'Mert', 'Emre', 'Can', 'Kerem', 'Barış', 'Ozan', 'Murat', 'Arda', 'Burak', 'Efe', 'Kaan', 'Onur', 'Selim', 'Tolga', 'Umut'] }, english = { kadin: ['Emma', 'Olivia', 'Grace', 'Chloe', 'Lucy', 'Nora', 'Ruby', 'Alice', 'Clara', 'Ella', 'Holly', 'Ivy', 'Julia', 'Megan', 'Rose', 'Zoe'], erkek: ['Jack', 'Oliver', 'Henry', 'Leo', 'Noah', 'Sam', 'Max', 'Adam', 'Ben', 'Dylan', 'Felix', 'George', 'Jacob', 'Lucas', 'Owen', 'Theo'] }, jobs = ['Arayüz', 'Sunucu', 'Test', 'Tasarım', 'Veri'];
/** "Otomatik": a full set of answers. Names that are used already are not taken again. */
export function anybody({ used = [], job, gender } = {}) {
  const any = o => { const k = Object.keys(o); return k[Math.random() * k.length | 0] }, g = gender ?? any(choices.gender), man = g === 'erkek', free = (lang === 'en' ? english : names)[g].filter(n => !used.includes(n)), height = Math.round((man ? 178 : 165) + (Math.random() + Math.random() - 1) * 17), bmi = 19.5 + Math.random() * Math.random() * 13;
  let n = 1; while (used.includes(T('Çalışan {0}', n))) n++; // when all names are taken
  return complete({ gender: g, name: free[Math.random() * free.length | 0] ?? T('Çalışan {0}', n), job: job ?? T(jobs[Math.random() * jobs.length | 0]), height, weight: Math.round(bmi * (height / 100) ** 2), mood: any(choices.mood), hair: (man ? ['kisa', 'kisa', 'kivircik', 'cokkisa', 'kel'] : ['uzun', 'kut', 'topuz', 'atkuyrugu', 'kivircik', 'kisa', 'basortusu', 'perde'])[Math.random() * (man ? 5 : 8) | 0], hairColor: any(choices.hairColor), skin: any(choices.skin), eyes: any(choices.eyes), outfit: any(choices.outfit), color: any(choices.color), beard: man ? any(choices.beard) : 'yok', glasses: Math.random() < .3, seed: 1 + Math.random() * 9999 | 0 });
}

/** Reads a sentence like "uzun boylu, 185 cm, kumral, gözlüklü ve sakallı". Everything happens on this computer. */
export function read(text) {
  const t = ' ' + text.toLocaleLowerCase('tr') + ' ', out = {}, has = (...words) => words.some(w => t.includes(w)), number = (...tests) => { for (const r of tests) { const m = t.match(r); if (m) return +m[1].replace(',', '.') } };
  if (has(' kadın', ' kız', ' bayan', ' hanım')) out.gender = 'kadin'; else if (has(' erkek', ' adam', ' bay ', ' bey ')) out.gender = 'erkek'; else if (has('sakal', 'bıyık')) out.gender = 'erkek'; else if (has('başörtü', 'topuz', 'kahkül')) out.gender = 'kadin';
  let h = number(/(\d[.,]\d\d)\s*(?:m\b|metre|boy)/, /(1\d\d|20\d)\s*(?:cm|santim|boy)/, /boy\S*\s*:?\s*(1\d\d|20\d|\d[.,]\d\d)/); if (h) out.height = h < 3 ? Math.round(h * 100) : h; else if (has('uzun boylu')) out.height = out.gender === 'kadin' ? 177 : 189; else if (has('kısa boylu')) out.height = out.gender === 'erkek' ? 165 : 155;
  const w = number(/(\d{2,3})\s*(?:kg|kilo)/, /kilo\S*\s*:?\s*(\d{2,3})/), m2 = ((out.height ?? (out.gender === 'erkek' ? 178 : 166)) / 100) ** 2; if (w) out.weight = w; else if (has('zayıf', 'ince yapılı')) out.weight = Math.round(18.5 * m2); else if (has('iri', 'kilolu', 'şişman', 'tombul')) out.weight = Math.round(30 * m2);
  const plain = t.replace(/(uzun|kısa) boylu/g, ' '); out.hair = has('başörtü') ? 'basortusu' : has(' kel') ? 'kel' : has('kahkül') ? 'perde' : has('at kuyruğu') ? 'atkuyrugu' : has('topuz') ? 'topuz' : has('kıvırcık') ? 'kivircik' : has('küt') ? 'kut' : has('çok kısa', 'üç numara', '3 numara') ? 'cokkisa' : /uzun\s+(\S+\s+)?saç/.test(plain) ? 'uzun' : /kısa\s+(\S+\s+)?saç/.test(plain) ? 'kisa' : undefined;
  const near = (part, table) => { for (const [word, key] of table) if (new RegExp(`${word}\\S*(\\s+\\S+)?\\s+${part}`).test(plain)) return key }; out.eyes = near('göz(?!lük)', [['siyah', 'siyah'], ['koyu kahve', 'koyukahve'], ['kahve', 'kahve'], ['ela', 'ela'], ['yeşil', 'yesil'], ['mavi', 'mavi']]); out.hairColor = has('uçları açık', 'uçlara doğru açıl', 'ombre') ? 'kumralsari' : has('kumral') ? 'kumral' : has('sarışın') ? 'sari' : has('kızıl') ? 'kizil' : near('saç', [['siyah', 'siyah'], ['koyu kahve', 'koyu'], ['kahve', 'kahve'], ['sarı', 'sari'], ['kır', 'kir'], ['beyaz', 'kir'], ['gri', 'kir']]);
  out.skin = has('esmer') ? 'esmer' : has('buğday') ? 'bugday' : has('beyaz tenli', 'açık tenli') ? 'acik' : has('koyu tenli', 'siyahi') ? 'koyu' : undefined; if (has('gözlük')) out.glasses = !has('gözlüksüz'); if (has('kirli sakal')) out.beard = 'kirli'; else if (has('sakalsız')) out.beard = 'yok'; else if (has('sakal')) out.beard = 'sakal'; else if (has('bıyık') && !has('bıyıksız')) out.beard = 'biyik';
  const cloth = [['ceket', 'ceket'], ['kazak', 'kazak'], ['gömle', 'gomlek']].find(([word]) => has(word)); if (cloth) { out.outfit = cloth[1]; out.color = near(cloth[0], [['lacivert', 'lacivert'], ['hardal', 'hardal'], ['bordo', 'bordo'], ['yeşil', 'yesil'], ['gri', 'gri'], ['siyah', 'siyah'], ['krem', 'krem'], ['beyaz', 'beyaz'], ['mavi', 'mavi']]) } out.trousers = near('panta?o?lon', [['siyah', 'siyah'], ['lacivert', 'lacivert'], ['gri', 'gri'], ['bej', 'bej'], ['krem', 'bej']]);
  out.mood = has('neşeli', 'güler yüzlü') ? 'neseli' : has('ciddi') ? 'ciddi' : has('enerjik', 'hareketli') ? 'enerjik' : has('sakin') ? 'sakin' : undefined; return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined));
}
/** The sample team of the test pictures. */
export const sample = { manager: complete({ name: 'Selin', job: 'Müdür', gender: 'kadin', height: 172, weight: 62, mood: 'sakin', hair: 'uzun', hairColor: 'koyu', skin: 'acik', eyes: 'kahve', outfit: 'ceket', color: 'lacivert', seed: 5 }), worker: complete({ name: 'Deniz', job: 'Arayüz', gender: 'erkek', height: 176, weight: 70, hair: 'kisa', hairColor: 'siyah', eyes: 'mavi', outfit: 'kazak', color: 'hardal', seed: 21 }), patron: complete({ name: 'Patron', gender: 'erkek', height: 178, weight: 78, outfit: 'gomlek' }) };
