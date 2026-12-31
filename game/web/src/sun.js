// The real time outside. The clock is the clock of Central Europe, or the clock of your computer if you choose it,
// and the height of the sun is calculated for that place and that day. So it is dark early in winter and late in summer.
const PLACES = { 'Europe/Berlin': [52.5, 13.4], 'Europe/Istanbul': [41, 29] }, RAD = Math.PI / 180;
export const EUROPE = 'Europe/Berlin', here = Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Hours between a time zone and UTC. */
const offset = (zone, date) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(date).map(x => [x.type, +x.value])); return (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(date / 60000) * 60000) / 3600000 };
/** Other places are not known exactly: the zone gives the longitude, and the latitude is the middle of Europe. */
const placeOf = (zone, date) => PLACES[zone] ?? [48, offset(zone, new Date(Date.UTC(date.getUTCFullYear(), 0, 1))) * 15];

/** How high the sun is, in degrees, and if it is on its way up. */
export function sunAt(date, zone) {
  const [lat, long] = placeOf(zone, date), day = (date - Date.UTC(date.getUTCFullYear(), 0, 1)) / 86400000, a = 2 * Math.PI * day / 365.25;
  const lean = .006918 - .399912 * Math.cos(a) + .070257 * Math.sin(a) - .006758 * Math.cos(2 * a) + .000907 * Math.sin(2 * a), late = 229.18 * (.000075 + .001868 * Math.cos(a) - .032077 * Math.sin(a) - .014615 * Math.cos(2 * a) - .040849 * Math.sin(2 * a));
  const turn = (((day % 1) * 1440 + late + long * 4) / 4 - 180) * RAD, up = Math.sin(lat * RAD) * Math.sin(lean) + Math.cos(lat * RAD) * Math.cos(lean) * Math.cos(turn); return { height: Math.asin(up) / RAD, rising: Math.sin(turn) < 0 };
}
const soft = (from, to, v) => { const t = Math.min(1, Math.max(0, (v - from) / (to - from))); return Math.round(t * t * (3 - 2 * t) * 250) / 250 };
/** What we show: full day, a low sun, or night, and the steps between two of them. */
export function mixAt(date, zone) {
  const { height, rising } = sunAt(date, zone), low = rising ? 'morning' : 'evening', day = soft(1, 7, height), night = soft(-2, -9, height); return Object.fromEntries([['day', day], [low, 1 - Math.max(day, night)], ['night', night]].filter(([, v]) => v > 0));
}
export const clockAt = (date, zone, lang) => date.toLocaleTimeString(lang, { timeZone: zone, hour: '2-digit', minute: '2-digit' });
