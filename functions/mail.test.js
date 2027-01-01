const test = require('node:test');
const assert = require('node:assert');
const mail = require('./mail');

test('espaces insécables avant la ponctuation, jamais dans les balises', () => {
  const m = mail.tabletteRecue({ nom: 'Paul', rembourse: 6000 });
  assert.match(m.html, /Merci&nbsp;!/);
  assert.match(m.html, /60&nbsp;€/);
  assert.match(m.html, /style="margin:0 0 16px"/);
  assert.doesNotMatch(m.text, /&nbsp;/);
});

test('désinscription sous le bouton, et e-mails internes sans « Une question ? »', () => {
  const r = mail.relancePanier({ etape: 1, nom: 'Paul', lien: 'https://x/c', desinscription: 'https://x/d' });
  assert.ok(r.html.indexOf('Reprendre ma commande') < r.html.indexOf('Se désinscrire'));
  assert.match(r.text, /Se désinscrire/);
  const n = mail.nouvelleCommande({ nom: 'Paul', email: 'p@x.fr', code: 'AB' });
  assert.doesNotMatch(n.html, /Une question/);
  assert.match(mail.commandeAnnulee({ nom: 'Paul' }).html, /Une question/);
  assert.strictEqual((mail.sepaRefuse({ nom: 'Paul' }).text.match(/Une question/g) || []).length, 1);
});

test('tablette remise en main propre : rien qui invite à changer d\'avis', () => {
  const m = mail.tabletteRemise({ nom: 'Marie', code: 'ABCD-1234' });
  assert.ok(m.html.includes('remise en main propre'));
  assert.ok(!m.text.includes('changer d\'avis'));
  assert.ok(!m.text.includes('60 €'));
});

test('blocs : fiche, étapes et encadré en HTML comme en texte brut', () => {
  const m = mail.colisParti({ nom: 'Julie', suivi: '12345678', lien: 'https://x/s', relais: { nom: 'Tabac', adresse: '4 rue', cp: '69003', ville: 'Lyon' }, code: 'ABCD-1234' });
  assert.match(m.html, /NUMÉRO DE SUIVI|Numéro de suivi/);
  assert.match(m.text, /Numéro de suivi : 12345678/);
  assert.match(m.text, /1\. Branchez la tablette/);
  const r = mail.retourTablette({ nom: 'Julie', avant: Date.UTC(2026, 10, 25), retractation: null, montant: 15000 });
  assert.match(r.html, /border-left:4px solid #4f46e5/);
  assert.match(r.text, /Date limite : 25 novembre 2026\. Sans retour à cette date, 150 € seront prélevés/);
});

test('aperçu dans la boîte de réception : la première vraie phrase, jamais « Bonjour »', () => {
  const m = mail.tabletteRecue({ nom: 'Paul', rembourse: 0 });
  assert.match(m.html, /<title>Nous avons bien reçu la tablette<\/title>/);
  assert.match(m.html, /display:none[^>]*>La tablette est bien revenue chez nous\. Merci !/);
});

test('nouveaux e-mails : liste d\'attente, pause, matériel non rendu, demande acceptée, installation, rappel', () => {
  const l = mail.listeAttenteConfirmee({ prenom: 'Julie', telephone: '06 12 34 56 78', desinscription: 'https://x/d' });
  assert.match(l.text, /06 12 34 56 78/);
  assert.match(l.text, /Se désinscrire des e-mails d'information : https:\/\/x\/d/);
  assert.match(l.html.replace(/<\/?span[^>]*>/g, ''), /demandé un e-mail dès qu'une tablette/);
  const p = mail.pausePrelevements({ nom: 'Julie', famille: 'Mamie Jeanne', jusqua: Date.UTC(2026, 11, 20), montant: 2990,
    prelevements: [{ le: Date.UTC(2026, 11, 12), offert: true }, { le: Date.UTC(2027, 0, 12), offert: false }] });
  assert.match(p.text, /hospitalisation de Mamie Jeanne jusqu'au 20 décembre 2026/);
  assert.match(p.text, /12 décembre 2026 : rien à payer/);
  assert.match(p.text, /12 janvier 2027 : 29,90 €/);
  assert.doesNotMatch(p.text, /Rien ne sera prélevé/);
  assert.match(mail.moisRembourse({ nom: 'Julie', famille: 'Mamie Jeanne', montant: 2990 }).text, /remboursons 29,90 €/);
  assert.match(mail.reprisePrelevements({ nom: 'Julie' }).subject, /Hospitalisation terminée/);
  const auto = mail.reprisePrelevements({ nom: 'Julie', auto: true, prochain: { le: Date.UTC(2027, 0, 12), offert: false }, montant: 2990 });
  assert.match(auto.text, /Toujours à l'hôpital \? Répondez à cet e-mail/);
  assert.match(auto.text, /12 janvier 2027/);
  assert.doesNotMatch(auto.text, /tout va bien/);
  const n = mail.materielNonRendu({ nom: 'Julie', montant: 15000, avant: Date.UTC(2026, 10, 25) });
  assert.match(n.text, /Le prélèvement de 150 € est lancé sur votre compte/);
  assert.match(mail.demandeAcceptee({ prenom: 'Anne', famille: 'Mamie Jeanne' }).subject, /Bienvenue dans la famille de Mamie Jeanne/);
  const i = mail.installationFinie({ prenom: 'Julie', famille: 'Mamie Jeanne' });
  assert.match(i.text, /1\. Envoyer une photo/);
  assert.match(mail.rappelConfirme({ nom: 'Julie', telephone: '06 12 34 56 78' }).text, /avec votre numéro 06 12 34 56 78.[\s\S]*Nous vous répondons sous 48 h, par téléphone ou par e-mail./);
});

test('tablette reçue : éléments manquants prélevés, ou prélèvement refusé', () => {
  const ok = mail.tabletteRecue({ nom: 'Julie', rembourse: 0, manquants: ['chargeur', 'câble'], montant: 1000 });
  assert.match(ok.text, /Il manquait dans le colis : chargeur, câble\. Comme prévu, le prélèvement de 10 € est lancé sur votre compte/);
  // Carte SIM : 10 € si elle n'est pas rendue, et elle reste dans la tablette (Tanguy, 09/12).
  const retourSim = mail.retourTablette({ nom: 'Julie', avant: Date.UTC(2026, 10, 25), retractation: null, montant: 15000 });
  assert.match(retourSim.text, /carte SIM 10 €/);
  assert.match(retourSim.text, /sa carte SIM reste dedans/);
  assert.match(mail.materielNonRendu({ nom: 'Julie', montant: 15000, avant: Date.UTC(2026, 10, 25) }).text, /tablette, carte SIM, chargeur, câble/);
  assert.doesNotMatch(ok.text, /^Vous n'avez plus rien à faire/m);
  const ko = mail.tabletteRecue({ nom: 'Julie', rembourse: 0, manquants: ['chargeur'], montant: 1000, echec: true });
  assert.match(ko.text, /n'a pas abouti\. Merci de répondre à cet e-mail/);
  assert.doesNotMatch(mail.tabletteRecue({ nom: 'Julie', rembourse: 0 }).text, /manquait/);
});

test('e-mails internes : lien vers la commande dans l\'admin, pied admin, budget', () => {
  const n = mail.nouvelleCommande({ nom: 'Julie', email: 'j@x.fr', code: 'AB', commande: 'sub_1', relais: { transporteur: 'mr', nom: 'Tabac', id: '1' }, delai: 'stock' });
  assert.match(n.text, /Ouvrir la commande : https:\/\/app\.mapapote\.fr\/admin\.html#commande\/sub_1/);
  assert.match(n.html, /pour Tanguy/);
  assert.doesNotMatch(n.html, /Une question/);
  const b = mail.budget({ quoi: 'coupure-ratee', montant: '310,00 €', plafond: '150 €', familles: 12, economie: '150 €', urgence: '300 €', mode: 'sans-reponse' });
  assert.match(b.subject, /n'a pas pu couper/);
  const r = mail.recapSemaine({ aFaire: 2, lignes: [['À faire', ['a', 'b']]] });
  assert.match(r.subject, /2 choses à faire/);
  assert.match(r.text, /À FAIRE\n- a\n- b/);
  const c = mail.livresComptables({ titres: ['Octobre 2026'], resume: [['Octobre 2026', ['Recettes : 1 ligne, 25,00 €']]] });
  assert.match(c.text, /#compta/);
});

test('rien ne cite une ancienne formule ni un essai gratuit', () => {
  const { scenes } = require('../outils/galerie/emails');
  // Les e-mails d'arrêt (resiliationEnregistree, resiliationAnnulee) arrivent par le fil gestion : absents ici, ignorés.
  for (const s of scenes(mail).filter((x) => x.contenu)) {
    for (const t of [s.contenu.subject, s.contenu.text]) {
      assert.doesNotMatch(t, /gratuit|90 jours|20 € par mois|30 € par mois|Belgique|Luxembourg|formule Wi-Fi/i, `${s.titre} : ${t.slice(0, 80)}`);
    }
    assert.ok(s.contenu.html.length < 60000, s.titre);
  }
});

test('Outlook et Gmail sans styles : carte de 560 px [if mso], bouton à toute épreuve, ni flex ni <div> dimensionné', () => {
  const m = mail.colisParti({ nom: 'Julie', suivi: '12345678', lien: 'https://x/s', relais: { nom: 'Tabac', adresse: '4 rue', cp: '69003', ville: 'Lyon' }, code: 'ABCD-1234' });
  assert.match(m.html, /<!--\[if mso\]><table role="presentation" width="560"/);
  assert.match(m.html, /mso-padding-alt:15px 24px"><a /);
  assert.match(m.html, /<o:PixelsPerInch>96<\/o:PixelsPerInch>/);
  assert.doesNotMatch(m.html, /display:(flex|grid)|position:/);
  assert.doesNotMatch(m.html, /<div style="width:/);
  assert.doesNotMatch(m.html, /<a href="[^"]*">/); // chaque lien a sa couleur en ligne
  for (const t of m.html.match(/<table\b[^>]*>/g)) assert.match(t, /role="presentation"/);
});

test('premier jour : allumer la tablette expliqué, pas de « décroche toute seule » trompeur', () => {
  // Audit premier jour (05/11) : la tablette décroche quand elle voit un visage, pas toute seule.
  const colis = mail.colisParti({ nom: 'Julie', suivi: '1', lien: 'https://x', relais: null, code: 'AB' });
  // Tanguy 12/11 (M9) : « bouton d'allumage (Power) », jamais « la tranche » ; personne n'a besoin d'être dans l'appli.
  assert.match(colis.text, /bouton d'allumage \(Power\)/);
  assert.doesNotMatch(colis.text, /tranche/);
  assert.match(colis.text, /Personne n'a besoin d'être dans l'appli Papote pour la brancher/);
  assert.match(colis.text, /laissez-la charger/);
  for (const m of [mail.installationFinie({ prenom: 'Julie', famille: 'Mamie Jeanne' }), mail.demandeAcceptee({ prenom: 'Anne', famille: 'Mamie Jeanne' })]) {
    assert.doesNotMatch(m.text, /décroche toute seule|n'a rien à faire/);
    assert.match(m.text, /regarde l.écran/);
  }
});

test('décès : e-mails de deuil, sans « Merci de nous avoir fait confiance », sans somme en gras, avec les photos à garder', () => {
  const le = Date.UTC(2027, 0, 5);
  const arret = mail.resiliationEnregistree({ nom: 'Paul', famille: 'Mamie Jeanne', le, tablettePretee: true, deces: true });
  assert.strictEqual(arret.subject, 'Nous pensons bien à vous');
  assert.match(arret.text, /condoléances/);
  assert.match(arret.text, /Tout télécharger/);
  assert.match(arret.text, /deux mois après l'arrêt/, 'après un décès : 60 jours pour rendre la tablette');
  const avis = mail.avantEffacement({ nom: 'Paul', famille: 'Mamie Jeanne', le, deces: true });
  assert.match(avis.text, /Tout télécharger » : tout s'enregistre/);
  assert.doesNotMatch(arret.text, /Garder mon abonnement|Merci de nous avoir/);
  const retour = mail.retourTablette({ nom: 'Paul', avant: le, retractation: null, montant: 14000, deces: true });
  assert.doesNotMatch(retour.text, /Merci de nous avoir fait confiance|seront prélevés/);
  assert.doesNotMatch(retour.html, /<b>140/);
  assert.match(retour.text, /Rien ne presse/);
  const rappel = mail.rappelRestitution({ nom: 'Paul', avant: le, lien: null, montant: 14000, deces: true });
  assert.doesNotMatch(rappel.html, /<b>140|seront prélevés/);
  // Sans décès : rien ne change.
  assert.match(mail.retourTablette({ nom: 'Paul', avant: le, retractation: null, montant: 14000 }).text, /merci de votre confiance/);
});

test('passer au SEPA : premier e-mail et relance, sans promesse impossible (10/11)', () => {
  const premier = mail.passerAuSepa({ nom: 'Julie', famille: 'Mamie Jeanne' });
  const relance = mail.passerAuSepa({ nom: 'Julie', famille: 'Mamie Jeanne', relance: true });
  assert.match(premier.subject, /Plus jamais de souci de carte/);
  assert.match(relance.subject, /rappel/);
  for (const m of [premier, relance]) {
    assert.match(m.text, /Passer au prélèvement/);
    assert.match(m.text, /IBAN/);
    assert.match(m.text, /sans engagement/);
    assert.doesNotMatch(m.text, /jamais coupée/);
    assert.match(m.html, /Mamie(&nbsp;| )Jeanne/);
  }
});

test('prélèvement proposé après un refus ou avant la fin de la carte : régler d\'abord, le RIB pour la suite (29/12)', () => {
  const refuse = mail.paiementEchoue({ nom: 'Julie', famille: 'Mamie Jeanne', pauseLe: Date.now(), carte: true }).text;
  assert.ok(refuse.indexOf('Pour régler') < refuse.indexOf('Et pour la suite'), 'régler d\'abord');
  assert.match(refuse, /Une fois ce paiement réglé/);
  assert.match(mail.papoteEnPause({ nom: 'Julie', carte: true }).text, /Et pour la suite/);
  // Payé par prélèvement, ou en deuil : jamais.
  assert.doesNotMatch(mail.paiementEchoue({ nom: 'Julie', pauseLe: Date.now() }).text, /RIB/);
  assert.doesNotMatch(mail.paiementEchoue({ nom: 'Julie', deces: true, carte: true }).text, /RIB/);
  const expire = mail.passerAuSepa({ nom: 'Julie', famille: 'Mamie Jeanne', raison: 'expire', expire: '2027-01' });
  assert.match(expire.subject, /expire fin janvier/);
  assert.match(expire.text, /Changer de carte/);
  assert.match(mail.passerAuSepa({ nom: 'Julie', raison: 'refus' }).text, /bien passé/);
});

test('e-mails de confort marqués (sans que la marque parte avec le contenu), les autres urgents', async () => {
  const confort = [
    mail.listeAttenteConfirmee({ prenom: 'Léa' }), mail.demandeAcceptee({ prenom: 'Léa', famille: 'Mamie' }),
    mail.demandeRejoindre({ prenom: 'Léa', famille: 'Mamie' }), mail.rappelConfirme({ nom: 'Léa' }), mail.relancePanier({ etape: 2 }),
  ];
  confort.forEach((c) => assert.strictEqual(mail.estConfort(c), true, c.subject));
  // « Première photo » (J+2) : de confort aussi, elle ne prend pas un des derniers e-mails du mois (relecture du 08/12).
  assert.strictEqual(mail.estConfort(mail.premierePhoto({ nom: 'Julie', proche: 'Mamie Emma', lien: 'https://app.mapapote.fr/' })), true);
  assert.ok(confort.every((c) => !Object.keys(c).includes('confort')), 'marque non énumérable');
  const urgents = [
    mail.appelSansTelephone({ nom: 'Mamie', sos: true }), mail.commandeConfirmee({ nom: 'Paul' }), mail.paiementEchoue({ nom: 'Paul' }),
    mail.colisParti({ nom: 'Paul' }), mail.invitation({ prenom: 'Paul', tablette: 'Mamie', lien: 'https://x' }), mail.alerteAdmin({ sujet: 'x' }),
  ];
  urgents.forEach((c) => assert.strictEqual(mail.estConfort(c), false, c.subject));

  // envoyer : le contrôle n'est demandé que pour le confort ; false retient l'e-mail sans erreur ; une panne le laisse partir.
  const partis = [];
  const vrai = mail.expedier;
  mail.expedier = async ({ a }) => { partis.push(a); };
  const demandes = [];
  try {
    mail.surEnvoiDeConfort(async (a) => { demandes.push(a); if (a === 'panne@x.fr') throw new Error('panne'); return false; });
    assert.strictEqual(await mail.envoyer({ a: 'confort@x.fr', contenu: confort[0] }), false);
    assert.strictEqual(await mail.envoyer({ a: 'urgent@x.fr', contenu: urgents[0] }), true);
    assert.strictEqual(await mail.envoyer({ a: 'panne@x.fr', contenu: confort[1] }), true);
    assert.deepStrictEqual(partis, ['urgent@x.fr', 'panne@x.fr']);
    assert.deepStrictEqual(demandes, ['confort@x.fr', 'panne@x.fr']);
  } finally {
    mail.expedier = vrai;
    mail.surEnvoiDeConfort(null);
  }
});

test('A13 : les CGV en PDF sont jointes à chaque confirmation de commande, et le PDF suit vitrine/cgv.html', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const crypto = require('node:crypto');
  for (const c of [mail.commandeConfirmee({ nom: 'Paul', code: 'AB-12' }), mail.commandeConfirmee({ nom: 'Paul', dejaInstallee: true }),
    mail.commandeConfirmee({ nom: 'Paul', dejaInstallee: true, reprise: true })]) {
    assert.strictEqual(c.attachments.length, 1, c.subject);
    assert.strictEqual(c.attachments[0].contentType, 'application/pdf');
    assert.match(c.attachments[0].filename, /^Conditions générales de vente Papote\.pdf$/);
    assert.match(c.text, /conditions générales de vente sont jointes/);
    assert.strictEqual(fs.readFileSync(c.attachments[0].path).subarray(0, 4).toString('latin1'), '%PDF');
  }
  assert.strictEqual(mail.estConfort(mail.commandeConfirmee({ nom: 'Paul' })), false, 'toujours urgent');
  // cgv.html changée sans refaire le PDF : rouge. Relancer : node outils/cgv-pdf/generer.js
  const page = path.join(__dirname, '..', 'vitrine', 'cgv.html');
  const empreinte = crypto.createHash('sha256').update(fs.readFileSync(page)).digest('hex');
  assert.strictEqual(fs.readFileSync(path.join(__dirname, 'documents', 'cgv.empreinte'), 'utf8').trim(), empreinte,
    'vitrine/cgv.html a changé : relancer node outils/cgv-pdf/generer.js et garder le nouveau PDF');
});

// A4 (Tanguy 12/11/2026) : désinscription sur les e-mails d'information seulement, sur mapapote.fr.
const { scenes } = require('../outils/galerie/emails');
const SCENES = scenes(mail);
const LIEN_DESINSCRIPTION = /\/desinscription|Se désinscrire/;

test('e-mails de service : jamais d\'en-tête ni de lien de désinscription', () => {
  const service = SCENES.filter((sc) => sc.contenu && !mail.MARKETING.includes(sc.fonction));
  assert.ok(service.length > 60, `${service.length} e-mails de service`);
  for (const sc of service) {
    const h = sc.contenu.headers || {};
    assert.ok(!h['List-Unsubscribe'] && !h['List-Unsubscribe-Post'], `en-tête de désinscription sur « ${sc.titre} »`);
    assert.doesNotMatch(sc.contenu.html, LIEN_DESINSCRIPTION, `lien de désinscription dans « ${sc.titre} »`);
    assert.doesNotMatch(sc.contenu.text, LIEN_DESINSCRIPTION, `lien de désinscription dans « ${sc.titre} » (texte)`);
    assert.ok(!mail.estMarketing(sc.contenu), sc.titre);
  }
  // Même si on lui passe un lien par erreur, un e-mail de service l'ignore (relance d'impayé, SOS, colis revenu…).
  for (const m of [
    mail.paiementEchoue({ nom: 'Paul', pauseLe: Date.now(), desinscription: 'https://mapapote.fr/desinscription?c=1&j=2' }),
    mail.passerAuSepa({ nom: 'Paul', relance: true, lien: 'https://x', desinscription: 'https://mapapote.fr/desinscription?c=1&j=2' }),
    mail.colisRevenu({ nom: 'Paul', rembourse: 6000, desinscription: 'https://mapapote.fr/desinscription?c=1&j=2' }),
  ]) {
    assert.strictEqual(m.headers, undefined);
    assert.doesNotMatch(m.html + m.text, LIEN_DESINSCRIPTION);
  }
});

test('e-mails d\'information : en-tête un clic et lien tout en bas, sur mapapote.fr', () => {
  const lien = mail.lienDesinscription('0123456789abcdef0123456789abcdef', 'fedcba9876543210fedcba9876543210');
  assert.strictEqual(lien, 'https://mapapote.fr/desinscription?c=0123456789abcdef0123456789abcdef&j=fedcba9876543210fedcba9876543210');
  const marketing = [
    mail.relancePanier({ etape: 1, nom: 'Paul', lien: 'https://x/c', desinscription: lien }),
    mail.relancePanier({ etape: 3, nom: 'Paul', lien: 'https://x/c', desinscription: lien }),
    mail.listeAttenteConfirmee({ prenom: 'Julie', desinscription: lien }),
    mail.lancement({ prenom: 'Julie', desinscription: lien }),
    mail.information({ objet: 'Nouvelles', message: 'Bonjour', lienDesinscription: lien }),
  ];
  for (const m of marketing) {
    assert.ok(mail.estMarketing(m), m.subject);
    assert.strictEqual(m.headers['List-Unsubscribe'], `<${lien}>`);
    assert.strictEqual(m.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
    assert.doesNotMatch(m.html + m.text, /cloudfunctions\.net/);
    // Tout en bas : plus rien d'écrit après le lien.
    const apres = m.html.slice(m.html.lastIndexOf('Se désinscrire'));
    assert.doesNotMatch(apres.replace(/<[^>]+>/g, ''), /[A-Za-zÀ-ÿ]{3,}.*\n.*[A-Za-zÀ-ÿ]{3,}/s, m.subject);
    assert.ok(m.text.trim().endsWith(lien), m.subject);
  }
  // Sans jeton (contact inconnu) : ni lien ni en-tête.
  assert.strictEqual(mail.lancement({ prenom: 'Julie' }).headers, undefined);
});

test('colis revenu : son propre e-mail, plus « la tablette ne partira pas »', () => {
  const m = mail.colisRevenu({ nom: 'Paul', rembourse: 6000 });
  assert.strictEqual(m.subject, 'Votre colis Papote nous est revenu');
  assert.match(m.text, /Votre colis n'a pas été retiré et nous est revenu\.\n\nNous vous remboursons les 60 €\.\n\nÉcrivez-nous si vous voulez un nouvel envoi\./);
  assert.doesNotMatch(m.text, /ne partira pas/);
  assert.match(mail.colisRevenu({ nom: 'Paul', rembourse: 8500 }).text, /Nous vous remboursons 85 €\./);
});

test('paiement échoué et pause : le bouton ouvre la page Abonnement de l\'appli', () => {
  assert.match(mail.paiementEchoue({ nom: 'Paul', pauseLe: Date.now() }).text, /Régler : https:\/\/app\.mapapote\.fr\/\?abonnement=1/);
  assert.match(mail.papoteEnPause({ nom: 'Paul' }).text, /Régler : https:\/\/app\.mapapote\.fr\/\?abonnement=1/);
});

test('installer : rien pour le proche âgé, l\'appli Papote pour la famille, jamais l\'un contre l\'autre', () => {
  // E-mails aux familles (les e-mails internes citent le chat du site tel quel).
  for (const sc of SCENES.filter((x) => x.contenu && !/internes/.test(x.groupe))) {
    const t = sc.contenu.text;
    assert.doesNotMatch(t, /Chacun installe|vous n'avez rien à installer|^Rien à installer/m, sc.titre);
    for (const ligne of t.split('\n').filter((l) => /rien à installer/i.test(l))) {
      assert.match(ligne, /Votre proche n'a rien à installer|n'a rien à installer/, `${sc.titre} : « ${ligne} »`);
    }
  }
  assert.match(mail.installationFinie({ prenom: 'Julie', famille: 'Mamie' }).text, /Chacun reçoit un lien et utilise l'appli Papote sur son téléphone/);
});

test('résiliation par un responsable qui ne paie pas : le payeur sait qui l\'a demandée, le responsable a sa copie', () => {
  const le = Date.UTC(2027, 0, 5);
  const payeur = mail.resiliationEnregistree({ nom: 'Julie Martin', famille: 'Mamie Jeanne', le, tablettePretee: true, par: 'Paul' });
  assert.strictEqual(payeur.subject, 'Votre résiliation Papote est enregistrée');
  assert.match(payeur.text, /Paul, responsable de la famille, a demandé dans l'appli la résiliation de l'abonnement Papote de Mamie Jeanne/);
  assert.match(payeur.text, /Garder mon abonnement/);
  assert.match(payeur.text, /mode d'emploi par e-mail à cette adresse/);
  const copie = mail.resiliationEnregistree({ nom: 'Paul', famille: 'Mamie Jeanne', le, tablettePretee: true, copie: true, payeur: 'Julie Martin' });
  assert.strictEqual(copie.subject, 'Votre résiliation Papote est enregistrée');
  assert.match(copie.text, /Bonjour Paul/);
  assert.match(copie.text, /L'abonnement Papote de Mamie Jeanne s'arrête le 5 janvier 2027/);
  assert.match(copie.text, /Julie Martin, qui paie l'abonnement, reçoit aussi un e-mail/);
  assert.match(copie.text, /mode d'emploi par e-mail à la personne qui paie l'abonnement/);
  // Sans « par » : le texte d'avant.
  assert.match(mail.resiliationEnregistree({ nom: 'Julie', famille: 'Mamie Jeanne', le, tablettePretee: false }).text, /L'abonnement Papote de Mamie Jeanne s'arrête le 5 janvier 2027/);
  const garde = mail.resiliationAnnulee({ nom: 'Julie Martin', famille: 'Mamie Jeanne', par: 'Paul' });
  assert.match(garde.text, /Paul, responsable de la famille, a annulé dans l'appli la résiliation/);
  const gardeCopie = mail.resiliationAnnulee({ nom: 'Paul', famille: 'Mamie Jeanne', copie: true, payeur: null });
  assert.match(gardeCopie.text, /La personne qui paie l'abonnement reçoit aussi un e-mail/);
  const deuil = mail.resiliationEnregistree({ nom: 'Paul', famille: 'Mamie Jeanne', le, tablettePretee: true, deces: true, copie: true, payeur: 'Julie Martin' });
  assert.match(deuil.text, /condoléances/);
  assert.match(deuil.text, /Julie Martin, qui paie l'abonnement, reçoit aussi un e-mail/);
  assert.match(deuil.text, /mode d'emploi à la personne qui paie l'abonnement/);
  assert.doesNotMatch(deuil.text, /plus aucune nouvelle/);
  for (const m of [payeur, copie, garde, gardeCopie, deuil]) assert.doesNotMatch(`${m.subject} ${m.text}`, /undefined|null/);
});

test('invitation : l\'e-mail dit qu\'elle est valable 30 jours (firestore.rules, Tanguy 20/11)', () => {
  const m = mail.invitation({ prenom: 'Julie', tablette: 'Mamie Emma', lien: 'https://x', email: 'paul@exemple.fr' });
  assert.match(m.html, /valable 30 jours/);
  assert.match(m.text, /valable 30 jours/);
  assert.match(m.text, /Connectez-vous avec cette adresse e-mail : paul@exemple\.fr/);
});

test('invitation à connexion directe : deux étapes, plus de « Connectez-vous » (Tanguy 03/12)', () => {
  const m = mail.invitation({ prenom: 'Julie', tablette: 'Mamie Emma', lien: 'https://x', email: 'paul@exemple.fr', direct: true });
  assert.match(m.text, /1\. Touchez le bouton « Rejoindre la famille » ci-dessous\.\n/);
  // Rien sur la connexion, l'adresse ou le mot de passe (Tanguy, 03/12 : « trop d'info, c'est stressant »).
  assert.doesNotMatch(m.text, /Connectez-vous avec|connecté|mot de passe|paul@exemple\.fr/);
  assert.match(m.text, /valable 30 jours/);
});

// Vérification iPhone du 02/12 (Mail iOS, Gmail, Mail Orange, Outlook à 320 et 375 px).
test('iPhone : un mot trop long reçoit des points de coupure <wbr>, sans rien changer au texte copié', () => {
  const { html, text } = mail.demandeRejoindre({ prenom: 'Anne', email: 'anne.durand@gmail.com', famille: 'Mamie Jeanne' });
  assert.match(html, /anne\.<wbr>durand@<wbr>gmail\.<wbr>com/);
  assert.match(text, /anne\.durand@gmail\.com/);
  assert.doesNotMatch(text, /wbr/);
  // Un mot ordinaire, un prix ou un prénom composé ne sont jamais touchés.
  const court = mail.commandeConfirmee({ nom: 'Marie-Bénédicte', code: 'ABCD-1234' }).html;
  assert.doesNotMatch(court, /<wbr>/);
  // Sans séparateur : une coupure au moins tous les 12 caractères, jamais au milieu d'une entité HTML.
  const long = mail.alerteAdmin({ titre: 'Erreur', detail: ['A&B' + 'x'.repeat(40)] }).html;
  assert.match(long, /A&amp;Bxxxxxxxxx<wbr>x{12}<wbr>/);
  assert.doesNotMatch(long, /&[a-z]*<wbr>[a-z]*;/);
});

test('iPhone : marges étroites écrites dans les balises (messageries qui retirent <style>), larges au-delà de 480 px', () => {
  const { html } = mail.colisParti({ nom: 'Julie', suivi: '12345678', lien: 'https://exemple.fr', relais: null });
  const sansStyle = html.replace(/<style>[\s\S]*?<\/style>/g, '');
  assert.match(sansStyle, /class="enveloppe" style="padding:16px 10px 24px"/);
  assert.match(sansStyle, /class="carte" style="[^"]*padding:22px 18px;/);
  assert.match(html, /@media \(min-width: 481px\) \{\s*\.enveloppe \{ padding:28px 16px 32px !important; \}\s*\.carte \{ padding:30px 28px 24px !important;/);
  // La fiche ne peut pas s'élargir au-delà de la carte.
  assert.match(html, /style="width:100%;margin:2px 0 20px;[^"]*table-layout:fixed"/);
});

test('Postmark (07/12) : jeton pour identifiant, aucun suivi, e-mails de service et annonces dans leur flux', () => {
  const jeton = 'jeton-de-test';
  // Brevo : rien ne change.
  const b = mail.reglagesEnvoi('smtp-relay.brevo.com:587:id@smtp-brevo.com', 'cle', 'contact@mapapote.fr', { subject: 's' });
  assert.deepStrictEqual([b.hote, b.port, b.utilisateur], ['smtp-relay.brevo.com', 587, 'id@smtp-brevo.com']);
  assert.ok(!b.contenu.headers);
  // E-mail de service.
  const s = mail.reglagesEnvoi('smtp.postmarkapp.com:587', jeton, 'contact@mapapote.fr', mail.lienConnexion({ email: 'a@b.fr', lien: 'https://app.mapapote.fr/x' }));
  assert.deepStrictEqual([s.hote, s.port, s.utilisateur], ['smtp.postmarkapp.com', 587, jeton]);
  assert.strictEqual(s.contenu.headers['X-PM-Message-Stream'], 'outbound');
  assert.strictEqual(s.contenu.headers['X-PM-TrackOpens'], 'false');
  assert.strictEqual(s.contenu.headers['X-PM-TrackLinks'], 'None');
  assert.ok(s.contenu.html && s.contenu.subject);
  // E-mail d'information (lien de désinscription) : flux d'annonces, l'en-tête de désinscription est laissé à Postmark.
  const info = { subject: 'x', html: '<p>x</p>', text: 'x', headers: { 'List-Unsubscribe': '<https://mapapote.fr/desinscription>', 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } };
  const n = mail.reglagesEnvoi('smtp.postmarkapp.com:587', jeton, 'contact@mapapote.fr', info);
  assert.strictEqual(n.hote, 'smtp-broadcasts.postmarkapp.com');
  assert.strictEqual(n.contenu.headers['X-PM-Message-Stream'], 'broadcast');
  assert.ok(!n.contenu.headers['List-Unsubscribe'] && !n.contenu.headers['List-Unsubscribe-Post']);
  assert.strictEqual(n.contenu.headers['X-PM-TrackLinks'], 'None');
  assert.ok(info.headers['List-Unsubscribe'], 'le contenu d\'origine n\'est pas modifié');
});

test('aperçu caché sans bourrage de caractères invisibles (Outlook, 07/12)', () => {
  const m = mail.lienConnexion({ email: 'a@b.fr', lien: 'https://app.mapapote.fr/x' });
  assert.ok(!/&#847;|&zwnj;/.test(m.html));
});

test('boutons qui parlent d\'un écran précis : le lien donné ouvre cet écran, sinon l\'accueil de l\'appli (Tanguy, 07/12)', () => {
  const membres = 'https://app.mapapote.fr/?famille=f1&voir=membres';
  const photos = 'https://app.mapapote.fr/?famille=f1&voir=photos';
  const bouton = (c) => /<a href="([^"]+)"[^>]*>(?:\s|<[^>]+>)*Ouvrir l(?:'|&#39;|’)appli Papote/.exec(c.html)?.[1];
  assert.strictEqual(bouton(mail.demandeRejoindre({ prenom: 'Anne', famille: 'Mamie Jeanne', lien: membres })), membres.replace('&', '&amp;'));
  assert.strictEqual(bouton(mail.demandeRejoindre({ prenom: 'Anne', famille: 'Mamie Jeanne' })), 'https://app.mapapote.fr');
  const le = Date.UTC(2027, 0, 15);
  assert.strictEqual(bouton(mail.avantEffacement({ nom: 'Paul', famille: 'Mamie Jeanne', le, lien: photos })), photos.replace('&', '&amp;'));
  assert.strictEqual(bouton(mail.avantEffacement({ nom: 'Paul', famille: 'Mamie Jeanne', le })), 'https://app.mapapote.fr');
  // Les expéditeurs donnent bien ce lien.
  const fs = require('node:fs');
  assert.match(fs.readFileSync(require.resolve('./index.js'), 'utf8'), /mail\.demandeRejoindre\(\{[^\n]*&voir=membres/);
  assert.match(fs.readFileSync(require.resolve('./purge.js'), 'utf8'), /&voir=photos/);
});

// Couverture chez le proche dans l'e-mail « Nouvelle commande » (Tanguy, 09/12) : Orange et Bouygues, carte à mettre.
test('nouvelleCommande : l\'adresse du proche et la carte SIM à mettre, rien d\'autre sur la 4G (Tanguy, 29/12)', () => {
  const base = { nom: 'Julie', email: 'j@x.fr', code: 'AB', commande: 'sub_1' };
  const html = (sim) => mail.nouvelleCommande({ ...base, proche: { adresse: 'Le Bourg, Accons', couverture4g: 'TBC', ...(sim === undefined ? {} : { sim }) } }).text;
  assert.match(html({ reseau: 'bouygues', carte: 'Bouygues' }), /Le Bourg, Accons\nCarte SIM à mettre : Bouygues\n/);
  assert.match(html({ reseau: 'free', carte: 'Free' }), /Carte SIM à mettre : Free\n/);
  assert.match(html(null), /Le Bourg, Accons\nRéseau à vérifier\n/);
  assert.match(html(undefined), /Réseau à vérifier/);
  assert.doesNotMatch(html(null), /ARCEP|Orange|Sosh/);
  // Offre sur la box : l'e-mail disait « PAS de carte SIM » puis « Carte SIM à mettre : Bouygues » (30/12).
  const box = mail.nouvelleCommande({ ...base, formule: 'wifi', proche: { adresse: 'Le Bourg, Accons', couverture4g: 'TBC', sim: { reseau: 'bouygues', carte: 'Bouygues' } } }).text;
  assert.match(box, /PAS de carte SIM/);
  assert.match(box, /Le Bourg, Accons/);
  assert.doesNotMatch(box, /Carte SIM à mettre|Réseau à vérifier/);
  // Depuis le 30/12, la box ne demande plus la ville : seul le nom arrive.
  assert.doesNotMatch(mail.nouvelleCommande({ ...base, formule: 'wifi', proche: { nom: 'Mamie Emma' } }).text, /Chez le proche|undefined/);
});

// Relecture de tous les e-mails comme un vrai proche (10/12) : un essai par type de défaut trouvé.
test('texte juste par rapport à l\'appli : SEPA, la carte « Plus jamais de souci de carte » (plus d\'encart doré)', () => {
  for (const relance of [false, true]) {
    const t = mail.passerAuSepa({ nom: 'Julie', famille: 'Mamie Jeanne', relance }).text;
    assert.doesNotMatch(t, /doré/);
    assert.match(t, /la carte « Plus jamais de souci de carte » est en haut de l'accueil/);
  }
});

test('lisible : jamais deux « : » dans une même ligne de fiche (offre du panier et du lancement)', () => {
  const des = 'https://mapapote.fr/desinscription?c=1';
  for (const m of [mail.relancePanier({ etape: 1, nom: 'Julie', lien: 'https://x', desinscription: des }), mail.lancement({ prenom: 'Julie', desinscription: des })]) {
    const ligne = m.text.split('\n').find((l) => l.startsWith('Changer d\'avis'));
    assert.strictEqual(ligne, 'Changer d\'avis : jusqu\'à 30 jours après la réception, rien à payer et les 60 € remboursés');
  }
});

test('colis livré à l\'adresse : jamais « au point relais »', () => {
  const adresse = mail.colisParti({ nom: 'Julie', suivi: '1', lien: 'https://x', relais: null });
  assert.doesNotMatch(adresse.text, /point relais/i);
  assert.match(adresse.text, /livrée à l'adresse indiquée à la commande/);
  const relais = mail.colisParti({ nom: 'Julie', suivi: '1', lien: 'https://x', relais: { transporteur: 'mondial-relay', nom: 'Tabac', adresse: '4 rue', cp: '69003', ville: 'Lyon' } });
  assert.match(relais.text, /Mondial Relay vous prévient dès qu'elle est au point relais/);
});

test('lien direct : l\'appli citée dans « colis en route » a son lien, en HTML et en texte brut', () => {
  const m = mail.colisParti({ nom: 'Julie', suivi: '1', lien: 'https://suivi', relais: null });
  assert.match(m.html, /<a href="https:\/\/app\.mapapote\.fr"[^>]*>ouvrir l'appli Papote<\/a>/);
  assert.match(m.text, /Vous pouvez déjà inviter vos proches : https:\/\/app\.mapapote\.fr/);
  assert.match(m.html, /href="https:\/\/suivi"/, 'le bouton suit toujours le colis');
});

// ---------- 3e relecture comme un vrai proche (10/12) : chaque e-mail dans son état réel ----------

test('deuil : aucun accord qui suppose un homme ou une femme (« quand vous serez prêt »)', () => {
  const T = Date.parse('2026-12-20T10:00:00+01:00');
  const m = mail.retourTablette({ nom: 'Julie', avant: T, montant: 15000, deces: true });
  assert.strictEqual(m.subject, 'La tablette Papote, à votre rythme');
  for (const x of [m, mail.rappelRestitution({ nom: 'Julie', avant: T, montant: 15000, deces: true }),
    mail.resiliationEnregistree({ nom: 'Julie', famille: 'Mamie Jeanne', le: T, tablettePretee: true, deces: true })]) {
    assert.doesNotMatch(x.subject + x.text, /serez prêt|êtes prêt|seul\(e\)/);
  }
});

test('deuil : on ne promet plus « aucune nouvelle » alors que le retour et l\'avis des photos suivent', () => {
  const T = Date.parse('2026-12-20T10:00:00+01:00');
  const avec = mail.resiliationEnregistree({ nom: 'Julie', famille: 'Mamie Jeanne', le: T, tablettePretee: true, deces: true }).text;
  assert.doesNotMatch(avec, /aucune nouvelle/);
  assert.match(avec, /Nous ne vous écrirons plus que pour le retour de la tablette, puis une fois, un mois avant l'effacement des photos\./);
  const sans = mail.resiliationEnregistree({ nom: 'Julie', famille: 'Mamie Jeanne', le: T, tablettePretee: false, deces: true }).text;
  assert.match(sans, /plus qu'une fois, un mois avant l'effacement des photos/);
  const copie = mail.resiliationEnregistree({ nom: 'Thomas', famille: 'Mamie Jeanne', le: T, tablettePretee: true, deces: true, copie: true, payeur: 'Julie' }).text;
  assert.match(copie, /Julie, qui paie l'abonnement, reçoit aussi un e-mail/);
});

test('deuil : un élément manquant prélevé, sans « Comme prévu »', () => {
  const d = mail.tabletteRecue({ nom: 'Julie', manquants: ['chargeur'], montant: 1000, deces: true }).text;
  assert.doesNotMatch(d, /Comme prévu/);
  assert.match(d, /Le prélèvement de 10 € prévu pour cela est lancé\./);
  assert.match(mail.tabletteRecue({ nom: 'Julie', manquants: ['chargeur'], montant: 1000 }).text, /Comme prévu, le prélèvement de 10 € est lancé sur votre compte/);
});

test('payeur remplacé : les mots de l\'appli, et l\'assistant plutôt qu\'« écrivez-nous »', () => {
  assert.match(mail.payeurConfirme({ nom: 'Thomas', famille: 'Mamie Jeanne' }).text, /Vous devenez responsable principal de la famille\./);
  assert.match(mail.payeurConfirme({ nom: 'Thomas', famille: 'Mamie Jeanne', code: 'K7PM-3XTR' }).text, /numéro de commande : K7PM-3XTR/);
  assert.match(mail.payeurChange({ nom: 'Thomas', famille: 'Mamie Jeanne', code: 'K7PM-3XTR' }).text, /à votre nom[\s\S]*numéro de commande : K7PM-3XTR/);
  const r = mail.payeurRemplace({ nom: 'Julie', famille: 'Mamie Jeanne', par: 'Thomas' }).text;
  assert.doesNotMatch(r, /écrivez-nous|rubrique/);
  assert.match(r, /posez la question à notre assistant : bouton « Aide », en bas de l'appli/);
});

test('accords neutres : « demandé un e-mail », plus « demandé à être prévenu »', () => {
  const des = 'https://mapapote.fr/desinscription?c=1';
  for (const m of [mail.listeAttenteConfirmee({ prenom: 'Julie', desinscription: des }), mail.lancement({ prenom: 'Julie', desinscription: des })]) {
    assert.doesNotMatch(m.text + m.html, /être prévenu/);
    assert.match(m.text, /vous avez demandé un e-mail dès qu'une tablette Papote est disponible/);
  }
});

test('lien de connexion : le lien de secours dit « me connecter », et le texte brut n\'a pas de phrase sans lien', () => {
  const m = mail.lienConnexion({ lien: 'https://app.mapapote.fr/?lien=1' });
  assert.match(m.html, />me connecter à Papote<\/a>/);
  assert.doesNotMatch(m.text, /Touchez ce lien/);
  assert.match(m.text, /Ce lien marche une seule fois, pendant 1 heure\./);
});

test('demande acceptée sans nom de proche choisi : « Bienvenue dans la famille sur Papote »', () => {
  assert.strictEqual(mail.demandeAcceptee({ prenom: 'Anne' }).subject, 'Bienvenue dans la famille sur Papote');
  assert.strictEqual(mail.demandeAcceptee({ prenom: 'Anne', famille: 'Anne-Marie' }).subject, 'Bienvenue dans la famille d\'Anne-Marie');
});

test('deuil : jamais « Vous n\'avez rien d\'autre à faire » (la tablette est encore à renvoyer, Tanguy 10/12)', () => {
  const T = Date.parse('2026-12-20T10:00:00+01:00');
  for (const tablettePretee of [true, false]) {
    const t = mail.resiliationEnregistree({ nom: 'Julie', famille: 'Mamie Jeanne', le: T, tablettePretee, deces: true }).text;
    assert.doesNotMatch(t, /rien d'autre à faire/);
    assert.match(t, /Pour l'abonnement, aucune démarche ni justificatif : il s'arrête le 20 décembre 2026\./);
  }
});

test('4e relecture (10/12) : retour annulé dit ; expéditeur « Papote admin »', () => {
  assert.match(mail.resiliationAnnulee({ nom: 'Julie', retourAnnule: true }).text, /retour de la tablette est annulé/);
  assert.doesNotMatch(mail.resiliationAnnulee({ nom: 'Julie' }).text, /retour de la tablette/);
  assert.strictEqual(mail.alerteAdmin({ titre: 'x', detail: ['y'] }).interne, true);
  assert.strictEqual(mail.resiliationAnnulee({ nom: 'Julie' }).interne, undefined);
  assert.ok(!Object.keys(mail.alerteAdmin({ titre: 'x', detail: ['y'] })).includes('interne'), 'jamais passé tel quel à nodemailer');
});

test('4e relecture (10/12) : étiquette d\'une tablette cassée déjà remplacée : l\'ancienne tablette revient, pas « Gardez la tablette »', () => {
  const t = mail.etiquetteRetour({ nom: 'Julie', lien: 'https://x', cassee: true }).text;
  assert.match(t, /l'ancienne tablette, celle qui est cassée/);
  assert.doesNotMatch(t, /Gardez la tablette|élément à remplacer/);
});

// Gmail rangeait « La tablette ne répond plus » dans Promotions (Tanguy, 09/12) : une alerte de service ne doit rien
// avoir d'une lettre d'information (ni désinscription, ni « Vous recevez cet e-mail… », ni slogan, ni lien du site en pied).
test('alertes aux familles : e-mail de service, rien d\'une lettre d\'information', () => {
  const alertes = [
    mail.alerteProche({ titre: 'La tablette de Mamie Emma ne répond plus', texte: 'Est-elle branchée et connectée au Wi-Fi ?', prenom: 'Julie' }),
    mail.appelSansTelephone({ nom: 'Mamie Emma', sos: true, lien: 'https://app.mapapote.fr/' }),
    mail.telephoneNeSonnePlus({ prenom: 'Julie', nom: 'Mamie Emma', email: 'julie@exemple.fr' }),
    mail.sosSansProche({ nom: 'Mamie Emma', lien: 'https://app.mapapote.fr/' }),
    mail.forfaitPresqueEpuise({ nom: 'Mamie Emma', type: 'reduit', fin: Date.UTC(2026, 11, 13) }),
  ];
  for (const c of alertes) {
    assert.strictEqual(c.headers, undefined, c.subject);
    assert.doesNotMatch(`${c.html}\n${c.text}`, /Vous recevez cet e-mail|la tablette qui relie les familles|désinscri/i, c.subject);
    assert.match(c.html, /Message de service de Papote/, c.subject);
    assert.ok(!/href="https:\/\/mapapote\.fr"/.test(c.html), c.subject);
    const r = mail.reglagesEnvoi('smtp.postmarkapp.com:587', 'jeton', 'contact@mapapote.fr', c);
    assert.strictEqual(r.hote, 'smtp.postmarkapp.com');
    assert.strictEqual(r.contenu.headers['X-PM-Message-Stream'], 'outbound');
  }
  assert.match(alertes[0].text, /^La tablette de Mamie Emma ne répond plus\n\nBonjour Julie,/);
  assert.match(mail.alerteProche({ titre: 'T', texte: 'Un mot.' }).text, /\nBonjour,\n/);
});

test('rappel de jumelage : le point relais seulement pour un colis en point relais', () => {
  const texte = (ou) => mail.rappelJumelage({ nom: 'Julie', numero: 1, code: 'ABCD-1234', ou }).text;
  assert.match(texte('relais'), /arrive au point relais ou vous y attend déjà : le suivi du colis vous le dit/);
  assert.match(texte(undefined), /arrive au point relais/);
  for (const numero of [1, 2]) {
    assert.match(mail.rappelJumelage({ nom: 'Julie', numero, attend: true }).text, /branchée\. Elle vous attend au point relais\./);
    assert.doesNotMatch(mail.rappelJumelage({ nom: 'Julie', numero, attend: true, recue: true }).text, /point relais/);
  }
  assert.match(texte('adresse'), /Elle devrait être arrivée\. Trois gestes/);
  assert.doesNotMatch(texte('adresse'), /point relais/);
  assert.doesNotMatch(texte('main-propre'), /point relais|devrait être arrivée/);
  assert.match(texte('main-propre'), /pas encore branchée\. Trois gestes/);
});

test('bilan du chat d\'aide : une rubrique du récap du lundi, plus un e-mail à part (09/12)', () => {
  const [titre, items] = mail.bilanSupport({ questions: 14, rappels: 1, sansReponse: ['Et en EHPAD ?'], ia: { dollars: 2, reponses: 10, partCache: 0.5 } });
  assert.strictEqual(titre, 'Chat d\'aide');
  assert.strictEqual(items[0], '14 questions, 1 demande de rappel');
  assert.match(items[1], /0,20 \$ par réponse, 50 % relu/);
  assert.strictEqual(items.at(-1), '« Et en EHPAD ? »');
  assert.deepStrictEqual(mail.bilanSupport({ questions: 1, rappels: 0, sansReponse: [] })[1], ['1 question, 0 demande de rappel', 'Le chat a su répondre à tout.']);
  assert.match(mail.recapSemaine({ aFaire: 0, lignes: [mail.bilanSupport({ questions: 1, rappels: 0, sansReponse: [] })] }).html, /Chat d(&#39;|')aide/);
});

test('« Bienvenue dans la famille » selon le moment (3e passe, 10/12)', () => {
  const m = require('./mail');
  const texte = (moment) => m.sansBalises(m.demandeAcceptee({ prenom: 'Léa', famille: 'Mamie Emma', moment }).html);
  assert.match(texte(null), /appeler en vidéo/);
  assert.doesNotMatch(texte('arrete'), /envoyer|appeler/i, 'abonnement arrêté ou deuil : rien ne part vers la tablette');
  assert.match(texte('attente'), /dès son arrivée/);
});

test('invitation après un décès déclaré : plus de « envoyer des photos » ni « l\'appeler en vidéo » (6e passe, 10/12)', () => {
  const m = mail.invitation({ prenom: 'Julie', tablette: 'Mamie Emma', lien: 'https://x', email: 'paul@exemple.fr', direct: true, deces: true });
  assert.match(m.text, /retrouver les photos, les vidéos et les messages partagés avec Mamie Emma/);
  assert.doesNotMatch(`${m.subject} ${m.text}`, /appeler en vidéo|envoyer des photos/);
  const avant = mail.invitation({ prenom: 'Julie', tablette: 'Mamie Emma', lien: 'https://x', email: 'paul@exemple.fr', direct: true });
  assert.match(avant.text, /envoyer des photos et des messages à Mamie Emma et l'appeler en vidéo/);
});

test('colis perdu par Mondial Relay : e-mail court, rien à faire, rien facturé (Tanguy, 10/12)', () => {
  const m = mail.colisPerdu({ nom: 'Paul' });
  assert.match(m.text, /Mondial Relay a perdu votre colis/);
  assert.match(m.text, /une autre tablette/);
  assert.match(m.text, /rien ne vous est facturé/);
});

test('code promo : la confirmation dit ce qui est réglé et ce qui vient ensuite, l\'e-mail à Papote donne le code', () => {
  const offert = mail.commandeConfirmee({ nom: 'Paul', code: 'AB-12', codePromo: { code: 'MAMIE2', pourcent: 100, duree: 'forever' }, payeAujourdhui: 0 });
  assert.match(offert.text, /Réglé : rien \(code promo\)/);
  assert.match(offert.text, /Ensuite : rien non plus : votre code promo couvre aussi l'abonnement/);
  assert.doesNotMatch(offert.text, /60 €|29,90 €/);
  const trois = mail.commandeConfirmee({ nom: 'Paul', codePromo: { code: 'AMI', pourcent: 100, duree: 'repeating', mois: 3 }, payeAujourdhui: 0 });
  assert.match(trois.text, /Ensuite : rien à payer jusqu'au \d.* \d{4}, puis 29,90 € par mois/);
  const moitie = mail.commandeConfirmee({ nom: 'Paul', codePromo: { code: 'COLLAB', pourcent: 50, duree: 'once' }, payeAujourdhui: 3000 });
  assert.match(moitie.text, /Réglé : 30,00 € de mise en service \(code promo déduit\)|Réglé : 30 € de mise en service \(code promo déduit\)/);
  assert.match(moitie.text, /Ensuite : 29,90 € par mois, tout compris/);
  const installee = mail.commandeConfirmee({ nom: 'Paul', dejaInstallee: true, codePromo: { code: 'MAMIE2', pourcent: 100, duree: 'forever' }, payeAujourdhui: 0 });
  assert.doesNotMatch(installee.text, /Premier mois/);
  const sans = mail.commandeConfirmee({ nom: 'Paul' });
  assert.match(sans.text, /Réglé : 60 € de mise en service/);
  const papote = mail.nouvelleCommande({ nom: 'Paul', code: 'AB-12', codePromo: { code: 'MAMIE2', pourcent: 100, duree: 'forever' } });
  assert.match(papote.text, /Code promo : MAMIE2 : 100 % pour toujours/);
  assert.doesNotMatch(mail.nouvelleCommande({ nom: 'Paul' }).text, /Code promo/);
});

test('matériel offert (montant 0) : les e-mails de retour ne parlent d\'aucun prélèvement', () => {
  const avant = Date.UTC(2027, 1, 1);
  const textes = [
    mail.rappelRestitution({ nom: 'Paul', avant, montant: 0 }), mail.rappelRestitution({ nom: 'Paul', avant, montant: 0, deces: true }),
    mail.retourTablette({ nom: 'Paul', avant, montant: 0 }), mail.retourTablette({ nom: 'Paul', avant, montant: 0, deces: true }),
    mail.resiliationEnregistree({ nom: 'Paul', le: avant, impaye: true, tablettePretee: true, montant: 0 }),
  ].map((m) => m.text);
  for (const t of textes) assert.doesNotMatch(t, /seront prélevés|serait facturé|0,00|\b0 €/, t);
  assert.match(mail.rappelRestitution({ nom: 'Paul', avant, montant: 15000 }).text, /150 € seront prélevés/);
});

test('« Tablette reçue » après un changement d\'avis : l\'élément manquant est retiré du remboursement, jamais « prélevé »', () => {
  const m = mail.tabletteRecue({ nom: 'Julie', rembourse: 5000, manquants: ['chargeur', 'câble'], montant: 1000, retenue: 1000 }).text;
  assert.match(m, /Comme prévu, 10\s€ sont retirés de votre remboursement/);
  assert.match(m, /rembourser 50\s€/);
  assert.doesNotMatch(m, /prélevés sur votre compte/);
  const reste = mail.tabletteRecue({ nom: 'Julie', rembourse: 0, manquants: ['tablette'], montant: 13000, retenue: 6000 }).text;
  assert.match(reste, /60\s€ sont retirés de votre remboursement\. Le prélèvement du reste \(70\s€\) est lancé/);
});

test('Premier prélèvement refusé, tablette déjà chez le proche : pas de « ne pas envoyer », l\'abonnement se reprend dans l\'appli', () => {
  const client = mail.sepaRefuse({ nom: 'Julie', installee: true }).text;
  assert.match(client, /l'abonnement est arrêté et rien ne vous a été prélevé/);
  assert.match(client, /reprenez l'abonnement dans l'appli/);
  assert.doesNotMatch(mail.sepaRefuse({ nom: 'Julie', email: 'j@exemple.fr', papote: true, installee: true }).text, /Ne pas envoyer la tablette/);
});

test('retour de la tablette après un changement de payeur : jamais « votre compte » quand c\'est celui d\'un autre', () => {
  const avant = Date.UTC(2027, 0, 20);
  const compte = { change: true, chez: 'Paul <b>' };
  const annulee = mail.retourTablette({ nom: 'Léa', avant, retractation: 6000, montant: 15000, compte });
  assert.match(annulee.text, /nous remboursons 60 € sur le moyen de paiement qui a servi\./);
  assert.match(mail.retourTablette({ nom: 'Léa', avant, retractation: null, montant: 15000, compte }).text, /150 € seront prélevés sur le moyen de paiement enregistré\./);
  assert.match(mail.tabletteRecue({ nom: 'Léa', rembourse: 6000, manquants: [], montant: 0, compte }).text, /Nous venons de rembourser 60 € : la somme revient sur le moyen de paiement qui a servi sous 5 à 10 jours/);
  const preleve = mail.materielNonRendu({ nom: 'Léa', avant, montant: 15000, compte });
  assert.match(preleve.text, /Le prélèvement de 150 € est lancé chez Paul/);
  assert.match(preleve.html, /chez Paul &lt;b&gt;/);
  // Carte ajoutée depuis : ce qui est dû est bien pris chez elle, ce qui est rendu revient à celui qui avait payé.
  const apres = { change: true, chez: null };
  assert.match(mail.materielNonRendu({ nom: 'Léa', avant, montant: 15000, compte: apres }).text, /sur votre compte/);
  assert.match(mail.retourTablette({ nom: 'Léa', avant, retractation: 6000, montant: 15000, compte: apres }).text, /moyen de paiement qui a servi/);
  assert.match(mail.retourTablette({ nom: 'Léa', avant, retractation: 6000, montant: 15000 }).text, /nous vous remboursons 60 € sur votre compte\./);
});

test('commande sur la box : Tanguy lit qu\'il ne faut ni carte SIM ni ligne, le client relancé voit 19,90 €', () => {
  const texteDe = (m) => JSON.stringify(m);
  const box = texteDe(mail.nouvelleCommande({ nom: 'Marie Dupont', email: 'marie@exemple.fr', code: 'PAP-1', formule: 'wifi' }));
  assert.match(box, /PAS de carte SIM, aucune ligne à ouvrir/);
  assert.ok(!/Ligne SIM à ouvrir/.test(box));
  const sim = texteDe(mail.nouvelleCommande({ nom: 'Marie Dupont', email: 'marie@exemple.fr', code: 'PAP-1', formule: 'sim' }));
  assert.match(sim, /Ligne SIM à ouvrir pour cette commande/);
  const relance = texteDe(mail.relancePanier({ etape: 1, nom: 'Marie', formule: 'wifi', lien: 'https://mapapote.fr/x' }));
  assert.match(relance, /19,90 € par mois/);
  assert.ok(!/29,90/.test(relance));
  assert.match(texteDe(mail.relancePanier({ etape: 1, nom: 'Marie', formule: 'sim', lien: 'https://mapapote.fr/x' })), /29,90 € par mois/);
});

test('formule box : la confirmation de commande, avec ou sans code promo, dit 19,90 €, jamais 29,90 €', () => {
  const t = (m) => `${m.subject || ''} ${m.html} ${m.text}`;
  const base = { nom: 'Marie', code: 'PAP-1', relais: null };
  const cas = [
    mail.commandeConfirmee({ ...base, formule: 'wifi' }),
    mail.commandeConfirmee({ ...base, formule: 'wifi', dejaInstallee: true }),
    mail.commandeConfirmee({ ...base, formule: 'wifi', codePromo: { duree: 'repeating', mois: 3, pourcent: 100 }, payeAujourdhui: 6000 }),
    mail.commandeConfirmee({ ...base, formule: 'wifi', codePromo: { duree: 'forever', pourcent: 20 }, payeAujourdhui: 6000 }),
    mail.relancePanier({ etape: 3, nom: 'Marie', formule: 'wifi', lien: 'https://mapapote.fr/x' }),
  ];
  for (const m of cas) {
    assert.match(t(m), /19,90(&nbsp;|\s)€/, `19,90 € absent : ${m.subject}`);
    assert.ok(!/29,90/.test(t(m)), `29,90 € annoncé à une commande sur la box : ${m.subject}`);
    assert.ok(!/carte SIM incluse/.test(t(m)), `carte SIM annoncée à une commande sur la box : ${m.subject}`);
  }
  // Offre avec carte SIM, ou formule absente (commandes d'avant) : rien ne change.
  for (const formule of ['sim', undefined]) {
    assert.match(t(mail.commandeConfirmee({ ...base, formule })), /29,90(&nbsp;|\s)€ par mois/);
  }
});

// Passe « vrai client » du 24/12 : sur la box, la tablette demande le Wi-Fi au premier allumage.
test('offre sur la box : chaque e-mail d\'arrivée annonce le code Wi-Fi, jamais « aucun code »', () => {
  const relais = { transporteur: 'mondial-relay', nom: 'Tabac', adresse: '1 rue A', cp: '69001', ville: 'Lyon' };
  const tous = (formule) => [
    mail.commandeConfirmee({ nom: 'Marc', code: 'AAAA-BBBB', relais, formule, famille: 'https://x' }),
    mail.commandeConfirmee({ nom: 'Marc', code: 'AAAA-BBBB', relais, formule }),
    mail.colisParti({ nom: 'Marc', suivi: '1', lien: 'https://x', relais, formule }),
    mail.tabletteRemise({ nom: 'Marc', formule }),
    mail.tabletteRepartie({ nom: 'Marc', reparee: true, formule }),
    mail.rappelJumelage({ nom: 'Marc', numero: 1, formule }),
  ].map((m) => m.text);
  for (const t of tous('wifi')) {
    assert.match(t, /Wi-Fi/);
    assert.match(t, /box/);
    assert.doesNotMatch(t, /aucun code|rien à régler/);
  }
  for (const t of tous('sim')) assert.doesNotMatch(t, /Wi-Fi|box/);
});

// Relecture du 24/12 : ce qui se coupait en bout de ligne sur un téléphone.
test('« e-mail », « 1 000 € » et « 10 h 30 » ne se coupent jamais en fin de ligne', () => {
  const retour = mail.etiquetteRetour({ nom: 'Julie', lien: 'https://x.fr/a.pdf', qr: false, fin: true, avant: Date.UTC(2027, 0, 20), montant: 15000 });
  assert.match(retour.html, /cet <span style="white-space:nowrap">e-mail<\/span>/);
  assert.match(retour.text, /si vous montrez cet e-mail/, 'le texte brut ne change pas');
  // « Le retour est offert. Imprimez-le » : on n'imprime pas un retour.
  assert.match(retour.text, /Imprimez le bon de retour avec le bouton/);
  const m = mail.message('Titre', ['Capital de 1 000 €, à 10 h 30, écrire à jean@e-mail.fr']);
  assert.match(m.html, /1&nbsp;000&nbsp;€, à 10&nbsp;h&nbsp;30/);
  assert.doesNotMatch(m.html, /@<span/, 'une adresse e-mail reste entière');
});

test('la photo des dégâts : le « : » reste collé à sa phrase', () => {
  const c = mail.casseAnnoncee({ nom: 'Julie', montant: 13000, cas: ['écran fissuré'], date: Date.UTC(2027, 0, 20), lien: 'https://x.fr', photos: 2 });
  assert.match(c.html, /arrivée du colis&nbsp;:/);
});

test('e-mails internes : « la banque » (pas « votre banque »), « tablette d\'Odette »', () => {
  assert.strictEqual(mail.sepaRefuse({ nom: 'Julie', papote: true }).subject, 'Commande annulée : prélèvement refusé par la banque');
  assert.match(mail.alerteSimHorsService({ nom: 'Odette', ref: 'T-003', motif: 'service', depuis: 0, duree: '2 h' }).subject, /T-003 d'Odette/);
  assert.match(mail.alerteSimBloquee({ nom: 'Odette', code: 'pin', depuis: 0 }).subject, /tablette d'Odette/);
});

test('« e-mail » et « 29,90 € » ne se coupent pas non plus autour du bouton « Régler » (31/12)', () => {
  const { html } = mail.resiliationEnregistree({ nom: 'Julie', famille: 'Mamie Jeanne', le: Date.now() + 5 * 864e5, tablettePretee: true, impaye: true, montant: 20000, dette: { montant: 2990, lien: 'https://x' } });
  assert.match(html, /29,90&nbsp;€<\/span>/);
  assert.doesNotMatch(html.replace(/<span style="white-space:nowrap">e-mails?<\/span>/g, ''), /[ '’]e-mails?[ .,]/);
});

test('Commande annulée après l\'envoi : les 200 € sans retour sont dits tout de suite, en gras (Tanguy, 31/12)', () => {
  const m = mail.retourTablette({ nom: 'Julie', avant: Date.UTC(2027, 3, 30), retractation: 6000, montant: 20000 });
  assert.match(m.text, /nous vous remboursons 60 € sur votre compte\. Sans retour à cette date, 200 € seront prélevés\./);
  assert.match(m.html, /<b>200&nbsp;€<\/b> seront prélevés/);
  assert.match(mail.retourTablette({ nom: 'Julie', avant: Date.UTC(2027, 3, 30), retractation: null, montant: 20000 }).html, /<b>200&nbsp;€<\/b> seront prélevés/);
  assert.doesNotMatch(mail.retourTablette({ nom: 'Julie', avant: Date.UTC(2027, 3, 30), retractation: 6000, montant: 0 }).text, /prélevés/);
});

test('QR code ou bon de retour : les 200 € sans retour sont dits, en gras ; jamais après un décès ni si c\'est déjà prélevé', () => {
  const base = { nom: 'Julie', lien: 'https://x.test/r', fin: true, avant: Date.UTC(2027, 3, 30), montant: 20000 };
  for (const forme of [{ qr: true }, { demande: true }, {}]) {
    const annulee = mail.etiquetteRetour({ ...base, ...forme, retractation: 6000 });
    assert.match(annulee.text, /remboursons 60 € sur votre compte\. Sans retour à cette date, 200 € seront prélevés\./);
    assert.match(annulee.html, /<b>200&nbsp;€<\/b> seront prélevés/);
    assert.match(mail.etiquetteRetour({ ...base, ...forme, retractation: null }).text, /Sans retour à cette date, 200 € seront prélevés sur votre compte\./);
    for (const autre of [{ deces: true }, { preleve: 20000 }, { montant: 0 }]) {
      assert.doesNotMatch(mail.etiquetteRetour({ ...base, ...forme, retractation: null, ...autre }).text, /seront prélevés/);
    }
  }
});

test('deux familles : les boutons « abonnement » d\'un e-mail nomment la famille dont il parle', () => {
  const m = mail.pourFamille(mail.papoteEnPause({ nom: 'Paul', famille: 'Mamie Emma' }), 'F 1');
  assert.match(m.text, /\/\?abonnement=1&famille=F%201(\s|$)/);
  assert.match(m.html, /\/\?abonnement=1&amp;famille=F%201"/);
  const arret = mail.pourFamille(mail.retardRegle({ nom: 'Paul', avant: Date.now(), lien: 'https://app.mapapote.fr/?abonnement=arreter' }), 'F1');
  assert.match(arret.text, /abonnement=arreter&famille=F1/);
  // Sans famille, ou un lien qui n'est pas de l'abonnement : rien ne change.
  assert.strictEqual(mail.pourFamille(mail.papoteEnPause({ nom: 'Paul' }), null).text, mail.papoteEnPause({ nom: 'Paul' }).text);
  const regler = mail.paiementEchoue({ nom: 'Paul', pauseLe: 1, lien: 'https://mapapote.fr/regler?c=a&j=b' }).text;
  assert.strictEqual(mail.pourFamille(mail.paiementEchoue({ nom: 'Paul', pauseLe: 1, lien: 'https://mapapote.fr/regler?c=a&j=b' }), 'F1').text, regler);
});
