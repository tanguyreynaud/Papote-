// Liste d'attente du site (« Être prévenu ») prévenue toute seule (Tanguy, 29/12) : dès que les commandes sont ouvertes et
// qu'une tablette est en vente, « Une tablette Papote est disponible » part aux premiers inscrits, dans l'ordre, par
// petits groupes : 2 personnes par tablette libre. Deux jours après, les suivants, s'il en reste. Tous d'un coup,
// presque tout le monde arriverait sur un stock déjà vide.
//
// contacts/{c} : listeAttente, listeAttenteLe (la place dans la file), lancementEnvoyeLe (prévenu : une seule fois, sauf
// s'il se réinscrit), lancementEchecs. gestion/listeAttente : { arrete } (bouton de l'admin).
// Les décisions sont des fonctions pures (liste-attente.test.js).

const { FieldValue } = require('firebase-admin/firestore');

const PAR_TABLETTE = 2;
const DELAI_MS = 48 * 3600e3; // le temps laissé à un groupe avant de prévenir le suivant
const ECHECS_MAX = 3; // une adresse qui refuse toujours l'e-mail ne garde pas la place des autres
const PAR_PASSAGE = 100;
const DOCUMENT = 'gestion/listeAttente';

const ms = (v) => (v == null ? null : typeof v === 'number' ? v : v.toMillis ? v.toMillis() : null);
const propre = (e) => String(e || '').trim().toLowerCase();

// contacts : [{ id, ...données }], commandes : [{ email, creeLe, expedition }] → une ligne par inscrit, dans l'ordre d'arrivée.
// etat : 'commande' (a commandé depuis son inscription), 'prevenu', 'echec' (e-mail refusé) ou 'attend'.
function file(contacts, commandes) {
  const derniere = new Map();
  for (const c of commandes) {
    if (c.expedition === 'annulee') continue;
    const e = propre(c.email);
    derniere.set(e, Math.max(derniere.get(e) || 0, ms(c.creeLe) || 0));
  }
  return contacts.filter((c) => c.email && !c.desinscritLe).map((c) => {
    const inscritLe = ms(c.listeAttenteLe) || ms(c.creeLe) || 0;
    const prevenuLe = ms(c.lancementEnvoyeLe);
    const commandeLe = derniere.get(propre(c.email));
    const etat = commandeLe != null && commandeLe >= inscritLe ? 'commande' : prevenuLe ? 'prevenu'
      : (c.lancementEchecs || 0) >= ECHECS_MAX ? 'echec' : 'attend';
    return { id: c.id, email: c.email, prenom: c.prenom || '', telephone: c.telephone || '', inscritLe, prevenuLe, etat };
  }).sort((a, b) => a.inscritLe - b.inscritLe || (a.id < b.id ? -1 : 1));
}

// Le groupe à prévenir maintenant. Ceux prévenus depuis moins de 2 jours, qui n'ont pas commandé, gardent leur place.
function groupe(lignes, libres, maintenant) {
  if (libres < 1) return [];
  const enCours = lignes.filter((l) => l.etat === 'prevenu' && l.prevenuLe > maintenant - DELAI_MS).length;
  return lignes.filter((l) => l.etat === 'attend').slice(0, Math.min(PAR_PASSAGE, Math.max(0, libres * PAR_TABLETTE - enCours)));
}

// Quand le groupe suivant pourra partir (ms), ou null : personne n'attend, ou rien ne bloque.
function prochain(lignes, libres, maintenant) {
  if (libres < 1 || !lignes.some((l) => l.etat === 'attend') || groupe(lignes, libres, maintenant).length) return null;
  const places = libres * PAR_TABLETTE;
  const dates = lignes.filter((l) => l.etat === 'prevenu' && l.prevenuLe > maintenant - DELAI_MS).map((l) => l.prevenuLe).sort((a, b) => a - b);
  return dates[dates.length - places] + DELAI_MS;
}

// Pas d'e-mail le soir ni la nuit : de 9 h à 19 h 59, à Paris.
function heurePermise(maintenant) {
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hourCycle: 'h23' }).format(new Date(maintenant)));
  return h >= 9 && h < 20;
}

// ouvert() : commandes ouvertes ? ; libres() : tablettes à vendre ; envoyer(ligne, contact) : l'e-mail, une erreur s'il ne part
// pas ; permis(n) : combien peuvent partir (quota) ; compter(n).
function brancher({ db, logger, ouvert, libres, envoyer, permis, compter }) {
  async function lire() {
    const [contacts, commandes, reglage, n] = await Promise.all([
      db.collection('contacts').where('listeAttente', '==', true).get(),
      db.collection('commandes').select('email', 'creeLe', 'expedition').get(),
      db.doc(DOCUMENT).get(),
      libres(),
    ]);
    return {
      lignes: file(contacts.docs.map((c) => ({ ...c.data(), id: c.id })), commandes.docs.map((c) => c.data())),
      arrete: reglage.exists && reglage.get('arrete') === true, libres: Math.max(0, n),
    };
  }

  // Noté « prévenu » AVANT l'envoi, dans une transaction : deux passages en même temps ne l'écrivent jamais deux fois.
  async function prendre(ref) {
    return db.runTransaction(async (tx) => {
      const c = await tx.get(ref);
      if (!c.exists || c.get('listeAttente') !== true || c.get('desinscritLe') || c.get('lancementEnvoyeLe')) return null;
      tx.update(ref, { lancementEnvoyeLe: FieldValue.serverTimestamp() });
      return c.data();
    });
  }

  async function prevenir(lignes) {
    let envoyes = 0;
    let erreurs = 0;
    const finAvant = Date.now() + 450 * 1000; // la fonction s'arrête à 9 min : les autres partent au passage suivant
    for (const l of lignes.slice(0, await permis(lignes.length))) {
      if (Date.now() > finAvant) break;
      const ref = db.doc(`contacts/${l.id}`);
      try {
        const contact = await prendre(ref);
        if (!contact) continue;
        try {
          await envoyer(l, contact);
          envoyes += 1;
        } catch (e) {
          await ref.update({ lancementEnvoyeLe: FieldValue.delete(), lancementEchecs: FieldValue.increment(1) });
          throw e;
        }
      } catch (e) {
        erreurs += 1;
        logger.error(`Liste d'attente : e-mail non envoyé (${l.id})`, e.message);
      }
    }
    if (envoyes) await compter(envoyes);
    return { envoyes, erreurs };
  }

  // Toutes les heures (taches.js).
  async function passage(maintenant = Date.now()) {
    if (!ouvert() || !heurePermise(maintenant)) return { envoyes: 0, erreurs: 0 };
    const e = await lire();
    if (e.arrete) return { envoyes: 0, erreurs: 0 };
    const r = await prevenir(groupe(e.lignes, e.libres, maintenant));
    if (r.envoyes) logger.info(`Liste d'attente : ${r.envoyes} prévenus (${e.libres} tablettes en vente)`);
    return r;
  }

  // Pour la page de l'admin.
  async function etat(maintenant = Date.now()) {
    const e = await lire();
    return {
      ouvert: ouvert(), arrete: e.arrete, libres: e.libres, prochainLe: prochain(e.lignes, e.libres, maintenant),
      personnes: e.lignes.map(({ id, ...l }) => l),
    };
  }

  async function arreter(arrete, par) {
    await db.doc(DOCUMENT).set({ arrete, majLe: Date.now(), par }, { merge: true });
  }

  return { passage, etat, arreter, lire, prevenir };
}

module.exports = { brancher, file, groupe, prochain, heurePermise, DELAI_MS, ECHECS_MAX };
