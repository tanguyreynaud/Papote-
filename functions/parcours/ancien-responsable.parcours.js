// Un responsable retiré (ou parti) puis revenu comme simple proche ne redevient pas responsable tout seul, et
// l'invitation restée à son adresse ne le fait pas rentrer sans accord (retrait-proche.js, index.js compterProches).
const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher } = require('./commun');

brancher();

async function famille() {
  const julie = await s.compte('Julie', `julie-${Date.now()}@exemple.fr`);
  const paul = await s.compte('Paul', `paul-${Date.now()}@exemple.fr`);
  const t = await a.tablettePreparee();
  await a.afficherCode(t);
  const fid = await a.installer(julie, t);
  await a.rejoindre(paul, fid);
  await s.calme();
  const fam = s.db.doc(`families/${fid}`);
  return { fid, julie, paul, fam, fiche: s.db.doc(`families/${fid}/members/${paul.uid}`), invitation: s.db.doc(`families/${fid}/invitations/${paul.email}`) };
}
const admins = async (fam) => (await fam.get()).get('admins') || [];
const inviter = (f, quand = new Date(Date.now() - 60000), plus = {}) => f.invitation.set({ email: f.paul.email, fid: f.fid, createdAt: quand, ...plus });

test('responsable retiré : il quitte la liste des responsables et son invitation restée est effacée', async () => {
  const f = await famille();
  await f.fam.update({ admins: [f.paul.uid] });
  await inviter(f);
  await f.fiche.delete();
  await s.calme();
  assert.deepStrictEqual(await admins(f.fam), []);
  assert.strictEqual((await f.invitation.get()).exists, false);
  // Demande refusée alors que son nom était resté dans la liste : il en sort aussi.
  await f.fam.update({ admins: [f.paul.uid] });
  await a.rejoindre(f.paul, f.fid, { attente: true });
  await s.calme();
  await f.fiche.delete();
  await s.calme();
  assert.deepStrictEqual(await admins(f.fam), []);
});

test('réinvité après son départ, ou famille préparée à la commande : l\'invitation reste', async () => {
  const f = await famille();
  await inviter(f, new Date(Date.now() + 3600e3));
  await f.fiche.delete();
  await s.calme();
  assert.strictEqual((await f.invitation.get()).exists, true);
  await a.rejoindre(f.paul, f.fid);
  await s.calme();
  await inviter(f, undefined, { preparee: true });
  await f.fiche.delete();
  await s.calme();
  assert.strictEqual((await f.invitation.get()).exists, true);
});

test('ménage quotidien : les anciens responsables partis sortent des listes, les présents y restent', async () => {
  const f = await famille();
  const lea = await s.compte('Lea', `lea-${Date.now()}@exemple.fr`);
  await a.rejoindre(lea, f.fid, { attente: true });
  await s.calme();
  await f.fam.update({ admins: [f.paul.uid, 'parti-depuis-longtemps', lea.uid] });
  await s.tache('rappelsJumelage');
  assert.deepStrictEqual(await admins(f.fam), [f.paul.uid]);
});
