// « Ajouter à mon agenda » sur un rappel (Tanguy, 29/12) : le proche qui accompagne Mamie chez le médecin met le
// rendez-vous dans SON agenda. Une copie, jamais une synchronisation : la fenêtre le dit avant d'ouvrir l'agenda.
//
// Selon l'appareil :
//   appli Android Papote (si elle connaît agenda()) : l'agenda du téléphone, rempli, répétition comprise ;
//   Android dans un navigateur, ou appli d'avant : Google Agenda (son appli ne reprend pas la répétition d'un lien) ;
//   iPhone, Safari et écran d'accueil : Google Agenda, ou l'agenda de l'iPhone (fichier .ics montré par iOS) ;
//   iPhone, autres navigateurs et appli iPhone Papote : Google Agenda seul (le .ics n'y ouvre pas l'agenda) ;
//   ordinateur : Google Agenda, ou un fichier .ics pour Outlook et les autres.
//
// L'heure d'un rappel est toujours celle de Paris (la tablette) : un proche à l'étranger la reçoit convertie.
import { fenetreMonAgenda, notice } from './ui.js';
import { dansAppliAndroid } from './appli-android.js';

const JOURS_ICS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const deux = (n) => String(n).padStart(2, '0');

const lireParis = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
/** { cle: 'AAAA-MM-JJ', heure: 'HH:MM' } à Paris, à cet instant. */
function aParis(instant) {
  const p = Object.fromEntries(lireParis.formatToParts(instant).map((x) => [x.type, x.value]));
  return { cle: `${p.year}-${p.month}-${p.day}`, heure: `${p.hour}:${p.minute}` };
}
/** L'instant (Date) où il est cette heure-là à Paris ce jour-là, été comme hiver. */
export function instantParis(cle, heure) {
  const vise = Date.parse(`${cle}T${heure}:00Z`);
  let t = vise;
  // Deux passes : la deuxième corrige quand le changement d'heure tombe entre les deux.
  for (let i = 0; i < 2; i++) {
    const vu = aParis(new Date(t));
    t += vise - Date.parse(`${vu.cle}T${vu.heure}:00Z`);
  }
  return new Date(t);
}
const plusJours = (cle, n) => new Date(Date.parse(`${cle}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const jourSemaine = (cle) => new Date(`${cle}T00:00:00Z`).getUTCDay();

/**
 * Le jour (« AAAA-MM-JJ ») de la prochaine sonnerie à mettre dans l'agenda, ou null : rappel passé, terminé ou en pause
 * sans date de fin. Les jours en pause sont sautés.
 */
export function premierJour(r, maintenant = new Date()) {
  if (!/^\d{2}:\d{2}$/.test(r?.time || '')) return null;
  const auj = aParis(maintenant);
  const possible = (cle) => (cle > auj.cle || (cle === auj.cle && r.time > auj.heure)) && !(r.enPauseJusquau && cle <= r.enPauseJusquau);
  if (r.repeat !== 'daily' && r.repeat !== 'weekly') return /^\d{4}-\d{2}-\d{2}$/.test(r.date || '') && possible(r.date) ? r.date : null;
  if (r.enPauseJusquau >= '9999') return null;
  const debut = r.enPauseJusquau >= auj.cle ? plusJours(r.enPauseJusquau, 1) : auj.cle;
  for (let i = 0; i < 8; i++) {
    const cle = plusJours(debut, i);
    if (r.finLe && cle > r.finLe) return null;
    if (possible(cle) && (r.repeat === 'daily' || (r.days || []).includes(jourSemaine(cle)))) return cle;
  }
  return null;
}

/** Ce qui va dans l'agenda, ou null. nom : le prénom de la personne (« Mamie Emma »). */
export function evenement(r, nom, maintenant = new Date()) {
  const cle = premierJour(r, maintenant);
  if (!cle) return null;
  const debut = instantParis(cle, r.time);
  // Un rappel n'a qu'une heure : une heure bloquée pour un rendez-vous, un quart d'heure pour le reste.
  const fin = new Date(debut.getTime() + (r.kind === 'rdv' ? 60 : 15) * 60_000);
  let regle = '';
  if (r.repeat === 'daily' || r.repeat === 'weekly') {
    regle = r.repeat === 'daily' ? 'FREQ=DAILY' : `FREQ=WEEKLY;BYDAY=${[1, 2, 3, 4, 5, 6, 0].filter((d) => r.days.includes(d)).map((d) => JOURS_ICS[d]).join(',')}`;
    if (r.finLe) regle += `;UNTIL=${utc(instantParis(r.finLe, r.time))}`;
  }
  const titre = String(r.title || 'Rappel').replace(/\s+/g, ' ').trim();
  return {
    id: String(r.id || ''), debut, fin, regle,
    titre: nom ? `${titre} (${nom})` : titre,
    texte: 'Copié depuis Papote. Si le rappel change dans Papote, il ne change pas ici.',
  };
}

const utc = (d) => `${d.toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`;
const local = (d) => { const p = aParis(d); return `${p.cle.replace(/-/g, '')}T${p.heure.replace(':', '')}00`; };

/** Google Agenda, évènement rempli. « render » est la seule adresse que l'appli Android ouvre sur l'évènement. */
export function lienGoogle(e) {
  const q = new URLSearchParams({ action: 'TEMPLATE', text: e.titre, dates: `${utc(e.debut)}/${utc(e.fin)}`, ctz: 'Europe/Paris', details: e.texte });
  if (e.regle) q.set('recur', `RRULE:${e.regle}`);
  return `https://calendar.google.com/calendar/render?${q}`;
}

// Lignes de 75 octets au plus (RFC 5545), sans couper un caractère accentué.
function plier(ligne) {
  const morceaux = [];
  let m = '';
  let octets = 0;
  for (const c of ligne) {
    const n = new TextEncoder().encode(c).length;
    if (octets + n > 73) { morceaux.push(m); m = ''; octets = 0; }
    m += c;
    octets += n;
  }
  return [...morceaux, m].join('\r\n ');
}
const echapper = (t) => t.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');

/** Le même évènement en fichier .ics (iPhone, Outlook…). Heure de Paris, pour que la répétition suive l'été et l'hiver. */
export function fichierIcs(e, maintenant = new Date()) {
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Papote//Rappels//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VTIMEZONE', 'TZID:Europe/Paris',
    'BEGIN:DAYLIGHT', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'TZNAME:CEST', 'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT',
    'BEGIN:STANDARD', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'TZNAME:CET', 'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD',
    'END:VTIMEZONE',
    'BEGIN:VEVENT', `UID:${e.id || utc(maintenant)}@mapapote.fr`, `DTSTAMP:${utc(maintenant)}`,
    `DTSTART;TZID=Europe/Paris:${local(e.debut)}`, `DTEND;TZID=Europe/Paris:${local(e.fin)}`,
    ...(e.regle ? [`RRULE:${e.regle}`] : []),
    `SUMMARY:${echapper(e.titre)}`, `DESCRIPTION:${echapper(e.texte)}`,
    'END:VEVENT', 'END:VCALENDAR', '',
  ].map(plier).join('\r\n');
}

/** Où peut aller la copie, selon l'appareil : liste de 'telephone' | 'google' | 'iphone' | 'fichier'. */
export function agendasPossibles(ua = navigator.userAgent, ipad = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1, pont = dansAppliAndroid() && typeof window.PapoteAndroid.agenda === 'function') {
  if (pont) return ['telephone'];
  if (/android/i.test(ua)) return ['google'];
  if (/iphone|ipad|ipod/i.test(ua) || ipad) return /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|DuckDuckGo|GSA\/|FBAN|FBAV|Instagram|PapoteiOS\//.test(ua) ? ['google'] : ['google', 'iphone'];
  return ['google', 'fichier'];
}

function ouvrirLien(href, fichier = '') {
  const a = document.createElement('a');
  a.href = href;
  if (fichier) a.download = fichier; else { a.target = '_blank'; a.rel = 'noopener'; }
  document.body.append(a);
  a.click();
  a.remove();
}

function ouvrir(ou, e) {
  if (ou === 'telephone') { window.PapoteAndroid.agenda(e.titre, e.texte, e.debut.getTime(), e.fin.getTime(), e.regle); return; }
  if (ou === 'google') { ouvrirLien(lienGoogle(e)); return; }
  const url = URL.createObjectURL(new Blob([fichierIcs(e)], { type: 'text/calendar;charset=utf-8' }));
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  // iPhone : sans « download », iOS montre lui-même l'évènement à ajouter (comme la fiche contact, famille.js).
  if (ou === 'iphone') location.href = url;
  else ouvrirLien(url, `${e.titre.replace(/[^\p{L}\p{N} -]/gu, '').trim().slice(0, 60) || 'Rappel'}.ics`);
}

// L'appli Google Agenda d'un téléphone ouvre bien l'évènement, mais peut oublier « tous les jours » (son lien n'a pas de
// répétition) : le dire avant, plutôt que de laisser croire que c'est fait.
const repetitionAVerifier = (r, choix) => r.repeat !== 'once' && choix[0] === 'google' && !choix.includes('fichier');

/** Un seul agenda possible (Android) : le toucher l'ouvre tout de suite, et la phrase à lire avant est sous le bouton. */
export function noteAgenda(r) {
  const choix = agendasPossibles();
  if (choix.length > 1) return '';
  return repetitionAVerifier(r, choix) ? 'Une copie. Vérifiez la répétition avant d\'enregistrer.' : 'Une copie : elle ne suivra pas les changements.';
}

/** « Ajouter à mon agenda » : ouvre l'agenda, ou demande lequel quand il y en a deux. À appeler pendant le toucher. */
export function ajouterAMonAgenda(r, nom) {
  const e = evenement(r, nom);
  if (!e) { notice('Ce rappel est déjà passé.'); return; }
  const choix = agendasPossibles();
  const aller = (ou) => {
    try { ouvrir(ou, evenement(r, nom) || e); } catch (err) {
      console.error('Agenda non ouvert', err);
      notice("L'agenda n'a pas pu s'ouvrir. Réessayez dans un instant.");
    }
  };
  if (choix.length === 1) aller(choix[0]);
  else fenetreMonAgenda(choix, repetitionAVerifier(r, choix), aller);
}
