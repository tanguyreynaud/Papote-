// Prévenir toutes les familles d'un coup (Tanguy, 30/12), par exemple en cas de panne : un message dans l'appli de tous les
// proches (bandeau de l'accueil), et un e-mail aux responsables de chaque famille.
//
// config/annonce : { id, titre, texte, le, depuisLe, jusqua, sorte, pour, panne, secours }, le message en cours. Lu par toute appli connectée (règles : config,
//   lecture seule), donc jamais rien d'autre que ce que tout le monde peut lire : ni auteur, ni compte.
// annonces/{id} : le même, avec { par, courriel, prevus, envoyes, echecs, etat: 'encours' | 'fini' | 'arrete', retireLe }.
//   panne : reste affiché jusqu'à « C'est réparé ». depuisLe : la date du premier message, s'il a été corrigé.
//   rappelLe : dernier jour où Papote a demandé « C'est réparé ? ».
//   L'identifiant vient de la page : un double toucher ou une réponse perdue ne crée pas un 2e envoi.
// annonces/{id}/envois/{empreinte de l'adresse} : { etat: 'pris' | 'parti' | 'echec', essais, le }, effacés à la fin.
//
// Un seul message à la fois : un nouveau remplace l'ancien et arrête ses e-mails (« Papote remarche » n'est jamais suivi
// d'un « Papote est en panne » en retard).

const { FieldValue } = require('firebase-admin/firestore');
const { estActif } = require('./abonnement');
const { responsablesInscrits, encoreLa } = require('./responsables');

const HEURE = 3600e3;
const EN_COURS = 'config/annonce';
const JOUR = 24 * HEURE;
// Le bandeau s'en va seul. Une panne, elle, reste jusqu'à « C'est réparé » ou « Retirer » (Tanguy, 31/12) : prolongée
// chaque jour par « suivre », avec un rappel chaque matin pour ne pas l'oublier.
const DUREE_MS = 3 * JOUR;
const RAPPEL_HEURE = 9;
const COURRIELS_MAX_MS = 12 * HEURE; // au-delà, un e-mail en retard ferait plus peur qu'il n'aide
const PRIS_MS = 10 * 60e3; // un envoi pris depuis plus longtemps a été coupé : jamais refait (pas de doublon)
const ESSAIS_MAX = 3;
const LOT = 4;
const TITRE_MAX = 40; // une ligne sur un petit téléphone
const TEXTE_MAX = 600;

// Ce qui est en panne (Tanguy, 30/12 : « on pense que plus rien ne fonctionne ») : le message ne parle que de ça, et chaque
// famille lit en plus ce que devient le SOS chez elle. Avec une carte SIM, le SOS et le téléphone ne passent pas par
// Papote ; sur la box, le SOS est un appel Papote (textesSos, web/js/prix-formule.js).
const SIM = 'Les appels par téléphone et le SOS ne sont pas touchés.';
const SECOURS = {
  video: { sim: SIM, box: 'Le SOS peut ne pas marcher non plus. En attendant, prenez des nouvelles autrement.' },
  photos: { sim: SIM, box: 'Cette panne ne touche pas le SOS.' },
  tout: { sim: SIM, box: 'Le SOS ne marche pas non plus. En attendant, prenez des nouvelles autrement.' },
};
const ligneSecours = (sorte, box) => (Object.hasOwn(SECOURS, sorte) ? SECOURS[sorte][box ? 'box' : 'sim'] : '');
const surBox = (abo) => Boolean(abo) && abo.formule === 'wifi';

// Choisi dans l'admin ; un message d'avant ce choix : d'après sa sorte et son titre.
const estPanne = (m) => Boolean(m) && (typeof m.panne === 'boolean' ? m.panne : Object.hasOwn(SECOURS, m.sorte) || (/panne/i.test(m.titre) && !/répar|remarche|fini/i.test(m.titre)));

const jourParis = (ms) => new Date(ms).toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
const heureParis = (ms) => Number(new Date(ms).toLocaleString('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hourCycle: 'h23' }));

// « C'est réparé ? », tant qu'une panne est affichée : la ligne « À faire », le bandeau de l'accueil et l'e-mail du matin.
// Le texte change chaque jour : une ligne masquée revient le lendemain.
function aFaire(m, maintenant = Date.now()) {
  if (!estPanne(m) || !(m.jusqua > maintenant)) return null;
  const jours = Math.round((Date.parse(jourParis(maintenant)) - Date.parse(jourParis(m.depuisLe || m.le))) / JOUR);
  const depuis = jours < 1 ? 'depuis aujourd\'hui' : jours === 1 ? 'depuis hier' : `depuis ${jours} jours`;
  return { titre: `« ${m.titre} » : c'est réparé ?`, qui: m.pour === 'responsables' ? 'Les responsables' : 'Les familles', depuis };
}

const sansAdresse = (e) => String((e && e.message) || e).replace(/[^\s<>]+@[^\s<>]+/g, '…'); // un refus répète souvent l'adresse
const empreinte = (email) => require('node:crypto').createHash('sha256').update(email).digest('hex').slice(0, 32);

// Ce que la page envoie, nettoyé, ou une erreur à montrer.
function lireMessage(d) {
  const titre = String((d && typeof d.titre === 'string' && d.titre) || '').replace(/\s+/g, ' ').trim();
  const texte = String((d && typeof d.texte === 'string' && d.texte) || '').replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!titre || !texte) throw new Error('Écrivez un titre et un message.');
  if (titre.length > TITRE_MAX) throw new Error(`Titre trop long : ${TITRE_MAX} lettres au plus.`);
  if (texte.length > TEXTE_MAX) throw new Error(`Message trop long : ${TEXTE_MAX} lettres au plus.`);
  return { titre, texte, sorte: Object.hasOwn(SECOURS, d.sorte) ? d.sorte : null, pour: d.pour === 'responsables' ? 'responsables' : 'tous', panne: typeof d.panne === 'boolean' ? d.panne : null };
}

// Une famille à qui écrire : abonnement en cours, et ni décès, ni retour, ni hospitalisation (enPause, alertes.js).
function aPrevenir(famille, enPause, maintenant) {
  const f = famille || {};
  if (enPause || !estActif(f.abonnement)) return false;
  const etat = f.fin && f.fin.etat;
  if (etat === 'deces' || etat === 'retour') return false;
  return !(etat === 'hospitalisation' && Number(f.fin.jusqua) > maintenant);
}

// envoyer(email, { titre, texte, prenom }) : l'e-mail, une erreur s'il ne part pas ; permis(n) : combien peuvent partir ;
// compter(n) : quota ; enPause(maintenant) : familles à laisser tranquilles (Set de fid).
function brancher({ db, logger, envoyer, permis, compter, enPause }) {
  const refDe = (id) => db.doc(`annonces/${id}`);

  // Les responsables à qui écrire, une seule fois par adresse : { familles, personnes: [{ cle, email, prenom, box }] }.
  async function cibles(maintenant = Date.now()) {
    const [familles, pauses] = await Promise.all([
      db.collection('families').select('abonnement', 'fin', 'createdBy', 'admins').get(),
      enPause(maintenant), // illisible : l'erreur remonte, on n'écrit pas à une famille en deuil par accident
    ]);
    const gardees = familles.docs.filter((f) => aPrevenir(f.data(), pauses.has(f.id), maintenant));
    const refs = gardees.flatMap((f) => responsablesInscrits(f.data()).map((uid) => db.doc(`families/${f.id}/members/${uid}`)));
    const habitees = new Set(); // une famille préparée où personne n'est encore entré ne compte pas
    const boxes = new Set(gardees.filter((f) => surBox(f.get('abonnement'))).map((f) => f.id));
    const personnes = new Map();
    for (let i = 0; i < refs.length; i += 200) {
      for (const m of await db.getAll(...refs.slice(i, i + 200))) {
        if (encoreLa(m)) habitees.add(m.ref.parent.parent.id);
        const email = encoreLa(m) ? String(m.get('email') || '').trim().toLowerCase() : '';
        if (!/^[^\s@]+@[^\s@]+$/.test(email)) continue;
        if (!personnes.has(email)) personnes.set(email, { cle: empreinte(email), email, prenom: m.get('name') || '', box: false });
        // Deux familles, dont une sur la box : la phrase la plus prudente.
        if (boxes.has(m.ref.parent.parent.id)) personnes.get(email).box = true;
      }
    }
    return { familles: habitees.size, personnes: [...personnes.values()] };
  }

  async function etat(maintenant = Date.now()) {
    const [enCours, derniers, c] = await Promise.all([
      db.doc(EN_COURS).get(), db.collection('annonces').orderBy('le', 'desc').limit(20).get(), cibles(maintenant),
    ]);
    const visible = enCours.exists && enCours.get('jusqua') > maintenant ? enCours.data() : null;
    return { enCours: visible && { ...visible, panne: estPanne(visible) }, aFaire: aFaire(visible, maintenant), familles: c.familles, personnes: c.personnes.length, secours: SECOURS, messages: derniers.docs.map((d) => ({ ...d.data(), id: d.id })) };
  }

  async function effacerEnvois(id) {
    for (;;) {
      const s = await refDe(id).collection('envois').limit(300).get();
      if (s.empty) return;
      const lot = db.batch();
      s.docs.forEach((d) => lot.delete(d.ref));
      await lot.commit();
    }
  }

  // Rend false si ce message a déjà été envoyé, puis retiré ou remplacé : rien n'est publié.
  // Le bandeau tout de suite ; les e-mails ensuite (courriels), pour ne pas faire attendre la page.
  async function publier(id, { titre, texte, sorte = null, pour = 'tous', panne = null }, { courriel, par, corrige = null }, maintenant = Date.now()) {
    const prevus = courriel ? (await cibles(maintenant)).personnes.length : 0;
    const remplace = await db.runTransaction(async (tx) => {
      const [deja, avant, ouverts] = await Promise.all([tx.get(refDe(id)), tx.get(db.doc(EN_COURS)), tx.get(db.collection('annonces').where('etat', '==', 'encours'))]);
      if (deja.exists) return avant.exists && avant.get('id') === id ? [] : null;
      // Une faute corrigée ne remet pas la panne à zéro : même début, et pas de 2e rappel le même jour.
      const suite = {};
      if (corrige && avant.exists && avant.get('id') === corrige) {
        const ancien = await tx.get(refDe(corrige));
        suite.depuisLe = avant.get('depuisLe') || avant.get('le');
        if (ancien.exists && ancien.get('rappelLe')) suite.rappelLe = ancien.get('rappelLe');
      }
      const debut = suite.depuisLe ? { depuisLe: suite.depuisLe } : {};
      for (const d of ouverts.docs) tx.update(d.ref, { etat: 'arrete' });
      if (avant.exists && !ouverts.docs.some((d) => d.id === avant.get('id'))) tx.set(refDe(avant.get('id')), { retireLe: maintenant }, { merge: true });
      for (const d of ouverts.docs) if (avant.exists && d.id === avant.get('id')) tx.update(d.ref, { retireLe: maintenant });
      tx.create(refDe(id), { titre, texte, sorte, pour, panne, ...suite, le: maintenant, jusqua: maintenant + DUREE_MS, par, courriel, prevus, envoyes: 0, echecs: 0, etat: prevus ? 'encours' : 'fini' });
      tx.set(db.doc(EN_COURS), { id, titre, texte, sorte, pour, panne, ...debut, secours: sorte ? SECOURS[sorte] : null, le: maintenant, jusqua: maintenant + DUREE_MS });
      return ouverts.docs.map((d) => d.id);
    });
    if (!remplace) return false;
    for (const x of remplace) await effacerEnvois(x);
    return true;
  }

  // « Retirer » : plus de bandeau, et les e-mails pas encore partis ne partent plus. Une page restée ouverte sur un
  // ancien message ne retire pas le nouveau.
  async function retirer(id, maintenant = Date.now()) {
    const arrete = await db.runTransaction(async (tx) => {
      const [a, enCours] = await Promise.all([tx.get(refDe(id)), tx.get(db.doc(EN_COURS))]);
      if (enCours.exists && enCours.get('id') === id) tx.delete(db.doc(EN_COURS));
      if (!a.exists) return false;
      const partait = a.get('etat') === 'encours';
      if (!a.get('retireLe')) tx.update(a.ref, { retireLe: maintenant, ...(partait ? { etat: 'arrete' } : {}) });
      return partait;
    });
    if (arrete) await effacerEnvois(id);
  }

  // Une adresse prise AVANT l'envoi, dans une transaction qui relit le message : deux passages en même temps n'écrivent
  // jamais deux fois à la même personne, et « Retirer » arrête tout au suivant.
  async function prendre(id, cle, maintenant) {
    const ref = refDe(id).collection('envois').doc(cle);
    return db.runTransaction(async (tx) => {
      const [a, e] = await Promise.all([tx.get(refDe(id)), tx.get(ref)]);
      if (!a.exists || a.get('etat') !== 'encours') return 'arrete';
      if (e.exists && (e.get('etat') !== 'echec' || e.get('essais') >= ESSAIS_MAX)) return 'deja';
      tx.set(ref, { etat: 'pris', essais: ((e.exists && e.get('essais')) || 0) + 1, le: maintenant });
      return ref;
    });
  }

  // Les e-mails d'un message : appelé par la page juste après « publier », puis chaque heure s'il en reste.
  async function courriels(id, maintenant = Date.now()) {
    const a = await refDe(id).get();
    if (!a.exists || a.get('etat') !== 'encours') return;
    const { titre, texte, sorte, le } = a.data();
    const enRetard = maintenant - le > COURRIELS_MAX_MS;
    const { personnes } = await cibles(maintenant);
    const dejaFaits = new Map((await a.ref.collection('envois').get()).docs.map((d) => [d.id, d.data()]));
    const aFaire = personnes.filter((p) => { const e = dejaFaits.get(p.cle); return !e || (e.etat === 'echec' && e.essais < ESSAIS_MAX); });
    const permises = enRetard ? [] : aFaire.slice(0, await permis(aFaire.length));
    const finAvant = Date.now() + 450e3; // la fonction s'arrête à 9 min : le reste part à l'heure suivante
    let partis = 0;
    let arrete = false;
    for (let i = 0; i < permises.length && !arrete && Date.now() < finAvant; i += LOT) {
      const faits = await Promise.all(permises.slice(i, i + LOT).map(async (p) => {
        const ref = await prendre(id, p.cle, Date.now()).catch((e) => { logger.warn('Message aux familles : envoi pas pris', e.message); return 'deja'; });
        if (ref === 'arrete') arrete = true;
        if (typeof ref === 'string') return 0;
        try {
          await envoyer(p.email, { titre, texte: [texte, ligneSecours(sorte, p.box)].filter(Boolean).join('\n\n'), prenom: p.prenom });
        } catch (e) {
          logger.warn(`Message aux familles : e-mail pas parti (${p.cle})`, sansAdresse(e));
          await ref.update({ etat: 'echec' }).catch(() => null);
          return 0;
        }
        await ref.update({ etat: 'parti' }).catch(() => null); // message retiré entre-temps : plus rien à noter
        return 1;
      }));
      const n = faits.reduce((x, y) => x + y, 0);
      partis += n;
      // Un autre passage a pu finir entre-temps : son compte, fait sur toutes les adresses, est déjà le bon.
      if (n) await db.runTransaction(async (tx) => { if ((await tx.get(a.ref)).get('etat') !== 'fini') tx.update(a.ref, { envoyes: FieldValue.increment(n) }); });
    }
    if (partis) await compter(partis);
    await finir(id, personnes, enRetard);
  }

  // Tout est parti, ou a échoué 3 fois, ou il est trop tard : les comptes justes, puis les adresses oubliées.
  async function finir(id, personnes, enRetard) {
    const envois = new Map((await refDe(id).collection('envois').get()).docs.map((d) => [d.id, d.data()]));
    const enAttente = personnes.some((p) => {
      const e = envois.get(p.cle);
      return !e || (e.etat === 'echec' && e.essais < ESSAIS_MAX) || (e.etat === 'pris' && Date.now() - e.le < PRIS_MS);
    });
    const envoyes = [...envois.values()].filter((e) => e.etat === 'parti').length;
    const manques = new Set([...envois].filter(([, e]) => e.etat !== 'parti').map(([cle]) => cle));
    if (enRetard) personnes.filter((p) => !envois.has(p.cle)).forEach((p) => manques.add(p.cle));
    const fini = await db.runTransaction(async (tx) => {
      const a = await tx.get(refDe(id));
      if (!a.exists || a.get('etat') !== 'encours') return false;
      if (enAttente && !enRetard) {
        tx.update(a.ref, { echecs: [...envois.values()].filter((e) => e.etat === 'echec').length });
        return false;
      }
      tx.update(a.ref, { etat: 'fini', envoyes, echecs: manques.size, prevus: envoyes + manques.size });
      return true;
    });
    if (fini) await effacerEnvois(id);
  }

  // Chaque heure (index.js, avec le nouvel essai des e-mails) : ce qu'une page fermée ou une panne d'e-mails a laissé.
  async function passage(maintenant = Date.now()) {
    const s = await db.collection('annonces').where('etat', '==', 'encours').get();
    for (const d of s.docs) await courriels(d.id, maintenant);
  }

  // Chaque heure aussi : une panne affichée reste affichée, et chaque matin Papote demande si c'est réparé. Le jour de
  // l'annonce, rien. Noté avant l'envoi : deux passages n'écrivent pas deux fois.
  async function suivre(rappeler, maintenant = Date.now()) {
    const rappel = await db.runTransaction(async (tx) => {
      const s = await tx.get(db.doc(EN_COURS));
      const m = s.exists ? s.data() : null;
      const ligne = aFaire(m, maintenant);
      if (!ligne) return null;
      const a = await tx.get(refDe(m.id));
      const jour = jourParis(maintenant);
      const duMatin = heureParis(maintenant + 5 * 60e3) >= RAPPEL_HEURE && jour !== jourParis(m.depuisLe || m.le) && a.exists && a.get('rappelLe') !== jour;
      const plus = m.jusqua - maintenant < DUREE_MS - JOUR ? { jusqua: maintenant + DUREE_MS } : {};
      if (plus.jusqua) tx.update(s.ref, plus);
      if (a.exists && (plus.jusqua || duMatin)) tx.update(a.ref, { ...plus, ...(duMatin ? { rappelLe: jour } : {}) });
      return duMatin ? { ligne, id: m.id, jour } : null;
    });
    if (!rappel) return;
    try { await rappeler(rappel.ligne); } catch (e) {
      // Pas parti : redemandé à l'heure suivante, si le message est encore là.
      await db.runTransaction(async (tx) => { const a = await tx.get(refDe(rappel.id)); if (a.exists && a.get('rappelLe') === rappel.jour) tx.update(a.ref, { rappelLe: FieldValue.delete() }); }).catch(() => null);
      throw e;
    }
  }

  return { cibles, etat, publier, retirer, courriels, passage, suivre };
}

module.exports = { brancher, EN_COURS, estPanne, aFaire, lireMessage, ligneSecours, SECOURS, aPrevenir, TITRE_MAX, TEXTE_MAX, DUREE_MS, ESSAIS_MAX };
