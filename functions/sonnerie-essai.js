// « Tester la sonnerie » (Réglages, Ce téléphone ; Tanguy, 11/12) : une notification d'essai vers CE téléphone seulement.
// Papote installée sur Android avait ses notifications bloquées dans les réglages d'Android alors que Chrome les
// autorisait : la page lisait « autorisées » et disait « Votre téléphone sonne », sans que rien ne sonne. Une page web
// ne peut pas lire ce blocage ; la seule preuve est une notification reçue et touchée (web/sw.js, type « essai »).
//
//   data = { fid, jeton } : le jeton du navigateur de ce téléphone (web/js/push.js, jetonCeTelephone).
//   Le jeton doit être rangé dans la fiche privée de l'appelant (families/{fid}/members/{uid}/private/push) :
//   personne ne peut faire sonner le téléphone d'un autre. Un essai toutes les 20 s au plus par proche
//   (families/{fid}/members/{uid}/private/essaiSonnerie, écrit ici seulement).
//   Envoi par push.pousser, comme les appels (jeton périmé oublié, nouvel essai sur un hoquet du réseau).
//
// Renvoie { ok: true } ; { ok: false, raison: 'inconnu' | 'trop-tot' | 'refuse' } ; { erreur, code } pour une demande
// impossible (code d'HttpsError). Tout est injecté (testé dans sonnerie-essai.test.js).

const ID = /^[A-Za-z0-9_-]{1,128}$/;
const JETON = /^[A-Za-z0-9_:-]{20,4096}$/;
const INTERVALLE_MS = 20_000;
const CHAMPS = ['tokens', 'natifs', 'ios'];
const DONNEES = { type: 'essai', titre: 'Papote : la sonnerie marche.', texte: 'Touchez ici.' };
const TTL_S = 120;

// deps : { db, maintenant: () => ms, pousser: push.pousser, messagerie }
async function essayer(deps, uid, data) {
  const fid = data && data.fid;
  const jeton = data && data.jeton;
  if (!uid) return { code: 'unauthenticated', erreur: 'Connexion requise.' };
  if (typeof fid !== 'string' || !ID.test(fid) || typeof jeton !== 'string' || !JETON.test(jeton)) {
    return { code: 'invalid-argument', erreur: 'Demande incomplète.' };
  }
  const { db } = deps;
  const moiRef = db.doc(`families/${fid}/members/${uid}`);
  const pushRef = db.doc(`families/${fid}/members/${uid}/private/push`);
  const essaiRef = db.doc(`families/${fid}/members/${uid}/private/essaiSonnerie`);
  const verdict = await db.runTransaction(async (t) => {
    const [moi, push, dernier] = await Promise.all([t.get(moiRef), t.get(pushRef), t.get(essaiRef)]);
    if (!moi.exists || moi.get('status') === 'pending' || moi.get('role') === 'tablette') return { code: 'permission-denied', erreur: 'Réservé aux proches de la famille.' };
    const champ = CHAMPS.find((c) => {
      const v = push.exists ? push.get(c) : null;
      return Array.isArray(v) ? v.includes(jeton) : v === jeton;
    });
    if (!champ) return { ok: false, raison: 'inconnu' };
    const le = dernier.exists ? Number(dernier.get('le')) || 0 : 0;
    const maintenant = deps.maintenant();
    if (maintenant - le < INTERVALLE_MS && le <= maintenant) return { ok: false, raison: 'trop-tot' };
    t.set(essaiRef, { le: maintenant });
    return { ok: true, champ };
  });
  if (!verdict.ok) return verdict;
  const reussis = await deps.pousser([{ t: jeton, ref: pushRef, champ: verdict.champ, i: 0 }], { ...DONNEES, fid }, TTL_S, deps.messagerie);
  return reussis[0] ? { ok: true } : { ok: false, raison: 'refuse' };
}

module.exports = { essayer, INTERVALLE_MS, DONNEES };
