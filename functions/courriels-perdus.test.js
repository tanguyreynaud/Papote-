// E-mails perdus (courriels-perdus.js, audit des e-mails 11/11, point 2) : règles sans base de données.
const test = require('node:test');
const assert = require('node:assert');
const cp = require('./courriels-perdus');
const mail = require('./mail');

const req = ({ query = {}, headers = {} } = {}) => ({ query, get: (n) => headers[n.toLowerCase()] });

test('clé du webhook : ?cle=, X-Papote-Cle, Bearer ou Basic ; refusée sinon, et toujours sans secret configuré', () => {
  const s = 'secret-de-test';
  assert.ok(cp.cleValide(req({ query: { cle: s } }), s));
  assert.ok(cp.cleValide(req({ headers: { 'x-papote-cle': s } }), s));
  assert.ok(cp.cleValide(req({ headers: { authorization: `Bearer ${s}` } }), s));
  assert.ok(cp.cleValide(req({ headers: { authorization: `Basic ${Buffer.from(`brevo:${s}`).toString('base64')}` } }), s));
  assert.ok(!cp.cleValide(req(), s));
  assert.ok(!cp.cleValide(req({ query: { cle: 'autre' } }), s));
  assert.ok(!cp.cleValide(req({ query: { cle: `${s}x` } }), s));
  assert.ok(!cp.cleValide(req({ query: { cle: '' } }), ''), 'secret vide : tout est refusé');
});

test('événements Brevo : seuls les rejets avec une adresse, un seul ou une liste ; identifiant stable', () => {
  const e = { event: 'hard_bounce', email: 'a@b.fr', 'message-id': '<1@x>', ts_event: 1 };
  assert.strictEqual(cp.evenementsDe(e).length, 1);
  assert.strictEqual(cp.evenementsDe([e, { event: 'delivered', email: 'a@b.fr' }, { event: 'deferred', email: 'a@b.fr' },
    { event: 'blocked' }, null]).length, 1);
  for (const ev of ['hard_bounce', 'soft_bounce', 'blocked', 'invalid_email', 'spam', 'unsubscribed', 'error']) {
    assert.strictEqual(cp.evenementsDe({ event: ev, email: 'a@b.fr' }).length, 1, ev);
  }
  assert.deepStrictEqual(cp.evenementsDe('n\'importe quoi'), []);
  assert.strictEqual(cp.idEvenement(e), cp.idEvenement({ ...e, email: 'A@B.fr' }));
  assert.notStrictEqual(cp.idEvenement(e), cp.idEvenement({ ...e, event: 'spam' }));
  assert.match(cp.idEvenement(e), /^brevo-[0-9a-f]{32}$/);
});

test('contenu gardé pour le nouvel essai : pas les pièces jointes ni un e-mail trop gros', () => {
  const m = mail.colisParti({ nom: 'Paul', suivi: '1', lien: 'https://suivi' });
  assert.deepStrictEqual(Object.keys(cp.contenuGardable(m)).sort(), ['html', 'subject', 'text']);
  assert.strictEqual(cp.contenuGardable({ ...m, attachments: [{ filename: 'x.csv', content: 'a' }] }), null);
  assert.strictEqual(cp.contenuGardable({ ...m, html: 'x'.repeat(800 * 1024) }), null);
  assert.ok(cp.contenuGardable(mail.information({ objet: 'O', message: 'M', lienDesinscription: 'https://d' })).headers);
});

test('« À faire » : une ligne par adresse, seulement les lignes « a-faire »', () => {
  const lignes = cp.lignesAFaire([
    { statut: 'a-faire', origine: 'brevo', a: 'jean@x.fr', sujet: 'Colis', raison: 'boîte pleine', commande: 'sub_1', nom: 'Jean' },
    { statut: 'a-faire', origine: 'brevo', a: 'jean@x.fr', sujet: 'Commande', raison: 'adresse inexistante', commande: 'sub_1', nom: 'Jean' },
    { statut: 'a-reessayer', origine: 'smtp', a: 'lea@x.fr', sujet: 'Colis' },
    { statut: 'a-faire', origine: 'smtp', a: 'marc@x.fr', sujet: 'Mise en demeure', erreurReessai: 'SMTP 421', essais: 2 },
    { statut: 'traite', origine: 'brevo', a: 'eve@x.fr', sujet: 'X', raison: 'r' },
  ]);
  assert.deepStrictEqual(lignes, [
    '1 e-mail non parti : le service d\'envoi ne répondait pas. Il ne repartira pas tout seul. Une fois la panne réparée, touchez ⋮ puis « Réglé »',
    'E-mail « Commande » et 1 autre non reçu par jean@x.fr (commande de Jean) : adresse inexistante. Vérifier l\'adresse avec le client',
  ]);
});

// Tanguy, 08/12 : deux lignes par adresse avec « (Invalid login: 535 5.7.8 Error: authentication failed: ) », « je comprends rien ».
test('« À faire » : une panne du service d\'envoi fait UNE ligne, en mots simples, avec la période et les clients', () => {
  const le = (j, h) => Date.UTC(2026, 11, j, h);
  const panne = { statut: 'a-faire', origine: 'smtp', essais: 2, erreur: 'Invalid login: 535 5.7.8 Error: authentication failed: ', erreurReessai: 'Invalid login: 535 5.7.8 Error: authentication failed: ' };
  const courriels = [
    { ...panne, id: 'a', a: 'contact@mapapote.fr', sujet: 'Alerte sans aucun téléphone', le: le(7, 20) },
    { ...panne, id: 'b', a: 'contact@mapapote.fr', sujet: 'Récap', le: le(8, 6) },
    { ...panne, id: 'c', a: 'tanguy@x.fr', sujet: 'La tablette de Mamie Emma ne répond plus', commande: 'sub_1', nom: 'Tanguy Reynaud', le: le(8, 12) },
    { statut: 'a-faire', origine: 'brevo', id: 'e', a: 'proche@x.fr', sujet: 'Rejoignez la famille', raison: 'boîte pleine' },
    { statut: 'a-faire', origine: 'smtp', id: 'd', a: 'lea@x.fr', commande: 'sub_2', nom: 'Léa', sujet: 'Facture', raison: 'pièce jointe ou e-mail trop gros pour être gardé : pas de nouvel essai', erreur: 'Message rejected' },
  ];
  const lignes = cp.lignesDetaillees(courriels);
  assert.deepStrictEqual(lignes, [
    { texte: '3 e-mails non partis du 7 au 8 décembre : le service d\'envoi n\'acceptait pas la connexion de Papote. Ils ne repartiront pas tout seuls. Client concerné : Tanguy Reynaud. Une fois la panne réparée, touchez ⋮ puis « Réglé »', ids: ['a', 'b', 'c'], commande: 'sub_1' },
    { texte: 'E-mail « Facture » à lea@x.fr (commande de Léa) non parti : pièce jointe ou e-mail trop gros pour être gardé : pas de nouvel essai. Le renvoyer à la main ou prévenir le client', ids: ['d'], commande: 'sub_2' },
  ]);
  assert.deepStrictEqual(cp.lignesAFaire(courriels), lignes.map((l) => l.texte));
  for (const l of lignes) assert.doesNotMatch(l.texte, /535|Invalid|authentication|SMTP/);
  assert.match(cp.texteCommande({ ...courriels[2], leMs: le(8, 12) }), /^E-mail « La tablette de Mamie Emma ne répond plus » non parti, même au second essai : le service d'envoi n'acceptait pas la connexion de Papote$/);
});

test('mail.envoyer : l\'échec d\'un e-mail important est noté puis l\'erreur remonte ; rien pour le confort ni les envois en nombre', async () => {
  const vrai = mail.expedier;
  const notes = [];
  mail.expedier = async () => { throw new Error('SMTP en panne'); };
  mail.surEchec((options, e) => { notes.push([options.contenu.subject, e.message]); });
  try {
    const options = { a: 'paul@x.fr', smtp: 'x:465:', expediteur: 'c@x.fr', motDePasse: 'x' };
    await assert.rejects(mail.envoyer({ ...options, contenu: mail.colisParti({ nom: 'Paul', suivi: '1', lien: 'https://s' }) }), /SMTP en panne/);
    await assert.rejects(mail.envoyer({ ...options, contenu: mail.rappelConfirme({ nom: 'Paul' }) }), /SMTP en panne/);
    await assert.rejects(mail.envoyer({ ...options, enNombre: true, contenu: mail.information({ objet: 'O', message: 'M', lienDesinscription: 'https://d' }) }), /SMTP en panne/);
    assert.deepStrictEqual(notes, [['Votre tablette Papote est en route', 'SMTP en panne']]);
    // Une note en panne ne change pas l'erreur reçue par l'appelant.
    mail.surEchec(() => { throw new Error('base en panne'); });
    await assert.rejects(mail.envoyer({ ...options, contenu: mail.colisParti({ nom: 'Paul', suivi: '1', lien: 'https://s' }) }), /SMTP en panne/);
  } finally {
    mail.expedier = vrai;
    mail.surEchec(null);
  }
});

test('A13 : la confirmation de commande (CGV en PDF jointes) est gardée et renvoyée avec ses CGV', () => {
  const mail = require('./mail');
  const c = mail.commandeConfirmee({ nom: 'Paul', code: 'AB-12' });
  const garde = cp.contenuGardable(c);
  assert.ok(garde, 'gardée pour le nouvel essai');
  assert.deepStrictEqual(garde.documents, [{ filename: 'Conditions générales de vente Papote.pdf', fichier: 'cgv.pdf', contentType: 'application/pdf' }]);
  assert.ok(JSON.stringify(garde).length < 200000, 'le PDF lui-même n\'est pas copié dans la base');
  const renvoi = cp.contenuARenvoyer(garde);
  assert.deepStrictEqual(renvoi.attachments, c.attachments);
  assert.strictEqual(renvoi.subject, c.subject);
  // Un fichier hors de functions/documents/ n'est jamais rejoint.
  assert.strictEqual(cp.contenuGardable({ ...c, attachments: [{ filename: 'x', path: '/etc/passwd' }] }), null);
  assert.ok(!cp.contenuARenvoyer({ subject: 's', documents: [{ filename: 'x', fichier: '../../index.js' }] }).attachments[0].path.includes('..'));
});

test('événements Postmark (07/12) : rejets, plaintes et suppressions ramenés à la forme de Brevo', () => {
  const dur = cp.evenementsDe({ RecordType: 'Bounce', Type: 'HardBounce', Email: 'a@b.fr', Subject: 'Votre lien', MessageID: 'm1', BouncedAt: '2026-12-07T10:00:00Z' });
  assert.strictEqual(dur.length, 1);
  assert.strictEqual(dur[0].event, 'hard_bounce');
  assert.strictEqual(dur[0].email, 'a@b.fr');
  assert.strictEqual(dur[0].subject, 'Votre lien');
  assert.strictEqual(cp.evenementsDe({ RecordType: 'SpamComplaint', Email: 'a@b.fr', MessageID: 'm2' })[0].event, 'spam');
  assert.strictEqual(cp.evenementsDe({ RecordType: 'Bounce', Type: 'SoftBounce', Email: 'a@b.fr' })[0].event, 'soft_bounce');
  assert.strictEqual(cp.evenementsDe({ RecordType: 'SubscriptionChange', Recipient: 'a@b.fr', SuppressSending: true, SuppressionReason: 'ManualSuppression' })[0].event, 'unsubscribed');
  // Ignorés : réponse automatique, réactivation, livraison, ouverture.
  assert.strictEqual(cp.evenementsDe([
    { RecordType: 'Bounce', Type: 'AutoResponder', Email: 'a@b.fr' },
    { RecordType: 'SubscriptionChange', Recipient: 'a@b.fr', SuppressSending: false },
    { RecordType: 'Delivery', Recipient: 'a@b.fr' }, { RecordType: 'Open', Recipient: 'a@b.fr' },
  ]).length, 0);
  assert.notStrictEqual(cp.idEvenement(dur[0]), cp.idEvenement({ ...dur[0], 'message-id': 'm9' }));
});
