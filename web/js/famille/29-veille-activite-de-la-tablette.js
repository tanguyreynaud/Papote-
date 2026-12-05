// famille.js, chapitre 29 : Veille : activité de la tablette
import { db, doc, getDoc, watchMembers, savedFamilyId, saveFamilyId, toDate, viderCacheLocal } from '../firebase.js';
import { notice, queFaireTablette, etapesFicheContact, heureFr, deOuD } from '../ui.js';
import { silenceTolereMs } from '../silence.js';
import { heureServeur } from '../appel.js';
import { $ } from './00-debut.js';
import { badgeDu, hauteurExacte, toast } from './01-invitations-de-l-accueil-une.js';
import { openPage } from './03-navigation-l-accueil-et-une.js';
import { faitPuisSuite, ouvrirReglages } from './04-besoin-d-aide-l-assistant.js';
import { renderMembers } from './19-sos-suivi-en-direct-un.js';
import { avec1er } from './22-abonnement.js';
import { papoteAller } from './23-boutons-de-l-assistant-bulle.js';
import { targetTablet, renderWifi } from './25-tablette-a-distance-responsables.js';
import { openSetting, joursPasVue, joursTexte } from './26-reglages-chaque-valeur-s-affiche.js';
import { isIos, isAndroid, navigateurAndroid } from './28-ajouter-a-l-ecran-d.js';
import {
  telPropre, viderEcransFamille, stopSession, enterApp, lierAgo, lierTabletteEnLigne, lierNumeroTablette,
  lierRenderTuileTelephone, lierRenderContact, lierRenderActivity,
} from './liens.js';
import { session, stopMembers, fixerStopMembers, tabletMembers, fixerMembresServeur } from './etat.js';

lierAgo(ago);
lierTabletteEnLigne(tabletteEnLigne);
lierNumeroTablette(numeroTablette);
lierRenderTuileTelephone(renderTuileTelephone);
lierRenderContact(renderContact);
lierRenderActivity(renderActivity);

// ---------- Veille : activité de la tablette ----------


function ago(ms) {
  const min = Math.round((heureServeur() - ms) / 60000);
  if (min < 2) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `il y a ${h} h`;
  const d = new Date(ms);
  return `le ${d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })} à ${heureFr(d)}`;
}

// Petit indicateur de l'accueil : en ligne (Wi-Fi ou carte SIM), branchée, batterie.
// Au-delà, « ne répond plus » : la tablette se signale toutes les 30 min le jour, toutes les 2 h pendant la veille
// (silence.js : 1 h 10 le jour, 3 h la nuit, comme alertes.js).
const enLigneMs = () => silenceTolereMs(session?.family?.veille);
// Fiches des membres (dont l'état de la tablette) : écoute relancée si elle tombe en erreur
// ou au retour sur l'app, pour ne jamais afficher un état périmé.
let membresDuCache = true;
let relanceMembres = null;
// Résolue dès que le serveur a donné les membres (ou en cas d'erreur) : l'ouverture l'attend un peu,
// sinon l'état de la tablette arrive après l'accueil et pousse les tuiles vers le bas.
fixerMembresServeur(Promise.resolve());
function abonnerMembres() {
  stopMembers?.();
  clearTimeout(relanceMembres);
  membresDuCache = true;
  const fid = session.fid;
  let pret;
  fixerMembresServeur(new Promise((ok) => { pret = ok; }));
  fixerStopMembers(watchMembers(fid, (all, fromCache) => {
    membresDuCache = fromCache;
    if (!fromCache) pret();
    // Retiré de la famille par un responsable : on quitte tout de suite, sans attendre un rechargement.
    if (!fromCache && !all.some((m) => m.id === session.uid)) { quitterFamilleRetire(fid); return; }
    renderMembers(all);
    renderActivity();
  }, async (err) => {
    pret();
    // Plus le droit de lire : on vérifie si l'on fait encore partie de la famille.
    if (err?.code === 'permission-denied') {
      try {
        const moi = await getDoc(doc(db, 'families', fid, 'members', session.uid));
        if (!moi.exists()) { quitterFamilleRetire(fid); return; }
      } catch (e) { quitterFamilleRetire(fid); return; }
    }
    console.warn('Membres illisibles, nouvelle écoute dans 5 s', err);
    relanceMembres = setTimeout(() => { if (session?.fid === fid) abonnerMembres(); }, 5000);
  }));
}

let quitteEnCours = false;
async function quitterFamilleRetire(fid) {
  if (quitteEnCours || session?.fid !== fid) return;
  quitteEnCours = true;
  const nom = session.family?.name || '';
  stopSession();
  if (savedFamilyId() === fid) saveFamilyId(null);
  // Retiré : plus rien de cette famille ne reste sur ce téléphone, ni dans la page (même caché), ni dans la copie
  // locale de la base, ni dans les photos gardées en taille réelle (question de Tanguy, 03/12).
  viderEcransFamille();
  // Le message d'abord, le ménage pendant qu'il est lu. Avant (vrai iPhone, 03/12) le ménage passait en premier : il
  // dure plusieurs secondes sur un iPhone, le proche avait le temps de retaper le code de la famille, et le message
  // « Vous ne faites plus partie… » arrivait alors par-dessus sa nouvelle demande, à contretemps.
  const menage = viderCacheLocal().then(() => true, () => true);
  await notice(`Vous ne faites plus partie de la famille${nom ? ` ${deOuD(nom)}${nom}` : ''}. Un responsable vous a retiré.`);
  // « OK » touché avant la fin du ménage : on l'attend (8 s au plus) ; s'il ne finit pas, Papote se recharge propre.
  const fini = await Promise.race([menage, new Promise((r) => setTimeout(() => r(false), 8000))]);
  quitteEnCours = false;
  if (!fini) { location.reload(); return; }
  enterApp();
}

let cacheDepuis = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { cacheDepuis = Date.now(); return; }
  if (session && cacheDepuis && Date.now() - cacheDepuis > 60_000) abonnerMembres();
});

function tabletteEnLigne() {
  const t = targetTablet();
  return !!(t?.lastOnline && heureServeur() - toDate(t.lastOnline).getTime() < enLigneMs());
}

// Garde-fou du forfait de la carte SIM (tablette, members/{uid}.sim : dataCycleMo, plafondMo, niveau,
// cycleDebut) : à 80 %, l'accueil prévient la famille, calmement. Sur le Wi-Fi, rien ne change jamais.
// Au bout du forfait (families/{fid}.forfaitSim.finForfait, réglé par Papote) : 'reduit' = plus lent, 'bloque' =
// internet coupé jusqu'au forfait suivant (fin : 30 jours après pour un pass « debut », le mois suivant sinon).
const FORFAIT_ALERTE = 80;
function forfaitTablette() {
  const sim = targetTablet()?.sim;
  if (!sim || !(sim.plafondMo > 0) || !(sim.dataCycleMo >= 0)) return null;
  const pourCent = Math.round((sim.dataCycleMo * 100) / sim.plafondMo);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(sim.cycleDebut || '');
  const reglage = session?.family?.forfaitSim || {};
  const jourMois = (d) => avec1er(d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' }));
  const debut = m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12)) : null;
  const finMs = debut ? (reglage.debut ? Date.UTC(+m[1], +m[2] - 1, +m[3] + 30, 12) : Date.UTC(+m[1], +m[2], +m[3], 12)) : null;
  return {
    pourCent, conso: sim.dataCycleMo, plafond: sim.plafondMo, niveau: sim.niveau || 0,
    depuis: debut ? jourMois(debut) : null,
    // Jour où le forfait repart (null s'il est déjà reparti : la tablette enverra le nouveau).
    fin: finMs && finMs > Date.now() ? jourMois(new Date(finMs)) : null,
    coupe: reglage.finForfait === 'bloque',
  };
}
// Forfait « internet coupé » passé 95 % : si la tablette se tait, c'est sans doute le forfait, pas une panne.
function coupeeParForfait() {
  const f = forfaitTablette();
  return f && f.coupe && f.fin && f.pourCent >= 95 ? f : null;
}
// Numéro de téléphone de la tablette : posé par l'admin avec la carte SIM (members/{uid}.telephone),
// sinon lu par la tablette elle-même (sim.numero, pas toujours connu).
function numeroTablette() {
  const t = tabletMembers.find((m) => telPropre(m.telephone) || telPropre(m.sim?.numero));
  return t ? telPropre(t.telephone) || telPropre(t.sim?.numero) : '';
}
const enGoOuMo = (mo) => (mo >= 1000 ? `${(mo / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Go` : `${Math.round(mo)} Mo`);
function texteForfait(f, name) {
  // Le fait en une ligne (en gras, voir faitPuisSuite), puis ce que ça change (2e épuration, 26/11).
  const debut = `Forfait de la tablette utilisé à ${Math.min(f.pourCent, 100)} %.`;
  const jusqua = f.fin ? `jusqu'au ${f.fin}` : 'jusqu\'à sa recharge';
  // Même phrase que le forfait soit coupé au bout ou non (Tanguy, 27/11 : « trop long ») ; la coupure se lit dans
  // la fenêtre de la pastille, et une tablette devenue muette l'explique (coupeeParForfait).
  // Paliers de la tablette (Forfait.java, Tanguy 04/12) : 60 % image réduite, 70 % très réduite, 80 % son seul,
  // 95 % (niveau 4) les vidéos attendent aussi le Wi-Fi. Une tablette pas encore mise à jour garde ses anciens
  // paliers (70, 88, 95 %) : elle peut encore dire « image réduite » au-dessus de 80 %.
  if (f.niveau >= 4) return `${debut} Appels sans image ${jusqua}, et les vidéos attendent le Wi-Fi.${f.fin ? ' Branchez-la au Wi-Fi si vous pouvez.' : ''}`;
  if (f.niveau >= 3) return `${debut} Appels sans image ${jusqua}. Photos et messages passent toujours.`;
  const image = f.niveau >= 2 ? 'très réduite' : 'réduite';
  return `${debut} Appels vidéo en image ${image} ${jusqua}. Photos et messages passent toujours.`;
}

function renderTabletChip() {
  const chip = $('tablet-chip');
  const t = targetTablet();
  if (!t?.lastOnline) { chip.hidden = true; return; }
  // Tant que le serveur n'a pas confirmé (retour sur l'app), pas de rouge.
  const enLigne = tabletteEnLigne() || membresDuCache;
  const b = t.battery || {};
  const parSim = !t.wifi?.ssid && !!t.sim;
  const niveau = Number.isFinite(b.level) ? Math.max(0, Math.min(100, b.level)) : null;
  const bas = niveau !== null && niveau < 15 && !b.charging;
  chip.className = `tablet-chip${enLigne ? '' : ' off'}`;
  chip.innerHTML = `<span class="chip-part${enLigne ? ' ok' : ' bad'}"><svg><use href="#${parSim ? 'i-signal' : 'i-wifi'}"/></svg></span>`
    + (b.charging ? '<span class="chip-part ok"><svg><use href="#i-plug"/></svg></span>' : '')
    + (niveau !== null ? `<span class="chip-part${bas ? ' bad' : ''}"><span class="batt"><span style="width:${niveau}%"></span></span>${niveau} %</span>` : '');
  chip.setAttribute('aria-label', `État de la tablette : ${enLigne ? 'en ligne' : 'hors ligne'}${b.charging ? ', en charge' : ''}${niveau !== null ? `, batterie ${niveau} %` : ''}`);
  chip.hidden = false;
}

$('tablet-chip').addEventListener('click', () => {
  const t = targetTablet();
  if (!t) return;
  const b = t.battery || {};
  const lignes = [];
  if (tabletteEnLigne()) lignes.push(t.wifi?.ssid ? `En ligne par le Wi-Fi « ${t.wifi.ssid} ».` : t.sim ? 'En ligne par la carte SIM.' : 'En ligne.');
  else lignes.push(`Hors ligne depuis ${ago(toDate(t.lastOnline).getTime()).replace('il y a ', '')}.`
    + (b.charging === true ? ' Le réseau a sans doute coupé : elle se reconnecte toute seule.' : ' Elle est peut-être éteinte : il faut la brancher.'));
  if (b.charging === true) lignes.push('Branchée sur son chargeur.');
  else if (b.charging === false) lignes.push('Débranchée.');
  if (Number.isFinite(b.level)) lignes.push(`Batterie : ${b.level} %.`);
  const f = forfaitTablette();
  if (f) lignes.push(`Forfait internet : ${enGoOuMo(f.conso)} sur ${enGoOuMo(f.plafond)}${f.depuis ? ` depuis le ${f.depuis}` : ''}.`
    + (f.fin ? ` Il repart le ${f.fin}${f.coupe ? ' (internet coupé s\'il est épuisé avant)' : ''}.` : ''));
  notice(lignes.join(' '));
});

// Fiche contact (vCard 3.0) du numéro de la tablette : « Mamie Emma (Papote) », portable en +33.
function vcardTablette(nom, tel) {
  const propre = String(nom || 'Tablette').replace(/[\r\n;,\\]/g, ' ').trim() || 'Tablette';
  const intl = `+33${telPropre(tel).replace(/\s/g, '').slice(1)}`;
  return ['BEGIN:VCARD', 'VERSION:3.0', `FN:${propre} (Papote)`, `N:;${propre} (Papote);;;`,
    `TEL;TYPE=CELL:${intl}`, 'NOTE:Tablette Papote', 'END:VCARD', ''].join('\r\n');
}
// Un site ne peut pas écrire lui-même dans les contacts : c'est toujours le téléphone qui montre la fiche et demande
// « Enregistrer ». iPhone : la fiche Apple « Créer un contact » s'ouvre tout de suite. Android : Chrome n'a pas d'autre
// chemin que le fichier ; sa barre « Ouvrir » n'apparaît pas partout (Tanguy, 27/11), donc 3 étapes qui passent par
// la notification de téléchargement ou l'app Fichiers, présentes sur tous les Android. Ordinateur : le fichier seul.
function enregistrerContact(nom, tel, bouton) {
  bouton.disabled = true;
  const texte = bouton.textContent;
  // « Un instant… » tient sur une ligne : le bouton garde sa hauteur, rien ne bouge en dessous.
  bouton.style.minHeight = `${hauteurExacte(bouton)}px`;
  bouton.textContent = 'Un instant…';
  try {
    const url = URL.createObjectURL(new Blob([vcardTablette(nom, tel)], { type: 'text/vcard' }));
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    if (isIos()) {
      // Sans « download » : Safari (et l'app de l'écran d'accueil) affichent la fiche Apple par-dessus la page au
      // lieu de ranger un fichier dans « Fichiers ».
      location.href = url;
    } else {
      const fichier = `${String(nom || 'Tablette').replace(/[^\p{L}\p{N} -]/gu, '').trim() || 'Tablette'}.vcf`;
      const a = document.createElement('a');
      a.href = url;
      a.download = fichier;
      document.body.append(a);
      a.click();
      a.remove();
      // Un instant après l'appui (le bouton dit « Un instant… ») : le 2e appui d'un double appui tombe sur le bouton
      // désactivé, pas sur la fenêtre, qu'il refermait avant qu'on ait pu la lire.
      if (isAndroid()) setTimeout(() => etapesFicheContact(nom, fichier, navigateurAndroid()), 450);
    }
  } catch (e) {
    console.error(e);
    notice("La fiche contact n'a pas pu être créée. Notez le numéro : " + tel);
  } finally {
    setTimeout(() => { bouton.disabled = false; bouton.textContent = texte; bouton.style.minHeight = ''; }, 1500);
  }
}

// Dès que la tablette a un numéro (carte SIM), la tuile Photos laisse la place à
// « Appeler » (par téléphone, à gauche ; Photos reste dans la barre du bas) : six tuiles, jamais cinq.
// Proche sans numéro (« Je n'ai pas de numéro, ou un numéro étranger ») : la tablette ne décroche que les numéros
// de la famille, son appel serait refusé. La tuile reste à sa place, grisée ; la toucher mène au numéro dans Profil
// (Tanguy, 13/11).
function renderTuileTelephone() {
  const tel = numeroTablette();
  const sansMonNumero = !!tel && !!session?.member && !telPropre(session.member.telephone);
  const tuile = $('tile-phone');
  tuile.href = tel && !sansMonNumero ? `tel:${tel.replace(/\s/g, '')}` : 'tel:';
  tuile.hidden = !tel;
  tuile.classList.toggle('tile-off', sansMonNumero);
  tuile.querySelector('.tile-note').hidden = !sansMonNumero;
  $('tile-photo').hidden = !!tel;
}
$('tile-phone').addEventListener('click', (e) => {
  if (!$('tile-phone').classList.contains('tile-off')) return;
  e.preventDefault();
  toast(`Ajoutez votre numéro de portable : la tablette ${deOuD(session?.family?.name || 'votre proche')}${session?.family?.name || 'votre proche'} ne répond qu'aux numéros de la famille.`);
  ouvrirReglages('profil');
  setTimeout(() => { const carte = $('my-tel-card'); if (carte && !carte.classList.contains('editing')) openSetting(carte); }, 300);
});

// « Enregistrez le numéro de Mamie Emma » sur l'accueil (M8, Tanguy 12/11) : ses appels arrivent du numéro de la
// carte SIM, que beaucoup ne décrochent pas s'il est inconnu. Fermé une fois sur ce téléphone, revient si le numéro change.
const CONTACT_KEY = 'papote.contactTablette';
function lireContact() { try { return JSON.parse(localStorage.getItem(CONTACT_KEY) || '{}') || {}; } catch (e) { return {}; } }
function noterContact(fid, tel) {
  const v = lireContact();
  v[fid] = tel;
  try { localStorage.setItem(CONTACT_KEY, JSON.stringify(v)); } catch (e) { /* rien : la carte reviendra simplement */ }
}
function renderContact() {
  const tel = numeroTablette();
  // Proche sans numéro : la tablette ne l'appellera jamais, la carte n'a pas de sens pour lui.
  const voir = !!(session?.fid && tel && session.member && session.member.role !== 'tablette'
    && telPropre(session.member.telephone) && lireContact()[session.fid] !== tel);
  badgeDu('contact-encart', voir);
  if (!voir) return;
  const nom = session.family.name;
  // Deux lignes seulement (test des 5 secondes, oui de Tanguy le 30/11) : le numéro dans le titre, d'un seul
  // tenant, jamais coupé en fin de ligne (testeur, V13 du 17/11).
  const numero = document.createElement('span');
  numero.className = 'numero';
  numero.textContent = tel;
  $('contact-titre').replaceChildren(`${nom} vous appelle du `, numero);
}
$('contact-oui').addEventListener('click', () => {
  const tel = numeroTablette();
  if (!tel) return;
  enregistrerContact(session.family.name, tel, $('contact-oui'));
  noterContact(session.fid, tel);
  setTimeout(renderContact, 1500);
});
$('contact-fait').addEventListener('click', () => {
  noterContact(session.fid, numeroTablette());
  renderContact();
  toast('C\'est noté.');
});

// Alerte « n'a pas vu vos 3 derniers envois » posée par le serveur (families/{fid}.alerteNonVus = { le, depuis, nombre })
// et toujours d'actualité : aucun signe de vie (toucher ou visage) depuis.
function nonVusEnCours(dernierSigne) {
  const a = session.family?.alerteNonVus;
  if (!a || !a.depuis) return false;
  return !(dernierSigne > toDate(a.depuis).getTime() + 1000);
}

function renderActivity() {
  renderTabletChip();
  renderTuileTelephone();
  renderContact();
  renderWifi();
  const el = $('activity');
  const latest = (field) => Math.max(0, ...tabletMembers.map((m) => (m[field] ? toDate(m[field]).getTime() : 0)));
  const online = latest('lastOnline');
  // Dernier signe de vie : toucher ou visage vu (Tanguy, 21/11 : ne pas toucher n'est pas grave si rien n'a été reçu).
  const active = Math.max(latest('lastActive'), latest('lastSeen'));
  // Ni l'Aide ni Notifications ne répètent l'état de la tablette (Tanguy, 24/11) : il est sur l'accueil.
  const copies = [];
  if (!online) { el.hidden = true; copies.forEach((id) => { $(id).hidden = true; }); return; }
  const name = session.family.name;
  const now = Date.now();
  el.hidden = false;
  el.classList.remove('warn', 'calme');
  // Batterie : envoyée par la tablette ({ level, charging, unpluggedAt }).
  const battery = tabletMembers.filter((m) => m.battery && m.lastOnline)
    .sort((a, b) => toDate(b.lastOnline) - toDate(a.lastOnline))[0]?.battery;
  if (now - online > enLigneMs() && membresDuCache) {
    // Données pas encore confirmées par le serveur (retour sur l'app) : on ne crie pas au loup.
    el.textContent = "Mise à jour de l'état de la tablette…";
  } else if (now - online > enLigneMs() && coupeeParForfait()) {
    // Forfait « internet coupé » épuisé : pas de panique « ne répond plus », la vraie raison et la date.
    el.classList.add('calme');
    el.textContent = `La tablette n'a sans doute plus internet. Son forfait est épuisé jusqu'au ${coupeeParForfait().fin} : branchez-la au Wi-Fi si vous pouvez.`;
  } else if (now - online > enLigneMs()) {
    // Ce que l'app sait déjà (branchée) est utilisé.
    el.classList.add('warn');
    // Court (Tanguy, 20/11 : « le bloc de texte rouge est un peu long ») : le fait en rouge, la piste en dessous en
    // texte normal ; le détail est dans « Que faire ? ».
    // (30/11) « depuis le dimanche 25 octobre à 8 h » faisait passer le gras sur 3 lignes : le fait seul en gras,
    // depuis quand et la piste en dessous, en écriture normale.
    el.textContent = `La tablette ${deOuD(name)}${name} ne répond plus. `;
    const piste = document.createElement('span');
    piste.className = 'activity-piste';
    piste.textContent = `Depuis ${ago(online).replace('il y a ', '')}. ${battery?.charging === true
      ? 'Sans doute une coupure d\'internet : elle revient toute seule.'
      : `Peut-être éteinte : demandez à ${name} de la brancher.`}`;
    el.append(piste);
    const quoi = document.createElement('button');
    quoi.type = 'button';
    quoi.className = 'que-faire-btn';
    quoi.innerHTML = '<svg aria-hidden="true"><use href="#i-help"/></svg>';
    quoi.append('Que faire ?');
    quoi.addEventListener('click', async () => {
      if (await queFaireTablette(name, ago(online).replace('il y a ', '')) === 'depanner' && !papoteAller('depanner')) openPage('settings', false);
    });
    el.append(' ', quoi);
  } else if (battery && battery.charging === false && battery.unpluggedAt) {
    // Débranchée (tablette 2.50+) : unpluggedAt est posé dès que le chargeur est retiré.
    el.classList.add('warn');
    const depuis = ago(toDate(battery.unpluggedAt).getTime()).replace('il y a ', '');
    el.textContent = (depuis === "à l'instant"
      ? `La tablette ${deOuD(name)}${name} vient d'être débranchée`
      : `La tablette ${deOuD(name)}${name} est débranchée depuis ${depuis}`)
      + `${Number.isFinite(battery.level) ? ` (${battery.level} %)` : ''}. Pensez à rebrancher son chargeur.`;
  } else if (battery && battery.level < 15 && !battery.charging) {
    el.classList.add('warn');
    el.textContent = `Batterie faible sur la tablette ${deOuD(name)}${name} (${battery.level} %). Pensez à la brancher.`;
  } else if (forfaitTablette()?.pourCent >= FORFAIT_ALERTE) {
    // Ton calme (Tanguy, 5/11) : une information, pas une alerte rouge.
    el.classList.add('calme');
    el.textContent = texteForfait(forfaitTablette(), name);
    // Appels sans image (80 %) : mieux vaut l'appeler par téléphone, ça ne coûte rien au forfait.
    const tel = numeroTablette();
    if (forfaitTablette().niveau >= 3 && tel) {
      const a = document.createElement('a');
      a.href = `tel:${tel.replace(/\s/g, '')}`;
      a.textContent = `Appeler ${name} par téléphone`;
      // Le lien va dans la suite (texte normal), pas dans la ligne en gras.
      faitPuisSuite(el);
      (el.querySelector('.alerte-suite') || el).append(' ', a);
      el.dataset.suite = el.textContent;
    }
  } else if (nonVusEnCours(active)) {
    // 3 envois ou rappels de suite pas vus (functions/alertes.js alerteNonVus, qui a aussi prévenu les responsables).
    el.classList.add('warn');
    el.textContent = `${name} n'a pas vu vos ${session.family.alerteNonVus.nombre || 3} derniers envois. Un petit appel ?`;
  } else if (active && now - active >= joursPasVue() * 86400_000) {
    // Aucun signe de vie depuis le nombre de jours réglé (« Tablette pas utilisée », 5 par défaut) : la même règle que
    // l'alerte envoyée aux responsables.
    el.classList.add('warn');
    el.textContent = `Aucun signe ${deOuD(name)}${name} sur la tablette depuis ${joursTexte(Math.floor((now - active) / 86400_000))}. Un petit appel ?`;
  } else {
    // Tout va bien : rien à dire (Tanguy, 24/11 : « il vaut mieux aucune info »). Avant : « Tablette en ligne.
    // Mamie était devant la tablette hier à 20:22 », qui inquiétait pour rien.
    el.hidden = true;
    copies.forEach((id) => { $(id).hidden = true; });
    return;
  }
  // Même état de la tablette en haut de Notifications, sans les mots du bouton « Que faire ? » (là-bas ce n'est pas
  // un bouton : ils restaient collés au bout de la phrase).
  const sansBouton = el.cloneNode(true);
  sansBouton.querySelectorAll('button').forEach((b) => b.remove());
  for (const id of copies) {
    $(id).hidden = false;
    $(id).classList.toggle('warn', el.classList.contains('warn'));
    $(id).classList.toggle('calme', el.classList.contains('calme'));
    $(id).textContent = sansBouton.textContent.trim();
  }
}

setInterval(() => { if (session) renderActivity(); }, 60_000);


export { abonnerMembres, vcardTablette };
