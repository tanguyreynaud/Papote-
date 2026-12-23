// « Stocks et envois » de Papote Admin (23/12, maquettes validées par Tanguy) : deux gros boutons, « J'ai reçu un
// colis » et « J'envoie un colis », faits pour le téléphone, une question par écran.
//   #colis                 les deux boutons
//   #colis/recu            quelle(s) commande(s) dans ce carton ? Photo du papier du colis, ou à la main, ou « Je ne sais pas »
//   #colis/boites/T-005,…  les numéros à écrire sur les étiquettes à coller (gardés dans l'adresse : page rechargée, rien de perdu)
//   #colis/envoi[/id]      quelle famille ? puis quelle tablette ? puis les étapes de « Préparer l'envoi »
// Recevoir une boîte et l'installer sont deux choses séparées : seul le numéro écrit sur la boîte fait le lien, avec
// la fenêtre « Installer une tablette » du PC.
import { appeler, messageErreur, signalerChangement } from './gestion-api.js';
import { demander, patienter, prevenir } from './dialogue.js';

// Boîte reçue et numérotée, mais Papote pas encore installé dessus : pas prête à partir.
export const pasInstallee = (t) => t.etat === 'en-stock' && !!t.recueLe && !t.serieAndroid;
// Boîte achetée qui attend encore son numéro.
const aNumeroter = (t) => ['commandee', 'en-stock'].includes(t.etat) && !t.ref && !t.serieAndroid && !t.commande && t.essai !== true;

// Fiches regroupées par commande chez le vendeur (la même dépense), les plus anciennes d'abord.
export function commandesAttendues({ stock, depenses }) {
  const groupes = new Map();
  for (const t of stock.filter(aNumeroter)) {
    const cle = t.depense || [t.fournisseur, t.acheteeLe, t.prixAchat].join('|');
    if (!groupes.has(cle)) {
      const d = depenses.find((x) => x.id === t.depense) || {};
      groupes.set(cle, { cle, vendeur: t.fournisseur || d.fournisseur || 'Vendeur inconnu', numero: d.numero || null, modele: String(t.modele || 'Tablette').replace(/^Blackview /i, ''), le: t.acheteeLe || d.date || null, fiches: [] });
    }
    groupes.get(cle).fiches.push(t);
  }
  return [...groupes.values()].sort((a, b) => (a.le || 0) - (b.le || 0));
}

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

const DESSINS = {
  photo: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.500" r="3.500"/>',
  recu: '<path d="M3 9h18M5 4h14l2 5v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9zM12 12v5M9.500 14.500 12 17l2.500-2.500"/>',
  envoi: '<path d="M3 9h18M5 4h14l2 5v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9zM12 17v-5M9.500 14.500 12 12l2.500 2.500"/>',
};
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const dateCourte = (ms) => new Date(ms).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
// Trait d'union insécable : « T-005 » ne se coupe jamais.
const numeroAffiche = (ref) => String(ref).replace(/-/g, '\u2011');

// outils : { h (élément HTML), etatCommande, lirePhoto (fichier → { numeros, expediteur }) }.
export function creerPageColis(zone, { h, etatCommande, lirePhoto }) {
  let choix = new Map(); // commande cochée → nombre de boîtes dans ce carton
  let sansFacture = 0; // boîtes « Pas dans la liste »
  let inconnues = 0; // boîtes « Je ne sais pas » : les commandes les plus anciennes
  let lecture = null; // ce que la photo du papier a donné
  let cle = null; // ce colis-ci : un nouvel essai après une coupure ne crée pas les boîtes deux fois
  let vueAvant = null;

  const dessin = (nom) => {
    const s = h('span', { class: 'colis-dessin', 'aria-hidden': 'true' });
    s.innerHTML = `<svg viewBox="0 0 24 24">${DESSINS[nom]}</svg>`;
    return s;
  };
  const retour = (href, texte) => h('p', { class: 'colis-retour' }, h('a', { href }, `‹ ${texte}`));
  const titre = (texte, detail) => [h('h2', { class: 'colis-titre' }, texte), detail ? h('p', { class: 'colis-detail' }, detail) : null];

  function accueil(d) {
    const attendues = commandesAttendues(d).length;
    const familles = d.commandes.filter((c) => etatCommande(c) === 'a-envoyer').length;
    const bouton = (href, nom, texte, detail) => h('a', { href, class: 'colis-bouton' }, dessin(nom),
      h('span', {}, h('strong', {}, texte), h('small', {}, detail)));
    return [
      bouton('#colis/recu', 'recu', 'J\'ai reçu un colis', attendues ? `${pluriel(attendues, 'commande')} attendue${attendues > 1 ? 's' : ''}` : 'Aucune commande attendue'),
      h('p', { class: 'colis-ou' }, 'ou'),
      bouton('#colis/envoi', 'envoi', 'J\'envoie un colis', familles ? `${pluriel(familles, 'famille')} attend${familles > 1 ? 'ent leur' : ' sa'} tablette` : 'Aucune famille n\'attend'),
      h('p', { class: 'colis-liens' }, h('a', { href: '#stock' }, 'Voir le stock'), h('a', { href: '#envois' }, 'Voir les envois')),
    ];
  }

  // Plusieurs boîtes possibles : on dit combien sont vraiment dans ce carton (une commande arrive parfois en deux fois).
  function compteur(n, max, changer) {
    const b = (texte, nom, vers) => h('button', { type: 'button', 'aria-label': nom, disabled: vers < 1 || vers > max, onclick: () => changer(vers) }, texte);
    return h('div', { class: 'colis-compte' }, h('span', {}, 'Boîtes dans ce carton'),
      b('−', 'Une boîte de moins', n - 1), h('strong', { 'aria-live': 'polite' }, String(n)), b('+', 'Une boîte de plus', n + 1));
  }

  function reception(d) {
    const groupes = commandesAttendues(d);
    const connus = new Set(groupes.map((g) => g.cle));
    choix = new Map([...choix].filter(([k]) => connus.has(k)));
    const redessiner = () => dessiner(d);
    // « Je ne sais pas » : les boîtes les plus anciennes des commandes pas cochées.
    const libres = groupes.filter((g) => !choix.has(g.cle)).flatMap((g) => g.fiches);
    inconnues = Math.min(inconnues, libres.length);
    const photo = h('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true, onchange: async () => {
      const fichier = photo.files[0];
      if (!fichier) return;
      try {
        const trouvees = commandesDuPapier(groupes, await patienter('Lecture du papier…', () => lirePhoto(fichier)));
        for (const g of trouvees) if (!choix.has(g.cle)) choix.set(g.cle, g.fiches.length);
        lecture = trouvees.length ? `${pluriel(trouvees.length, 'commande')} reconnue${trouvees.length > 1 ? 's' : ''}. Vérifie le nombre de boîtes.`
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
    const total = [...choix.values()].reduce((a, b) => a + b, 0) + sansFacture + inconnues;
    const recevoir = h('button', { type: 'button', class: 'primary colis-valider', disabled: !total, onclick: async () => {
      recevoir.disabled = true;
      const ids = groupes.flatMap((g) => g.fiches.slice(0, choix.get(g.cle) || 0).map((t) => t.id)).concat(libres.slice(0, inconnues).map((t) => t.id));
      cle = cle || crypto.randomUUID();
      try {
        const r = await patienter('Numéros en préparation…', () => appeler('gestionParcours', { type: 'colis', ids, sansFacture, cle }));
        choix = new Map(); sansFacture = 0; inconnues = 0; lecture = null; cle = null;
        location.hash = `#colis/boites/${r.boites.map((b) => b.ref).join(',')}`;
        signalerChangement();
      } catch (e) {
        recevoir.disabled = false;
        prevenir(`Ce n'est pas enregistré.\n\n${messageErreur(e)}`);
      }
    } }, total ? `Recevoir ${pluriel(total, 'boîte')}` : 'Recevoir');
    return [
      retour('#colis', 'Stocks et envois'),
      ...titre('Quel colis ?', 'Pour les tablettes. Un câble ou un accessoire entre dans le stock avec sa facture, rien à faire ici.'),
      ...(groupes.length ? [bouton, photo, lecture ? h('p', { class: 'colis-lecture', role: 'status' }, lecture) : null, h('p', { class: 'colis-ou' }, 'ou coche la commande')] : []),
      ...groupes.map((g) => ligne(choix.has(g.cle), [g.vendeur, g.numero ? `n° ${g.numero}` : null].filter(Boolean).join(' · '),
        [`${g.fiches.length} × ${g.modele}`, g.le ? `commandée le ${dateCourte(g.le)}` : null].filter(Boolean).join(' · '),
        () => { if (choix.has(g.cle)) choix.delete(g.cle); else choix.set(g.cle, g.fiches.length); redessiner(); },
        choix.has(g.cle) && g.fiches.length > 1 ? compteur(choix.get(g.cle), g.fiches.length, (n) => { choix.set(g.cle, n); redessiner(); }) : null)),
      libres.length ? ligne(inconnues > 0, 'Je ne sais pas', 'Papote prend la commande la plus ancienne', () => { inconnues = inconnues ? 0 : 1; redessiner(); },
        inconnues && libres.length > 1 ? compteur(inconnues, libres.length, (n) => { inconnues = n; redessiner(); }) : null) : null,
      ligne(sansFacture > 0, 'Pas dans la liste', 'Facture pas encore reçue', () => { sansFacture = sansFacture ? 0 : 1; redessiner(); },
        sansFacture ? compteur(sansFacture, 50, (n) => { sansFacture = n; redessiner(); }) : null),
      h('div', { class: 'colis-pied' }, recevoir),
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
    const [, vue, reste] = location.hash.slice(1).split('/');
    const refs = decodeURIComponent(reste || '').split(',').filter((r) => /^T-\d{1,5}$/.test(r));
    const contenu = vue === 'recu' ? reception(d) : vue === 'boites' && refs.length ? boites(d, refs)
      : vue === 'envoi' ? envoi(d, reste ? decodeURIComponent(reste) : null) : accueil(d);
    zone.classList.toggle('accueil', !vue);
    zone.replaceChildren(...contenu.filter(Boolean));
    const ici = `${vue || ''}/${reste || ''}`;
    if (vueAvant !== null && vueAvant !== ici) scrollTo(0, 0);
    vueAvant = ici;
  }
  return dessiner;
}
