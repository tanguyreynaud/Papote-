// Agenda côté famille : rappels (créer, lister, supprimer, voir quand Mamie a confirmé)
// et anniversaires de la famille, que la tablette rappelle le jour J.
import {
  db, doc, getDoc, collection, ecouter, serverTimestamp, writeBatch, bumpRev, deleteField, updateDoc, increment, horsReseau,
} from './firebase.js';
import { notice, askConfirm, chooseAction, fonduNouveaux, glisserDebut, listeCourte, boutonDeListe, hauteurDouce, partir, heureFr, deOuD, questionFaire, Rate, GARDE } from './ui.js';
import { ajouterAMonAgenda, noteAgenda, premierJour } from './mon-agenda.js';

const $ = (id) => document.getElementById(id);
const JOURS_COURTS = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'];
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const KINDS = { medicament: 'Médicament', rdv: 'Rendez-vous', autre: 'Autre' };

let session = null;
// Abonnement en pause ou arrêté : le serveur refuse tout ajout et tout changement. Dit avant d'ouvrir la fenêtre, comme
// pour une photo (paused, famille.js) ; avant, l'échec accusait la connexion une fois tout rempli (31/12).
let bloque = () => false;
export function bloquerAgendaSi(f) { bloque = f; }
// Fermer la fenêtre une fois le rappel enregistré : directement (refermer('sheet'), famille.js), jamais par un « retour ».
// Un SOS ou un appel de Mamie arrivé pendant l'enregistrement prenait ce retour pour lui : le SOS se fermait tout seul,
// et la fenêtre du rappel restait ouverte, vide, avec un bouton qui ne répondait plus (01/01).
let fermerFeuille = () => history.back();
export function fermerAgendaPar(f) { fermerFeuille = f; }
let stops = [];
// Photo de l'anniversaire en cours de saisie : data URL, null (aucune) ; préparée par famille.js (visageCarre).
let bdayPhoto = null;
let preparerPhoto = null;
let photoEnRoute = null; // préparation en cours (une grande photo prend une à deux secondes)
function montrerPhoto() {
  $('bday-photo-img').hidden = !bdayPhoto;
  if (bdayPhoto) $('bday-photo-img').src = bdayPhoto;
  $('bday-photo-retirer').hidden = !bdayPhoto;
  $('bday-photo-texte').textContent = bdayPhoto ? 'Changer la photo' : 'Ajouter une photo (facultatif)';
}
$('bday-photo-choisir').addEventListener('click', () => $('in-bday-photo').click());
$('bday-photo-retirer').addEventListener('click', () => { photoEnRoute = null; bdayPhoto = null; montrerPhoto(); garderBrouillon(); });
$('in-bday-photo').addEventListener('change', async (e) => {
  // Le champ n'est vidé qu'après la lecture de la photo (copie provisoire de Safari sur iPhone, nuit du 02/12).
  const input = e.target;
  const file = input.files && input.files[0];
  const ouverture = feuilleNo;
  let preparation = null;
  try {
    if (!file || !preparerPhoto) return;
    preparation = preparerPhoto(file);
    photoEnRoute = preparation;
    const prete = await preparation;
    // Fenêtre refermée, ou autre photo choisie, pendant la préparation : elle n'est plus pour cet anniversaire (01/01).
    if (!encoreOuverte(ouverture) || photoEnRoute !== preparation) return;
    bdayPhoto = prete;
    montrerPhoto();
    garderBrouillon();
  } catch (err) {
    console.error(err);
    if (encoreOuverte(ouverture) && photoEnRoute === preparation) fail('Cette photo ne peut pas être lue. Essayez-en une autre.', $('bday-photo-choisir'));
  } finally {
    input.value = '';
    if (photoEnRoute === preparation) photoEnRoute = null;
  }
});
let reminders = [];
let birthdays = [];
let seg = 'reminder';
// Élément en cours de modification : { coll: 'reminders' | 'birthdays', id }, sinon null (ajout).
let editing = null;

// Le jour à Paris, comme la tablette et le serveur (24/12) : au jour du téléphone, un proche à l'étranger dont la date
// était déjà au lendemain effaçait le rappel « une seule fois » de ce soir avant qu'il ait sonné.
const todayKey = () => paris(0).cle;

function describe(r) {
  // La fin est celle du rappel : à côté de ses jours (31/12 : après « La tablette prévient », on lisait autre chose).
  const fin = r.finLe && !termine(r) ? `, jusqu'au ${dateCourte(r.finLe)}` : '';
  if (r.repeat === 'daily') return `Tous les jours à ${heureFr(r.time)}${fin}`;
  if (r.repeat === 'weekly') {
    const jours = [1, 2, 3, 4, 5, 6, 0].filter((d) => (r.days || []).includes(d));
    const quels = jours.length === 7 ? 'Tous les jours' : jours.length === 1 ? `Tous les ${JOURS[jours[0]]}s`
      : jours.join() === '1,2,3,4,5' ? 'Du lundi au vendredi' : `Le ${jours.map((d) => JOURS_COURTS[d]).join(', ')}`;
    return `${quels} à ${heureFr(r.time)}${fin}`;
  }
  const date = r.date ? new Date(`${r.date}T00:00`) : null;
  const label = date ? date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/(^| )1 /, '$11er ') : ''; // « 1er » (09/12)
  return `Le ${label} à ${heureFr(r.time)}`;
}

const POUR_TOUJOURS = '9999-12-31';
const dateCourte = (j) => new Date(`${j}T00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }).replace(/^1 /, '1er ');
const enPause = (r) => !!r.enPauseJusquau && r.enPauseJusquau >= todayKey();
const avanceTexte = (m) => (m === 0 ? 'à l\'heure seulement' : m >= 60 ? `${m / 60} h avant` : `${m} min avant`);

// Rappel répété dont la date de fin est passée : il ne sonne plus.
const termine = (r) => /^(daily|weekly)$/.test(r.repeat) && !!r.finLe && r.finLe < todayKey();

// « Une seule fois » dont le jour est passé : effacé tout seul.
const fini = (r) => r.repeat === 'once' && !!r.date && r.date < todayKey();

// Complément sous l'heure : annonce, ou jour de fin d'un rappel terminé.
function details(r) {
  if (termine(r)) return `Terminé le ${dateCourte(r.finLe)}`;
  return `La tablette prévient ${avanceTexte(Number.isInteger(r.avanceMin) ? r.avanceMin : 15)}`;
}

// « 8 h », « 15 min », « 86 ans » ne se coupent pas en bout de ligne (petit téléphone, 31/12).
function ecrireInsecable(p, texte) {
  p.replaceChildren(...texte.split(/(\d+ (?:h \d\d|h|min|ans?)(?![\p{L}\d]))/u).filter(Boolean).map((t, i) => {
    if (!/^\d+ (h|min|an)/.test(t)) return t;
    const s = document.createElement('span');
    s.className = 'insecable';
    s.textContent = t;
    return s;
  }));
}

// Sans réseau, une écriture ne répond jamais : elle est gardée et part toute seule à son retour. Rend false dans ce cas
// (ou si le serveur reste muet 15 s), pour le dire au lieu de laisser le geste sans réponse.
const GARDE_SANS_RESEAU = 'Pas de réseau : enregistré dès son retour';
async function ecrireSansAttendre(ecriture) {
  const parti = await Promise.race([ecriture.then(() => true),
    new Promise((r) => setTimeout(() => r(false), horsReseau() ? 600 : 15_000))]);
  if (!parti) ecriture.catch((err) => {
    console.warn('Agenda : écriture en attente refusée', err);
    // « Enregistré dès son retour » a été dit : refusé finalement, ça se dit aussi (25/12).
    toastAgenda(PAS_ENREGISTRE);
  });
  return parti;
}

// Mettre en pause sans supprimer : la tablette n'affiche plus le rappel jusqu'à la date choisie (comprise).
// uneFois : « Seulement la prochaine fois » (ap13, Tanguy 19/12) : la pause va jusqu'au jour de la prochaine sonnerie,
// et la liste dit « Ne sonnera pas sur la tablette jeudi 24 décembre (une seule fois) ». La tablette n'a rien de neuf
// à savoir : elle suit déjà enPauseJusquau (happensOn), comme l'alerte du serveur (rappelCeJour).
async function changerPause(r, valeur, uneFois = false) {
  const batch = writeBatch(db);
  batch.update(doc(db, 'families', session.fid, 'reminders', r.id), { enPauseJusquau: valeur, pauseUneFois: uneFois ? true : deleteField() });
  bumpRev(batch, session.fid);
  return ecrireSansAttendre(batch.commit());
}
// Jour et heure à Paris : la tablette et le serveur comptent à l'heure de Paris, même pour un proche à l'étranger
// (relecture Fable, 19/12).
function paris(decalageJours = 0) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date()).map((x) => [x.type, x.value]));
  const d = new Date(Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day) + decalageJours));
  return { cle: d.toISOString().slice(0, 10), semaine: d.getUTCDay(), heure: `${p.hour}:${p.minute}` };
}
const minutes = (hhmm) => { const [h, m] = String(hhmm || '').split(':').map(Number); return h * 60 + m; };
const tombeLe = (r, cle, semaine) => !(r.finLe && cle > r.finLe) && (r.repeat === 'daily' || (r.repeat === 'weekly' && (r.days || []).includes(semaine)));

// Sonnerie d'aujourd'hui passée depuis moins d'une heure et pas confirmée : la tablette la montre encore. Rend l'heure
// (« 12:44 ») à partir de laquelle on pourra sauter la prochaine fois, sinon null.
function encoreAffiche(r) {
  if (r.repeat !== 'daily' && r.repeat !== 'weekly') return null;
  const auj = paris(0);
  const ecart = minutes(auj.heure) - minutes(r.time);
  if (!tombeLe(r, auj.cle, auj.semaine) || ecart < 0 || ecart >= 60 || (r.lastAck && r.lastAck.startsWith(auj.cle))) return null;
  const fin = minutes(r.time) + 60;
  return `${String(Math.floor(fin / 60) % 24).padStart(2, '0')}:${String(fin % 60).padStart(2, '0')}`;
}

// Jour (« AAAA-MM-JJ ») de la prochaine sonnerie d'un rappel répété, ou null. Aujourd'hui compte si l'heure n'est pas
// encore passée. Même règle que la tablette (happensOn) : jours de la semaine, date de fin.
// null aussi pendant l'heure qui suit la sonnerie d'aujourd'hui, si Mamie ne l'a pas confirmée : la tablette le montre
// encore, et la pause (qui commence aujourd'hui) le fermerait tout de suite (relecture Fable, 19/12).
function prochaineFois(r) {
  if (r.repeat !== 'daily' && r.repeat !== 'weekly') return null;
  const auj = paris(0);
  if (encoreAffiche(r)) return null;
  for (let i = 0; i < 8; i++) {
    const j = paris(i);
    if (r.finLe && j.cle > r.finLe) return null;
    if (i === 0 && String(r.time || '') <= j.heure) continue;
    if (tombeLe(r, j.cle, j.semaine)) return j.cle;
  }
  return null;
}
const jourLong = (j) => new Date(`${j}T00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/ 1 /, ' 1er ');
const unJourSaute = (r) => enPause(r) && r.pauseUneFois === true;
// Le jour sauté est aujourd'hui et l'heure est passée : il est dit « en pause ». Pas « n'a pas sonné » : une tablette
// sans réseau a pu ne pas recevoir la pause à temps (25/12).
const dejaPasse = (r) => { const auj = paris(0); return r.enPauseJusquau === auj.cle && String(r.time || '') <= auj.heure; };

// reprendre : ce que disait le bouton touché. Un autre proche a pu mettre en pause (ou reprendre) entre-temps : « Mettre en
// pause » ne doit jamais faire repartir un rappel (01/01).
const dejaChange = (texte) => notice(`Ce rappel vient d'être ${texte} par un autre proche.`);
async function pause(r, reprendre = enPause(r)) {
  if (bloque()) return;
  if (!reminders.some((x) => x.id === r.id)) { dejaChange('supprimé'); return; }
  if (reprendre !== enPause(r)) { dejaChange(enPause(r) ? 'mis en pause' : 'repris'); return; }
  if (reprendre) {
    const saute = unJourSaute(r);
    const parti = await changerPause(r, deleteField());
    toastAgenda(!parti ? GARDE_SANS_RESEAU : saute && !dejaPasse(r) ? `Le rappel sonnera bien ${jourLong(r.enPauseJusquau)}` : 'Rappel repris');
    return;
  }
  const jour = (n) => paris(n).cle;
  // Rappel répété : « Seulement la prochaine fois » remplace « Aujourd'hui seulement », qui ne servait à rien quand
  // le rappel était déjà passé ou ne tombait pas aujourd'hui (Tanguy, 19/12). Rappel d'une seule fois : inchangé.
  const prochaine = prochaineFois(r);
  // Une seule fois, un autre jour qu'aujourd'hui : « Aujourd'hui seulement » ne changerait rien (31/12).
  const premier = !/^(daily|weekly)$/.test(r.repeat)
    ? r.date !== jour(0) ? [] : [{ label: 'Aujourd\'hui seulement', value: jour(0) }]
    : prochaine ? [{ label: `Seulement ${jourLong(prochaine)}`, value: `une-fois:${prochaine}` }] : [];
  // Tanguy (19/12, « une ligne grise qui explique ») : le choix manquant est dit, avec l'heure où il revient.
  const attente = encoreAffiche(r);
  const note = attente ? `« Seulement une fois » : possible à partir de ${heureFr(attente)} (le rappel est encore affiché sur la tablette).` : '';
  const choix = await chooseAction('Mettre en pause', [
    ...premier,
    { label: '1 semaine', value: jour(6) },
    { label: '1 mois', value: jour(29) },
    { label: 'Jusqu\'à ce que je le reprenne', value: POUR_TOUJOURS },
  ], null, '', note);
  if (!choix) return;
  // Changé par un autre proche pendant le choix : le jour à sauter et les avertissements valaient pour l'ancienne heure.
  const frais = reminders.find((x) => x.id === r.id);
  if (!frais) { dejaChange('supprimé'); return; }
  if (enPause(frais)) { dejaChange('mis en pause'); return; }
  if (['time', ...QUAND].some((c) => JSON.stringify(frais[c] ?? null) !== JSON.stringify(r[c] ?? null))) { dejaChange('modifié'); return; }
  if (choix.startsWith('une-fois:')) {
    const j = choix.slice(9);
    const parti = await changerPause(r, j, true);
    toastAgenda(!parti ? GARDE_SANS_RESEAU : `Le rappel ne sonnera pas ${jourLong(j)}`);
    return;
  }
  // Prévu une seule fois, pendant la pause : il s'effacerait sans avoir jamais sonné (Tanguy, 31/12).
  if (!/^(daily|weekly)$/.test(r.repeat) && r.date && r.date <= choix && `${r.date} ${r.time || ''}` > `${paris(0).cle} ${paris(0).heure}`
    && !await askConfirm(`Ce rappel est prévu ${r.date === jour(0) ? 'aujourd\'hui' : jourLong(r.date)}, pendant la pause. Il ne sonnera jamais, sauf si vous le reprenez avant.`, 'Mettre en pause')) return;
  // Pareil pour un rappel répété qui se termine pendant la pause, ou juste après, avant son prochain jour.
  if (r.finLe && choix < POUR_TOUJOURS && !premierJour({ ...r, enPauseJusquau: choix }) && premierJour(r)
    && !await askConfirm(`Ce rappel se termine le ${dateCourte(r.finLe)}${r.finLe <= choix ? ', pendant la pause' : ''}. Il ne sonnera plus, sauf si vous le reprenez avant.`, 'Mettre en pause')) return;
  toastAgenda(await changerPause(r, choix) ? 'Rappel en pause' : GARDE_SANS_RESEAU);
}

// Qui peut modifier, mettre en pause ou supprimer (Tanguy, 16/12, comme les photos et les messages) : celui qui l'a
// ajouté et les responsables. Les autres le voient seulement. Ajouté avant le 16/12 (sans auteur) : les responsables.
// Mêmes droits dans firestore.rules (gereAgenda).
const responsable = () => !!session && (session.family?.createdBy === session.uid || (session.family?.admins || []).includes(session.uid));
// Son propre anniversaire (membre-<uid>, donné dans « Vos informations ») : toujours à soi.
const peutGerer = (x) => responsable() || (!!x.auteur && x.auteur === session?.uid) || x.id === `membre-${session?.uid}`;
function nonAutorise(x, quoi) {
  const qui = x.auteur && x.createdBy ? `${x.createdBy}, qui l'a ajouté,` : null;
  notice(`Seuls ${qui ? `${qui} et ` : ''}les responsables de la famille peuvent modifier ${quoi}.`);
}

// Le bouton « ⋮ » d'une ligne (Tanguy, 29/12) : tout ce qu'on peut y faire est dans son menu.
function boutonMenu(label, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'icon-btn member-more';
  b.setAttribute('aria-label', label);
  b.textContent = '⋮';
  b.addEventListener('click', onClick);
  return b;
}

async function remove(kind, id, fid) {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'families', fid, kind, id));
  bumpRev(batch, fid);
  const parti = await ecrireSansAttendre(batch.commit());
  // Toute action faite se dit, comme « Message supprimé » (cohérence, 23/11), dans la fenêtre de la question (29/12).
  const mot = kind === 'reminders' ? 'Rappel supprimé' : 'Anniversaire supprimé';
  return parti ? [mot, '', { bref: true }] : GARDE;
}
// fid : la famille où la question a été posée (son propre anniversaire porte le même nom dans toutes ses familles).
const supprimer = (question, kind, id, li, fid = session.fid) => questionFaire(question, async () => {
  const depart = partir(li);
  await depart.fini;
  try { return await remove(kind, id, fid); } catch (err) {
    depart.revenir();
    console.error(err);
    throw new Rate(kind === 'reminders' ? 'Le rappel est toujours là' : 'L\'anniversaire est toujours là', 'La suppression n\'a pas marché. Vérifiez la connexion de ce téléphone.');
  }
});

// Ligne touchée hors de ses boutons : comme « Modifier » (audit des touchers, 17/11 : rien ne se passait).
// Icône illustrée à gauche de la ligne (Tanguy, 24/12), dans le style des tuiles de l'accueil. Un rendez-vous à une
// date précise la montre sur son calendrier ; un rendez-vous qui revient a un calendrier avec des cases.
const OMBRE = 'fill="#000" opacity=".2"';
const calendrier = (contenu) => `<g transform="rotate(5 32 32)"><rect x="9" y="11" width="46" height="49" rx="8" ${OMBRE}/><rect x="9" y="8" width="46" height="49" rx="8" fill="#fff"/><path d="M17 8h30a8 8 0 0 1 8 8v7H9v-7a8 8 0 0 1 8-8z" fill="#22201d"/>${contenu}</g>`;
const DESSINS = {
  medicament: `<g transform="rotate(-38 32 32)"><rect x="4" y="22" width="54" height="24" rx="12" ${OMBRE}/><rect x="6" y="20" width="52" height="24" rx="12" fill="#fff"/><path d="M32 20h14a12 12 0 0 1 0 24H32z" fill="#fde047"/></g>`,
  rdv: calendrier('<path d="M17 30h7v7h-7zM28.500 30h7v7h-7zM17 42h7v7h-7zM40 42h7v7h-7z" fill="#c4b5fd"/><path d="M40 30h7v7h-7zM28.500 42h7v7h-7z" fill="#6d28d9"/>'),
  autre: `<path d="M32 10c-10 0-16 7-16 17v9l-5 8c-1 1.700 0 4 2 4h38c2 0 3-2.300 2-4l-5-8v-9c0-10-6-17-16-17z" ${OMBRE}/><circle cx="32" cy="50" r="7" fill="#fde047"/><circle cx="32" cy="9" r="4" fill="#fde047"/><path d="M32 8c-10 0-16 7-16 17v9l-5 8c-1 1.700 0 4 2 4h38c2 0 3-2.300 2-4l-5-8v-9c0-10-6-17-16-17z" fill="#fff"/>`,
  anniv: `<path d="M32 5c3 4 4.500 6 4.500 8.500a4.500 4.500 0 0 1-9 0C27.500 11 29 9 32 5z" fill="#fde047"/><path d="M29.500 19h5v10h-5z" fill="#fff"/><rect x="7" y="31" width="50" height="28" rx="6" ${OMBRE}/><rect x="7" y="28" width="50" height="28" rx="6" fill="#fff"/><path d="M7 38v-4a6 6 0 0 1 6-6h38a6 6 0 0 1 6 6v4c0 5-8 5-8 0 0 5-9 5-9 0 0 5-8 5-8 0 0 5-8 5-8 0 0 5-9 5-9 0 0 5-8 5-8 0z" fill="#f472b6"/>`,
};
const moisCourt = (d) => d.toLocaleDateString('fr-FR', { month: 'short' });
function illustration(genre, cleDate) {
  const s = document.createElement('span');
  s.className = `reminder-ill fond-ill fond-${genre}`;
  s.setAttribute('aria-hidden', 'true');
  const d = genre === 'rdv' && cleDate ? new Date(`${cleDate}T00:00`) : null;
  const dessin = d && !Number.isNaN(d.getTime())
    ? calendrier(`<text class="il-mois" x="32" y="19.500">${moisCourt(d)}</text><text class="il-jour" x="32" y="50">${d.getDate()}</text>`)
    : DESSINS[genre];
  s.innerHTML = `<svg viewBox="0 0 64 64">${dessin}</svg>`;
  return s;
}

// La tuile « Rappels » de l'accueil montre la date du jour, remise à jour au retour dans l'appli.
function dateDeLaTuile() {
  const mois = $('il-mois');
  if (!mois) return; // ancienne page encore gardée par le téléphone : sans cette garde, l'appli ne démarrait plus
  const d = new Date(`${todayKey()}T00:00`);
  mois.textContent = moisCourt(d);
  $('il-jour').textContent = d.getDate();
}
dateDeLaTuile();
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { dateDeLaTuile(); jourChange(); } });
// Appli rouverte un autre jour, ou restée ouverte à minuit : « a confirmé aujourd'hui », « Demain » et le rappel d'hier
// ne valent plus (rien n'avait changé dans la base, la liste restait celle de la veille).
let jourMontre = todayKey();
function jourChange() {
  if (jourMontre === todayKey()) return;
  jourMontre = todayKey();
  if (!session) return;
  dateDeLaTuile();
  reminders = reminders.filter((r) => !fini(r));
  renderReminders();
  renderBirthdays();
}
setInterval(jourChange, 60_000);

function item(kindClass, kindLabel, titleText, whenText, onOpen, dateRdv) {
  const li = document.createElement('li');
  li.className = 'reminder ligne-touchable';
  li.addEventListener('click', (e) => { if (!e.target.closest('button, a')) onOpen(); });
  const body = document.createElement('div');
  body.className = 'reminder-body';
  const kind = document.createElement('p');
  kind.className = `reminder-kind ${kindClass}`;
  kind.textContent = kindLabel;
  const title = document.createElement('p');
  title.className = 'reminder-title';
  title.textContent = titleText;
  const when = document.createElement('p');
  when.className = 'muted small reminder-when';
  ecrireInsecable(when, whenText);
  body.append(...(kindLabel ? [kind] : []), title, when);
  li.append(illustration(kindClass.replace('k-', ''), dateRdv), body);
  return { li, body };
}

// Une liste dont rien n'a changé n'est pas redessinée (04/12). La base redonne parfois les rappels à l'identique (un
// anniversaire vient d'être ajouté, par exemple) : refaire les lignes pendant que la liste glisse vers sa nouvelle
// place les faisait arriver d'un coup, un cran plus bas (essai « rien de brusque »), et lâchait le doigt posé dessus.
// Le texte dépend aussi du jour (« terminé le… », « Dans 3 jours ») et du nom de la famille : ils sont dans l'empreinte.
const empreintes = new WeakMap();
function inchangee(ul, lignes) {
  let e;
  // responsable() : les droits changent les boutons (16/12).
  try { e = JSON.stringify([todayKey(), session?.family?.name, responsable(), lignes]); } catch (err) { return false; }
  if (empreintes.get(ul) === e && ul.children.length === lignes.length) return true;
  empreintes.set(ul, e);
  return false;
}

async function reessayerPause(r, reprendre) {
  if (!reminders.some((x) => x.id === r.id)) { dejaChange('supprimé'); return; }
  if (await askConfirm('La modification a échoué. Vérifiez la connexion.', 'Réessayer', 'Fermer')) lancerPause(r.id, reprendre);
}
function lancerPause(id, reprendre) {
  const r = reminders.find((x) => x.id === id);
  if (!r) { dejaChange('supprimé'); return; }
  pause(r, reprendre).catch((err) => { console.error(err); reessayerPause(r, reprendre); });
}

/** Le menu « ⋮ » d'un rappel. */
async function menuRappel(r, li, gere, copiable) {
  const options = [];
  const reprendre = enPause(r);
  if (gere && !document.body.classList.contains('abo-arrete')) { // abonnement arrêté : rien ne part vers la tablette
    options.push({ label: 'Modifier', value: 'modifier', icone: 'crayon' });
    if (!termine(r)) options.push(enPause(r)
      ? { label: unJourSaute(r) && !dejaPasse(r) ? `Le laisser sonner ${jourLong(r.enPauseJusquau).split(' ')[0]}` : 'Reprendre', value: 'pause', icone: 'play' }
      : { label: 'Mettre en pause', value: 'pause', icone: 'chrono' });
  }
  if (copiable) {
    const sous = noteAgenda(r); // un seul agenda possible : il s'ouvre pendant ce toucher
    options.push({ label: 'Ajouter à mon agenda', value: 'agenda', icone: 'plus', sous, faire: sous ? () => ajouterAMonAgenda(r, session.family.name) : null });
  }
  if (gere) options.push({ label: 'Supprimer', value: 'supprimer', icone: 'trash', danger: true });
  const { fid } = session;
  const choix = await chooseAction(r.title, options);
  if (session?.fid !== fid) return; // l'appli est passée à une autre famille (comme menuAnniversaire)
  r = reminders.find((x) => x.id === r.id) || r; // changé par un autre proche pendant que le menu était ouvert
  if (choix === 'modifier') openEdit('reminders', r);
  else if (choix === 'pause') lancerPause(r.id, reprendre);
  else if (choix === 'agenda' && !noteAgenda(r)) ajouterAMonAgenda(r, session.family.name);
  else if (choix === 'supprimer') await supprimer(`Supprimer le rappel « ${r.title} » ?`, 'reminders', r.id, li);
}

function renderReminders() {
  const ul = $('reminders');
  // Les rendez-vous datés d'abord, le plus proche en tête, puis ceux qui reviennent, par heure ; les terminés à la fin
  // (Tanguy, 31/12). Un rappel sans heure ne casse pas la liste.
  const rang = (r) => (!/^(daily|weekly)$/.test(r.repeat) ? 0 : r.finLe && r.finLe < todayKey() ? 2 : 1);
  const quand = (r) => `${rang(r)} ${rang(r) ? '' : r.date || ''} ${r.time || ''}`;
  reminders.sort((a, b) => quand(a).localeCompare(quand(b)));
  if (inchangee(ul, reminders)) { syncEmpty(); return; }
  const glisser = glisserDebut(ul);
  // La liste qui grandit ou rétrécit pousse la suite en glissant, au lieu de la faire sauter (03/12, fluide.js).
  hauteurDouce(ul, () => {
  ul.replaceChildren();
  for (const r of reminders) {
    const gere = peutGerer(r);
    const { li, body } = item(`k-${KINDS[r.kind] ? r.kind : 'autre'}`, KINDS[r.kind] || 'Autre', r.title, describe(r), () => (gere ? openEdit('reminders', r) : nonAutorise(r, 'ce rappel')), /^(daily|weekly)$/.test(r.repeat) ? null : r.date);
    li.dataset.rappel = r.id; // touché sur la cloche (« Mamie a confirmé le rappel… ») : ce rappel s'éclaire
    const plus = document.createElement('p');
    plus.className = 'muted small';
    ecrireInsecable(plus, details(r));
    body.append(plus);
    if (enPause(r)) {
      // Jour sauté une seule fois : le rappel n'est pas grisé, il sonne les autres jours (Tanguy, 19/12, image 7).
      li.classList.add(unJourSaute(r) ? 'saute-une-fois' : 'en-pause');
      const p = document.createElement('p');
      p.className = 'small pause-note';
      p.textContent = unJourSaute(r) ? (dejaPasse(r) ? 'Aujourd\'hui : en pause' : `${jourLong(r.enPauseJusquau).replace(/^./, (c) => c.toUpperCase())} : ne sonnera pas sur la tablette`)
        : r.enPauseJusquau === POUR_TOUJOURS ? 'En pause' : `En pause jusqu'au ${dateCourte(r.enPauseJusquau)} inclus`;
      body.append(p);
    }
    if (r.lastAck && r.lastAck.startsWith(todayKey())) {
      const ack = document.createElement('p');
      ack.className = 'seen small';
      ack.textContent = `${session.family.name} a confirmé aujourd'hui à ${heureFr(r.lastAck.slice(11))} ✓`;
      body.append(ack);
    } else if (r.lastSeen && r.lastSeen.startsWith(todayKey())) {
      // La tablette a vu un visage devant le rappel, sans qu'il soit encore confirmé.
      const seen = document.createElement('p');
      seen.className = 'muted small';
      seen.textContent = `${session.family.name} a vu le rappel à ${heureFr(r.lastSeen.slice(11))}`;
      body.append(seen);
    }
    // Tout est dans le menu « ⋮ » (Tanguy, 29/12), comme pour un membre de la famille ; toucher la carte modifie aussi.
    // « Ajouter à mon agenda » est pour tous les proches, même ceux qui ne peuvent pas modifier le rappel ; rien à
    // copier d'un rappel terminé, passé, ou en pause sans date de fin.
    const copiable = !!premierJour(r);
    if (gere || copiable) li.append(boutonMenu(`Actions pour le rappel « ${r.title} »`, () => menuRappel(r, li, gere, copiable)));
    ul.append(li);
  }
  listeCourte(ul, { cles: reminders.map((r) => r.id) });
  });
  fonduNouveaux(ul, reminders.map((r) => r.id));
  glisser();
  syncEmpty();
}

// Jour de l'anniversaire une année donnée : un 29 février se fête le 28 février les années sans 29 (passe « dates »,
// 09/12 ; avant, l'appli comptait jusqu'au 1er mars et la tablette ne le montrait jamais). Même règle : tablette.js.
function dateAnniv(b, annee) {
  const sans29 = b.month === 2 && b.day === 29 && new Date(annee, 1, 29).getMonth() !== 1;
  return new Date(annee, b.month - 1, sans29 ? 28 : b.day);
}

// Nombre de jours avant le prochain anniversaire (0 = aujourd'hui).
function daysUntil(b) {
  const today = new Date(`${todayKey()}T00:00`);
  let next = dateAnniv(b, today.getFullYear());
  if (next < today) next = dateAnniv(b, today.getFullYear() + 1);
  return { days: Math.round((next - today) / 86_400_000), nextYear: next.getFullYear() };
}

// Son anniversaire à elle (Tanguy, 21/12) : families/{fid}.naissance = { day, month, year }, donné par un responsable
// depuis l'onglet Anniversaires. Pas dans la liste des anniversaires : la tablette lui dirait « c'est l'anniversaire de
// Mamie Emma » ; elle lui souhaite « Joyeux anniversaire ! » (Sync.java, id « personne »), et le serveur prévient les
// proches à 9 h (functions/anniversaires.js).
function naissanceSoi() {
  const n = session?.family?.naissance;
  return n && Number.isInteger(n.day) && Number.isInteger(n.month) ? n : null;
}
/** La fiche de la famille a changé (nom, date de son anniversaire, responsables) : l'onglet suit. */
export function majAnniversaireSoi() { if (session) renderBirthdays(); }

/** Le menu « ⋮ » d'un anniversaire. Le sien (b.soi) ne se supprime pas : sa date se modifie. */
async function menuAnniversaire(b, li = null) {
  const options = [];
  const { fid } = session;
  if (!document.body.classList.contains('abo-arrete')) options.push({ label: 'Modifier', value: 'modifier', icone: 'crayon' });
  if (!b.soi) options.push({ label: 'Supprimer', value: 'supprimer', icone: 'trash', danger: true });
  const choix = await chooseAction(`Anniversaire ${deOuD(b.name)}${b.name}`, options);
  if (session?.fid !== fid) return; // l'appli est passée à une autre famille
  if (choix === 'modifier') { if (b.soi) ouvrirSoi(); else openEdit('birthdays', birthdays.find((x) => x.id === b.id) || b); }
  else if (choix === 'supprimer') await supprimer(`Supprimer l'anniversaire ${deOuD(b.name)}${b.name} ?`, 'birthdays', b.id, li);
}

function renderBirthdays() {
  const ul = $('birthdays');
  const soi = naissanceSoi();
  const lignes = soi ? [{ id: 'personne', soi: true, name: session.family.name || '', ...soi }, ...birthdays] : birthdays;
  if (inchangee(ul, lignes)) { syncEmpty(); return; }
  const glisser = glisserDebut(ul);
  // La liste qui grandit ou rétrécit pousse la suite en glissant, au lieu de la faire sauter (03/12, fluide.js).
  const list = birthdays.map((b) => ({ ...b, ...daysUntil(b) })).sort((a, b) => a.days - b.days);
  if (soi) list.unshift({ ...lignes[0], ...daysUntil(soi) }); // toujours en tête
  hauteurDouce(ul, () => {
  ul.replaceChildren();
  for (const b of list) {
    if (b.soi) { ul.append(ligneSoi(b)); continue; }
    let when = `${b.day === 1 ? '1er' : b.day} ${MOIS[b.month - 1]}`;
    when += age(b);
    const gere = peutGerer(b);
    const { li, body } = item('k-anniv', '', b.name, when, () => (gere ? openEdit('birthdays', b) : nonAutorise(b, 'cet anniversaire')));
    li.dataset.anniv = b.id; // touché sur la cloche : cet anniversaire s'éclaire
    li.classList.add('anniv-ligne');
    direBientot(b, body);
    if (!gere) { ul.append(li); continue; }
    li.append(boutonMenu(`Actions pour l'anniversaire ${deOuD(b.name)}${b.name}`, () => menuAnniversaire(b, li)));
    ul.append(li);
  }
  listeCourte(ul, { cles: list.map((b) => b.id) });
  });
  fonduNouveaux(ul, list.map((b) => b.id));
  glisser();
  syncEmpty();
}

// « · aura 7 ans ». Un an tout rond : « 1 an » ; pas encore né ce jour-là (année mal tapée) : rien.
function age(b) {
  const n = b.year ? b.nextYear - b.year : 0;
  if (n < 1) return '';
  return ` · ${b.days ? 'aura' : n === 1 ? 'a' : 'fête ses'} ${n} an${n > 1 ? 's' : ''}`;
}

// « Dans 12 jours », à un mois ou moins seulement (Tanguy, 31/12) : « Dans 287 jours » n'aidait personne.
const BIENTOT_JOURS = 31;
function direBientot(b, body) {
  if (b.days > BIENTOT_JOURS) return;
  const s = document.createElement('p');
  s.className = `small ${b.days === 0 ? 'seen' : 'anniv-bientot'}`;
  s.textContent = b.days === 0 ? "C'est aujourd'hui !" : b.days === 1 ? 'Demain' : `Dans ${b.days} jours`;
  body.append(s);
}

// Sa ligne : « Son anniversaire », sans corbeille ; « Modifier » pour un responsable seulement.
function ligneSoi(b) {
  let when = `${b.day === 1 ? '1er' : b.day} ${MOIS[b.month - 1]}`;
  when += age(b);
  const { li, body } = item('k-anniv', 'Son anniversaire', b.name, when, () => (responsable() ? ouvrirSoi() : nonAutorise({}, 'son anniversaire')));
  li.dataset.anniv = 'personne';
  direBientot(b, body);
  if (responsable()) li.append(boutonMenu(`Actions pour l'anniversaire ${deOuD(b.name)}${b.name}`, () => menuAnniversaire(b)));
  return li;
}

// La fenêtre d'un anniversaire, pour le sien : la date seulement (pas de prénom ni de photo).
function modeSoi(oui) {
  $('bday-name-ligne').hidden = oui;
  document.querySelector('#bday-fields .bday-photo').hidden = oui;
  $('bday-aide').hidden = oui;
  $('bday-aide-soi').hidden = !oui;
}
function ouvrirSoi() {
  if (!responsable()) { nonAutorise({}, 'son anniversaire'); return; }
  if (bloque()) return;
  const nom = session.family.name || '';
  const n = naissanceSoi();
  editing = { coll: 'soi' };
  champsDUnAutre = true;
  modeSoi(true);
  $('reminder-title').textContent = `Anniversaire ${deOuD(nom)}${nom}`;
  $('bday-name').value = '';
  $('bday-name-error').hidden = true;
  $('bday-doublon').hidden = true;
  $('bday-day').value = String(n?.day || '');
  $('bday-month').value = String(n?.month || '');
  $('bday-year').value = n?.year ? String(n.year) : '';
  setSeg('birthday');
  openSheet();
}
$('anniv-soi-ajouter').addEventListener('click', ouvrirSoi);

// Rappels et anniversaires : deux onglets de la page Rappels depuis le 21/12 (Tanguy, variante C : « il s'agit d'un
// rappel d'anniversaire »). Chaque onglet a sa liste, son « rien pour l'instant » et son « Ajouter ».
let onglet = 'agenda'; // 'agenda' (Rappels) ou 'anniversaires'
const rates = { reminders: false, birthdays: false }; // lecture ratée ; effacé dès que la liste arrive
const recus = { reminders: false, birthdays: false }; // le serveur a répondu, ou le téléphone avait déjà la liste
const ATTENTE_MAX_MS = window.__papoteChargementMs || 15_000;
const ESSAI_MS = 800; // « Chargement… » se voit au moins ce temps après « Réessayer »
let demandeLe = 0;
let finEssai = null;
let tropLong = null;
function syncEmpty() {
  const annivs = onglet === 'anniversaires';
  $('reminders').hidden = annivs;
  $('add-reminder').hidden = annivs;
  boutonDeListe($('reminders'), annivs);
  boutonDeListe($('birthdays'), !annivs);
  $('birthdays').hidden = !annivs;
  $('add-birthday').hidden = !annivs;
  // Pas encore de réponse : « Chargement… », jamais « Aucun rappel » (31/12 : réseau coupé, la page le disait à tort).
  const nom = annivs ? 'birthdays' : 'reminders';
  const vide = !(annivs ? birthdays : reminders).length;
  const attend = vide && !recus[nom] && !rates[nom];
  const depuis = Date.now() - demandeLe;
  const ratee = vide && (rates[nom] || (attend && depuis > (horsReseau() ? ESSAI_MS : ATTENTE_MAX_MS)));
  for (const [id, quoi] of [['reminders', 'rappel'], ['birthdays', 'anniversaire']]) {
    const charge = attend && !ratee && id === nom;
    $(`${id}-empty`).classList.toggle('charge', charge);
    $(`${id}-empty`).querySelector('.vide-titre').textContent = charge ? `Chargement des ${quoi}s…` : `Aucun ${quoi} pour l'instant.`;
  }
  $('reminders-empty').hidden = annivs || !vide || ratee;
  // Son anniversaire pas encore donné : la carte « Anniversaire de Mamie Emma » (responsables, qui peuvent l'ajouter).
  const sansDate = !naissanceSoi() && responsable() && !!session?.family?.name;
  $('anniv-soi-vide').hidden = !annivs || !sansDate;
  if (sansDate) $('anniv-soi-de').textContent = `${deOuD(session.family.name)}${session.family.name}`;
  $('birthdays-empty').hidden = !annivs || !vide || ratee || (!attend && (!!naissanceSoi() || sansDate));
  // Liste refusée ou sans réponse : jamais « Aucun rappel » à sa place, mais le dire, avec « Réessayer ».
  $('agenda-rate').hidden = !ratee;
  $('agenda-rate-rappels').hidden = annivs;
  $('agenda-rate-annivs').hidden = !annivs;
  $('agenda-rate-texte').textContent = `Les ${annivs ? 'anniversaires' : 'rappels'} n'ont pas pu être chargés.`;
}
/** Montre l'onglet « agenda » (Rappels) ou « anniversaires » de la page Rappels. */
export function ongletAgenda(nom) {
  onglet = nom === 'anniversaires' ? 'anniversaires' : 'agenda';
  document.querySelectorAll('#agenda-onglets .seg').forEach((b) => {
    const actif = b.dataset.onglet === onglet;
    b.classList.toggle('active', actif);
    b.setAttribute('aria-selected', String(actif));
  });
  syncEmpty();
}

// ---------- Formulaire : rappel ou anniversaire ----------

function syncRepeatFields() {
  const repeat = $('rem-repeat').value;
  $('rem-date-wrap').hidden = repeat !== 'once';
  $('rem-days').hidden = repeat !== 'weekly';
  $('rem-fin-wrap').hidden = repeat === 'once';
  adapterHeure();
}
// « Une seule fois », aujourd'hui : l'heure s'adapte (Tanguy, 31/12). Déjà passée, elle devient la prochaine heure ronde,
// et la liste ne propose plus que les heures à venir. Un autre jour choisi ensuite : l'heure d'avant revient, si on n'y
// a pas touché. Après 23 h, plus d'heure ronde : l'ajout s'ouvre sur demain (demainSiTard).
let heureAdaptee = null; // { posee, avant }
// Rappel déjà enregistré dont on ne change ni le jour ni l'heure : on ne touche à rien.
function momentInchange() {
  const garde = editing && reminders.find((x) => x.id === editing.id);
  return !!garde && garde.repeat === 'once' && garde.date === $('rem-date').value && garde.time === $('rem-time').value;
}
function adapterHeure() {
  const champ = $('rem-time');
  const auj = paris(0);
  if ($('rem-repeat').value !== 'once' || $('rem-date').value !== auj.cle) {
    champ.min = '';
    if (heureAdaptee && champ.value === heureAdaptee.posee) champ.value = heureAdaptee.avant;
    heureAdaptee = null;
    return;
  }
  const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const premiere = Math.min((Math.floor(minutes(auj.heure) / 5) + 1) * 5, 23 * 60 + 55);
  champ.min = hhmm(premiere);
  if (!champ.value || champ.value > auj.heure || momentInchange()) return;
  const ronde = Math.ceil(premiere / 60) * 60;
  const posee = ronde < 24 * 60 ? hhmm(ronde) : champ.min;
  heureAdaptee = { posee, avant: heureAdaptee?.avant || champ.value };
  champ.value = posee;
}
function demainSiTard() {
  const auj = paris(0);
  if (auj.heure >= '23:00' && $('rem-date').value === auj.cle) $('rem-date').value = paris(1).cle;
}
$('rem-date').addEventListener('change', adapterHeure);

const champsDe = (s) => $(s === 'reminder' ? 'rem-fields' : 'bday-fields');
function setSeg(next) {
  // De Rappel à Anniversaire, fenêtre ouverte : elle garde sa hauteur, son haut (titre, croix, les deux choix) ne
  // bouge pas ; seuls les champs changent, en fondu (Tanguy, 02/12 : le haut sautait de 112 px).
  const bascule = next !== seg && !$('sheet-reminder').hidden;
  const hauteur = bascule ? $('form-reminder').offsetHeight : 0;
  for (const s of ['reminder', 'birthday']) { champsDe(s).style.minHeight = ''; champsDe(s).classList.remove('entre'); }
  seg = next;
  $('rem-fields').hidden = seg !== 'reminder';
  $('bday-fields').hidden = seg !== 'birthday';
  if (bascule) {
    const champs = champsDe(seg);
    // Deux passes : une fois la hauteur imposée, la marge du dernier champ ne dépasse plus du bloc.
    for (let i = 0; i < 2; i++) {
      const manque = hauteur - $('form-reminder').offsetHeight;
      if (manque > 0) champs.style.minHeight = `${champs.getBoundingClientRect().height + manque}px`;
    }
    champs.offsetWidth;
    champs.classList.add('entre');
  }
  $('btn-reminder').textContent = editing ? 'Enregistrer' : seg === 'reminder' ? 'Ajouter le rappel' : "Ajouter l'anniversaire";
  $('rem-error').hidden = true;
  // Agenda plein (30 rappels en cours) : dit dès l'ouverture, avant d'écrire pour rien.
  limite(seg === 'reminder' && !editing && rappelsEnCours() >= MAX_RAPPELS_EN_COURS ? TEXTE_RAPPELS_EN_COURS : '');
}


// Jour et mois à choisir, comme dans « Vos informations » : « 1 janvier » déjà rempli s'enregistrait sans qu'on l'ait voulu.
$('bday-day').add(new Option('Jour', ''));
$('bday-month').add(new Option('Mois', ''));
for (let d = 1; d <= 31; d++) $('bday-day').add(new Option(String(d), String(d)));
MOIS.forEach((m, i) => $('bday-month').add(new Option(m, String(i + 1))));

$('rem-repeat').addEventListener('change', syncRepeatFields);

// Double appui (une ligne, « Modifier », +) : une seule fenêtre, une seule entrée d'historique, et le 2e toucher qui
// tombe sur le voile ne la referme pas.
let feuilleOuverteLe = 0;
let champsDUnAutre = false; // la fenêtre a servi à modifier : ses valeurs ne sont pas celles d'un ajout
// Numéro de la fenêtre ouverte. Réseau lent : refermée pendant l'enregistrement puis rouverte sur un autre rappel, la fin
// du premier vidait la deuxième et la changeait en ajout, un médicament se retrouvait en double (31/12).
let feuilleNo = 0;
// Enregistrée, elle se referme : un 2e toucher sur « Enregistrer » avant qu'elle ait disparu ne fait plus rien. Avant, il
// ajoutait le même médicament une 2e fois (01/01).
let feuilleFinie = 0;
const refermer = () => { feuilleFinie = feuilleNo; fermerFeuille(); };
const encoreOuverte = (no) => feuilleNo === no && !$('sheet-reminder').hidden;
const PAS_ENREGISTRE = 'Votre dernier changement n\'a pas pu être enregistré. Refaites-le, s\'il vous plaît.';
function openSheet() {
  cacherDoublon();
  if (!$('sheet-reminder').hidden) return;
  feuilleOuverteLe = Date.now();
  feuilleNo++;
  $('btn-reminder').disabled = false;
  $('sheet-reminder').hidden = false;
  history.pushState({ page: pageDe(seg), sheet: true, niveau: (history.state?.niveau || 0) + 1 }, '');
}

// L'onglet d'où s'ouvre la fenêtre : « Rappels » (agenda) ou « Anniversaires » (pour l'historique).
const pageDe = (s) => (s === 'birthday' ? 'anniversaires' : 'agenda');
// « Ajouter » de l'onglet Rappels ou de l'onglet Anniversaires : la fenêtre du bon type, sans choix à faire (21/12).
function ouvrirAjout(quoi) {
  editing = null;
  // Après « Modifier », l'ajout suivant s'ouvrait avec l'heure, la date et le type du rappel modifié (ou le jour de
  // l'anniversaire) : on pouvait les enregistrer sans les voir (31/12).
  if (champsDUnAutre) {
    champsDUnAutre = false;
    for (const champ of $('form-reminder').querySelectorAll('select')) champ.value = champ.options[0].value;
    $('rem-time').min = '';
    $('rem-time').value = $('rem-time').defaultValue;
    document.querySelector('input[name="rem-kind"]').checked = true;
    $('rem-date').value = todayKey();
  }
  modeSoi(false);
  $('reminder-title').textContent = quoi === 'birthday' ? 'Nouvel anniversaire' : 'Nouveau rappel';
  $('rem-title').value = '';
  $('bday-name').value = '';
  $('bday-name-error').hidden = true;
  $('bday-day').value = '';
  $('bday-month').value = '';
  $('bday-year').value = '';
  photoEnRoute = null;
  bdayPhoto = null;
  montrerPhoto();
  $('rem-days').querySelectorAll('input').forEach((i) => { i.checked = false; });
  // Rien ne reste du rappel ajouté ou modifié juste avant : « Rendez-vous, une seule fois, 15 h 30 » était déjà choisi.
  document.querySelector('input[name="rem-kind"][value="medicament"]').checked = true;
  $('rem-repeat').value = 'daily';
  $('rem-time').value = '09:00';
  $('rem-date').value = todayKey();
  $('rem-avance').value = '15';
  $('rem-fin').value = '';
  $('rem-fin').min = todayKey();
  // Appli restée ouverte depuis hier : « Aujourd'hui » est le jour d'aujourd'hui (30/12).
  $('rem-date').min = todayKey();
  demainSiTard();
  heureAdaptee = null;
  syncRepeatFields();
  // Brouillon repris seulement dans sa sorte. Il n'y en a qu'un : écrire dans l'autre sorte le remplace (accepté).
  const brouillon = lireBrouillon();
  if (brouillon && (brouillon.seg === 'birthday' ? 'birthday' : 'reminder') === quoi) reprendreBrouillon();
  setSeg(quoi);
  openSheet();
  (quoi === 'birthday' ? $('bday-name') : $('rem-title')).focus();
}
$('add-reminder').addEventListener('click', () => { if (!bloque()) ouvrirAjout('reminder'); });
$('add-birthday').addEventListener('click', () => { if (!bloque()) ouvrirAjout('birthday'); });

// ---------- Rappel ou anniversaire commencé : gardé sur le téléphone ----------
// Ce qui est tapé dans « Ajouter à l'agenda » est gardé à chaque changement, pour ce compte et cette famille, 24 h au
// plus. L'appli fermée ou rechargée par le téléphone au milieu : la fenêtre revient remplie (famille.js la rouvre
// dans l'heure, sinon elle se retrouve remplie au prochain « + »). Oublié dès que c'est ajouté ou que la fenêtre est
// refermée. Seulement pour un ajout : une modification repart de ce qui est enregistré.
const BROUILLON_CLE = 'papote-agenda-brouillon';
/** Deux familles sur ce téléphone (01/01) : ce qui est commencé pour l'autre est rangé à son nom, ce qui attendait pour
 *  celle-ci revient. Avant, le rappel (ou le message) commencé dans l'une effaçait celui de l'autre. */
export function brouillonDeCetteFamille(cle, { uid, fid }) {
  try {
    const b = JSON.parse(localStorage.getItem(cle) || 'null');
    if (b?.uid === uid && b.fid === fid) return;
    if (b?.uid === uid && b.fid) localStorage.setItem(`${cle}.${b.fid}`, JSON.stringify(b));
    const ici = localStorage.getItem(`${cle}.${fid}`);
    if (ici) { localStorage.setItem(cle, ici); localStorage.removeItem(`${cle}.${fid}`); } else localStorage.removeItem(cle);
  } catch (e) { /* mémoire du téléphone indisponible ou pleine */ }
}
/** Déconnexion : rien de commencé ne reste, dans aucune famille. fid : seulement cette famille (retirée). */
export function oublierBrouillons(cle, fid = '') {
  try {
    const b = JSON.parse(localStorage.getItem(cle) || 'null');
    if (!fid || b?.fid === fid) localStorage.removeItem(cle);
    for (const k of Object.keys(localStorage)) if (fid ? k === `${cle}.${fid}` : k.startsWith(`${cle}.`)) localStorage.removeItem(k);
  } catch (e) { /* rien */ }
}
function lireBrouillon(current = session, age = 24 * 3600 * 1000) {
  if (current) brouillonDeCetteFamille(BROUILLON_CLE, current);
  try {
    const b = JSON.parse(localStorage.getItem(BROUILLON_CLE) || 'null');
    if (!b || !current || b.uid !== current.uid || b.fid !== current.fid || !(Date.now() - b.le < 24 * 3600 * 1000)) {
      if (b) localStorage.removeItem(BROUILLON_CLE);
      return null;
    }
    // Appli fermée par le téléphone pendant l'enregistrement : il est déjà dans la liste (ou la liste n'est pas encore
    // là pour le dire). La fenêtre revenait remplie, et le médicament était ajouté une 2e fois (01/01).
    const nom = b.seg === 'birthday' ? 'birthdays' : 'reminders';
    if (b.parti && session === current && recus[nom]) {
      if ((nom === 'birthdays' ? birthdays : reminders).some((x) => x.id === b.parti)) { localStorage.removeItem(BROUILLON_CLE); return null; }
    } else if (b.parti) return null;
    return Date.now() - b.le < age ? b : null;
  } catch (e) { return null; }
}
// Note, dans le brouillon, l'ajout qui vient de partir (null : refusé, tout est à refaire).
function brouillonParti(id) {
  try {
    const b = JSON.parse(localStorage.getItem(BROUILLON_CLE) || 'null');
    if (b) localStorage.setItem(BROUILLON_CLE, JSON.stringify({ ...b, parti: id }));
  } catch (e) { /* mémoire du téléphone indisponible */ }
}
function garderBrouillon() {
  if (!session || editing || $('sheet-reminder').hidden || $('btn-reminder').disabled) return; // enregistrement en route : plus rien à noter
  try {
    const titre = $('rem-title').value;
    const nom = $('bday-name').value;
    brouillonDeCetteFamille(BROUILLON_CLE, session);
    if (!titre.trim() && !nom.trim()) { localStorage.removeItem(BROUILLON_CLE); return; }
    localStorage.setItem(BROUILLON_CLE, JSON.stringify({
      uid: session.uid, fid: session.fid, le: Date.now(), seg, titre, nom,
      kind: document.querySelector('input[name="rem-kind"]:checked')?.value || 'medicament',
      repeat: $('rem-repeat').value, date: $('rem-date').value, time: $('rem-time').value,
      days: Array.from($('rem-days').querySelectorAll('input:checked')).map((i) => i.value),
      avance: $('rem-avance').value, fin: $('rem-fin').value,
      jour: $('bday-day').value, mois: $('bday-month').value, annee: $('bday-year').value,
      // La photo (petite, carrée) suit si elle tient ; sinon elle sera à rechoisir.
      photo: typeof bdayPhoto === 'string' && bdayPhoto.length < 300000 ? bdayPhoto : null,
    }));
  } catch (e) { /* mémoire du téléphone indisponible ou pleine : rien n'est gardé */ }
}
// Remet le brouillon dans la fenêtre (déjà remise à zéro). Rend le côté à montrer (rappel ou anniversaire), ou null.
function reprendreBrouillon() {
  const b = lireBrouillon();
  if (!b) return null;
  const choisir = (id, v) => { if (v != null && [...$(id).options].some((o) => o.value === String(v))) $(id).value = String(v); };
  $('rem-title').value = String(b.titre || '').slice(0, 120);
  const kind = [...document.querySelectorAll('input[name="rem-kind"]')].find((i) => i.value === b.kind);
  if (kind) kind.checked = true;
  choisir('rem-repeat', b.repeat);
  if (/^\d{4}-\d{2}-\d{2}$/.test(b.date || '') && b.date >= todayKey()) $('rem-date').value = b.date;
  if (/^\d{2}:\d{2}$/.test(b.time || '')) $('rem-time').value = b.time;
  $('rem-days').querySelectorAll('input').forEach((i) => { i.checked = (b.days || []).includes(i.value); });
  choisir('rem-avance', b.avance);
  if (/^\d{4}-\d{2}-\d{2}$/.test(b.fin || '') && b.fin >= todayKey()) $('rem-fin').value = b.fin;
  heureAdaptee = null;
  syncRepeatFields();
  $('bday-name').value = String(b.nom || '').slice(0, 40);
  choisir('bday-day', b.jour);
  choisir('bday-month', b.mois);
  if (/^\d{4}$/.test(b.annee || '')) $('bday-year').value = b.annee;
  if (typeof b.photo === 'string' && b.photo.startsWith('data:image/')) { bdayPhoto = b.photo; montrerPhoto(); }
  return b.seg === 'birthday' ? 'birthday' : 'reminder';
}
// Le message d'erreur part dès que la personne corrige (comme sous les autres champs de l'appli), au lieu de rester
// affiché au-dessus d'une réponse déjà juste (6e passe clavier, 10/12).
const effacerErreur = (e) => {
  // « change » d'un champ texte arrive quand il perd la main, par exemple quand le message d'erreur l'amène sur un
  // autre champ : ce n'est pas une correction. Seules comptent la frappe et les listes, cases et dates choisies.
  if (e.type === 'change' && e.target.matches('input:not([type=checkbox], [type=radio], [type=date], [type=time]), textarea')) return;
  if (!$('rem-error').hidden && !$('btn-reminder').disabled) $('rem-error').hidden = true;
};
$('form-reminder').addEventListener('input', effacerErreur);
$('form-reminder').addEventListener('change', effacerErreur);
$('form-reminder').addEventListener('input', garderBrouillon);
$('form-reminder').addEventListener('change', garderBrouillon);
/** Un ajout à l'agenda commencé par ce compte dans cette famille depuis moins de « age » millisecondes ? */
export function agendaCommence(current, age) { return !!lireBrouillon(current, age); }
/** L'onglet du brouillon en cours : « agenda » (un rappel) ou « anniversaires ». */
export function pageAgendaCommence(current) { return pageDe(lireBrouillon(current)?.seg); }
/** Rouvre « Nouveau rappel » ou « Nouvel anniversaire », rempli comme il avait été laissé. */
export function rouvrirAgendaCommence() { if ($('sheet-reminder').hidden) ouvrirAjout(lireBrouillon()?.seg === 'birthday' ? 'birthday' : 'reminder'); }
/** Déconnexion (ou retrait de la famille fid) : rien de commencé ne reste. */
export const oublierAgendaPartout = (fid) => oublierBrouillons(BROUILLON_CLE, fid);
/** Fenêtre refermée ou ajout enregistré : plus rien à reprendre. */
export function oublierAgendaCommence() { if (session) brouillonDeCetteFamille(BROUILLON_CLE, session); try { localStorage.removeItem(BROUILLON_CLE); } catch (e) { /* rien */ } }

// Son anniversaire : sur la fiche de la famille, avec le marqueur que la tablette relit (rev), en une écriture.
async function enregistrerSoi({ day, month, year }) {
  $('btn-reminder').disabled = true;
  const ouverture = feuilleNo;
  try {
    const ici = session;
    const ecriture = updateDoc(doc(db, 'families', session.fid), { naissance: { day, month, year }, rev: increment(1) });
    if (!await ecrireSansAttendre(ecriture)) toastAgenda(GARDE_SANS_RESEAU); else toastAgenda('Anniversaire enregistré');
    if (session !== ici) return; // autre famille ouverte depuis : sa liste à elle n'a rien à voir
    if (feuilleNo === ouverture) editing = null;
    // Déjà ajoutée dans la liste comme un proche (avant le 21/12) : le dire, pour qu'elle n'y soit pas deux fois.
    const nom = String(session.family.name || '').trim().toLowerCase();
    const double = birthdays.find((b) => String(b.name || '').trim().toLowerCase() === nom);
    if (double) setTimeout(() => notice(`${double.name} est aussi dans la liste des anniversaires. Supprimez cette ligne : son anniversaire est maintenant en tête.`), 400);
    if (encoreOuverte(ouverture)) refermer();
  } catch (error) {
    console.error('Son anniversaire non enregistré', error);
    if (!encoreOuverte(ouverture)) toastAgenda(PAS_ENREGISTRE);
    else fail("L'anniversaire n'a pas pu être enregistré. Vérifiez la connexion et réessayez.", $('btn-reminder'));
  } finally {
    if (feuilleNo === ouverture) $('btn-reminder').disabled = false;
  }
}

// Modifier un rappel ou un anniversaire : même fenêtre, remplie, sans changer de type.
function openEdit(coll, data) {
  if (bloque()) return;
  editing = { coll, id: data.id, depart: data };
  champsDUnAutre = true;
  modeSoi(false);
  if (coll === 'reminders') {
    $('reminder-title').textContent = 'Modifier le rappel';
    $('rem-title').value = data.title || '';
    const kind = document.querySelector(`input[name="rem-kind"][value="${data.kind || 'autre'}"]`);
    if (kind) kind.checked = true;
    // Valeur inconnue (ancien rappel) : « Quand ? » restait vide (banc du 19/11). Une date seule = une seule fois.
    $('rem-repeat').value = ['daily', 'weekly', 'once'].includes(data.repeat) ? data.repeat : (data.date ? 'once' : 'daily');
    $('rem-date').min = '';
    $('rem-date').value = data.date || todayKey();
    $('rem-days').querySelectorAll('input').forEach((i) => { i.checked = (data.days || []).includes(Number(i.value)); });
    $('rem-time').value = data.time || '09:00';
    $('rem-avance').value = String(Number.isInteger(data.avanceMin) ? data.avanceMin : 15);
    $('rem-fin').value = data.finLe || '';
    heureAdaptee = null;
    syncRepeatFields();
    setSeg('reminder');
  } else {
    $('reminder-title').textContent = "Modifier l'anniversaire";
    $('bday-name').value = data.name || '';
    $('bday-name-error').hidden = true;
    $('bday-day').value = String(data.day || 1);
    $('bday-month').value = String(data.month || 1);
    $('bday-year').value = data.year ? String(data.year) : '';
    photoEnRoute = null;
    bdayPhoto = data.photo || null;
    montrerPhoto();
    setSeg('birthday');
  }
  openSheet();
}
$('reminder-close').addEventListener('click', () => history.back());
$('sheet-reminder').addEventListener('click', (e) => { if (!e.target.closest('.sheet-body') && Date.now() - feuilleOuverteLe > 500) history.back(); });

// Petit message en bas de l'écran (même style que l'app).
function toastAgenda(text) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toastAgenda.timer);
  toastAgenda.timer = setTimeout(() => { t.hidden = true; }, 2500);
}

// Le jour en toutes lettres est écrit dans le champ lui-même (listes.js : « Aujourd'hui », « Demain », « Jeudi 3
// décembre ») : « 26/10/2026 » seul ne disait pas si c'était bien « jeudi prochain » (tests du 21/11).

// champ : le champ fautif. Le message se place juste sous lui et l'écran y revient : en bas de la feuille, sous le
// bouton, il restait hors de vue et rien ne semblait se passer (tests du 21/11 : Sylvie a cru son rappel enregistré).

function fail(message, champ) {
  const erreur = $('rem-error');
  erreur.textContent = message;
  erreur.hidden = false;
  // Jour et année d'un anniversaire : sous la ligne Jour / Mois / Année (placé dans la ligne, il la décalait).
  // Les jours de la semaine, la photo : sous eux (avant, sous « Ajouter le rappel », loin de ce qu'il fallait changer).
  // L'heure et « Prévenir » sont côte à côte : sous les deux, sinon « Prévenir » était poussé à la ligne suivante (30/12).
  const ancre = (champ === $('rem-time') ? $('rem-avance').closest('label') : null) || champ?.closest('.bday-date, .bday-photo') || champ?.closest('label')
    || (champ && !champ.matches('input, select, textarea') ? champ : null) || $('btn-reminder');
  ancre.after(erreur);
  (champ?.closest('label') || erreur).scrollIntoView({ block: 'center' });
  erreur.scrollIntoView({ block: 'nearest' }); // petit téléphone, texte agrandi : le message restait sous le bouton (31/12)
  champ?.focus({ preventScroll: true });
}

// ---------- Limites du jour (A12, Tanguy 12/11 ; serveur : functions/limites.js) ----------
// Le serveur tient families/{fid}/compteurs/jour et y note jusqu'à quand (minuit, heure de Paris) la famille ne crée
// plus de messages écrits (bloqueJusqua, 50 par jour) ni de rappels (rappelsBloquesJusqua, 10 par jour) ; les règles
// refusent alors l'écriture. Renvoie cette heure (Date) si elle n'est pas passée, sinon null. Illisible : null.
export async function limiteDuJour(fid, champ) {
  try {
    const snap = await getDoc(doc(db, 'families', fid, 'compteurs', 'jour'));
    const t = snap.exists() ? snap.get(champ) : null;
    const fin = t && typeof t.toDate === 'function' ? t.toDate() : null;
    return fin && fin > new Date() ? fin : null;
  } catch (err) {
    console.warn('Compteur du jour illisible', err);
    return null;
  }
}
export const MAX_RAPPELS_EN_COURS = 30;
const TEXTE_RAPPELS_JOUR = "10 rappels ajoutés aujourd'hui : c'est le maximum pour la journée. Vous pourrez en ajouter de nouveau demain.";
const TEXTE_RAPPELS_EN_COURS = `${MAX_RAPPELS_EN_COURS} rappels : c'est le maximum. Supprimez un rappel qui ne sert plus pour en ajouter un nouveau.`;
// Rappel en cours : « une fois » pas encore passé, ou qui se répète sans être terminé (en pause compris). Même
// définition que le serveur (limites.js, rappelEnCours).
function rappelsEnCours() {
  const j = todayKey();
  return reminders.filter((r) => (r.repeat === 'once' ? !r.date || r.date >= j : !r.finLe || r.finLe >= j)).length;
}
function limite(message, montrer = false) {
  $('rem-limite').textContent = message;
  $('rem-limite').hidden = !message;
  if (message && montrer) $('rem-limite').scrollIntoView({ block: 'center' });
}

function reminderData() {
  const repeat = $('rem-repeat').value;
  const days = Array.from($('rem-days').querySelectorAll('input:checked')).map((i) => Number(i.value));
  if (!$('rem-title').value.trim()) return fail('Écrivez ce qu\'il faut rappeler.', $('rem-title'));
  if (repeat === 'weekly' && !days.length) return fail('Choisissez au moins un jour.', $('rem-days'));
  if (repeat === 'once' && !$('rem-date').value) return fail('Choisissez une date.', $('rem-date'));
  if (!$('rem-time').value) return fail('Choisissez une heure.', $('rem-time'));
  // Une seule fois, un moment déjà passé : la tablette ne sonnera jamais, et « Rappel ajouté » faisait croire le contraire
  // (30/12). L'heure s'adapte déjà à aujourd'hui (adapterHeure) : reste la fenêtre laissée ouverte trop longtemps.
  // Rappel déjà enregistré dont on ne change ni le jour ni l'heure : rien à redire.
  if (repeat === 'once') {
    const auj = paris(0);
    const date = $('rem-date').value;
    if (!momentInchange()) {
      if (date < auj.cle) return fail('Ce jour est déjà passé. Choisissez une autre date.', $('rem-date'));
      if (date === auj.cle && $('rem-time').value < auj.heure) return fail("Cette heure est déjà passée aujourd'hui. Changez l'heure ou la date.", $('rem-time'));
    }
  }
  const finLe = repeat === 'once' ? null : $('rem-fin').value || null;
  if (finLe && finLe < todayKey()) return fail('La date de fin est déjà passée.', $('rem-fin'));
  const data = {
    title: $('rem-title').value.trim(),
    kind: document.querySelector('input[name="rem-kind"]:checked').value,
    time: $('rem-time').value,
    repeat,
    date: repeat === 'once' ? $('rem-date').value : null,
    days: repeat === 'weekly' ? days : [],
    avanceMin: Number($('rem-avance').value),
    finLe,
    createdBy: session.member.name,
    auteur: session.uid,
    createdAt: serverTimestamp(),
    lastAck: null,
  };
  // « Tous les mardis, jusqu'à lundi » : il ne sonnerait jamais. Rappel existant : seulement si on touche à ses jours.
  if (finLe && !premierJour(data) && !(editing && !Object.keys(changements(data, editing.depart)).some((c) => QUAND.includes(c) || c === 'time'))) {
    return fail("Il ne sonnera pas d'ici là. Choisissez une date de fin plus tard.", $('rem-fin'));
  }
  return data;
}

// Modification : seul ce qui a changé dans la fenêtre est écrit. Sinon, corriger un mot remettait l'heure qu'un autre
// proche venait de changer. Les jours vont ensemble (répétition, date, jours, fin), la date d'un anniversaire aussi.
const QUAND = ['repeat', 'date', 'days', 'finLe'];
const NAISSANCE = ['day', 'month', 'year'];
function changements(data, depart = {}) {
  const valeur = (v) => JSON.stringify(Array.isArray(v) ? [...v].sort() : v ?? null);
  const change = (c) => valeur(data[c]) !== valeur(depart[c]);
  const { createdBy, createdAt, lastAck, auteur, ...champs } = data;
  return Object.fromEntries(Object.entries(champs)
    .filter(([c]) => { const lot = [QUAND, NAISSANCE].find((l) => l.includes(c)); return lot ? lot.some(change) : change(c); }));
}
// Médicament (ou autre) déjà confirmé aujourd'hui, puis remis à plus tard dans la journée : la tablette ne le redemande
// pas (jamais deux prises, tablette.js, confirmReminder). Rend le mot à dire, sinon null. Un rendez-vous, ou un rappel
// pas confirmé, sonne à sa nouvelle heure (tablette 2.99.155).
function neSonneraPlusAujourdhui(avant, data) {
  const auj = paris(0);
  const apres = { ...avant, ...data };
  // Rendez-vous en pause, déplacé à un jour de la pause : il s'effacerait sans avoir sonné (même règle que pause()).
  if (apres.repeat === 'once' && enPause(apres) && apres.date <= apres.enPauseJusquau && (avant.date !== apres.date || avant.time !== apres.time)) {
    return 'Ce rappel est en pause : il ne sonnera pas, sauf si vous le reprenez avant.';
  }
  const tombe = (r) => (r.repeat === 'once' ? r.date === auj.cle : tombeLe(r, auj.cle, auj.semaine));
  const confirme = (avant.lastAck || '').startsWith(auj.cle);
  // Avancé à une heure passée depuis plus d'une heure (la tablette ne le montre plus), avant d'avoir sonné : rien
  // aujourd'hui, ni à l'ancienne heure ni à la nouvelle (01/01).
  if (!confirme && !enPause(apres) && tombe(avant) && tombe(apres) && avant.time > auj.heure && minutes(auj.heure) - minutes(apres.time) > 60) {
    return `${heureFr(apres.time).replace(/^./, (c) => c.toUpperCase())} est déjà passé. Il ne sonnera donc pas aujourd'hui. Au besoin, prévenez ${session.family.name}.`;
  }
  if (apres.time <= auj.heure || !(apres.repeat === 'once' ? apres.date === auj.cle : tombeLe(apres, auj.cle, auj.semaine))) return null;
  if (avant.time === apres.time || avant.kind === 'rdv' || enPause(apres) || !(avant.lastAck || '').startsWith(auj.cle)) return null;
  return `${session.family.name} a déjà confirmé ce rappel aujourd'hui. Il ne sonnera donc pas aujourd'hui à ${heureFr(apres.time)}. Au besoin, ajoutez un nouveau rappel.`;
}

// Jour sauté « une seule fois », puis heure ou jours changés : le saut vaut encore si ce jour reste le prochain à sonner.
const sansPause = (avant, data) => ({ ...avant, ...data, enPauseJusquau: null });
const sautVaut = (avant, data) => prochaineFois(sansPause(avant, data)) === avant.enPauseJusquau;
function sautRetire(avant, data) {
  const r = sansPause(avant, data);
  const j = avant.enPauseJusquau;
  if (!tombeLe(r, j, new Date(`${j}T00:00:00Z`).getUTCDay()) || (j === paris(0).cle && r.time <= paris(0).heure)) return null;
  return `Ce rappel sonnera de nouveau ${jourLong(j)} à ${heureFr(r.time)}. Pour l'éviter, remettez-le en pause.`;
}

// Doublons d'anniversaire : même prénom (sans accents ni majuscules) ou même jour et même mois, y compris
// les anniversaires ajoutés tout seuls depuis le profil d'un proche (membre-<uid>) et ceux d'un autre proche.
// Prévenu une fois dans la fenêtre ; un second appui sur le bouton enregistre quand même.
const sansAccents = (t) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
let doublonVu = '';
function quand(b) {
  return `${b.day === 1 ? '1er' : b.day} ${MOIS[b.month - 1]}`;
}
function origine(b) {
  if (String(b.id).startsWith('membre-')) return 'ajouté tout seul avec son profil';
  return b.createdBy ? `ajouté par ${b.createdBy}` : '';
}
function doublons({ name, day, month }) {
  const n = sansAccents(name);
  return birthdays.filter((b) => !(editing && editing.coll === 'birthdays' && editing.id === b.id)
    && (sansAccents(b.name) === n || (b.day === day && b.month === month)));
}
function cacherDoublon() {
  doublonVu = '';
  $('bday-doublon').hidden = true;
  if (seg === 'birthday') $('btn-reminder').textContent = editing ? 'Enregistrer' : "Ajouter l'anniversaire";
}
['bday-name', 'bday-day', 'bday-month'].forEach((id) => $(id).addEventListener('input', cacherDoublon));
$('bday-name').addEventListener('input', () => { if (/\p{L}/u.test($('bday-name').value)) $('bday-name-error').hidden = true; });
// Renvoie true s'il faut s'arrêter pour montrer l'avertissement.
function prevenirDoublon(data) {
  const cle = `${sansAccents(data.name)}|${data.day}|${data.month}`;
  if (doublonVu === cle) return false;
  const deja = doublons(data);
  if (!deja.length) return false;
  doublonVu = cle;
  const lignes = deja.map((b) => {
    const o = origine(b);
    return `${b.name}, le ${quand(b)}${o ? ` (${o})` : ''}`;
  });
  $('bday-doublon').textContent = `Déjà dans les anniversaires : ${lignes.join(' ; ')}.`;
  $('bday-doublon').hidden = false;
  // Sur un petit écran, il restait caché sous le bouton, qui devenait « Ajouter quand même » sans dire pourquoi.
  $('bday-doublon').scrollIntoView({ block: 'center' });
  $('btn-reminder').textContent = editing ? 'Enregistrer quand même' : 'Ajouter quand même';
  return true;
}

function birthdayData() {
  const name = $('bday-name').value.trim();
  const day = Number($('bday-day').value);
  const month = Number($('bday-month').value);
  // Année : champ texte à clavier de chiffres (6e passe clavier, 10/12). En champ « nombre », « 1950, » ou « 1950. »
  // (virgule ou point du pavé Samsung) rendait un champ VIDE à l'appli : l'anniversaire partait sans l'année, sans un
  // mot. Les espaces et un point autour sont tolérés ; autre chose que 4 chiffres est signalé sous la ligne.
  const yearBrut = $('bday-year').value.trim();
  const yearText = yearBrut.replace(/[\s.,]/g, '');
  const year = yearText ? (/^\d{4}$/.test(yearText) ? Number(yearText) : NaN) : null;
  // Vide ou sans lettre : le mot sous le champ du prénom (18/11), rien n'est envoyé. (Son anniversaire : pas de prénom.)
  if (editing?.coll !== 'soi' && !/\p{L}/u.test(name)) {
    $('bday-name-error').textContent = 'Écrivez le prénom.';
    $('bday-name-error').hidden = false;
    $('bday-name').focus();
    return null;
  }
  if (!day) return fail(month ? 'Choisissez le jour.' : 'Choisissez le jour et le mois.', $('bday-day'));
  if (!month) return fail('Choisissez le mois.', $('bday-month'));
  if (day > new Date(2024, month, 0).getDate()) return fail(`Il n'y a pas de ${day} ${MOIS[month - 1]}.`, $('bday-day'));
  // Année demandée (Tanguy, 11/12 : « autant ne pas rendre année facultatif »). Les anniversaires déjà gardés sans
  // année restent tels quels ; elle n'est demandée qu'à leur prochaine modification.
  if (year === null) return fail("Écrivez l'année, en 4 chiffres, par exemple 1950.", $('bday-year'));
  if (!Number.isInteger(year) || year < 1900 || year > new Date().getFullYear()) {
    return fail("L'année ne semble pas juste. Écrivez-la en 4 chiffres, par exemple 1950.", $('bday-year'));
  }
  if (`${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}` > todayKey()) {
    return fail("Cette date n'est pas encore passée. Vérifiez l'année.", $('bday-year'));
  }
  return { name, day, month, year, photo: bdayPhoto || null, createdBy: session.member.name, auteur: session.uid, createdAt: serverTimestamp() };
}

$('form-reminder').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (feuilleFinie === feuilleNo) return;
  $('rem-error').hidden = true;
  limite('');
  // « Ajouter » touché avant que la photo choisie soit prête : on l'attend. Avant, l'anniversaire partait sans elle (01/01).
  if (seg === 'birthday' && photoEnRoute) {
    const ouverture = feuilleNo;
    $('btn-reminder').disabled = true;
    const prete = await photoEnRoute.then(() => true, () => false);
    await null; // la photo est posée dans la fenêtre juste avant la suite
    if (feuilleNo !== ouverture) return;
    $('btn-reminder').disabled = false;
    if (!prete || !encoreOuverte(ouverture)) return; // illisible : c'est dit sous la photo
  }
  const data = seg === 'reminder' ? reminderData() : birthdayData();
  if (!data) return;
  if (editing?.coll === 'soi') { await enregistrerSoi(data); return; }
  if (seg === 'birthday' && prevenirDoublon(data)) return;
  const nouveauRappel = seg === 'reminder' && !editing;
  if (nouveauRappel && rappelsEnCours() >= MAX_RAPPELS_EN_COURS) { limite(TEXTE_RAPPELS_EN_COURS, true); return; }
  $('btn-reminder').disabled = true;
  // Feuille fermée pendant l'enregistrement (croix, retour du téléphone) : à la fin, on ne revient pas une page de
  // trop en arrière (passe « interruptions » du 04/12).
  const ouverture = feuilleNo;
  let dejaFait = null;
  const cible = editing; // null : un ajout
  const ici = session;
  const sorte = seg;
  try {
    const batch = writeBatch(db);
    if (cible) {
      // Modification : on garde l'auteur, la date de création et la confirmation du jour.
      const changes = changements(data, cible.depart);
      if (!Object.keys(changes).length) { // « Enregistrer » sans rien changer : rien n'est écrit, la cloche des autres ne dit rien
        toastAgenda('Rien n\'a changé');
        editing = null;
        refermer();
        return;
      }
      // Qui a modifié, et quand : la cloche des autres le dit (« Paul a modifié le rappel … », 16/12).
      Object.assign(changes, { modifiePar: session.uid, modifieNom: session.member.name, modifieLe: serverTimestamp() });
      // Jour sauté « une seule fois » puis heure ou jours changés : ce jour-là n'est peut-être plus une sonnerie, le
      // saut est retiré plutôt que de cacher une autre sonnerie (ap13, 19/12).
      const avant = cible.coll === 'reminders' ? reminders.find((x) => x.id === cible.id) : null;
      // Le même jour reste le prochain à sonner (8 h devenu 9 h) : il reste sauté. Avant, il sonnait sans que personne
      // ne le sache (01/01) ; quand le saut doit partir, c'est dit.
      if (avant && unJourSaute(avant) && ('time' in changes || 'repeat' in changes) && !sautVaut(avant, changes)) {
        dejaFait = [neSonneraPlusAujourdhui(sansPause(avant, {}), changes), sautRetire(avant, changes)].filter(Boolean).join(' ');
        Object.assign(changes, { enPauseJusquau: deleteField(), pauseUneFois: deleteField() });
      } else if (avant) dejaFait = neSonneraPlusAujourdhui(avant, changes);
      batch.update(doc(db, 'families', session.fid, cible.coll, cible.id), changes);
    } else {
      const ajout = doc(collection(db, 'families', session.fid, seg === 'reminder' ? 'reminders' : 'birthdays'));
      batch.set(ajout, data);
      brouillonParti(ajout.id);
    }
    bumpRev(batch, session.fid);
    // Sans réseau, l'écriture ne répond jamais : le bouton restait grisé et la fenêtre ouverte, sans un mot (revue du
    // 28/11). Elle est pourtant déjà dans la mémoire de l'appli (la liste la montre) et partira toute seule au retour
    // du réseau, même appli fermée : on ferme et on le dit, comme pour un message. Pareil si le serveur reste muet 15 s.
    const ecriture = batch.commit();
    if (!await ecrireSansAttendre(ecriture)) toastAgenda(GARDE_SANS_RESEAU); else if (cible) toastAgenda(cible.coll === 'reminders' ? 'Rappel modifié' : 'Anniversaire modifié');
    else toastAgenda(sorte === 'reminder' ? 'Rappel ajouté' : 'Anniversaire ajouté');
    if (dejaFait) setTimeout(() => notice(dejaFait), 400);
    if (feuilleNo !== ouverture) return; // une autre fenêtre est ouverte depuis : on n'y touche pas
    if (!cible && session === ici) oublierAgendaCommence(); // autre famille ouverte depuis : son rappel commencé reste
    editing = null;
    $('rem-title').value = '';
    $('bday-name').value = '';
    $('bday-year').value = '';
    bdayPhoto = null;
    if (encoreOuverte(ouverture)) refermer();
  } catch (error) {
    if (!encoreOuverte(ouverture)) { // refermée depuis : un message écrit dedans ne se verrait pas
      console.warn('Agenda : enregistrement refusé, fenêtre refermée', error);
      toastAgenda(PAS_ENREGISTRE);
      return;
    }
    if (!cible) brouillonParti(null);
    // Refusé par les règles : les 10 rappels du jour sont peut-être déjà ajoutés (le dire calmement).
    if (nouveauRappel && error?.code === 'permission-denied' && await limiteDuJour(session.fid, 'rappelsBloquesJusqua')) {
      console.warn('Rappel refusé : limite du jour', error);
      limite(TEXTE_RAPPELS_JOUR, true);
    } else {
      console.error(error);
      // Supprimé par un autre proche pendant la modification : la connexion n'y est pour rien.
      const disparu = cible && !(cible.coll === 'reminders' ? reminders : birthdays).some((x) => x.id === cible.id);
      fail(disparu ? `${cible.coll === 'reminders' ? 'Ce rappel' : 'Cet anniversaire'} vient d'être supprimé par un autre proche.` : "L'enregistrement a échoué. Vérifiez la connexion.");
    }
  } finally {
    if (feuilleNo === ouverture) $('btn-reminder').disabled = false;
  }
});

const effaces = new Set(); // rappels passés déjà effacés d'ici : un refus n'est pas retenté en boucle
let relancerAgenda = null; // « Réessayer » : rouvre les deux écoutes
$('agenda-reessayer')?.addEventListener('click', () => {
  relancerAgenda?.();
  syncEmpty();
});
for (const e of ['online', 'offline']) addEventListener(e, () => { if (stops.length) syncEmpty(); });
/** Une réponse vide de la seule copie du téléphone ne dit rien : on attend celle du serveur. */
function recue(nom, snap) {
  const ratee = rates[nom];
  rates[nom] = false;
  const deja = recus[nom];
  if (!snap.empty || !snap.metadata.fromCache) recus[nom] = true;
  if (deja && !snap.docChanges().length) { if (ratee) syncEmpty(); return false; } // rien n'a changé dans la liste
  if (recus[nom]) return true;
  syncEmpty();
  return false;
}
export function startAgenda(current, onChange, preparer = null, onAnniversaires = null) {
  relancerAgenda = () => { if (session === current) startAgenda(current, onChange, preparer, onAnniversaires); };
  preparerPhoto = preparer;
  if (session !== current) { // autre famille : rien de la précédente, même si le serveur tarde
    reminders = [];
    birthdays = [];
    $('reminders').replaceChildren();
    $('birthdays').replaceChildren();
  }
  session = current;
  if ($('sheet-reminder').hidden) { // ouverte : la date choisie ne change pas sous les yeux
    $('rem-date').min = todayKey();
    $('rem-date').value = todayKey();
    syncRepeatFields();
  }
  stopAgenda();
  for (const nom of ['reminders', 'birthdays']) { rates[nom] = false; recus[nom] = false; }
  demandeLe = Date.now();
  finEssai = setTimeout(syncEmpty, ESSAI_MS + 50);
  tropLong = setTimeout(syncEmpty, ATTENTE_MAX_MS + 50);
  stops.push(ecouter(collection(db, 'families', session.fid, 'reminders'), { includeMetadataChanges: true }, (snap) => {
    const all = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    // Rappels « une seule fois » dont le jour est passé : effacés automatiquement (un rappel arrivé à sa date de fin est gardé).
    const past = all.filter(fini);
    // Seuls ceux qui en ont le droit les effacent (règles) : les autres ne les montrent plus, simplement.
    // Jamais d'après la copie gardée par le téléphone : elle peut dire « hier » alors qu'un autre proche a déplacé le
    // rendez-vous à la semaine prochaine, et l'ouverture de l'appli l'effaçait (31/12). On attend la réponse du serveur.
    const aEffacer = snap.metadata.fromCache ? [] : past.filter((r) => peutGerer(r) && !effaces.has(r.id));
    aEffacer.forEach((r) => effaces.add(r.id));
    if (aEffacer.length) {
      const batch = writeBatch(db);
      aEffacer.forEach((r) => batch.delete(doc(db, 'families', session.fid, 'reminders', r.id)));
      bumpRev(batch, session.fid);
      batch.commit().catch((err) => console.warn('Rappels passés non effacés', err));
    }
    if (!recue('reminders', snap)) return;
    reminders = all.filter((r) => !past.includes(r));
    renderReminders();
    onChange?.(reminders);
  }, (err) => { (err?.code === 'permission-denied' ? console.warn : console.error)('Rappels illisibles', err); rates.reminders = true; syncEmpty(); }));
  stops.push(ecouter(collection(db, 'families', session.fid, 'birthdays'), { includeMetadataChanges: true }, (snap) => {
    if (!recue('birthdays', snap)) return;
    birthdays = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderBirthdays();
    onAnniversaires?.(birthdays); // la cloche : « Paul a ajouté l'anniversaire de Léo »
  // Proche retiré : l'anniversaire qu'il avait dans la famille est effacé (procheRetire) et sa lecture lui est refusée ;
  // rien à signaler, l'appli le sort de la famille par ailleurs (même cas que « Famille illisible »).
  }, (err) => { (err?.code === 'permission-denied' ? console.warn : console.error)('Anniversaires illisibles', err); rates.birthdays = true; syncEmpty(); }));
}

export function stopAgenda() {
  clearTimeout(finEssai);
  clearTimeout(tropLong);
  stops.forEach((stop) => stop());
  stops = [];
  reminders = []; // jamais ceux de la famille d'avant, le temps que les suivants arrivent
  birthdays = [];
}
