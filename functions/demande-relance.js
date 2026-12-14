// Demande pour rejoindre la famille restée sans réponse (Tanguy, 14/12 : « j'ai rien reçu », ni notification ni e-mail).
//
// Avant : l'e-mail aux responsables ne partait que si la notification n'avait atteint AUCUN téléphone. Or « atteint »
// veut seulement dire que le service de notifications a accepté l'envoi : un vieux navigateur d'ordinateur, une appli
// installée jamais rouverte ou un téléphone où le responsable s'est déconnecté suffisaient à retenir l'e-mail, sans que
// personne ne voie rien. La personne attendait à la porte.
//
// Maintenant : quand la notification est partie, la demande est notée « à relancer » (limites/demande-{fid}-{uid},
// champ relance = l'heure à partir de laquelle écrire). Toutes les 5 minutes (alertes.js, alertesTablettes), toute
// demande encore en attente à cette heure-là part par e-mail aux responsables, une seule fois. Une demande déjà
// acceptée ou refusée ne fait rien : pas de doublon pour qui a répondu depuis la notification.

const { logger: journal } = require('firebase-functions/v2');
const { responsablesActifs } = require('./responsables');

const DELAI_MS = 10 * 60_000;
const APPLI_FAMILLE = 'https://app.mapapote.fr/';

// Faut-il écrire ? (pure) : la famille existe, la fiche est toujours là et toujours en attente.
const encoreEnAttente = (famille, fiche) => Boolean(famille && famille.exists && fiche && fiche.exists
  && fiche.get('role') !== 'tablette' && fiche.get('status') === 'pending');

async function relancer(db, { maintenant = Date.now(), ecrire = (...a) => require('./sonnerie-perdue').ecrire(...a), logger = journal } = {}) {
  const dues = await db.collection('limites').where('relance', '<=', maintenant).limit(20).get();
  let partis = 0;
  for (const d of dues.docs) {
    const { fid, uid } = d.data() || {};
    try {
      // D'abord la marque : une relance qui échoue en route ne repart pas toutes les 5 minutes.
      await d.ref.update({ relance: null, relanceLe: maintenant });
      if (typeof fid !== 'string' || typeof uid !== 'string' || !fid || !uid || fid.includes('/') || uid.includes('/')) continue;
      const [famille, fiche] = await db.getAll(db.doc(`families/${fid}`), db.doc(`families/${fid}/members/${uid}`));
      if (!encoreEnAttente(famille, fiche)) continue;
      const responsables = await responsablesActifs(db, fid, famille.data(), { sauf: uid, logger });
      if (!responsables.length) continue;
      const contenu = require('./mail').demandeRejoindre({
        prenom: fiche.get('name'), email: fiche.get('email'), famille: require('./nom-famille').nomDonne(famille),
        lien: `${APPLI_FAMILLE}?famille=${encodeURIComponent(fid)}&voir=membres`,
      });
      const n = await ecrire(db, fid, responsables, () => contenu);
      partis += n;
      logger.info(`Demande ${fid}/${uid} toujours en attente : ${n} e-mail(s) aux responsables.`);
    } catch (e) {
      logger.error(`Demande ${fid}/${uid} : relance par e-mail`, e && e.message);
    }
  }
  return partis;
}

module.exports = { relancer, encoreEnAttente, DELAI_MS };
