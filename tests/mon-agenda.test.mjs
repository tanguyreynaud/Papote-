// « Ajouter à mon agenda » (web/js/mon-agenda.js, 29/12) : jour, heure de Paris, répétition, lien Google et fichier .ics.
// Node lit la page sans navigateur : les fenêtres (ui.js) et le pont Android sont remplacés par des vides.
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../web/js/mon-agenda.js', import.meta.url), 'utf8')
  .replace(/^import .*ui\.js';$/m, 'const fenetreMonAgenda = () => {}, notice = () => {};')
  .replace(/^import .*appli-android\.js';$/m, 'const dansAppliAndroid = () => false;');
const m = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);

const HIVER = new Date('2026-12-29T09:00:00Z'); // mardi, 10 h à Paris
const rdv = { id: 'r1', title: 'Cardiologue', kind: 'rdv', repeat: 'once', date: '2027-01-05', time: '14:30' };
const lire = (e) => new URL(m.lienGoogle(e)).searchParams;

test('une seule fois : 14 h 30 à Paris, une heure, quel que soit le fuseau du téléphone', () => {
  const q = lire(m.evenement(rdv, 'Mamie Emma', HIVER));
  assert.equal(q.get('dates'), '20270105T133000Z/20270105T143000Z');
  assert.equal(q.get('ctz'), 'Europe/Paris');
  assert.equal(q.get('text'), 'Cardiologue (Mamie Emma)');
  assert.equal(q.has('recur'), false);
});

test('en été, 14 h 30 à Paris est 12 h 30 UTC ; les jours de changement d\'heure aussi', () => {
  assert.equal(m.instantParis('2027-07-01', '14:30').toISOString(), '2027-07-01T12:30:00.000Z');
  assert.equal(m.instantParis('2027-03-28', '01:30').toISOString(), '2027-03-28T00:30:00.000Z');
  assert.equal(m.instantParis('2027-03-28', '09:00').toISOString(), '2027-03-28T07:00:00.000Z');
  assert.equal(m.instantParis('2027-10-31', '09:00').toISOString(), '2027-10-31T08:00:00.000Z');
  assert.equal(m.instantParis('2027-10-31', '00:10').toISOString(), '2027-10-30T22:10:00.000Z');
});

test('certains jours, avec une fin : prochain jour choisi, répétition jusqu\'à la dernière sonnerie', () => {
  const e = m.evenement({ id: 'k', title: 'Kiné', kind: 'rdv', repeat: 'weekly', days: [0, 4, 1], time: '09:00', finLe: '2027-04-30' }, 'Mamie', HIVER);
  assert.equal(e.debut.toISOString(), '2026-12-31T08:00:00.000Z');
  assert.equal(e.regle, 'FREQ=WEEKLY;BYDAY=MO,TH,SU;UNTIL=20270430T070000Z');
  assert.equal(lire(e).get('recur'), `RRULE:${e.regle}`);
});

test('tous les jours : aujourd\'hui si l\'heure n\'est pas passée, sinon demain ; les jours en pause sont sautés', () => {
  const r = { id: 'd', title: 'Doliprane', kind: 'medicament', repeat: 'daily' };
  assert.equal(m.premierJour({ ...r, time: '10:01' }, HIVER), '2026-12-29');
  assert.equal(m.premierJour({ ...r, time: '10:00' }, HIVER), '2026-12-30');
  assert.equal(m.premierJour({ ...r, time: '10:01', enPauseJusquau: '2027-01-15' }, HIVER), '2027-01-16');
  assert.equal(m.premierJour({ ...r, time: '10:01', enPauseJusquau: '2026-12-01' }, HIVER), '2026-12-29');
});

test('rien à copier : passé, terminé, en pause sans fin, sans heure', () => {
  assert.equal(m.premierJour({ ...rdv, date: '2026-12-28' }, HIVER), null);
  assert.equal(m.premierJour({ ...rdv, date: '2026-12-29', time: '09:59' }, HIVER), null);
  assert.equal(m.premierJour({ ...rdv, enPauseJusquau: '9999-12-31' }, HIVER), null);
  assert.equal(m.premierJour({ repeat: 'daily', time: '09:00', enPauseJusquau: '9999-12-31' }, HIVER), null);
  assert.equal(m.premierJour({ repeat: 'daily', time: '09:00', finLe: '2026-12-28' }, HIVER), null);
  assert.equal(m.premierJour({ repeat: 'weekly', days: [], time: '09:00' }, HIVER), null);
  assert.equal(m.premierJour({ ...rdv, time: undefined }, HIVER), null);
});

test('fichier .ics : heure de Paris, caractères protégés, lignes de 75 octets au plus', () => {
  const ics = m.fichierIcs(m.evenement({ ...rdv, title: `Hôpital, étage 2 ; Dr Müller ${'é'.repeat(80)}` }, 'Mamie', HIVER), HIVER);
  assert.match(ics, /\r\nDTSTART;TZID=Europe\/Paris:20270105T143000\r\nDTEND;TZID=Europe\/Paris:20270105T153000\r\n/);
  assert.match(ics, /\r\nUID:r1@mapapote\.fr\r\n/);
  assert.ok(ics.split('\r\n').every((l) => Buffer.byteLength(l) <= 75));
  assert.ok(ics.replace(/\r\n /g, '').includes(`SUMMARY:Hôpital\\, étage 2 \\; Dr Müller ${'é'.repeat(80)} (Mamie)`));
  assert.doesNotMatch(ics.replace(/\r\n/g, ''), /[\r\n]/);
});

test('les choix suivent l\'appareil', () => {
  const ip = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';
  assert.deepEqual(m.agendasPossibles('Mozilla/5.0 (Linux; Android 16; Pixel 9a) Chrome/143', false, false), ['google']);
  assert.deepEqual(m.agendasPossibles('x', false, true), ['telephone']);
  assert.deepEqual(m.agendasPossibles(ip, false, false), ['google', 'iphone']);
  assert.deepEqual(m.agendasPossibles(ip.replace('Version/18.0', 'CriOS/143'), false, false), ['google']);
  assert.deepEqual(m.agendasPossibles(`${ip} PapoteiOS/1.0`, false, false), ['google']);
  assert.deepEqual(m.agendasPossibles('Mozilla/5.0 (Windows NT 10.0) Chrome/143', false, false), ['google', 'fichier']);
});
