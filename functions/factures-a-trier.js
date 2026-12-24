// Documents reçus à factures@ que Papote n'a pas su ranger : pas lus, douteux, ou qui ne semblent pas être pour Papote
// (Tanguy, 24/12 : « plus rien ne disparaît en silence »). Une ligne « À faire » chacun, avec « Ranger quand même » et
// « Pas pour Papote ». facturesATrier/{id} : { nom, type, taille, chemin, raison, de, sujet, fournisseur, montant, commentaire,
// devise et montantDevise (facture en dollars dont les euros débités manquent),
// source, le, ecarteLe, parties } ; le fichier est dans Storage, sous gestion/a-trier/.
// « Pas pour Papote » s'annule : le document est effacé pour de bon au bout de GARDE_JOURS jours.
const { createHash } = require('node:crypto');

const COLLECTION = 'facturesATrier';
const GARDE_JOURS = 30;

const idDe = (cle) => createHash('sha256').update(String(cle)).digest('hex').slice(0, 32);

// cle : l'e-mail et sa pièce. Un e-mail relu à l'heure suivante ne remet pas un document déjà là, ni un document écarté.
async function garder({ db, stockage }, cle, piece, fiche) {
  const ref = db().doc(`${COLLECTION}/${idDe(cle)}`);
  if ((await ref.get()).exists) return false;
  const nom = String(piece.filename || 'document').slice(0, 120);
  const propre = nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(-80) || 'document';
  const chemin = `gestion/a-trier/${ref.id}/${propre}`;
  await stockage().file(chemin).save(piece.content, { contentType: piece.contentType, resumable: false });
  await ref.set({ nom, type: piece.contentType, taille: piece.content.length, chemin, le: Date.now(), ecarteLe: null, ...fiche });
  return true;
}

async function lister(db) {
  const snap = await db().collection(COLLECTION).where('ecarteLe', '==', null).get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => a.le - b.le);
}

async function lire({ db, stockage }, id) {
  if (!/^[0-9a-f]{32}$/.test(String(id || ''))) return null;
  const ref = db().doc(`${COLLECTION}/${id}`);
  const snap = await ref.get();
  if (!snap.exists) return null;
  return { ref, ...snap.data(), telecharger: async () => (await stockage().file(snap.get('chemin')).download())[0] };
}

async function effacer({ stockage }, fiche) {
  await stockage().file(fiche.chemin).delete().catch(() => null);
  await fiche.ref.delete();
}

// Document rangé (ou une de ses factures, pages [debut, fin]) : il quitte « À faire » quand il ne reste rien à ranger.
async function regler(outils, fiche, pages = null) {
  if (pages && fiche.parties) {
    const parties = fiche.parties.map((p) => (p.debut === pages[0] && p.fin === pages[1] ? { ...p, fait: true } : p));
    if (parties.some((p) => !p.fait)) { await fiche.ref.update({ parties }); return; }
  }
  await effacer(outils, fiche);
}

async function purger(outils, maintenant) {
  const snap = await outils.db().collection(COLLECTION).where('ecarteLe', '<', maintenant - GARDE_JOURS * 864e5).get();
  for (const d of snap.docs) await effacer(outils, { ref: d.ref, chemin: d.get('chemin') });
  return snap.size;
}

// Récapitulatif du lundi (gestion.js, aFaire).
const ligneAFaire = (n) => (n ? `${n} document${n > 1 ? 's' : ''} reçu${n > 1 ? 's' : ''} à factures@ à trier : pour Papote ou pas` : null);

module.exports = { garder, lister, lire, regler, purger, ligneAFaire, GARDE_JOURS };
