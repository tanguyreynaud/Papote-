// Badge « stockage » d'un compte de test, calculé comme le serveur (functions/badge-calcul.js, branche main) :
// storage-eu.rules lit request.auth.token.stk = { m: membre actif, e: dépôt permis, r: responsable } (19/12 : les
// règles de Storage ne savent pas lire la base « europe »). Calculé depuis la base de l'émulateur, règles coupées.
const { getDocs, getDoc, collectionGroup, query, where } = require('firebase/firestore');

const STATUTS_OK = ['offert', 'actif', 'impaye', 'installation'];
const STATUTS_FERMES = ['aucun', 'suspendu', 'resilie'];
function abonnementOk(fam) {
  const abo = fam && fam.abonnement != null ? fam.abonnement : null;
  if (abo == null) return true;
  const statut = typeof abo.statut === 'string' ? abo.statut : '';
  if (STATUTS_OK.includes(statut)) return true;
  const etape = fam.installation && typeof fam.installation.etape === 'string' ? fam.installation.etape : 'fini';
  return etape !== 'fini' && !STATUTS_FERMES.includes(statut);
}

async function badgeDe(env, uid) {
  const badge = { m: [], e: [], r: [] };
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const fiches = await getDocs(query(collectionGroup(db, 'members'), where('uid', '==', uid)));
    for (const fiche of fiches.docs) {
      const famRef = fiche.ref.parent.parent;
      if (!famRef || fiche.id !== uid || famRef.parent.id !== 'families') continue;
      if ((fiche.data().status || 'active') === 'pending') continue;
      const fam = await getDoc(famRef);
      if (!fam.exists()) continue;
      const d = fam.data();
      badge.m.push(famRef.id);
      if (abonnementOk(d)) badge.e.push(famRef.id);
      if (d.createdBy === uid || (Array.isArray(d.admins) && d.admins.includes(uid))) badge.r.push(famRef.id);
    }
  });
  for (const k of Object.keys(badge)) badge[k].sort();
  return badge;
}

module.exports = { badgeDe };
