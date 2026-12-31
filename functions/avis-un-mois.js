// « Papote, un mois après : votre avis ? » (Tanguy, 15-16/12) : un seul e-mail aux responsables de la famille, environ
// 30 jours après la mise en service de la tablette (families/{fid}.installation.fin, posé par « C'est parfait »).
// Il demande leur avis ; « Donner mon avis » ouvre l'appli sur la carte « Votre remarque ou idée » du chat d'aide,
// qui arrive dans l'admin (Clients > Remarques) et par e-mail à contact@ (declaration.js, motif « remarque »).
//
// Une fois par famille, pour toujours : avisUnMois/{fid} est créé AVANT l'envoi (create échoue s'il existe déjà).
// Un envoi raté n'est pas refait : mieux vaut un avis de moins qu'un e-mail en double.
// Fenêtre de 30 à 45 jours : une famille installée depuis longtemps (essais, familles d'avant cette nouveauté)
// ne reçoit rien d'un coup le jour de la mise en ligne.
// Rien quand ce n'est pas le moment : abonnement pas actif, famille en pause hospitalisation, tablette en panne.
// Lancé chaque jour à 10 h avec les rappels de jumelage (index.js, rappelsJumelage) : pas de nouvelle tâche planifiée.

const { logger } = require('firebase-functions/v2');
const { estActif } = require('./abonnement');
const { db: base } = require('./base');

const JOUR = 24 * 3600e3;
const DES_JOURS = 30;
const JUSQU_A_JOURS = 45;

function enMillis(v) {
  if (v == null) return null;
  if (typeof v === 'number') return v;
  if (v instanceof Date) return v.getTime();
  if (typeof v.toMillis === 'function') return v.toMillis();
  return null;
}

// La famille est-elle due aujourd'hui ? (pure, testée) — sans compter « déjà envoyé », vu à part.
function due(famille, maintenant, enPause = false) {
  const f = famille || {};
  const fin = f.installation && f.installation.etape === 'fini' ? enMillis(f.installation.fin) : null;
  if (!fin) return false;
  const age = maintenant - fin;
  if (age < DES_JOURS * JOUR || age > JUSQU_A_JOURS * JOUR) return false;
  if (!estActif(f.abonnement) || enPause) return false;
  // Une hospitalisation passée reste notée sur la famille : elle ne compte que jusqu'à sa date.
  const hopitalFini = f.fin && f.fin.etat === 'hospitalisation' && enMillis(f.fin.jusqua) <= maintenant;
  if (f.fin && f.fin.etat && !hopitalFini) return false;
  return true;
}

async function avisUnMois({
  db = base(),
  maintenant = Date.now(),
  ecrire = (...a) => require('./sonnerie-perdue').ecrire(...a),
  responsables = (...a) => require('./responsables').responsablesActifs(...a),
  enPause = () => require('./alertes').famillesEnPause(db, maintenant),
} = {}) {
  const mail = require('./mail');
  const { nomOuProche } = require('./nom-famille');
  const pauses = await enPause(); // illisible : rien ne part (jamais à une famille en deuil), nouvel essai plus tard
  const familles = await db.collection('families').where('installation.etape', '==', 'fini').get();
  let envoyes = 0;
  for (const fam of familles.docs) {
    const famille = fam.data();
    if (!due(famille, maintenant, pauses.has(fam.id))) continue;
    try {
      const uids = await responsables(db, fam.id, famille, { logger });
      if (!uids.length) continue;
      try {
        await db.doc(`avisUnMois/${fam.id}`).create({ le: new Date(maintenant) });
      } catch (e) {
        if (e.code === 6 || /already exists/i.test(e.message)) continue; // déjà envoyé
        throw e;
      }
      const nom = nomOuProche(famille);
      envoyes += await ecrire(db, fam.id, uids, (f) => mail.avisUnMois({ prenom: f && f.get('name'), famille: nom === 'votre proche' ? null : nom }));
    } catch (e) {
      logger.error(`Avis à un mois : famille ${fam.id}`, e && e.message);
    }
  }
  if (envoyes) logger.info(`Avis à un mois : ${envoyes} e-mail(s) envoyé(s)`);
  return envoyes;
}

module.exports = { avisUnMois, due, DES_JOURS, JUSQU_A_JOURS };
