// « Stocks et envois » de Papote Admin (23/12, maquettes validées par Tanguy) : deux gros boutons, « J'ai reçu un
// colis » et « J'envoie un colis », faits pour le téléphone, une question par écran.
//   #colis                 les deux boutons
//   #colis/recu[/achat]    tablettes, cartes SIM, câbles… quelle(s) commande(s) dans ce carton ? Photo du papier du colis, ou à la main, ou « Je ne sais pas »
//   #colis/commande        commande absente de la liste : sa facture ou son mail, obligatoire
//   #colis/probleme[/achat[/pas-arrive]] pas arrivé ou abîmé : quelle commande ? puis quoi, combien, et le message pour le vendeur
//   #colis/boites/T-005,…  les numéros à écrire sur les étiquettes à coller (gardés dans l'adresse : page rechargée, rien de perdu)
//   #colis/envoi[/id]      quelle famille ? puis quelle tablette ? puis les étapes de « Préparer l'envoi »
// Recevoir une boîte et l'installer sont deux choses séparées : seul le numéro écrit sur la boîte fait le lien, avec
// « J'installe une tablette » (sur le PC seulement, web/js/installer-pc.js).
import { appeler, messageErreur, signalerChangement } from './gestion-api.js';
import { demander, patienter, prevenir } from './dialogue.js';

// Boîte reçue et numérotée, mais Papote pas encore installé dessus : pas prête à partir.
export const pasInstallee = (t) => t.etat === 'en-stock' && !!t.recueLe && !t.serieAndroid;
// Boîte achetée qui attend encore son numéro.
const aNumeroter = (t) => ['commandee', 'en-stock'].includes(t.etat) && !t.ref && !t.serieAndroid && !t.commande && t.essai !== true;

// Tout ce qui est commandé et pas encore reçu, regroupé par commande chez le vendeur (la même dépense), les plus
// anciennes d'abord : tablettes, cartes SIM et accessoires ensemble, un carton mélange souvent les trois.
// Chaque produit : { cle, genre, nom, max, … } ; fiches = les tablettes du groupe.
export function commandesAttendues({ stock, depenses, sims = [], accessoires = [] }) {
  const groupes = new Map();
  const groupe = (cle, idDepense, { vendeur, le }) => {
    if (!groupes.has(cle)) {
      const d = depenses.find((x) => x.id === idDepense) || {};
      groupes.set(cle, { cle, vendeur: vendeur || d.fournisseur || 'Vendeur inconnu', numero: d.numero || null, le: le || d.date || null, fiches: [], produits: [] });
    }
    return groupes.get(cle);
  };
  const ajouter = (g, cle, genre, nom, un) => {
    let p = g.produits.find((x) => x.cle === cle);
    if (!p) g.produits.push(p = { cle, genre, nom, max: 0, ids: [] });
    p.max += un.quantite || 1;
    if (un.id) p.ids.push(un.id);
    return p;
  };
  for (const t of stock.filter(aNumeroter)) {
    const g = groupe(t.depense || [t.fournisseur, t.acheteeLe, t.prixAchat].join('|'), t.depense, { vendeur: t.fournisseur, le: t.acheteeLe });
    const nom = String(t.modele || 'Tablette').replace(/^Blackview /i, '');
    g.fiches.push(t);
    ajouter(g, `tablette:${nom}`, 'tablette', nom, { id: t.id });
  }
  for (const l of sims.filter((x) => x.statut === 'commandee')) {
    ajouter(groupe(l.depense || `sim:${l.id}`, l.depense, l.depense ? {} : { vendeur: l.operateur }), 'sim', 'sim', `Carte SIM ${l.operateur || ''}`.trim(), { id: l.id });
  }
  for (const a of accessoires) {
    for (const x of a.attendus || []) {
      Object.assign(ajouter(groupe(x.depense || `accessoire:${x.cle}`, x.depense, { le: x.depense ? null : x.le }), `accessoire:${a.id}:${x.cle}`, 'accessoire', a.nom, { quantite: x.quantite }),
        { accessoire: a.id, attendu: x.cle });
    }
  }
  return [...groupes.values()].sort((a, b) => (a.le || 0) - (b.le || 0));
}

// Commandes toujours pas reçues (Tanguy, 29/12) : 2 jours après la date de livraison annoncée par le vendeur, 10 jours après
// l'achat quand on ne la connaît pas, ou à la fin des 7 jours d'« Attendre encore ». Une ligne par commande dans « À faire ».
// Un problème déjà signalé a sa propre ligne. Une boîte « En stock » sans numéro est arrivée : elle ne compte pas.
const JOURS_APRES_LIVRAISON = 2;
const JOURS_APRES_ACHAT = 10;
export function commandesEnRetard(d, maintenant = Date.now()) {
  return commandesAttendues({ ...d, stock: d.stock.filter((t) => t.etat === 'commandee') }).flatMap((g) => {
    const achat = d.depenses.find((x) => x.id === g.cle) || null;
    if (achat && problemesOuverts([achat]).length) return [];
    const le = g.le || Math.min(...(d.sims || []).filter((l) => g.produits.some((p) => p.genre === 'sim' && p.ids.includes(l.id))).map((l) => l.creeLe || Infinity));
    const prevue = achat && achat.livraisonPrevue;
    const limite = Math.max(prevue ? prevue + JOURS_APRES_LIVRAISON * 864e5 : le + JOURS_APRES_ACHAT * 864e5, (achat && achat.attendreJusqua) || 0);
    return maintenant > limite ? [{ ...g, le, prevue, achat }] : [];
  });
}
// « Cdiscount (Blackview Official Store) » : le nom court suffit dans un titre.
const vendeurCourt = (v) => String(v).replace(/\s*\(.*?\)/g, '').trim() || v;
export const titreRetard = (g) => `Commande ${vendeurCourt(g.vendeur)} du ${dateCourte(g.le)} toujours pas reçue`;
export const detailRetard = (g) => [g.produits.map((p) => `${p.max} × ${p.nom}`).join(', '), g.prevue ? `livraison prévue le ${dateCourte(g.prevue)}` : null].filter(Boolean).join(', ');

// Lettres et chiffres qui se confondent sur une étiquette (O et 0, G et 6…) comptent pour les mêmes.
const JUMEAUX = { O: '0', Q: '0', I: '1', L: '1', Z: '2', S: '5', G: '6', B: '8' };
const simple = (x) => String(x || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/[OQILZSGB]/g, (c) => JUMEAUX[c]);
// Papier du colis lu en photo : les commandes dont le n° y figure ; sinon celle du vendeur lu, s'il n'en a qu'une.
export function commandesDuPapier(groupes, { numeros = [], expediteur = null } = {}) {
  const lus = numeros.map(simple).filter((x) => x.length >= 4);
  const parNumero = groupes.filter((g) => {
    const n = simple(g.numero);
    return n.length >= 4 && lus.some((x) => x === n || (n.length >= 8 && x.includes(n)) || (x.length >= 8 && n.includes(x)));
  });
  if (parNumero.length) return parNumero;
  const vendeur = simple(expediteur);
  const memes = vendeur.length < 3 ? [] : groupes.filter((g) => { const v = simple(g.vendeur); return v.length >= 3 && (v.includes(vendeur) || vendeur.includes(v)); });
  return memes.length === 1 ? memes : [];
}

const FACTURES = 'factures@mapapote.fr';

const DESSINS = {
  probleme: '<path d="M12 4 2.500 20h19zM12 10v4M12 17v.200"/>',
  mail: '<path d="M3 6h18v12H3zM3 7l9 7 9-7"/>',
  papier: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8zM14 3v5h5M9 13h6M9 17h6"/>',
  photo: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.500" r="3.500"/>',
  installer: '<path d="M7 3h10a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM12 7v7M9 11.500 12 14.500l3-3M10.500 18h3"/>',
  recu: '<path d="M3 9h18M5 4h14l2 5v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9zM12 12v5M9.500 14.500 12 17l2.500-2.500"/>',
  envoi: '<path d="M3 9h18M5 4h14l2 5v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9zM12 17v-5M9.500 14.500 12 12l2.500 2.500"/>',
};
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const dateCourte = (ms) => new Date(ms).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
// Trait d'union insécable : « T-005 » ne se coupe jamais.
const numeroAffiche = (ref) => String(ref).replace(/-/g, '\u2011');

// Où en est une installation (étapes du programme du PC, functions/suivi-installation.js).
const ETAPES_INSTALLATION = { 2: 'Branchement', 3: 'Installation de Papote', 4: 'Contrôle du matériel', 5: 'Dernier redémarrage' };
const heureOuJour = (ms) => (new Date(ms).toDateString() === new Date().toDateString()
  ? `à ${new Date(ms).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : `le ${dateCourte(ms)}`);
// Son numéro T-… si elle en a un, sinon son modèle et la fin de son n° de série (deux tablettes pareilles côte à côte).
export function nomInstallation(i, stock) {
  const ref = stock.find((t) => t.serieAndroid === i.serie)?.ref;
  return ref ? numeroAffiche(ref) : `${String(i.modele || 'Tablette').replace(/^Blackview /i, '')} (n° …${String(i.serie).slice(-4)})`;
}

const LIBELLES_PROBLEME = { manquant: 'pas arrivé', abime: 'abîmé' };
const siens = (p, genre) => p.produits.filter((q) => q.probleme === genre).map((q) => `${q.n} × ${q.nom}`).join(', ');
// Problèmes pas encore réglés, les plus anciens d'abord : [{ achat, probleme }].
export const problemesOuverts = (depenses) => depenses.flatMap((d) => (d.problemes || []).filter((p) => !p.finiLe).map((p) => ({ achat: d, probleme: p })))
  .sort((a, b) => a.probleme.le - b.probleme.le);
const lignesProbleme = (p) => Object.entries(LIBELLES_PROBLEME).map(([g, mot]) => [mot, siens(p, g)]).filter(([, l]) => l);
export const problemeEnClair = ({ achat, probleme }) => `${achat.fournisseur || 'Vendeur'} : ${lignesProbleme(probleme).map(([mot, l]) => `${l} ${mot}`).join(', ')}`;
// Un seul message par commande, même s'il manque un produit et qu'un autre est abîmé.
export function messageVendeur({ achat, probleme: p }) {
  const manquant = siens(p, 'manquant');
  const abime = siens(p, 'abime');
  return ['Bonjour,', `J'ai un problème avec ${achat.numero ? `la commande n° ${achat.numero}` : 'ma commande'}.`,
    manquant ? `Pas arrivé : ${manquant}. Pouvez-vous me dire où se trouve le colis, me le renvoyer ou me rembourser ?` : null,
    abime ? `Arrivé abîmé : ${abime}. Pouvez-vous l'échanger ou me rembourser ? Je peux vous envoyer des photos.` : null,
    'Merci d\'avance.'].filter(Boolean).join('\n\n');
}

// Même écran redessiné (nombre changé, case cochée) : les éléments déjà là restent en place, avec leurs nouveaux textes et
// gestes. Rien ne clignote et le bouton touché garde la main ; seul ce qui est nouveau arrive en fondu.
const sorte = (el) => [...(el.classList || [])].find((c) => c !== 'arrive-tout');
const memeElement = (a, b) => a.nodeName === b.nodeName && a.type !== 'file' && sorte(a) === sorte(b)
  && Object.keys(a.gestes || {}).join() === Object.keys(b.gestes || {}).join();
function fusionner(ancien, nouveau) {
  if (ancien.nodeType !== 1) { if (ancien.data !== nouveau.data) ancien.data = nouveau.data; return; }
  for (const { name } of [...ancien.attributes]) if (name !== 'class' && !nouveau.hasAttribute(name)) ancien.removeAttribute(name);
  for (const { name, value } of nouveau.attributes) if (ancien.getAttribute(name) !== value) ancien.setAttribute(name, value);
  for (const k of ['checked', 'disabled']) if (k in nouveau && ancien[k] !== nouveau[k]) ancien[k] = nouveau[k];
  ancien.gestes = nouveau.gestes;
  fusionnerEnfants(ancien, [...nouveau.childNodes]);
}
function fusionnerEnfants(zone, nouveaux) {
  let place = zone.firstChild;
  for (const n of nouveaux) {
    let garde = place;
    while (garde && !memeElement(garde, n)) garde = garde.nextSibling;
    if (!garde) {
      zone.insertBefore(n, place);
      if (n.nodeType === 1) n.classList.add('arrive-tout');
      continue;
    }
    while (place !== garde) { const suivant = place.nextSibling; place.remove(); place = suivant; }
    fusionner(garde, n);
    place = garde.nextSibling;
  }
  while (place) { const suivant = place.nextSibling; place.remove(); place = suivant; }
}

// outils : { h (élément HTML), etatCommande, lirePhoto (fichier → { numeros, expediteur }), joindreCommande (fichier → { fait }), releverMails, annoncer,
// installer (ouvre l'installation par câble, ou reprend celle de la tablette donnée ; null ailleurs que sur le PC), oublierInstallation (n° de série) }.
export function creerPageColis(zone, { h: element, etatCommande, lirePhoto, joindreCommande, releverMails, annoncer, installer = null, oublierInstallation }) {
  // Les gestes sont relus à chaque toucher : un élément gardé (fusionner) suit toujours le dernier dessin.
  const h = (tag, attrs, ...enfants) => {
    const paires = Object.entries(attrs || {});
    const el = element(tag, Object.fromEntries(paires.filter(([k]) => !k.startsWith('on'))), ...enfants);
    el.gestes = Object.fromEntries(paires.filter(([k, v]) => k.startsWith('on') && v));
    for (const k of Object.keys(el.gestes)) el.addEventListener(k.slice(2), (e) => el.gestes[k](e));
    return el;
  };
  let choix = new Map(); // commande cochée → { produit → nombre dans ce carton }
  let connues = null; // commandes d'avant celle qu'on vient de joindre : la nouvelle est cochée d'office
  let manque = null; // reçu moins que commandé : ce qui reste attendu, rappelé après « Recevoir »
  let inconnues = 0; // boîtes « Je ne sais pas » : les commandes les plus anciennes
  let absents = {}; // chargeurs et câbles qui manquaient dans les boîtes : { chargeur, cable }
  let lecture = null; // ce que la photo du papier a donné
  let cle = null; // ce colis-ci : un nouvel essai après une coupure ne crée pas les boîtes deux fois
  let vueAvant = null;

  // Arrivé par « J'ai reçu » ou « Pas arrivé » (ligne « À faire ») : sa commande est déjà cochée, une seule fois.
  let demandee = null;
  const preparer = (d, vue, cleGroupe, suite) => {
    const ici = `${vue}/${cleGroupe}/${suite || ''}`;
    if (demandee === ici) return;
    const g = commandesAttendues(d).find((x) => x.cle === cleGroupe);
    if (!g) return;
    demandee = ici;
    const tout = Object.fromEntries(g.produits.map((p) => [p.cle, p.max]));
    if (vue === 'recu') { choix.set(g.cle, tout); lecture = null; }
    else if (suite === 'pas-arrive') signalement = { achat: g.cle, cle: crypto.randomUUID(), manquant: tout, abime: {} };
  };

  const dessin = (nom) => {
    const s = h('span', { class: 'colis-dessin', 'aria-hidden': 'true' });
    s.innerHTML = `<svg viewBox="0 0 24 24">${DESSINS[nom]}</svg>`;
    return s;
  };
  const retour = (href, texte) => h('p', { class: 'colis-retour' }, h('a', { href }, `‹ ${texte}`));
  const titre = (texte, detail) => [h('h2', { class: 'colis-titre' }, texte), detail ? h('p', { class: 'colis-detail' }, detail) : null];

  const resteAttendu = () => (manque ? h('p', { class: 'colis-lecture', role: 'status' }, h('strong', {}, 'Pas arrivé : '), `${manque}. Papote l'attend toujours : ça reste dans la liste pour le prochain colis.`) : null);

  // Tablettes en cours d'installation, ou arrêtées en route : d'un coup d'œil, et on reprend (Tanguy, 28/12).
  function installations(d) {
    const liste = d.installations || [];
    if (!liste.length) return [];
    return [h('h2', { class: 'colis-sous-titre' }, liste.length > 1 ? 'Tablettes en cours d\'installation' : 'Tablette en cours d\'installation'), ...liste.map((i) => {
      const nom = nomInstallation(i, d.stock);
      const arretee = i.etat === 'arretee';
      return h('div', { class: `colis-carte installation${arretee ? ' arretee' : ''}`, 'data-serie': i.serie },
        h('div', { class: 'installation-tete' }, h('strong', {}, nom), h('span', { class: 'installation-etat' }, arretee ? 'Arrêtée' : 'En cours')),
        h('div', { class: 'installation-barre', role: 'img', 'aria-label': `Étape ${i.etape - 1} sur 4` }, ...[2, 3, 4, 5].map((n) => h('i', { class: n < i.etape ? 'fait' : n === i.etape ? 'ici' : '' }))),
        h('small', {}, `${ETAPES_INSTALLATION[i.etape] || 'Installation'}${arretee ? `, arrêtée ${heureOuJour(i.vuLe)}` : ''}${i.pc ? ` · sur « ${i.pc} »` : ''}${i.essai ? ' · tablette d\'essai' : ''}`),
        arretee && i.raisons?.length ? h('p', { class: 'installation-raison' }, i.raisons[0]) : null,
        arretee ? h('div', { class: `colis-deux${installer ? '' : ' seul'}` },
          installer ? h('button', { type: 'button', class: 'primary', onclick: () => installer({ serie: i.serie, nom, essai: i.essai }) }, 'Reprendre') : h('small', {}, 'À reprendre sur un PC, avec le câble.'),
          h('button', { type: 'button', class: 'secondary', onclick: async () => {
            if (!await demander(`Retirer ${nom} de cette liste ?\n\nLa tablette et le stock ne changent pas. Tu pourras la réinstaller plus tard.`, { oui: 'Retirer' })) return;
            try { await oublierInstallation(i.serie); } catch (e) { prevenir(`Elle est encore dans la liste.\n\n${messageErreur(e)}`); }
          } }, 'Retirer de la liste')) : null);
    })];
  }

  function accueil(d) {
    const attendues = commandesAttendues(d).length;
    const familles = d.commandes.filter((c) => etatCommande(c) === 'a-envoyer').length;
    const bouton = (href, nom, texte, detail) => h('a', { href, class: 'colis-bouton' }, dessin(nom),
      h('span', {}, h('strong', {}, texte), h('small', {}, detail)));
    const aInstaller = d.stock.filter(pasInstallee).length;
    const problemes = problemesOuverts(d.depenses);
    return [
      resteAttendu(),
      ...installations(d),
      ...problemes.map((x) => h('a', { class: 'colis-ligne lien probleme', href: `#colis/probleme/${encodeURIComponent(x.achat.id)}` }, dessin('probleme'),
        h('span', {}, h('strong', {}, 'Problème en cours'), h('small', {}, problemeEnClair(x))), h('span', { class: 'fleche', 'aria-hidden': 'true' }, '›'))),
      bouton('#colis/recu', 'recu', 'J\'ai reçu un colis', attendues ? `${pluriel(attendues, 'commande')} attendue${attendues > 1 ? 's' : ''}` : 'Aucune commande attendue'),
      ...(installer ? [h('p', { class: 'colis-ou' }, 'ou'),
        h('button', { type: 'button', class: 'colis-bouton', onclick: installer }, dessin('installer'), h('span', {}, h('strong', {}, 'J\'installe une tablette'),
          h('small', {}, aInstaller ? `${pluriel(aInstaller, 'tablette')} à installer, avec le câble` : 'Branchée à ce PC avec son câble')))] : []),
      h('p', { class: 'colis-ou' }, 'ou'),
      bouton('#colis/envoi', 'envoi', 'J\'envoie un colis', familles ? `${pluriel(familles, 'famille')} attend${familles > 1 ? 'ent leur' : ' sa'} tablette` : 'Aucune famille n\'attend'),
      h('p', { class: 'colis-liens' }, h('a', { href: '#stock' }, 'Voir le stock'), h('a', { href: '#envois' }, 'Voir les envois')),
    ];
  }

  // Plusieurs exemplaires : on dit combien sont vraiment dans ce carton (une commande arrive parfois en deux fois).
  function compteur(n, max, changer, nom = 'Boîtes dans ce carton', min = 1) {
    const b = (texte, nom, vers) => h('button', { type: 'button', 'aria-label': nom, disabled: vers < min || vers > max, onclick: () => changer(vers) }, texte);
    return h('div', { class: 'colis-compte' }, h('span', {}, nom),
      b('−', `${nom} : un de moins`, n - 1), h('strong', { 'aria-live': 'polite' }, String(n)), b('+', `${nom} : un de plus`, n + 1));
  }

  function reception(d) {
    const groupes = commandesAttendues(d);
    const connus = new Set(groupes.map((g) => g.cle));
    const nouvelles = connues ? groupes.filter((g) => !connues.has(g.cle)) : [];
    if (nouvelles.length) {
      for (const g of nouvelles) choix.set(g.cle, Object.fromEntries(g.produits.map((p) => [p.cle, p.max])));
      lecture = 'Commande ajoutée et cochée. Vérifie les quantités.';
      connues = null;
    }
    manque = null;
    choix = new Map([...choix].filter(([k]) => connus.has(k)));
    const redessiner = () => dessiner(d);
    const tout = (g) => Object.fromEntries(g.produits.map((p) => [p.cle, p.max]));
    const pris = (g, p) => Math.min(p.max, choix.get(g.cle)?.[p.cle] || 0);
    // « Je ne sais pas » : les boîtes les plus anciennes des commandes pas cochées.
    const libres = groupes.filter((g) => !choix.has(g.cle)).flatMap((g) => g.fiches);
    inconnues = Math.min(inconnues, libres.length);
    const photo = h('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true, onchange: async () => {
      const fichier = photo.files[0];
      if (!fichier) return;
      try {
        const trouvees = commandesDuPapier(groupes, await patienter('Lecture du papier…', () => lirePhoto(fichier)));
        for (const g of trouvees) if (!choix.has(g.cle)) choix.set(g.cle, tout(g));
        lecture = trouvees.length ? `${pluriel(trouvees.length, 'commande')} reconnue${trouvees.length > 1 ? 's' : ''}. Vérifie les quantités.`
          : 'Pas reconnu. Essaie avec le papier glissé dans le carton, ou choisis « Je ne sais pas ».';
      } catch (e) {
        lecture = `La photo n'a pas pu être lue. ${messageErreur(e)}`;
      }
      redessiner();
    } });
    const bouton = h('button', { type: 'button', class: 'colis-bouton', onclick: () => photo.click() }, dessin('photo'),
      h('span', {}, h('strong', {}, 'Prendre le papier en photo'), h('small', {}, 'Étiquette du carton ou bon de livraison')));
    const ligne = (coche, texte, detail, basculer, suite) => h('div', { class: `colis-ligne${coche ? ' choisie' : ''}` },
      h('label', {}, h('input', { type: 'checkbox', checked: coche, onchange: basculer }), h('span', {}, h('strong', {}, texte), h('small', {}, detail))), suite);
    const coches = groupes.filter((g) => choix.has(g.cle)).flatMap((g) => g.produits.map((p) => ({ p, n: pris(g, p) }))).filter((x) => x.n);
    const nombre = (genre) => coches.filter((x) => x.p.genre === genre).reduce((a, x) => a + x.n, 0);
    const nBoites = nombre('tablette') + inconnues;
    const nAutres = nombre('sim') + nombre('accessoire');
    // Chargeur et câble fournis dans chaque boîte (Tanguy, 24/12) : en stock avec la tablette, sauf ceux qui manquent.
    const trouve = (k) => Math.max(0, nBoites - (absents[k] || 0));
    const total = nBoites + nAutres;
    const recevoir = h('button', { type: 'button', class: 'primary colis-valider', disabled: !total, onclick: async (e) => {
      const touche = e.currentTarget;
      touche.disabled = true;
      const arrives = (genre) => coches.filter((x) => x.p.genre === genre);
      const sims = arrives('sim').flatMap(({ p, n }) => p.ids.slice(0, n));
      const accessoires = arrives('accessoire').map(({ p, n }) => ({ id: p.accessoire, cle: p.attendu, quantite: n }));
      const ids = arrives('tablette').flatMap(({ p, n }) => p.ids.slice(0, n)).concat(libres.slice(0, inconnues).map((t) => t.id));
      cle = cle || crypto.randomUUID();
      try {
        const r = await patienter('Entrée en stock…', () => appeler('gestionParcours', { type: 'colis', ids, sims, accessoires, cle,
          ...(nBoites ? { boites: { chargeur: trouve('chargeur'), cable: trouve('cable') } } : {}) }));
        const restes = groupes.filter((g) => choix.has(g.cle)).flatMap((g) => g.produits.filter((p) => p.max > pris(g, p)).map((p) => `${p.max - pris(g, p)} × ${p.nom} (${g.vendeur})`));
        manque = restes.join(', ') || null;
        choix = new Map(); inconnues = 0; lecture = null; cle = null; absents = {};
        // Des tablettes : leurs numéros à coller. Sinon rien d'autre à faire.
        location.hash = r.boites.length ? `#colis/boites/${r.boites.map((b) => b.ref).join(',')}` : '#colis';
        if (nAutres) annoncer(`${pluriel(nAutres, 'produit')} en stock`);
        signalerChangement();
      } catch (e) {
        touche.disabled = false;
        prevenir(`Ce n'est pas enregistré.\n\n${messageErreur(e)}`);
      }
    } }, !total ? 'Recevoir' : nAutres ? `Recevoir ${pluriel(total, 'produit')}` : `Recevoir ${pluriel(total, 'tablette')}`);
    return [
      retour('#colis', 'Stocks et envois'),
      ...titre('Qu\'y a-t-il dans le carton ?', groupes.length ? 'Coche tout ce que tu as reçu. Il en manque ? Baisse le nombre avec −.' : 'Aucune commande attendue pour l\'instant.'),
      ...(groupes.length ? [bouton, photo, lecture ? h('p', { class: 'colis-lecture', role: 'status' }, lecture) : null, h('p', { class: 'colis-ou' }, 'ou coche la commande')] : []),
      ...groupes.map((g) => ligne(choix.has(g.cle), [g.vendeur, g.numero ? `n° ${g.numero}` : null].filter(Boolean).join(' · '),
        [g.produits.map((p) => `${p.max} × ${p.nom}`).join(', '), g.le ? `commandée le ${dateCourte(g.le)}` : null].filter(Boolean).join(' · '),
        () => { if (choix.has(g.cle)) choix.delete(g.cle); else choix.set(g.cle, tout(g)); redessiner(); },
        !choix.has(g.cle) ? null : g.produits.length > 1
          ? h('div', {}, ...g.produits.map((p) => compteur(pris(g, p), p.max, (n) => { choix.get(g.cle)[p.cle] = n; redessiner(); }, p.nom, 0)))
          : g.produits[0].max > 1 ? compteur(pris(g, g.produits[0]), g.produits[0].max, (n) => { choix.get(g.cle)[g.produits[0].cle] = n; redessiner(); }, 'Dans ce carton') : null)),
      libres.length ? ligne(inconnues > 0, 'Je ne sais pas', 'Tablettes : la commande la plus ancienne', () => { inconnues = inconnues ? 0 : 1; redessiner(); },
        inconnues && libres.length > 1 ? compteur(inconnues, libres.length, (n) => { inconnues = n; redessiner(); }) : null) : null,
      nBoites ? h('div', { class: 'colis-carte serre' }, h('strong', {}, nBoites > 1 ? 'Dans les boîtes des tablettes' : 'Dans la boîte de la tablette'),
        h('small', { class: 'muted' }, 'Comptés en stock aussi. Il en manque ? Touche −.'),
        ...[['chargeur', 'Chargeur'], ['cable', 'Câble']].map(([k, texte]) => compteur(trouve(k), nBoites, (n) => { absents[k] = nBoites - n; redessiner(); }, texte, 0))) : null,
      h('a', { class: 'colis-ligne lien', href: '#colis/commande' }, h('span', {}, h('strong', {}, 'Ma commande n\'est pas là'), h('small', {}, 'Joindre sa facture ou son mail')),
        h('span', { class: 'fleche', 'aria-hidden': 'true' }, '›')),
      groupes.some((g) => g.fiches.length || g.produits.length) ? h('a', { class: 'colis-ligne lien', href: '#colis/probleme' }, h('span', {}, h('strong', {}, 'Signaler un problème'), h('small', {}, 'Pas arrivé, ou boîte abîmée')),
        h('span', { class: 'fleche', 'aria-hidden': 'true' }, '›')) : null,
      h('div', { class: 'colis-pied' }, recevoir),
    ];
  }

  // Rien n'entre en stock sans achat (Tanguy, 23/12) : la facture ou le mail d'abord, puis la commande est dans la liste.
  function commande(d) {
    const fichier = h('input', { type: 'file', accept: 'application/pdf,image/*', hidden: true, onchange: async () => {
      const f = fichier.files[0];
      fichier.value = '';
      if (!f) return;
      const avant = new Set(commandesAttendues(d).map((g) => g.cle));
      try {
        const r = await patienter('Lecture de la commande…', () => joindreCommande(f));
        connues = avant;
        lecture = r.fait ? `Rien d'ajouté : ${r.fait}.` : 'Achat enregistré. S\'il n\'est pas dans la liste, il n\'y avait rien à mettre en stock.';
        location.hash = '#colis/recu';
        signalerChangement();
      } catch (e) {
        prevenir(`Ce n'est pas enregistré.\n\n${messageErreur(e)}`);
      }
    } });
    return [
      retour('#colis/recu', 'Le carton'),
      ...titre('Joins la commande', 'Il faut sa facture ou le mail de confirmation du vendeur : Papote y lit les produits et le prix.'),
      h('button', { type: 'button', class: 'colis-bouton', onclick: () => fichier.click() }, dessin('papier'),
        h('span', {}, h('strong', {}, 'Choisir le document'), h('small', {}, 'PDF, photo ou capture d\'écran du mail'))), fichier,
      h('p', { class: 'colis-ou' }, 'ou'),
      h('a', { class: 'colis-bouton', href: 'https://mail.google.com/mail/', target: '_blank', rel: 'noopener' }, dessin('mail'),
        h('span', {}, h('strong', {}, 'Ouvrir Gmail'), h('small', {}, 'Transfère le mail de la commande à :'))),
      h('p', { class: 'colis-adresse' }, h('strong', {}, FACTURES), h('button', { type: 'button', class: 'secondary small-btn', onclick: async () => {
        try { await navigator.clipboard.writeText(FACTURES); annoncer('Adresse copiée'); } catch { prevenir(`L'adresse est : ${FACTURES}`); }
      } }, 'Copier')),
      h('div', { class: 'colis-pied' }, h('button', { type: 'button', class: 'primary', onclick: async () => {
        const avant = new Set(commandesAttendues(d).map((g) => g.cle));
        try {
          await patienter('Papote cherche ton mail…', releverMails);
          connues = avant;
          lecture = 'Pas de nouvelle commande trouvée. Le mail met parfois une minute à arriver : réessaie dans « Ma commande n\'est pas là ».';
          location.hash = '#colis/recu';
          signalerChangement();
        } catch (e) {
          prevenir(`Les mails n'ont pas pu être lus.\n\n${messageErreur(e)}`);
        }
      } }, 'C\'est transféré')),
    ];
  }

  let signalement = null; // { achat, genre, cle, n: { produit → nombre } } en cours de saisie
  function probleme(d, id) {
    const groupes = commandesAttendues(d).filter((g) => d.depenses.some((x) => x.id === g.cle));
    const achat = id && d.depenses.find((x) => x.id === id);
    if (!achat) {
      return [
        retour('#colis/recu', 'Le carton'),
        ...titre('Quelle commande a un problème ?', groupes.length ? null : 'Aucune commande attendue pour l\'instant.'),
        ...groupes.map((g) => h('a', { class: 'colis-ligne lien', href: `#colis/probleme/${encodeURIComponent(g.cle)}` }, h('span', {},
          h('strong', {}, [g.vendeur, g.numero ? `n° ${g.numero}` : null].filter(Boolean).join(' · ')),
          h('small', {}, g.produits.map((p) => `${p.max} × ${p.nom}`).join(', '))), h('span', { class: 'fleche', 'aria-hidden': 'true' }, '›'))),
      ];
    }
    const envoyer = async (donnees, texte) => {
      try {
        await patienter('Enregistrement…', () => appeler('gestionParcours', { type: 'probleme', depense: achat.id, ...donnees }));
        annoncer(texte);
        signalement = null;
        signalerChangement();
        return true;
      } catch (e) {
        prevenir(`Ce n'est pas enregistré.\n\n${messageErreur(e)}`);
        return false;
      }
    };
    const nom = [achat.fournisseur || 'Vendeur', achat.numero ? `n° ${achat.numero}` : null].filter(Boolean).join(' · ');
    const ouverts = problemesOuverts([achat]);
    const groupe = groupes.find((g) => g.cle === achat.id);
    const cartes = ouverts.map((x) => h('div', { class: 'colis-carte' },
      ...lignesProbleme(x.probleme).map(([mot, l]) => h('strong', {}, `${mot.charAt(0).toUpperCase()}${mot.slice(1)} : ${l}`)),
      h('small', {}, `Signalé le ${dateCourte(x.probleme.le)}. Rappelé dans « À faire ».`),
      h('button', { type: 'button', class: 'primary', onclick: async () => {
        try { await navigator.clipboard.writeText(messageVendeur(x)); annoncer('Message copié : colle-le chez le vendeur'); } catch { prevenir(messageVendeur(x)); }
      } }, 'Copier le message pour le vendeur'),
      h('div', { class: 'colis-deux' },
        // Arrivé (ou échangé) : le rappel s'arrête, et la réception s'ouvre pour le faire entrer en stock.
        h('button', { type: 'button', class: 'secondary', onclick: async () => {
          if (await envoyer({ cle: x.probleme.cle, action: 'fini', fin: 'arrive' }, 'Coche ce qui est arrivé')) location.hash = '#colis/recu';
        } }, 'C\'est arrivé'),
        h('button', { type: 'button', class: 'secondary', onclick: async () => {
          if (await demander(`Le vendeur t'a remboursé ?\n\nPapote n'attendra plus : ${x.probleme.produits.map((q) => `${q.n} × ${q.nom}`).join(', ')}.`, { oui: 'Oui, remboursé' })) {
            await envoyer({ cle: x.probleme.cle, action: 'fini', fin: 'rembourse' }, 'Remboursement noté');
          }
        } }, 'Remboursé'))));
    if (ouverts.length || !groupe) return [retour('#colis', 'Stocks et envois'), ...titre(nom, ouverts.length ? null : 'Plus rien n\'est attendu dans cette commande.'), ...cartes];
    if (!signalement || signalement.achat !== achat.id) signalement = { achat: achat.id, cle: crypto.randomUUID(), manquant: {}, abime: {} };
    const s = signalement;
    const nombre = (g, p) => s[g][p.cle] || 0;
    const compte = (g, p) => compteur(nombre(g, p), p.max - nombre(g === 'manquant' ? 'abime' : 'manquant', p), (n) => { s[g][p.cle] = n; dessiner(d); }, g === 'manquant' ? 'Pas arrivé' : 'Abîmé', 0);
    const produits = ['manquant', 'abime'].flatMap((g) => groupe.produits.filter((p) => nombre(g, p))
      .map((p) => ({ probleme: g, genre: p.genre, id: p.accessoire || null, nom: p.nom, n: nombre(g, p) })));
    return [
      retour('#colis/probleme', 'Les commandes'),
      ...titre('Qu\'est-ce qui ne va pas ?', nom),
      ...groupe.produits.map((p) => h('div', { class: 'colis-carte serre' }, h('strong', {}, `${p.max} × ${p.nom}`), compte('manquant', p), compte('abime', p))),
      produits.some((q) => q.probleme === 'abime') ? h('p', { class: 'colis-lecture' }, 'Abîmé : prends des photos, et ne le compte pas dans « J\'ai reçu un colis ». Papote attend l\'échange.') : null,
      h('div', { class: 'colis-pied' }, h('button', { type: 'button', class: 'primary', disabled: !produits.length, onclick: async () => {
        if (await envoyer({ cle: s.cle, produits }, 'Problème signalé')) scrollTo(0, 0);
      } }, 'Signaler')),
    ];
  }

  function boites(d, refs) {
    const fiches = refs.map((r) => d.stock.find((t) => t.ref === r) || { ref: r });
    const abimer = async () => {
      const restantes = fiches.filter((t) => t.id && t.etat === 'en-stock');
      if (!restantes.length) return;
      abimee.disabled = true;
      grille.classList.add('a-choisir');
      consigne.textContent = 'Touche le numéro de la boîte abîmée.';
      grille.querySelectorAll('button').forEach((b) => { b.disabled = !restantes.some((t) => t.ref === b.dataset.ref); });
    };
    const marquer = async (t) => {
      if (!await demander(`La boîte ${numeroAffiche(t.ref)} est abîmée ?\n\nElle est mise de côté, « À réparer ». Contacte ensuite le vendeur pour l'échanger.`, { oui: 'Mettre de côté' })) { dessiner(d); return; }
      try {
        await patienter('Boîte mise de côté…', () => appeler('gestionStock', { action: 'modifier', id: t.id, champs: { etat: 'a-reparer' } }));
        signalerChangement();
      } catch (e) {
        prevenir(`Ce n'est pas enregistré.\n\n${messageErreur(e)}`);
        dessiner(d);
      }
    };
    const consigne = h('p', { class: 'colis-detail', role: 'status' }, refs.length > 1 ? 'Écris un numéro par étiquette, puis colle-en une sur chaque boîte.' : 'Écris ce numéro sur une étiquette, puis colle-la sur la boîte.');
    const grille = h('div', { class: 'colis-numeros' }, ...fiches.map((t) => h('button', { type: 'button', disabled: true, 'data-ref': t.ref,
      class: t.etat === 'a-reparer' ? 'abimee' : '', onclick: () => marquer(t) }, numeroAffiche(t.ref), t.etat === 'a-reparer' ? h('small', {}, 'abîmée') : null)));
    const abimee = h('button', { type: 'button', class: 'secondary', onclick: abimer }, 'Une boîte abîmée');
    return [
      h('p', { class: 'colis-ok', role: 'status' }, h('span', { 'aria-hidden': 'true' }, '✓'), `Colis reçu : ${pluriel(refs.length, 'boîte')}`),
      resteAttendu(),
      h('h2', { class: 'colis-titre' }, refs.length > 1 ? 'Colle les étiquettes' : 'Colle l\'étiquette'), consigne, grille,
      h('div', { class: 'colis-pied deux' }, abimee, h('a', { href: '#colis', class: 'bouton primary' }, 'C\'est collé')),
    ];
  }

  function envoi(d, id) {
    const attente = d.commandes.filter((c) => etatCommande(c) === 'a-envoyer').sort((a, b) => (a.creeLe || 0) - (b.creeLe || 0));
    const qui = (c) => c.livraison?.destinataire || c.nom || c.email || 'Client';
    const ville = (c) => c.livraison?.ville || c.proche?.ville || null;
    const c = id && attente.find((x) => x.id === id);
    const preparer = (tablette, bouton) => document.dispatchEvent(new CustomEvent('papote:preparer-envoi', { detail: { commande: c, tablette, bouton } }));
    if (!c) {
      return [
        retour('#colis', 'Stocks et envois'),
        ...titre('Pour quelle famille ?', attente.length ? null : 'Aucune famille n\'attend sa tablette pour le moment.'),
        ...attente.map((x) => h('a', { class: 'colis-ligne lien', href: `#colis/envoi/${encodeURIComponent(x.id)}` }, h('span', {}, h('strong', {}, qui(x)),
          h('small', {}, [ville(x), x.creeLe ? `commandée le ${dateCourte(x.creeLe)}` : null].filter(Boolean).join(' · '))), h('span', { class: 'fleche', 'aria-hidden': 'true' }, '›'))),
      ];
    }
    const sienne = d.stock.find((t) => t.commande === c.id || t.id === c.preparation?.tablette);
    // Prêtes : installées, avec leur numéro, ni réservées ni dans une famille. Déjà commencée : seulement la sienne.
    const pretes = sienne ? [sienne] : d.stock.filter((t) => t.ref && ['en-stock', 'preparee'].includes(t.etat) && !pasInstallee(t) && !t.commande && !t.fid && t.essai !== true && !t.horsCriteres);
    const aInstaller = d.stock.filter(pasInstallee).length;
    return [
      retour('#colis/envoi', 'Les familles'),
      h('p', { class: 'colis-detail' }, 'Pour ', h('strong', {}, qui(c)), ville(c) ? ` · ${ville(c)}` : null),
      ...titre('Quelle tablette ?', !pretes.length ? (aInstaller ? 'Aucune tablette prête : installe d\'abord Papote sur une boîte, avec le PC.' : 'Aucune tablette prête en stock.')
        : sienne ? 'Celle-ci est déjà choisie pour cette famille.' : 'Prends une boîte « Prête » et touche son numéro.'),
      h('div', { class: 'colis-numeros choix' }, ...pretes.map((t) => h('button', { type: 'button', onclick: (e) => preparer(t.id, e.currentTarget) }, numeroAffiche(t.ref || t.numero || 'Tablette')))),
    ];
  }

  function dessiner(d) {
    const [, vue, reste, suite] = location.hash.slice(1).split('/');
    if (reste && ['recu', 'probleme'].includes(vue)) preparer(d, vue, decodeURIComponent(reste), suite);
    else demandee = null;
    const refs = decodeURIComponent(reste || '').split(',').filter((r) => /^T-\d{1,5}$/.test(r));
    const contenu = vue === 'recu' ? reception(d) : vue === 'commande' ? commande(d)  : vue === 'probleme' ? probleme(d, reste ? decodeURIComponent(reste) : null)
      : vue === 'boites' && refs.length ? boites(d, refs)
      : vue === 'envoi' ? envoi(d, reste ? decodeURIComponent(reste) : null) : accueil(d);
    zone.classList.toggle('accueil', !vue);
    const ici = `${vue || ''}/${reste || ''}`;
    if (vueAvant === ici && ['recu', 'probleme'].includes(vue)) return fusionnerEnfants(zone, contenu.filter(Boolean));
    zone.replaceChildren(...contenu.filter(Boolean));
    if (vueAvant !== null && vueAvant !== ici) {
      scrollTo(0, 0);
      // Écran suivant : il arrive en fondu ; le même écran redessiné ne bouge pas.
      zone.classList.remove('arrive-tout');
      void zone.offsetWidth;
      zone.classList.add('arrive-tout');
    }
    vueAvant = ici;
    return undefined;
  }
  return dessiner;
}
