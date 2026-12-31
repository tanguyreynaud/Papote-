const test = require('node:test');
const assert = require('node:assert');
const { anniversaires, cEstAujourdhui, message } = require('./anniversaires');

// Base factice : familles, leurs anniversaires et leurs membres ; aucune commande en pause.
function base(familles) {
  const col = (docs) => ({ get: async () => ({ docs }) });
  const docDe = (id, data) => ({ id, data: () => data, get: (k) => data[k] });
  return {
    collection: (nom) => {
      if (nom === 'commandes') return { where: () => col([]) };
      return col(Object.entries(familles).map(([fid, f]) => ({
        id: fid,
        data: () => f.fiche,
        ref: { collection: (c) => col(Object.entries(c === 'birthdays' ? f.anniv : f.membres).map(([id, d]) => docDe(id, d))) },
      })));
    },
  };
}

test('29 février : le 28 les années sans 29', () => {
  assert.ok(cEstAujourdhui({ day: 29, month: 2 }, { jour: 28, mois: 2, annee: 2027 }));
  assert.ok(!cEstAujourdhui({ day: 29, month: 2 }, { jour: 28, mois: 2, annee: 2028 }));
  assert.ok(cEstAujourdhui({ day: 29, month: 2 }, { jour: 29, mois: 2, annee: 2028 }));
  assert.ok(cEstAujourdhui({ day: 16, month: 12 }, { jour: 16, mois: 12, annee: 2026 }));
});

test('texte : « d\'Emma », l\'âge quand l\'année est connue', () => {
  assert.strictEqual(message('Emma', { year: 1933 }, 2026).titre, 'C\'est l\'anniversaire d\'Emma aujourd\'hui');
  assert.match(message('Emma', { year: 1933 }, 2026).texte, /^93 ans\./);
  assert.strictEqual(message('Léo', { year: null }, 2026).texte, 'Un petit mot ou un appel lui fera plaisir.');
});

test('à 9 h : les proches sont prévenus, pas la personne fêtée, pas un proche en attente ni une famille sans abonnement', async () => {
  const actif = { abonnement: { statut: 'actif' } };
  const db = base({
    F1: {
      fiche: actif,
      anniv: { 'membre-paul': { name: 'Paul', day: 16, month: 12 }, b2: { name: 'Léo', day: 3, month: 1 } },
      membres: { julie: { role: 'famille' }, paul: { role: 'famille' }, marc: { role: 'famille', status: 'pending' }, tab: { role: 'tablette' } },
    },
    F2: { fiche: { abonnement: { statut: 'aucun' } }, anniv: { b: { name: 'Rose', day: 16, month: 12 } }, membres: { eve: { role: 'famille' } } },
  });
  const envois = [];
  const n = await anniversaires({ db, maintenant: Date.parse('2026-12-16T08:00:00Z'), pousser: async (_db, fid, uids, data) => { envois.push({ fid, uids, data }); return uids.length; } });
  assert.strictEqual(n, 1);
  assert.deepStrictEqual(envois.map((e) => [e.fid, e.uids]), [['F1', ['julie']]]);
  assert.strictEqual(envois[0].data.titre, 'C\'est l\'anniversaire de Paul aujourd\'hui');
  assert.strictEqual(envois[0].data.voir, 'anniversaires');
  assert.strictEqual(envois[0].data.groupe, 'anniversaire');
});

test('son anniversaire à elle (fiche de la famille, 21/12) : tous les proches, au nom de la tablette', async () => {
  const db = base({
    F1: {
      fiche: { abonnement: { statut: 'actif' }, name: 'Mamie Emma', naissance: { day: 16, month: 12, year: 1941 } },
      anniv: { vieux: { name: 'mamie emma', day: 16, month: 12 } }, // ajoutée dans la liste avant le 21/12 : pas deux fois
      membres: { julie: { role: 'famille' }, paul: { role: 'famille' }, tab: { role: 'tablette' } },
    },
    F2: { fiche: { abonnement: { statut: 'actif' }, name: 'Papi Jean', naissance: { day: 3, month: 1 } }, anniv: {}, membres: { eve: { role: 'famille' } } },
  });
  const envois = [];
  await anniversaires({ db, maintenant: Date.parse('2026-12-16T08:00:00Z'), pousser: async (_db, fid, uids, data) => { envois.push({ fid, uids, data }); return uids.length; } });
  assert.deepStrictEqual(envois.map((e) => [e.fid, e.uids]), [['F1', ['julie', 'paul']]]);
  assert.strictEqual(envois[0].data.titre, 'C\'est l\'anniversaire de Mamie Emma aujourd\'hui');
  assert.match(envois[0].data.texte, /^85 ans\./);
});

test('pauses illisibles : rien ne part (jamais à une famille en deuil), la tâche est dite ratée et relancée', async () => {
  const db = base({ F1: { fiche: { abonnement: { statut: 'actif' } }, anniv: { a: { name: 'Paul', day: 16, month: 12 } }, membres: { julie: { role: 'famille' } } } });
  const col = db.collection;
  db.collection = (nom) => {
    if (nom === 'commandes') throw new Error('base injoignable');
    return col(nom);
  };
  let envois = 0;
  await assert.rejects(async () => anniversaires({ db, maintenant: Date.parse('2026-12-16T08:00:00Z'), pousser: async () => { envois += 1; return 1; } }));
  assert.strictEqual(envois, 0);
});
