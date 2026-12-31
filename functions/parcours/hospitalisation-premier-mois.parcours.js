// CGV, art. 6 : un mois avec plus de 2 semaines d'hôpital n'est pas prélevé, le premier compris (Tanguy, 12/11). Notée à
// temps, le prélèvement ne part pas ; notée après coup avec sa date d'entrée, le mois déjà prélevé est rendu, avec son
// avoir, l'attestation fiscale et un seul e-mail justes.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const attestations = require('../attestations');
const { brancher, mailsA, commande } = require('./commun');

brancher();

const abo = (id) => s.stripe.etat.abonnements.get(id);
const facturesMois = (id) => [...s.stripe.etat.factures.values()].filter((f) => f.subscription === id && f.billing_reason === 'subscription_cycle');
const rendus = () => s.stripe.etat.remboursements.map((r) => r.amount);
const noter = (id, jusqua, plus = {}) => s.appeler('pauseHospitalisation', { commande: id, jusqua, ...plus }, a.TANGUY);
const sujets = (email, motif) => mailsA(email).filter((x) => motif.test(x));
const ilYA = (jours) => Date.now() - jours * s.JOUR;

// Tablette reçue et installée : le premier mois commence, rien n'est encore prélevé.
async function installee(email) {
  const paul = await s.compte('Paul', email);
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: paul.email });
  await a.preparerEtEnvoyer(id, t);
  s.avancer(2);
  await a.afficherCode(t);
  const fid = await a.installer(paul, t);
  await s.calme();
  return { paul, id, fid, t };
}
// Jusqu'à la date du prélèvement, puis Stripe prélève (ou annule, en pause) comme il le fait seul.
async function finDuMois(id) {
  s.avancer((abo(id).current_period_end * 1000 - Date.now()) / s.JOUR);
  if (abo(id).status === 'trialing') s.stripe.finirEssai(id);
  else s.stripe.prelevementMensuel(id);
  await s.calme();
}
async function matin() {
  await s.tache('restitutions');
  await s.calme();
}

test('premier mois, 20 jours d\'hôpital notés tout de suite : pas prélevé ; le deuxième mois, oui', async () => {
  const { paul, id } = await installee('tout-de-suite@exemple.fr');
  s.avancer(5);
  const r = await noter(id, Date.now() + 20 * s.JOUR);
  assert.strictEqual(r.prochainOffert, true);
  await matin();
  await finDuMois(id);
  assert.deepStrictEqual(facturesMois(id).map((f) => f.status), ['void'], 'le premier mois est annulé chez Stripe');
  await matin();
  await finDuMois(id);
  assert.deepStrictEqual(facturesMois(id).map((f) => f.status), ['void', 'paid']);
  assert.deepStrictEqual(rendus(), []);
  assert.strictEqual(sujets(paul.email, /Hospitalisation : c'est noté/).length, 1);
});

test('premier mois, 10 jours seulement : prélevé comme d\'habitude, rien de rendu', async () => {
  const { id } = await installee('dix-jours@exemple.fr');
  s.avancer(5);
  assert.strictEqual((await noter(id, Date.now() + 10 * s.JOUR)).prochainOffert, false);
  await finDuMois(id);
  await matin();
  assert.deepStrictEqual(facturesMois(id).map((f) => f.status), ['paid']);
  assert.deepStrictEqual(rendus(), []);
});

test('certificat reçu après le premier prélèvement : ce mois est rendu une seule fois, avoir, attestation et e-mail justes', async () => {
  const { paul, id } = await installee('apres-coup@exemple.fr');
  await finDuMois(id);
  s.avancer(4);
  const dates = { depuis: ilYA(28) };
  const sortie = ilYA(6);

  // L'aperçu dit la même chose et ne change rien.
  const apercu = await noter(id, sortie, { ...dates, apercu: true });
  assert.deepStrictEqual(apercu.mois.map((m) => [m.montant, m.action]), [[2990, 'rembourser']]);
  assert.strictEqual(apercu.prochainOffert, false);
  assert.deepStrictEqual(rendus(), []);
  assert.strictEqual((await commande(id)).hospitalisations, undefined);

  // Double appui, puis les matins suivants.
  await Promise.all([noter(id, sortie, dates), noter(id, sortie, dates)]);
  await noter(id, sortie, dates);
  await s.calme();
  await matin();
  s.avancer(1);
  await matin();
  assert.deepStrictEqual(rendus(), [2990]);
  const c = await commande(id);
  assert.strictEqual(c.hospitalisations.length, 1);
  assert.deepStrictEqual(c.moisRembourses.map((m) => [m.montant, m.motif]), [[2990, 'hospitalisation']]);
  const recus = sujets(paul.email, /ospitalisation/);
  assert.deepStrictEqual(recus, ['Hospitalisation : un mois vous est remboursé']);

  // « Rembourser un mois » touché ensuite : ce mois est déjà rendu.
  assert.strictEqual((await s.appeler('gestionCommande', { commande: id, action: 'rembourserMois' }, a.TANGUY)).deja, true);

  // La nuit : l'avoir de la facture. L'attestation de l'année ne compte plus ce mois.
  await s.tache('gestionAutomatique');
  const [facture] = facturesMois(id);
  assert.deepStrictEqual(s.stripe.etat.avoirs.filter((v) => v.invoice === facture.id).map((v) => v.amount ?? v.total ?? v.lines[0].unit_amount), [2990]);
  const le = new Date(facture.created * 1000).getUTCFullYear();
  const base = { factures: [{ id: facture.id, client: 'x', payeeLe: facture.created * 1000, lignes: [{ description: 'Abonnement Papote', montant: 2990 }] }], annee: le };
  const [r] = s.stripe.etat.remboursements;
  assert.strictEqual(attestations.montantsParClient({ ...base, remboursements: [] }).x.centimes, 2990);
  assert.deepStrictEqual(attestations.montantsParClient({ ...base, remboursements: [{ facture: facture.id, montant: r.amount, le: facture.created * 1000 }] }), {});

  // Le mois suivant est prélevé.
  await finDuMois(id);
  assert.strictEqual(facturesMois(id).length, 2);
  await matin();
  assert.deepStrictEqual(rendus(), [2990]);
});

// Vu une fois sur GitHub (25/12) : deux appuis au même instant, le second rend le mois avant le premier. Ordre forcé ici.
test('double appui, le second plus rapide que le premier : un seul e-mail, celui du mois remboursé', async () => {
  const { paul, id } = await installee('double-appui@exemple.fr');
  await finDuMois(id);
  s.avancer(4);
  const dates = { depuis: ilYA(28) };
  const sortie = ilYA(6);
  const { list } = s.stripe.api.invoices;
  let lectures = 0;
  // La première lecture des factures (celle de l'appui qui a noté le séjour) traîne ; la tâche du matin passe aussi.
  s.stripe.api.invoices.list = async (...x) => {
    lectures += 1;
    if (lectures === 1) await new Promise((r) => { setTimeout(r, 2500); });
    return list(...x);
  };
  try {
    const premier = noter(id, sortie, dates);
    while (!lectures) await new Promise((r) => { setTimeout(r, 20); });
    await noter(id, sortie, dates);
    await s.tache('restitutions');
    await premier;
  } finally {
    s.stripe.api.invoices.list = list;
  }
  await s.calme();
  assert.deepStrictEqual(rendus(), [2990]);
  assert.deepStrictEqual(sujets(paul.email, /ospitalisation/), ['Hospitalisation : un mois vous est remboursé']);
  assert.strictEqual((await commande(id)).hospitalisationVerrou, undefined);
  // Noté encore une fois plus tard : rien de plus.
  await noter(id, sortie, dates);
  await s.calme();
  assert.strictEqual(sujets(paul.email, /ospitalisation/).length, 1);
});

test('encore à l\'hôpital, à cheval sur deux mois : le mois prélevé est rendu et le suivant n\'est pas pris', async () => {
  const { paul, id } = await installee('a-cheval@exemple.fr');
  await finDuMois(id);
  s.avancer(3);
  const r = await noter(id, Date.now() + 20 * s.JOUR, { depuis: ilYA(22) });
  assert.deepStrictEqual([r.prochainOffert, r.rembourses.map((m) => m.montant)], [true, [2990]]);
  await finDuMois(id);
  assert.deepStrictEqual(facturesMois(id).map((f) => f.status), ['paid', 'void']);
  await matin();
  assert.deepStrictEqual(rendus(), [2990]);
  assert.strictEqual(sujets(paul.email, /Hospitalisation : c'est noté/).length, 1);
  assert.strictEqual(sujets(paul.email, /un mois vous est remboursé/).length, 1);
});

test('l\'annulation n\'a pas pris chez Stripe : le matin suivant rend le mois', async () => {
  const { id } = await installee('filet@exemple.fr');
  s.avancer(5);
  await noter(id, Date.now() + 20 * s.JOUR);
  abo(id).pause_collection = null;
  await finDuMois(id);
  assert.deepStrictEqual(facturesMois(id).map((f) => f.status), ['paid']);
  await matin();
  assert.deepStrictEqual(rendus(), [2990]);
});

test('mois refusé par la banque : sa facture est annulée, plus rien n\'est réclamé, la tablette ne se met pas en pause', async () => {
  const { paul, id, fid } = await installee('impaye@exemple.fr');
  await finDuMois(id);
  s.avancer((abo(id).current_period_end * 1000 - Date.now()) / s.JOUR);
  s.stripe.banqueRefusePrelevement(id);
  await s.calme();
  assert.strictEqual((await s.lire(`families/${fid}`)).abonnement.statut, 'impaye');
  s.avancer(1);
  const r = await noter(id, ilYA(3), { depuis: ilYA(22) });
  await s.calme();
  assert.deepStrictEqual([r.annules.map((m) => m.montant), r.rembourses], [[2990], []]);
  assert.deepStrictEqual(facturesMois(id).map((f) => f.status), ['paid', 'void']);
  assert.strictEqual((await s.lire(`families/${fid}`)).abonnement.statut, 'actif');
  assert.strictEqual(sujets(paul.email, /un mois n'est plus à payer/).length, 1);
  assert.deepStrictEqual(rendus(), []);
});

test('abonnement déjà arrêté : le dernier mois prélevé est rendu aussi', async () => {
  const { paul, id, fid } = await installee('arrete@exemple.fr');
  await finDuMois(id);
  const { le } = await s.appeler('resilierAbonnement', { fid }, paul);
  s.avancer((le - Date.now()) / s.JOUR + 0.1);
  s.stripe.arreterALaDate(id);
  await s.calme();
  s.avancer(5);
  assert.strictEqual((await commande(id)).dernierMois.statut, 'fait');
  const r = await noter(id, ilYA(7), { depuis: ilYA(27) });
  assert.deepStrictEqual(r.rembourses.map((m) => m.montant), [2990]);
  assert.deepStrictEqual(rendus(), [2990]);
  await assert.rejects(noter(id, Date.now() + 5 * s.JOUR), /abonnement en cours/);
});

test('Stripe refuse le remboursement : Papote prévenu une fois, le lendemain l\'argent part', async () => {
  const { id } = await installee('refus@exemple.fr');
  await finDuMois(id);
  s.avancer(4);
  const { create } = s.stripe.api.refunds;
  s.stripe.api.refunds.create = async () => { throw new Error('Insufficient funds in your Stripe balance.'); };
  try {
    const r = await noter(id, ilYA(6), { depuis: ilYA(28) });
    assert.deepStrictEqual(r.echecs.map((m) => m.montant), [2990]);
    await matin();
    assert.strictEqual(sujets('contact@mapapote.fr', /pas encore rendu/).length, 1);
  } finally {
    s.stripe.api.refunds.create = create;
  }
  s.avancer(1);
  await matin();
  assert.deepStrictEqual(rendus(), [2990]);
});

test('dates impossibles : refusées, et rien avant l\'arrivée de la tablette', async () => {
  const { id } = await installee('dates@exemple.fr');
  await assert.rejects(noter(id, ilYA(2)), /date de sortie/);
  await assert.rejects(noter(id, ilYA(5), { depuis: ilYA(2) }), /après la date d'entrée/);
  await assert.rejects(noter(id, Date.now() + s.JOUR, { depuis: Date.now() + 3600e3 }), /doit être passée/);
  const { abonnement: neuve } = await a.commanderEtPayer({ email: 'neuve@exemple.fr' });
  await assert.rejects(noter(neuve, Date.now() + 20 * s.JOUR), /pas encore arrivée/);
});

test('la date de sortie prévue passe sans nouvelle : un seul e-mail, avec le prochain prélèvement ; rien si « Reprendre » est touché', async () => {
  const passee = /date de sortie prévue est passée/;
  const { paul, id } = await installee('sans-nouvelle@exemple.fr');
  await finDuMois(id);
  s.avancer(1);
  await noter(id, Date.now() + 5 * s.JOUR);
  s.avancer(4);
  await matin();
  assert.strictEqual(sujets(paul.email, passee).length, 0, 'pas avant la date');
  s.avancer(2);
  await matin();
  s.avancer(1);
  await matin();
  assert.strictEqual(sujets(paul.email, passee).length, 1);
  // Encore à l'hôpital : prolongée, puis « Reprendre » touché. Le client a déjà l'e-mail de fin, pas de deuxième.
  await noter(id, Date.now() + 3 * s.JOUR);
  s.avancer(1);
  await noter(id, null);
  s.avancer(1);
  await matin();
  assert.strictEqual(sujets(paul.email, passee).length, 1);
  assert.strictEqual(sujets(paul.email, /Hospitalisation terminée/).length, 1);
});
