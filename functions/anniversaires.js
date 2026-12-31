// « C'est l'anniversaire de Léo aujourd'hui » (Tanguy, 16/12) : le matin à 9 h (taches.js), une notification aux
// proches de la famille, pour qu'ils pensent à l'appeler ou à lui envoyer un mot. Le jour J, la tablette le dit déjà à
// la personne âgée (agenda) ; jusqu'ici, les téléphones des proches ne disaient rien.
//
// - Tous les anniversaires de l'agenda de la famille (families/{fid}/birthdays) : la personne âgée, un petit-enfant,
//   un proche (« membre-<uid> », donné en arrivant dans « Vos informations »). Et celui de la personne elle-même
//   (families/{fid}.naissance = { day, month, year? }, donné dans l'onglet Anniversaires, Tanguy 21/12), au nom de la
//   tablette (« C'est l'anniversaire de Mamie Emma aujourd'hui ») : il n'est pas dans la liste, sinon la tablette lui
//   dirait « c'est l'anniversaire de Mamie Emma ».
// - Pas à la personne elle-même : un proche ne reçoit pas « C'est l'anniversaire de Paul » s'il est Paul.
// - Un 29 février se fête le 28 février les années sans 29 (même règle que l'agenda et la tablette, 09/12).
// - Rien pour une famille sans abonnement actif, en pause, en deuil ou dont la tablette est rendue (comme les
//   « Une photo pour Mamie ? ») ; rien pour un proche en attente d'un responsable.
// - Notification seulement, jamais d'e-mail : c'est une gentillesse, pas une alerte. Toucher la notification ouvre
//   l'onglet Anniversaires de la page Rappels (?voir=anniversaires, séparé des rappels le 21/12), où l'anniversaire est en tête (« C'est aujourd'hui ! »).
// - Sa propre place sur le téléphone (groupe « anniversaire ») : elle ne remplace aucune alerte de la tablette.

const { logger } = require('firebase-functions/v2');
const { estActif } = require('./abonnement');
const { db: base } = require('./base');
const { envoyer } = require('./push');
const alertes = require('./alertes');

// Jour et mois à Paris.
function jourMoisParis(ms) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', day: 'numeric', month: 'numeric', year: 'numeric' })
    .formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { jour: Number(p.day), mois: Number(p.month), annee: Number(p.year) };
}

// L'anniversaire tombe-t-il ce jour-là ?
function cEstAujourdhui(b, { jour, mois, annee }) {
  if (!b || !Number.isInteger(b.day) || !Number.isInteger(b.month)) return false;
  const bissextile = (annee % 4 === 0 && annee % 100 !== 0) || annee % 400 === 0;
  if (b.month === 2 && b.day === 29 && !bissextile) return mois === 2 && jour === 28;
  return b.day === jour && b.month === mois;
}

// « de Léo », « d'Emma ».
const deOuD = (nom) => (/^[aeiouyhàâäéèêëîïôöûüœ]/i.test(nom) ? 'd\'' : 'de ');

function message(nom, b, annee) {
  const age = Number.isInteger(b.year) && b.year > 1900 ? annee - b.year : null;
  return {
    titre: `C'est l'anniversaire ${deOuD(nom)}${nom} aujourd'hui`,
    texte: age && age > 0 && age < 120 ? `${age} ans. Un petit mot ou un appel lui fera plaisir.` : 'Un petit mot ou un appel lui fera plaisir.',
  };
}

async function anniversaires({ db = base(), maintenant = Date.now(), pousser = envoyer } = {}) {
  const auj = jourMoisParis(maintenant);
  const enPause = await alertes.famillesEnPause(db, maintenant); // illisible : la tâche est relancée, jamais envoyée à une famille en deuil
  const familles = await db.collection('families').get();
  let envoyees = 0;
  for (const fam of familles.docs) {
    const famille = fam.data();
    if (!estActif(famille.abonnement) || enPause.has(fam.id)) continue;
    try {
      const fetes = (await fam.ref.collection('birthdays').get()).docs.filter((d) => cEstAujourdhui(d.data(), auj));
      const n = famille.naissance;
      if (n && cEstAujourdhui(n, auj) && String(famille.name || '').trim()) {
        // Ajoutée aussi dans la liste avant le 21/12 (même nom, même jour) : une seule notification.
        const meme = (d) => String(d.get('name') || '').trim().toLowerCase() === String(famille.name).trim().toLowerCase();
        for (let i = fetes.length - 1; i >= 0; i--) if (meme(fetes[i])) fetes.splice(i, 1);
        const d = { name: famille.name, day: n.day, month: n.month, year: n.year };
        fetes.push({ id: 'personne', data: () => d, get: (k) => d[k] });
      }
      if (!fetes.length) continue;
      const membres = await fam.ref.collection('members').get();
      const proches = membres.docs.filter((m) => m.get('role') === 'famille' && m.get('status') !== 'pending').map((m) => m.id);
      for (const b of fetes) {
        const nom = String(b.get('name') || '').trim();
        if (!nom) continue;
        const lui = b.id.startsWith('membre-') ? b.id.slice('membre-'.length) : null;
        const a = proches.filter((uid) => uid !== lui);
        if (!a.length) continue;
        await pousser(db, fam.id, a, { type: 'alerte', groupe: 'anniversaire', voir: 'anniversaires', fid: fam.id, ...message(nom, b.data(), auj.annee) }, 12 * 3600);
        envoyees += 1;
      }
    } catch (e) {
      logger.error(`Famille ${fam.id} : anniversaires non annoncés`, e.message);
    }
  }
  if (envoyees) logger.info(`Anniversaires annoncés : ${envoyees}`);
  return envoyees;
}

module.exports = { anniversaires, cEstAujourdhui, jourMoisParis, message };
