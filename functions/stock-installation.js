// Le stock vu par un PC d'installation, sans clé d'administration (28/12). Même règles et mêmes réponses que
// outils/gestion/preparer-tablette.js (branche de la tablette), qui appelle ce code par posteTablette (postes.js) quand le PC
// n'a pas la clé qui ouvre tout Papote. CHANGER L'UN SANS L'AUTRE les ferait diverger.
// noter({ db, serie, modele, neuve, mode, numero, achat, essai }) -> { lignes: [texte], code }
//   essai : tablette d'essai, jamais proposée pour un client ; sans lui, une réinstallation lève l'essai.
//   mode : 'noter', 'etat', 'effacer' ou 'echec' ; code 3 : choisir l'achat, 4 : dire le numéro de la boîte, 5 : rien changé.
const { FieldValue } = require('firebase-admin/firestore');

async function noter({ db, serie, modele = '', neuve = false, mode = 'noter', numero: numeroDit = '', achat: achatDit = '', essai = false }) {
  const lignes = [];
  let code = 0;
  const dire = (t) => { lignes.push(t); };
  async function prochaineRef() {
    const ref = db.doc('gestion/compteurs');
    const n = await db.runTransaction(async (tx) => {
      const v = ((await tx.get(ref)).get('tablettes') || 0) + 1;
      tx.set(ref, { tablettes: v }, { merge: true });
      return v;
    });
    return `T-${String(n).padStart(3, '0')}`;
  }

  // Achat d'une fiche : la dépense qui l'a créée, sinon vendeur + date + prix (tablettes d'un même achat ensemble).
  const cleAchat = (d) => d.get('depense') || [d.get('fournisseur'), d.get('acheteeLe')?.toMillis?.() || '', d.get('prixAchat') ?? ''].join('|');
  const depenses = new Map();
  async function libelleAchat(d) {
    const id = d.get('depense');
    if (id && !depenses.has(id)) depenses.set(id, (await db.doc(`depenses/${id}`).get()).data() || {});
    const dep = (id && depenses.get(id)) || {};
    const prix = d.get('prixAchat');
    return [d.get('modele') || 'Tablette', dep.fournisseur || d.get('fournisseur') || 'vendeur ?',
      dep.numero ? `commande n° ${dep.numero}` : null,
      d.get('acheteeLe') ? `achetée le ${d.get('acheteeLe').toDate().toLocaleDateString('fr-FR')}` : null,
      prix != null ? `${(prix / 100).toFixed(2).replace('.', ',')} €` : null].filter(Boolean).join(' · ');
  }
  const memeModele = (a, b) => {
    const n = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    return !n(a) || !n(b) || n(a).includes(n(b)) || n(b).includes(n(a));
  };

  // Quelle fiche d'achat est cette tablette ? Celle du numéro écrit sur la boîte, sinon celle dont le n° de
  // série a été tapé, sinon (même modèle) : un seul achat possible → sa plus ancienne fiche ; plusieurs achats →
  // --achat <id> s'il est donné, sinon la liste « CHOIX » est affichée et rien n'est noté (renvoie undefined) :
  // on ne devine jamais, pour savoir quelle tablette renvoyer à quel vendeur.
  // Renvoie la fiche, null s'il n'y a aucun achat libre, undefined si la question est posée.
  async function choisir(libres, serieTapee) {
    const numero = numeroDit.toUpperCase();
    const numerotees = libres.filter((d) => /^T-\d+$/.test(d.get('ref') || ''));
    if (numero && numero !== 'INCONNU') {
      const d = numerotees.find((x) => x.get('ref') === numero);
      if (!d) throw new Error(`${numero} n'attend pas d'installation : vérifiez le numéro écrit sur la boîte.`);
      return d;
    }
    const sure = libres.find(serieTapee);
    if (sure) return sure;
    // libres est déjà trié : reçues d'abord, puis de la plus ancienne commande à la plus récente.
    if (numero) return numerotees[0] || libres[0] || null;
    if (numerotees.length && !achatDit) {
      const parNumero = numerotees.slice().sort((a, b) => Number(a.get('ref').slice(2)) - Number(b.get('ref').slice(2)));
      for (const d of parNumero) dire(`NUMERO\t${d.get('ref')}\t${await libelleAchat(d)}`);
      code = 4;
      return undefined;
    }
    if (achatDit) {
      const d = libres.find((x) => x.id === achatDit);
      if (!d) throw new Error('cet achat n\'est plus libre, relancez l\'installation.');
      return d;
    }
    const possibles = libres.filter((d) => memeModele(d.get('modele'), modele));
    const parAchat = new Map();
    for (const d of (possibles.length ? possibles : libres)) if (!parAchat.has(cleAchat(d))) parAchat.set(cleAchat(d), d);
    if (parAchat.size <= 1) return [...parAchat.values()][0] || null;
    const restantes = (d) => libres.filter((x) => cleAchat(x) === cleAchat(d)).length;
    for (const d of parAchat.values()) dire(`CHOIX\t${d.id}\t${await libelleAchat(d)} (${restantes(d)} pas encore installée${restantes(d) > 1 ? 's' : ''})`);
    code = 3;
    return undefined;
  }

  // Pourquoi cette fiche, déjà reliée à la tablette, ne peut pas passer « Préparée » ('' si elle le peut).
  const PARTIE = ['envoyee', 'chez-client', 'en-retour', 'revenue'];
  const NOMS = { envoyee: 'Envoyée', 'chez-client': 'Chez le client', 'en-retour': 'En retour', revenue: 'Revenue',
    'en-stock': 'En stock', commandee: 'Commandée', preparee: 'Préparée', 'a-reparer': 'À réparer', perdue: 'Perdue', 'hors-service': 'Hors service' };
  const quand = (v) => (v && v.toMillis ? v.toMillis() : Number(v) || 0);
  function blocage(t) {
    const nom = `Tablette ${t.ref || 'sans numéro'} notée « ${NOMS[t.etat] || t.etat} » dans le stock`;
    if (['envoyee', 'chez-client'].includes(t.etat)) return `${nom} : elle est à un client. Si elle est revenue, dites-le d'abord dans l'admin.`;
    if (t.etat === 'en-retour') return `${nom} : dites d'abord dans l'admin qu'elle est revenue.`;
    if (['perdue', 'hors-service'].includes(t.etat)) return `${nom} : changez d'abord son état dans l'admin.`;
    // Mise « À réparer » par l'installation elle-même (contrôle raté) : la refaire suffit.
    if (t.etat === 'a-reparer' && !t.controleRate) return `${nom} : terminez d'abord la réparation dans l'admin.`;
    if (t.etat === 'preparee') return '';
    // Déjà passée chez un client : jamais de nouveau « Préparée » avec les photos de l'ancienne famille dessus. La preuve
    // est la tablette vide au départ d'une installation, après son dernier passage chez un client.
    const sortie = Math.max(0, ...(t.historique || []).filter((h) => PARTIE.includes(h.etat)).map((h) => quand(h.le)));
    if ((sortie || t.etat === 'revenue') && !neuve && !(quand(t.remiseAZeroVue) > sortie)) {
      return `Tablette ${t.ref || 'sans numéro'} revenue d'un client, pas remise à zéro : effacez-la d'abord (« Effacer une tablette rendue »), puis recommencez.`;
    }
    return '';
  }

  // Pourquoi cette tablette ne doit pas être effacée ('' si elle peut l'être). Effacer ne se rattrape pas : une tablette à un
  // client, ou déjà promise à une commande, n'est jamais effacée d'ici.
  function refusEffacer(t) {
    const nom = `Tablette ${t.ref || 'sans numéro'} notée « ${NOMS[t.etat] || t.etat} » dans le stock`;
    if (['envoyee', 'chez-client'].includes(t.etat)) return `${nom} : elle est à un client. Si elle est revenue, dites-le d'abord dans Papote Admin.`;
    if (t.etat === 'en-retour') return `${nom} : dites d'abord dans Papote Admin que le matériel est reçu.`;
    if (!['revenue', 'a-reparer', 'perdue', 'hors-service'].includes(t.etat) && (t.commande || t.fid)) return `${nom} : elle est réservée à une commande. Libérez-la d'abord dans Papote Admin.`;
    return '';
  }

  const deja = await db.collection('stock').where('serieAndroid', '==', serie).limit(1).get();
  if (mode === 'effacer') {
    const t = deja.empty ? null : deja.docs[0].data();
    const raison = t && refusEffacer(t);
    dire(!t ? 'INCONNUE' : raison ? `BLOQUE\t${raison}` : `FICHE\t${t.ref || ''}\t${NOMS[t.etat] || t.etat}`);
    return { lignes, code };
  }
  if (mode === 'etat') {
    if (deja.empty) return { lignes, code };
    const t = deja.docs[0].data();
    const raison = blocage(t);
    if (raison) dire(`BLOQUE\t${raison}`);
    else if (neuve) await deja.docs[0].ref.update({ remiseAZeroVue: Date.now() });
    return { lignes, code };
  }
  if (mode === 'echec') {
    if (deja.empty || deja.docs[0].get('etat') !== 'preparee') return { lignes, code };
    const d = deja.docs[0];
    if (d.get('commande') || d.get('fid')) {
      dire(`Tablette ${d.get('ref')} déjà réservée ou reliée à une famille : ne l'envoyez pas avant une installation réussie.`);
      return { lignes, code };
    }
    await d.ref.update({
      etat: 'a-reparer', controleRate: true,
      historique: FieldValue.arrayUnion({ le: Date.now(), etat: 'a-reparer', par: 'installation', motif: 'contrôle raté' }),
      majLe: FieldValue.serverTimestamp(),
    });
    dire(`Tablette ${d.get('ref')} notée « À réparer » dans le stock, jusqu'à une installation réussie.`);
    return { lignes, code };
  }
  if (!deja.empty) {
    const d = deja.docs[0];
    const t = d.data();
    const raison = blocage(t);
    if (raison) {
      dire(raison);
      code = 5;
      return { lignes, code };
    }
    if (t.etat === 'preparee') {
      if ((t.essai === true) !== essai) await d.ref.update({ essai: essai || FieldValue.delete(), majLe: FieldValue.serverTimestamp() });
      dire(`Tablette déjà notée dans le stock : ${t.ref || d.id} (${t.etat}).`);
    } else {
      // Revenue et remise à zéro, remise en stock, ou contrôle enfin réussi : de nouveau prête à partir.
      await d.ref.update({
        etat: 'preparee', preparee: Date.now(), controleRate: FieldValue.delete(), essai: essai || FieldValue.delete(),
        ...(t.etat === 'revenue' ? { commande: null, fid: null, tabletUid: null, callsUid: null, remplaceePour: FieldValue.delete() } : {}),
        historique: FieldValue.arrayUnion({ le: Date.now(), etat: 'preparee', par: 'installation' }),
        majLe: FieldValue.serverTimestamp(),
      });
      dire(`Tablette ${t.ref || d.id} réinstallée : ${essai ? 'tablette d\'essai, jamais proposée pour un client' : 'de nouveau « Préparée », prête à partir'}.`);
    }
    dire(`>>> Écrivez ${t.ref} sur le carton.`);
    return { lignes, code };
  }
  const serieTapee = (d) => String(d.get('numero') || '').replace(/\s/g, '').toUpperCase() === serie.replace(/\s/g, '').toUpperCase();
  // Une tablette achetée mais pas encore notée « reçue » (« Commandée ») compte aussi : l'installer prouve
  // qu'elle est arrivée. Celles déjà « En stock » passent d'abord.
  const commandee = (d) => d.get('etat') === 'commandee';
  const acheteeLe = (d) => d.get('acheteeLe')?.toMillis?.() || 0;
  const libres = (await db.collection('stock').where('etat', 'in', ['en-stock', 'commandee']).get()).docs
    .filter((d) => !d.get('serieAndroid') && !d.get('commande') && d.get('essai') !== true)
    .sort((a, b) => commandee(a) - commandee(b) || acheteeLe(a) - acheteeLe(b));
  const choisie = await choisir(libres, serieTapee);
  if (choisie === undefined) return { lignes, code }; // Une liste est affichée, l'installation pose la question.
  // Boîte numérotée à la réception du colis : elle garde son numéro.
  const ref = (choisie && choisie.get('ref')) || await prochaineRef();
  const maintenant = Date.now();
  const historique = FieldValue.arrayUnion({ le: maintenant, etat: 'preparee', par: 'installation' });
  if (choisie) {
    const d = choisie;
    await d.ref.update({
      ref, serieAndroid: serie, etat: 'preparee', preparee: maintenant, ...(essai ? { essai } : {}),
      historique: commandee(d)
        ? FieldValue.arrayUnion({ le: maintenant - 1, etat: 'en-stock', par: 'installation', motif: 'reçue' }, { le: maintenant, etat: 'preparee', par: 'installation' })
        : historique,
      // Le n° de série lu par l'installation sert de n° de série s'il n'a pas été tapé à la réception.
      ...(d.get('numero') ? {} : { numero: serie }),
      ...(modele && !d.get('modele') ? { modele } : {}), majLe: FieldValue.serverTimestamp(),
    });
    dire(`Tablette ${ref} : ${await libelleAchat(d)}.`);
  } else {
    await db.collection('stock').add({
      ref, serieAndroid: serie, numero: serie, modele: modele || null, etat: 'preparee', enVente: false, commande: null, ...(essai ? { essai } : {}),
      prixAchat: null, acheteeLe: null, preparee: Date.now(),
      notes: 'Créée à l\'installation : aucun achat en stock à rattacher (ajoutez la facture).',
      historique: [{ le: Date.now(), etat: 'preparee', par: 'installation' }],
      creeLe: FieldValue.serverTimestamp(),
    });
    dire(`Tablette ${ref} ajoutée au stock (aucun achat « en stock » à rattacher : ajoutez sa facture).`);
  }
  dire(`>>> Écrivez ${ref} sur le carton.`);
  return { lignes, code };
}

module.exports = { noter };
