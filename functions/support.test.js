const test = require('node:test');
const assert = require('node:assert');
const { nettoyer } = require('./support')._test;

test('garde une conversation correcte', () => {
  const m = [{ role: 'user', content: 'Bonjour' }, { role: 'assistant', content: 'Bonjour !' }, { role: 'user', content: ' Prix ? ' }];
  assert.deepStrictEqual(nettoyer(m)[2], { role: 'user', content: 'Prix ?' });
});

test('refuse ce qui ne finit pas par une question', () => {
  assert.strictEqual(nettoyer([{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }]), null);
  assert.strictEqual(nettoyer('x'), null);
  assert.strictEqual(nettoyer([]), null);
});

test('deux messages à la suite du même côté (correction avant la réponse) : réunis en un seul, le plus récent en bas', () => {
  assert.deepStrictEqual(nettoyer([{ role: 'user', content: 'Combien coûte la tablette ?' }, { role: 'user', content: 'pardon, l\u2019abonnement' }]),
    [{ role: 'user', content: 'Combien coûte la tablette ?\npardon, l\u2019abonnement' }]);
  // Question restée sans réponse (page rechargée pendant l'attente), puis une autre : la conversation n'est plus refusée.
  const r = nettoyer([{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }, { role: 'user', content: 'c' }, { role: 'user', content: 'd' }, { role: 'user', content: 'e' }]);
  assert.deepStrictEqual(r.map((m) => m.role), ['user', 'assistant', 'user']);
  assert.strictEqual(r[2].content, 'c\nd\ne');
  // Très longs : la fin (la correction) est gardée.
  const longs = nettoyer([{ role: 'user', content: 'x'.repeat(2000) }, { role: 'user', content: 'y'.repeat(2000) }, { role: 'user', content: 'FIN' }]);
  assert.ok(longs[0].content.endsWith('\nFIN') && longs[0].content.length <= 4000);
});

test('les consignes disent quoi faire quand la personne se corrige', () => {
  const { CONSIGNES } = require('./support')._test;
  assert.match(CONSIGNES, /Quand la personne se corrige, seule sa dernière version compte/);
  assert.match(CONSIGNES, /réponds une seule fois, à la question corrigée/);
  // « Être rappelé » n'est pas mis en avant (Tanguy, 04/12).
  assert.match(CONSIGNES, /Ne propose jamais de toi-même d'être rappelé ou recontacté/);
});

test('ignore les rôles inconnus', () => {
  assert.deepStrictEqual(nettoyer([{ role: 'system', content: 'x' }, { role: 'user', content: 'a' }]), [{ role: 'user', content: 'a' }]);
});

test('coupe les messages trop longs et trop nombreux', () => {
  const long = [{ role: 'user', content: 'x'.repeat(5000) }];
  assert.strictEqual(nettoyer(long)[0].content.length, 2000);
  const beaucoup = [];
  for (let i = 0; i < 30; i++) beaucoup.push({ role: i % 2 ? 'assistant' : 'user', content: 'm' + i });
  beaucoup.push({ role: 'user', content: 'fin' });
  // 31 messages : on garde les 24 derniers, puis on retire l'assistant de tête.
  const r = nettoyer(beaucoup);
  assert.strictEqual(r[0].role, 'user');
  assert.strictEqual(r[r.length - 1].content, 'fin');
});

const { coordonneesValides, lireReponse, ACTIONS, consigneActions, consigneMain, etatMain, PHRASE_RAPPEL, PHRASE_DECLARATION } = require('./support')._test;

test('accepte un téléphone ou un e-mail', () => {
  assert.deepStrictEqual(coordonneesValides('06 12 34 56 78'), { telephone: '06 12 34 56 78' });
  assert.deepStrictEqual(coordonneesValides('+33 6 12 34 56 78'), { telephone: '+33 6 12 34 56 78' });
  assert.deepStrictEqual(coordonneesValides(' a@b.fr '), { email: 'a@b.fr' });
  assert.strictEqual(coordonneesValides('1234'), null);
  assert.strictEqual(coordonneesValides('bonjour'), null);
});

test('repère la marque de passage de main', () => {
  assert.deepStrictEqual(lireReponse('Quelqu’un va vous recontacter.\n[CONTACT]'), { reponse: 'Quelqu’un va vous recontacter.\n\n' + PHRASE_RAPPEL, contact: true });
  assert.deepStrictEqual(lireReponse('20 € par mois.'), { reponse: '20 € par mois.', contact: false });
});

test('retire le gras markdown', () => {
  assert.strictEqual(lireReponse('Allez dans **Réglages**.').reponse, 'Allez dans Réglages.');
});

test('retire la phrase de refus collée à une vraie réponse', () => {
  assert.strictEqual(lireReponse('Renvoyez-la sous 30 jours. Je ne peux vous aider que pour Papote : avez-vous une question sur la tablette ou l\'appli ?').reponse, 'Renvoyez-la sous 30 jours.');
  const refus = 'Je ne peux vous aider que pour Papote. Avez-vous une question sur la tablette ou l\'appli ?';
  assert.strictEqual(lireReponse(refus).reponse, refus);
});

test('coordonnées à l\'ouverture du chat : tout est obligatoire, accord seulement si coché', () => {
  const { inscriptionValide } = require('./support')._test;
  assert.deepStrictEqual(inscriptionValide({ prenom: ' Léa ', nom: 'Martin', telephone: '06 12 34 56 78', email: 'Lea@X.fr' }),
    { prenom: 'Léa', nom: 'Martin', telephone: '06 12 34 56 78', email: 'lea@x.fr', marketing: false });
  assert.strictEqual(inscriptionValide({ prenom: 'Léa', nom: 'Martin', telephone: '0612345678', email: 'lea@x.fr', marketing: 'oui' }).marketing, false);
  assert.strictEqual(inscriptionValide({ prenom: 'Léa', nom: 'Martin', telephone: '0612345678', email: 'lea@x.fr', marketing: true }).marketing, true);
  assert.strictEqual(inscriptionValide({ prenom: 'Léa', telephone: '0612345678', email: 'lea@x.fr' }), null);
  assert.strictEqual(inscriptionValide({ prenom: 'Léa', nom: 'Martin', telephone: '0612', email: 'lea@x.fr' }), null);
  assert.strictEqual(inscriptionValide({ prenom: 'Léa', nom: 'Martin', telephone: '0612345678', email: 'lea' }), null);
});

// Le guide du chat ne doit plus contredire l'offre (audit du 2026-11-03).
test('le guide ne dit plus que la commande est fermée ni que deux abonnements vont dans une famille', () => {
  const guide = require('fs').readFileSync(require('path').join(__dirname, 'support-connaissances.md'), 'utf8');
  for (const faux of ["pas encore ouvert", "liste d'attente", 'avec deux abonnements', '45 minutes', 'au lancement']) {
    assert.ok(!guide.includes(faux), `le guide contient encore « ${faux} »`);
  }
  for (const vrai of ['bouton « Commander »', 'État du stock', 'une famille Papote = une tablette', 'environ une heure', 'Livraison à domicile', 'numéro de téléphone']) {
    assert.ok(guide.includes(vrai), `le guide ne contient pas « ${vrai} »`);
  }
  const { STOCK_DISPONIBLE, STOCK_EPUISE } = require('./support')._test;
  assert.ok(STOCK_DISPONIBLE.startsWith('# État du stock') && STOCK_EPUISE.startsWith('# État du stock'));
  assert.ok(STOCK_DISPONIBLE.includes('Commander') && STOCK_EPUISE.includes('Être prévenu'));
});

// 18/11 (banc élargi) : la marque écrite au milieu d'une phrase n'ouvre pas le formulaire de contact.
test('la marque de contact ne compte que si elle termine la réponse', () => {
  assert.strictEqual(lireReponse('Il faut une pièce d’identité.\n\n[CONTACT] ne s’applique pas ici.').contact, false);
  assert.strictEqual(lireReponse('Il faut une pièce d’identité.\n\n[CONTACT] ne s’applique pas ici.').reponse.includes('[CONTACT]'), false);
  assert.strictEqual(lireReponse('Quelqu’un va vous recontacter.\n[CONTACT]\n').contact, true);
});

// 18/11 (Tanguy) : ni prénom ni numéro de téléphone dans ce que le chat peut recopier des pages légales.
test('le texte du site donné au chat ne contient ni prénom ni numéro de téléphone', () => {
  const { sansPersonne } = require('./support')._test;
  const lu = sansPersonne('Papote, nom commercial de Tanguy Reynaud, 111 avenue Thiers, contact@mapapote.fr, téléphone 06 76 77 11 70 (laissez un message, nous rappelons). Tanguy répond lui-même.');
  assert.ok(!/Tanguy/.test(lu), lu);
  assert.ok(!/0\d[ .]?\d{2}/.test(lu), lu);
  assert.ok(/contact@mapapote\.fr/.test(lu));
});

test('ni les consignes ni le guide du chat ne citent un prénom ou un numéro de téléphone', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const guide = fs.readFileSync(path.join(__dirname, 'support-connaissances.md'), 'utf8');
  const code = fs.readFileSync(path.join(__dirname, 'support.js'), 'utf8');
  const consignes = code.match(/const CONSIGNES = `([\s\S]*?)`;/)[1];
  assert.ok(!/Tanguy/.test(guide) && !/Tanguy/.test(consignes));
  assert.ok(!/0[67](?:[ .]?\d{2}){4}/.test(guide + consignes));
});

test('boutons [ALLER:x] : retirés du texte, gardés seulement s\'ils sont permis sur la page', () => {
  assert.deepStrictEqual(lireReponse('Ouvrez Réglages, « Dépanner la tablette ».\n[ALLER:depanner]', 'appli'),
    { reponse: 'Ouvrez Réglages, « Dépanner la tablette ».', contact: false, actions: ['depanner'] });
  // Inconnue, ou réservée à l'autre page : ignorée, mais jamais laissée dans le texte.
  const inconnu = lireReponse('Voici.\n[ALLER:payer]\n[ALLER:commander]', 'appli');
  // Sur le site, un écran de l'appli est permis (bouton « Dans l'appli »).
  assert.deepStrictEqual(lireReponse('Changez de carte dans l\'appli.\n[ALLER:abonnement]', 'site').actions, ['abonnement']);
  assert.deepStrictEqual(inconnu, { reponse: 'Voici.', contact: false });
  assert.deepStrictEqual(lireReponse('Commandez ici.\n[ALLER:commander]', 'site').actions, ['commander']);
  // Deux au plus, sans doublon, casse et espaces tolérés.
  assert.deepStrictEqual(lireReponse('A.\n[ALLER:volumes] [aller: Volumes] [ALLER:nuit] [ALLER:wifi]', 'appli').actions, ['volumes', 'nuit']);
  // Sans page connue : aucun bouton.
  assert.strictEqual(lireReponse('A.\n[ALLER:depanner]').actions, undefined);
});

test('boutons : la passation de main reste reconnue avec une balise avant ou après', () => {
  const lu = lireReponse('Regardez l\'abonnement.\n[ALLER:abonnement]\n[CONTACT]', 'appli');
  assert.deepStrictEqual(lu, { reponse: 'Regardez l\'abonnement.\n\n' + PHRASE_RAPPEL, contact: true, actions: ['abonnement'] });
  assert.strictEqual(lireReponse('Regardez.\n[CONTACT]\n[ALLER:abonnement]', 'appli').contact, true);
});

test('remarque : message tout prêt rendu avec le bouton, jamais affiché dans la réponse', () => {
  const lu = lireReponse('Elle n\'est pas réglable. Vous pouvez le dire à l\'équipe.\n[ALLER:remarque]\n[REMARQUE: « J\u2019aimerais pouvoir augmenter la **luminosité** de la tablette. »]', 'appli');
  assert.deepStrictEqual(lu, { reponse: 'Elle n\'est pas réglable. Vous pouvez le dire à l\'équipe.', contact: false, actions: ['remarque'], remarque: 'J\u2019aimerais pouvoir augmenter la luminosité de la tablette.' });
  // Sans bouton remarque (site, ou balise oubliée) : le message est retiré du texte mais pas rendu.
  const site = lireReponse('Bien noté.\n[ALLER:remarque]\n[REMARQUE: Je voudrais un réveil.]', 'site');
  assert.strictEqual(site.remarque, undefined);
  assert.strictEqual(site.reponse, 'Bien noté.');
  assert.strictEqual(lireReponse('Voici.\n[REMARQUE: Texte]', 'appli').remarque, undefined);
  // Bouton sans message tout prêt : la bulle reprendra les mots de la personne.
  assert.strictEqual(lireReponse('Dites-le.\n[ALLER:remarque]', 'appli').remarque, undefined);
  // Sans phrase de l'IA : la dernière question de la personne sert de message.
  assert.strictEqual(lireReponse('Dites-le.\n[ALLER:remarque]', 'appli', false, undefined, undefined, 'Plus de jeux').remarque, 'Plus de jeux');
  const { messageRemarque } = require('./support')._test;
  assert.strictEqual(messageRemarque('J\u2019aimerais plus de jeux.', ' Anaïs '), 'Bonjour,\n\nJ\u2019aimerais plus de jeux.\n\nCordialement,\nAnaïs');
  assert.strictEqual(messageRemarque('J\u2019aimerais plus de jeux.', ''), 'Bonjour,\n\nJ\u2019aimerais plus de jeux.\n\nCordialement,');
  assert.ok(require('./support')._test.consigneActions('appli').includes('[REMARQUE:'));
  assert.ok(!require('./support')._test.consigneActions('site').includes('[REMARQUE:'));
});

test('boutons : déduits du libellé cité quand l\'IA oublie la balise (appli seulement)', () => {
  // Tanguy, 23/12 : le bouton va droit au but, « Redémarrer la tablette » plutôt que « Dépanner ».
  assert.deepStrictEqual(lireReponse('Allez dans Réglages, « Dépanner la tablette », puis « Redémarrer la tablette ».', 'appli').actions, ['redemarrer']);
  assert.deepStrictEqual(lireReponse('Réglages, « La tablette », « Météo », champ « Ville ou code postal ».', 'appli').actions, ['meteo']);
  assert.deepStrictEqual(lireReponse('Sous « Sur l\'accueil de la tablette », touchez « Défilement des photos ».', 'appli').actions, ['defilement']);
  assert.deepStrictEqual(lireReponse('Onglet Profil, « Gérer le paiement et les factures ». Sinon Réglages, « Changer le Wi-Fi », ou « Volumes ».', 'appli').actions, ['abonnement', 'wifi']);
  assert.strictEqual(lireReponse('Allez dans Réglages, « Dépanner la tablette ».', 'site').actions, undefined);
  assert.strictEqual(lireReponse('Bonjour, comment puis-je vous aider ?', 'appli').actions, undefined);
  assert.deepStrictEqual(lireReponse('Réglages, « Dépanner la tablette ».\n[ALLER:nuit]', 'appli').actions, ['nuit']);
});

test('boutons : un bouton large devient le bouton précis que la phrase cite (Tanguy, 23/12)', () => {
  assert.deepStrictEqual(lireReponse('Touchez « Dépanner », puis « Redémarrer la tablette » et confirmez.\n[ALLER:depanner]', 'appli').actions, ['redemarrer']);
  assert.deepStrictEqual(lireReponse('Dans Réglages, « La tablette », « Météo », changez la ville.\n[ALLER:options]', 'appli').actions, ['meteo']);
  // Rien de plus précis cité : le bouton reste tel quel.
  assert.deepStrictEqual(lireReponse('Touchez « Vérifier la tablette ».\n[ALLER:depanner]', 'appli').actions, ['depanner']);
  assert.deepStrictEqual(lireReponse('Activez « Prochain rappel ».\n[ALLER:options]', 'appli').actions, ['options']);
  // Le bon bouton directement : gardé, sans doublon.
  assert.deepStrictEqual(lireReponse('« Redémarrer la tablette ».\n[ALLER:redemarrer]\n[ALLER:depanner]', 'appli').actions, ['redemarrer', 'depanner']);
  assert.match(consigneActions('appli'), /\[ALLER:redemarrer\]/);
  assert.match(consigneActions('appli'), /\[ALLER:meteo\]/);
  assert.match(consigneActions('appli'), /le plus précis/);
});

test('boutons : le numéro de Mamie, à remettre dans ses contacts (Tanguy, 26/12)', () => {
  const phrase = 'Allez dans Réglages, « La famille » : votre proche est en premier, avec son numéro. Touchez « Ajouter » pour le mettre dans vos contacts.';
  assert.deepStrictEqual(lireReponse(`${phrase}\n[ALLER:numero]`, 'appli').actions, ['numero']);
  assert.deepStrictEqual(lireReponse(phrase, 'appli').actions, ['numero'], 'balise oubliée : bouton déduit');
  assert.deepStrictEqual(lireReponse(`${phrase}\n[ALLER:membres]`, 'appli').actions, ['numero'], 'bouton large remplacé');
  assert.deepStrictEqual(lireReponse('Réglages, « La famille », partie « Membres ».\n[ALLER:membres]', 'appli').actions, ['membres']);
  assert.match(consigneActions('appli'), /changé de téléphone[^;]*\[ALLER:numero\]/);
});

test('boutons : aucune action ne touche à l\'argent, et la consigne le dit', () => {
  for (const nom of [...Object.keys(ACTIONS.appli), ...Object.keys(ACTIONS.site)]) assert.doesNotMatch(nom, /pay|resili(?!er$)|annul|rembours/);
  assert.match(consigneActions('appli'), /\[ALLER:depanner\]/);
  assert.doesNotMatch(consigneActions('appli'), /\[ALLER:commander\]/);
  assert.match(consigneActions('site'), /c'est elle qui appuie/);
});

test('passage de main : la phrase est posée par le serveur, une seule fois', () => {
  // Vu sur 121 conversations de 6 messages : phrase en double, phrase sans la marque, marque avant la phrase.
  const double = lireReponse('Je comprends. ' + PHRASE_RAPPEL + '\n\n' + PHRASE_RAPPEL + '\n[CONTACT]', 'site');
  assert.deepStrictEqual(double, { reponse: 'Je comprends.\n\n' + PHRASE_RAPPEL, contact: true });
  const sansMarque = lireReponse('Je regarde.\n\n\n\n' + PHRASE_RAPPEL.replace(/’/g, "'"), 'site');
  assert.deepStrictEqual(sansMarque, { reponse: 'Je regarde.\n\n' + PHRASE_RAPPEL, contact: true });
  const marqueAvant = lireReponse('Je regarde.\n\n[CONTACT]\n\n' + PHRASE_RAPPEL + '\n[ALLER:abonnement]', 'appli');
  assert.deepStrictEqual(marqueAvant, { reponse: 'Je regarde.\n\n' + PHRASE_RAPPEL, contact: true, actions: ['abonnement'] });
  // Appli avec la demande guidée : l'autre phrase, même si l'IA a recopié l'ancienne.
  assert.strictEqual(lireReponse('Écran fissuré. ' + PHRASE_RAPPEL + '\n[CONTACT]', 'appli', true).reponse, 'Écran fissuré.\n\n' + PHRASE_DECLARATION);
  assert.strictEqual(lireReponse('Écran fissuré.\n[CONTACT]', 'site', true).reponse, 'Écran fissuré.\n\n' + PHRASE_RAPPEL);
  assert.strictEqual(lireReponse('29,90 € par mois.', 'site').reponse, '29,90 € par mois.');
  assert.match(consigneMain('site', false), /Ne l'écris donc jamais toi-même/);
});

test('passage de main : une fois faite, elle n\'est pas répétée à chaque message', () => {
  const avant = [{ role: 'user', content: 'Double prélèvement' }, { role: 'assistant', content: 'L\'équipe doit vérifier.\n\n' + PHRASE_RAPPEL }, { role: 'user', content: 'Et je suis remboursée quand ?' }];
  assert.strictEqual(etatMain(avant), 'proposee');
  assert.strictEqual(etatMain(avant.slice(0, 1)), '');
  assert.match(consigneMain('appli', false, 'proposee'), /DÉJÀ été passée/);
  // Demande envoyée (la bulle l'écrit dans l'historique) : on ne la repropose plus.
  const apres = avant.concat([{ role: 'user', content: '(Demande de rappel envoyée)' }, { role: 'assistant', content: 'Merci ! Votre demande est bien arrivée.' }, { role: 'user', content: 'Et maintenant ?' }]);
  assert.strictEqual(etatMain(apres), 'envoyee');
  assert.match(consigneMain('site', false, 'envoyee'), /DÉJÀ envoyé sa demande/);
  assert.deepStrictEqual(lireReponse('Sous 14 jours.\n[CONTACT]', 'appli', false, 'proposee'), { reponse: 'Sous 14 jours.', contact: true });
  assert.deepStrictEqual(lireReponse('Nouveau souci.\n[CONTACT]', 'appli', false, 'envoyee'), { reponse: 'Nouveau souci.\n\n' + PHRASE_RAPPEL, contact: true });
});

test('passage de main : phrase selon la page et la bulle', () => {
  assert.match(consigneMain('site', true), /vous recontacte, touchez « Contacter l/);
  assert.match(consigneMain('appli', false), /vous recontacte, touchez « Contacter l/);
  assert.match(consigneMain('appli', true), /s’en occupe, touchez « Contacter l/);
  assert.match(consigneMain('appli', true), /Ne promets rien sur l’argent/);
  assert.match(consigneActions('site'), /déjà cliente/);
});

// Tanguy, 18/11 : tout responsable gère l'abonnement, pas seulement le propriétaire ; l'assistant ne doit pas dire l'inverse.
test('le guide dit que tout responsable gère l\'abonnement', () => {
  const guide = require('fs').readFileSync(require('path').join(__dirname, 'support-connaissances.md'), 'utf8');
  assert.ok(!/Seul le propriétaire de la famille|Elle seule règle la tablette/.test(guide));
  assert.ok(guide.includes('Tous les responsables de la famille voient ces boutons, qu\'ils paient ou non'));
});

test('contact : le chat demande pourquoi avant de passer la main, sauf pour un futur acheteur', () => {
  const { CONSIGNES } = require('./support')._test;
  assert.ok(CONSIGNES.includes('ne passe pas la main tout de suite. Demande d\'abord'));
  assert.ok(CONSIGNES.includes('elle insiste : ne redemande rien'));
  assert.ok(CONSIGNES.includes('quelqu\'un qui veut acheter'));
  // Tanguy, 31/12 : un futur acheteur dit d'abord ce qu'il lui faut ; professionnel ou paiement bloqué, tout de suite.
  assert.ok(CONSIGNES.includes('tout de suite pour un professionnel, plusieurs tablettes, une commande ou un paiement bloqué'));
  assert.ok(CONSIGNES.includes('Passe la main dès la première réponse, sans attendre, quand seule l\'équipe peut agir : écran cassé'));
  assert.ok(!CONSIGNES.includes('ne discute pas et ne repose pas de question'));
});

test('contact : ni le guide ni le site ne renvoient vers l\'e-mail (hors pages légales et envoi d\'un document)', () => {
  const fs = require('fs');
  const path = require('path');
  const guide = fs.readFileSync(path.join(__dirname, 'support-connaissances.md'), 'utf8');
  const lignes = guide.split('\n').filter((l) => l.includes('contact@mapapote.fr'));
  assert.strictEqual(lignes.length, 2);
  assert.ok(lignes[0].includes('justificatif d\'hospitalisation'));
  assert.ok(lignes[1].includes('ne pas envoyer les gens vers contact@mapapote.fr'));
  const vitrine = path.join(__dirname, '..', 'vitrine');
  const legales = ['cgv.html', 'mentions.html', 'confidentialite.html', 'regles.html', 'merci.html'];
  for (const f of fs.readdirSync(vitrine).filter((n) => n.endsWith('.html') && !legales.includes(n))) {
    const html = fs.readFileSync(path.join(vitrine, f), 'utf8');
    assert.ok(!/mailto:|contact@mapapote\.fr/.test(html), f + ' renvoie encore vers l\'e-mail');
    if (html.includes('data-ouvrir-chat')) assert.ok(html.includes('chat-support.js'), f + ' : bouton du chat sans la bulle');
  }
});

test('passage de main : une variante de la phrase écrite par l\'IA n\'est pas laissée en double', () => {
  const { lireReponse, PHRASE_RAPPEL } = require('./support')._test;
  const lu = lireReponse('Je ne vois pas la raison du refus. Laissez votre téléphone et votre e-mail ci-dessous, et quelqu\'un de l\'équipe vous recontactera.\n[CONTACT]', 'site', false, '');
  assert.strictEqual(lu.contact, true);
  assert.strictEqual(lu.reponse, 'Je ne vois pas la raison du refus.\n\n' + PHRASE_RAPPEL);
  assert.ok(require('./support')._test.CONSIGNES.includes('Tu ne poses cette question qu\'une seule fois'));
});

test('passage de main : une promesse « je transmets » sans formulaire affiche le formulaire', () => {
  const { lireReponse, PHRASE_RAPPEL } = require('./support')._test;
  for (const t of ['Je transmets votre question à l\'équipe Papote pour qu\'elle vérifie ce mail.', 'Merci, l\u2019équipe Papote vous répondra sous 48 heures.', 'Merci, votre numéro est bien noté.']) {
    const lu = lireReponse(t, 'site', false, '');
    assert.strictEqual(lu.contact, true, t);
    assert.ok(lu.reponse.endsWith(PHRASE_RAPPEL), t);
  }
  assert.strictEqual(lireReponse('Vous n\'avez rien à écrire. L\'équipe Papote va vous recontacter.', 'site', false, '').contact, true);
  // Demande déjà envoyée : la même phrase est vraie, rien à réafficher.
  assert.strictEqual(lireReponse('L\'équipe Papote vous répondra sous 48 heures.', 'site', false, 'envoyee').contact, false);
  // Phrase générale sur le délai : pas un passage de main.
  assert.strictEqual(lireReponse('Sans numéro enregistré, la tablette appelle par internet.', 'appli', false, '').contact, false);
  assert.strictEqual(lireReponse('Papote n\'a pas de numéro : on passe par ce chat, et l\'équipe répond sous 48 h quand elle doit prendre le relais.', 'site', false, '').contact, false);
});

test('le guide garde les erreurs déjà commises à ne pas refaire', () => {
  const guide = require('fs').readFileSync(require('path').join(__dirname, 'support-connaissances.md'), 'utf8');
  for (const t of ['Qui appelle qui', 'pas la barre « Sonnerie »', 'ne jamais l\'envoyer vers « Commander »', 'Jamais pour une tablette en panne', 'avec l\'offre à 29,90 €, la tablette a toujours sa carte SIM 4G', 'Avec l\'offre sur la box (19,90 €), il n\'y en a pas']) assert.ok(guide.includes(t), t);
});

// Réponses courtes par défaut (Tanguy, 1/12 : « souvent très longues ») ; plus de détails seulement si nécessaire.
test('les consignes du chat demandent des réponses courtes, la réponse d\'abord', () => {
  const { CONSIGNES } = require('./support')._test;
  assert.ok(CONSIGNES.includes('deux ou trois phrases, 30 à 50 mots'));
  assert.ok(CONSIGNES.includes('La première phrase donne la réponse'));
  assert.ok(CONSIGNES.includes('seulement quand c\'est vraiment nécessaire'));
  assert.ok(!CONSIGNES.includes('trois ou quatre phrases'));
});

// ---------- Cache du prompt (06/12 : Anthropic signalait un taux de cache en baisse de 33 %) ----------

// Petit simulateur du cache d'Anthropic, selon la doc (platform.claude.com, prompt caching) : chaque point de cache
// (cache_control sur un bloc, ou en haut de la requête = dernier bloc des messages) écrit le préfixe jusqu'à lui ;
// une requête relit le plus long préfixe déjà écrit, à l'octet près, cherché jusqu'à 20 blocs avant chacun de ses
// points. Jetons ≈ caractères / 3,4.
function simulateurCache() {
  const ecrits = new Set();
  return (corps) => {
    const blocs = [...corps.system.map((b) => ({ t: 's:' + b.text, point: Boolean(b.cache_control) })),
      ...corps.messages.map((m) => ({ t: m.role + ':' + m.content, point: false }))];
    if (corps.cache_control) blocs[blocs.length - 1].point = true;
    const prefixes = blocs.map((_, i) => JSON.stringify(blocs.slice(0, i + 1).map((b) => b.t)));
    const taille = (i) => blocs.slice(0, i + 1).reduce((n, b) => n + Math.round(b.t.length / 3.4), 0);
    let lu = -1;
    blocs.forEach((b, i) => {
      if (b.point) for (let k = i; k >= Math.max(0, i - 20); k--) if (ecrits.has(prefixes[k])) { lu = Math.max(lu, k); break; }
    });
    let ecrit = lu;
    blocs.forEach((b, i) => { if (b.point && i > lu) { ecrits.add(prefixes[i]); ecrit = i; } });
    return { lu: lu < 0 ? 0 : taille(lu), ecrit: taille(ecrit) - (lu < 0 ? 0 : taille(lu)), total: taille(blocs.length - 1) };
  };
}

const { requeteChat, bilanIA } = require('./support')._test;
const SITE = 'Papote, la tablette pour Mamie. 29,90 € par mois. '.repeat(200);
const conv = (n) => {
  const m = [];
  for (let i = 0; i < n; i++) m.push({ role: 'user', content: `Question ${i}` }, { role: 'assistant', content: `Réponse ${i}` });
  m.push({ role: 'user', content: `Question ${n}` });
  return m;
};
const req = (o) => requeteChat({ texte: SITE, etat: '# État du stock\n\nDisponible', compte: '', appareil: 'iPhone, Safari', page: 'site', declaration: false, messages: conv(0), ...o });

test('cache : consignes + guide + site forment un préfixe identique pour tous, avec un point de cache juste après', () => {
  const a = req({});
  const b = req({ etat: '# État du stock\n\nÉpuisé', compte: '# Fiche du compte de la personne (lue à l’instant, samedi 6 décembre 12:01)', appareil: 'Android, Chrome', page: 'appli', declaration: true, messages: conv(3) });
  assert.deepStrictEqual(a.system.slice(0, 2), b.system.slice(0, 2));
  assert.deepStrictEqual(a.system.map((x) => Boolean(x.cache_control)), [false, true, false, false, false, false, false]);
  assert.ok(a.system[1].text.endsWith(SITE));
  // Rien de variable (heure, stock, appareil, fiche) avant le point de cache.
  const marques = req({ etat: 'STOCK-7Q', appareil: 'APPAREIL-7Q', compte: '# Suivi COMPTE-7Q', messages: [{ role: 'user', content: 'QUESTION-7Q' }] });
  assert.doesNotMatch(JSON.stringify(marques.system.slice(0, 2)), /7Q/);
});

test('cache : le contenu envoyé à l\'IA ne change pas (mêmes blocs, même ordre qu\'avant le 06/12)', () => {
  const r = req({ compte: '# Suivi de commande X' });
  const { CONSIGNES, consigneActions, consigneChoix, consigneMain } = require('./support')._test;
  assert.deepStrictEqual(r.system.map((x) => x.text), [CONSIGNES, r.system[1].text, '# État du stock\n\nDisponible', '# Suivi de commande X', 'iPhone, Safari',
    r.system[5].text, `${consigneActions('site')}\n\n${consigneChoix('site')}`, consigneMain('site', false, '')]);
  assert.ok(r.system[5].text.startsWith('La personne écrit depuis le site : elle découvre peut-être Papote.'));
  assert.strictEqual(r.model, 'claude-sonnet-5-5');
  assert.deepStrictEqual(r.output_config, { effort: 'low' });
  assert.deepStrictEqual(r.messages, conv(0));
});

test('cache : une conversation de 4 questions sur le site relit le cache à chaque question après la première', () => {
  const api = simulateurCache();
  const tours = [0, 1, 2, 3].map((n) => api(req({ messages: conv(n) })));
  assert.strictEqual(tours[0].lu, 0); // première question de la journée : écriture
  for (let n = 1; n < 4; n++) {
    // Relu : consignes + guide + site + blocs de la conversation + tout l'échange précédent ; seul le nouveau est écrit.
    assert.ok(tours[n].lu >= tours[n - 1].total, `question ${n + 1} : ${tours[n].lu} lus sur ${tours[n].total}`);
    assert.ok(tours[n].ecrit < 30, `question ${n + 1} : ${tours[n].ecrit} écrits`);
  }
  // Une autre personne dans les 5 minutes relit au moins consignes + guide + site.
  const autre = api(req({ appareil: 'Android, Chrome', messages: [{ role: 'user', content: 'Prix ?' }] }));
  assert.ok(autre.lu >= Math.round(req({}).system[1].text.length / 3.4));
});

test('cache : dans l\'appli, la fiche lue à la minute ne gâche pas d\'écriture, le guide reste relu', () => {
  const api = simulateurCache();
  const fiche = (h) => `# Fiche du compte de la personne (lue à l’instant, samedi 6 décembre ${h}, heure de Paris)`;
  const a = req({ page: 'appli', compte: fiche('12:01'), messages: conv(0) });
  assert.strictEqual(a.cache_control, undefined);
  api(a);
  const b = api(req({ page: 'appli', compte: fiche('12:03'), messages: conv(1) }));
  assert.ok(b.lu > 0 && b.ecrit === 0);
});

test('bilan du lundi : coût de l\'IA et part relue dans le cache', () => {
  assert.strictEqual(bilanIA([undefined, {}]), null);
  const b = bilanIA([{ reponses: 3, lu: 2e6, ecrit: 1e6, entree: 1e6, sortie: 1e5 }, { reponses: 1 }]);
  assert.strictEqual(b.reponses, 4);
  assert.ok(Math.abs(b.dollars - (2 * 0.1 + 2.5 + 2 + 1)) < 1e-9);
  assert.strictEqual(b.partCache, 0.5);
});

test('50 vraies questions (10/12) : forfait lu au chiffre près, nouvelle box sans panique, appel manqué expliqué simplement', () => {
  const guide = require('fs').readFileSync(require('path').join(__dirname, 'support-connaissances.md'), 'utf8');
  // « 850 Mo sur 1 Go » : le chat disait « passera au son seul » alors que c'est déjà le cas dès 80 %.
  assert.match(guide, /à partir de 80 % \(800 Mo sur 1 Go\), les appels vidéo se font déjà avec le son seul/);
  // Nouvelle box : la tablette reste en ligne par sa carte SIM, on le dit avant les étapes Wi-Fi.
  assert.match(guide, /Nouvelle box chez le proche : rien d'urgent, la tablette reste en ligne grâce à sa carte SIM/);
  // Appel vidéo sans réponse : d'abord « personne devant l'écran » et le petit message vidéo, pas la pastille d'emblée.
  assert.match(guide, /Appel vidéo qui a sonné sans réponse[^\n]*petit message vidéo/);
});

// Tanguy, 10/12 : « je veux acheter » au chat, stock épuisé → le bouton proposé était « Commander ».
test('stock épuisé : le chat du site propose « Être prévenu », jamais « Commander » (et l\'inverse avec du stock)', () => {
  const { STOCK_DISPONIBLE, STOCK_EPUISE, actionsDuSite } = require('./support')._test;
  assert.ok(!('commander' in actionsDuSite(STOCK_EPUISE)) && 'prevenir' in actionsDuSite(STOCK_EPUISE));
  const { STOCK_SUCCES } = require('./support')._test;
  assert.ok(!('commander' in actionsDuSite(STOCK_SUCCES)) && 'prevenir' in actionsDuSite(STOCK_SUCCES));
  assert.ok('commander' in actionsDuSite(STOCK_DISPONIBLE) && !('prevenir' in actionsDuSite(STOCK_DISPONIBLE)));
  // Stock illisible : « Commander », la page de commande vérifie elle-même.
  assert.ok('commander' in actionsDuSite('') && !('prevenir' in actionsDuSite('')));
  assert.doesNotMatch(consigneActions('site', STOCK_EPUISE), /\[ALLER:commander\]/);
  assert.match(consigneActions('site', STOCK_EPUISE), /\[ALLER:prevenir\]/);
  assert.doesNotMatch(consigneActions('site', STOCK_DISPONIBLE), /\[ALLER:prevenir\]/);
  assert.match(STOCK_EPUISE, /Ne propose jamais « Commander »/);
  // Commandes pas encore ouvertes (28/12) : pareil, sans dire que tout est parti.
  const { STOCK_BIENTOT } = require('./support')._test;
  assert.ok(!('commander' in actionsDuSite(STOCK_BIENTOT)) && 'prevenir' in actionsDuSite(STOCK_BIENTOT));
  assert.deepStrictEqual(lireReponse('Bien sûr !\n[ALLER:commander]', 'site', false, '', STOCK_BIENTOT).actions, ['prevenir']);
  // Filet : l'IA se trompe de bouton, le stock du moment corrige.
  assert.deepStrictEqual(lireReponse('Bonne idée !\n[ALLER:commander]', 'site', false, '', STOCK_EPUISE).actions, ['prevenir']);
  assert.deepStrictEqual(lireReponse('Bonne idée !\n[ALLER:prevenir]', 'site', false, '', STOCK_DISPONIBLE).actions, ['commander']);
  assert.deepStrictEqual(lireReponse('A.\n[ALLER:commander] [ALLER:prevenir]', 'site', false, '', STOCK_EPUISE).actions, ['prevenir']);
  // Dans l'appli, ni l'un ni l'autre.
  assert.strictEqual(lireReponse('A.\n[ALLER:prevenir]', 'appli', false, '', STOCK_EPUISE).actions, undefined);
});

test('site : le chat renvoie un client vers l\'onglet Aide de l\'appli, où il voit sa famille et sa tablette (Tanguy, 10/12)', () => {
  const site = req({}).system.map((x) => x.text).join('\n');
  assert.match(site, /depuis l\u2019appli Papote \(onglet « Aide »/);
  assert.match(site, /Ne dis jamais que, depuis l\u2019appli, tu n\u2019aurais pas accès/);
  const appli = req({ page: 'appli' }).system.map((x) => x.text).join('\n');
  assert.doesNotMatch(appli, /Ici, tu ne vois rien de son compte/);
  const { CONSIGNES } = require('./support')._test;
  assert.match(CONSIGNES, /qui t'écrit est un homme ou une femme : aucun accord/);
});

test('17/12 : [MOTIF:…] lu avant la marque, seulement dans l\'appli avec la demande guidée', () => {
  const { lireReponse } = require('./support')._test;
  const lu = lireReponse('Le chargeur fourni est remplacé.\n[MOTIF:chargeur]\n[CONTACT]', 'appli', true);
  assert.strictEqual(lu.motif, 'chargeur');
  assert.ok(lu.contact);
  assert.ok(!/MOTIF/.test(lu.reponse));
  assert.strictEqual(lireReponse('Ok.\n[MOTIF:inconnu]\n[CONTACT]', 'appli', true).motif, undefined);
  assert.strictEqual(lireReponse('Ok.\n[MOTIF:chargeur]\n[CONTACT]', 'site', true).motif, undefined);
  // Ancienne phrase dans une conversation gardée : la main est déjà passée.
  const { etatMain } = require('./support')._test;
  assert.strictEqual(etatMain([{ role: 'assistant', content: 'Remplissez la petite demande juste en dessous, avec une photo si vous pouvez.' }]), 'proposee');
});

test('17/12 : sujet deviné quand l\'assistant ne le donne pas', () => {
  const { devinerMotif } = require('./support')._test;
  assert.strictEqual(devinerMotif([{ role: 'user', content: 'Le chargeur ne marche plus' }]), 'chargeur');
  assert.strictEqual(devinerMotif([{ role: 'user', content: 'J\'ai été prélevé deux fois' }]), 'paiement');
  assert.strictEqual(devinerMotif([{ role: 'user', content: 'L\'écran est fissuré' }]), 'ecran');
  assert.strictEqual(devinerMotif([{ role: 'user', content: 'Bonjour, je veux parler à quelqu\'un' }]), null);
});

// ---------- Image jointe (20/12) ----------
test('image : jointe à la dernière question seulement, avec sa consigne ; rien ne change sans image', () => {
  const { imageValide, MENTION_IMAGE, CONSIGNE_IMAGE, CONSIGNE_IMAGE_VUE } = require('./support')._test;
  const messages = [{ role: 'user', content: 'Bonjour' }, { role: 'assistant', content: 'Bonjour !' }, { role: 'user', content: `${MENTION_IMAGE} Que veut dire ce message ?` }];
  const image = imageValide({ type: 'image/jpeg', data: 'QUJD' }, messages);
  assert.deepStrictEqual(image, { type: 'image/jpeg', data: 'QUJD' });
  const r = req({ messages, image });
  const derniere = r.messages[r.messages.length - 1];
  assert.deepStrictEqual(derniere.content[0], { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'QUJD' } });
  assert.strictEqual(derniere.content[1].text, messages[2].content);
  assert.deepStrictEqual(r.messages.slice(0, 2), messages.slice(0, 2));
  assert.strictEqual(r.system[r.system.length - 1].text, CONSIGNE_IMAGE);
  // Question suivante : l'image ne repart pas ; l'IA sait qu'elle l'a déjà vue (24/12 : elle pouvait la dire « pas arrivée »).
  const ensuite = req({ messages: [...messages, { role: 'assistant', content: 'C’est…' }, { role: 'user', content: 'Merci' }] });
  assert.ok(ensuite.messages.every((m) => typeof m.content === 'string'));
  assert.strictEqual(ensuite.system[ensuite.system.length - 1].text, CONSIGNE_IMAGE_VUE);
  // Mention sans image (perdue en route, ou plus de quota) : là, elle n'est vraiment pas arrivée.
  const perdue = req({ messages });
  assert.strictEqual(perdue.system[perdue.system.length - 1].text, CONSIGNE_IMAGE);
  assert.ok(!req({}).system.some((b) => b.text === CONSIGNE_IMAGE));
});

test('image : refusée si type, taille ou mention ne vont pas', () => {
  const { imageValide, MENTION_IMAGE } = require('./support')._test;
  const avec = [{ role: 'user', content: `${MENTION_IMAGE} x` }];
  assert.strictEqual(imageValide({ type: 'image/gif', data: 'QUJD' }, avec), null);
  assert.strictEqual(imageValide({ type: 'image/jpeg', data: 'pas du base64 !' }, avec), null);
  assert.strictEqual(imageValide({ type: 'image/jpeg', data: 'A'.repeat(2_000_001) }, avec), null);
  assert.strictEqual(imageValide({ type: 'image/jpeg', data: 'QUJD' }, [{ role: 'user', content: 'sans mention' }]), null);
  assert.strictEqual(imageValide(null, avec), null);
});

test('plafond du chat par jour : 500 de base, 2 de plus par tablette, 2 000 au plus (Tanguy 21/12)', () => {
  const { plafondQuestions, QUESTIONS_BASE, QUESTIONS_MAX } = require('./support')._test;
  assert.strictEqual(QUESTIONS_BASE, 500);
  assert.strictEqual(QUESTIONS_MAX, 2000);
  assert.strictEqual(plafondQuestions(0), 500);
  assert.strictEqual(plafondQuestions(null), 500);
  assert.strictEqual(plafondQuestions(100), 700);
  assert.strictEqual(plafondQuestions(750), 2000);
  assert.strictEqual(plafondQuestions(100000), 2000);
});

test('nombre de tablettes du chat : relu au plus une fois par heure, panne = dernier nombre connu', async () => {
  const { tablettesDuParc } = require('./support')._test;
  let lectures = 0;
  let panne = false;
  const db = { collectionGroup: () => ({ where: () => ({ count: () => ({ get: async () => {
    lectures += 1;
    if (panne) throw new Error('panne');
    return { data: () => ({ count: 42 }) };
  } }) }) }) };
  const t0 = Date.parse('2027-01-10T10:00:00Z');
  assert.strictEqual(await tablettesDuParc(db, t0), 42);
  assert.strictEqual(await tablettesDuParc(db, t0 + 30 * 60e3), 42);
  assert.strictEqual(lectures, 1);
  panne = true;
  assert.strictEqual(await tablettesDuParc(db, t0 + 61 * 60e3), 42);
  assert.strictEqual(lectures, 2);
});

// ---------- Danger, quand le chat ne peut pas répondre (Tanguy, 29/12) ----------
test('limite du jour ou panne : la panne d\'abord, puis le 15 si la personne parle d\'un danger', () => {
  const { avecLe15 } = require('./support')._test;
  const texte = 'Je suis indisponible pour le moment. Touchez « Contacter l’équipe » juste en dessous : nous vous recontacterons.';
  const dit = (content) => avecLe15(texte, [{ role: 'user', content: 'Bonjour' }, { role: 'assistant', content: 'Bonjour !' }, { role: 'user', content }]);
  assert.strictEqual(dit('Papa est tombé, il a très mal'), 'Je suis indisponible pour le moment.\n\nSi quelqu’un est en danger, appelez le 15 ou le 112 tout de suite.');
  assert.strictEqual(dit('La tablette est tombée'), texte);
  assert.strictEqual(dit('Combien ça coûte ?'), texte);
  // Phrase courte du 31/12 : un seul point, pas deux.
  assert.strictEqual(avecLe15('Je suis indisponible pour le moment.', [{ role: 'user', content: 'Papa est tombé, il a très mal' }]), 'Je suis indisponible pour le moment.\n\nSi quelqu’un est en danger, appelez le 15 ou le 112 tout de suite.');
});

// Deux boutons quand la demande peut vouloir dire deux choses (Tanguy, 30/12 : « je veux appeler »).
test('choix : une question courte et deux boutons, avec le nom du proche ; mots tenus par le serveur', () => {
  const { lireReponse, CHOIX, ACTIONS } = require('./support')._test;
  const fiche = require('./fiche-chat');
  const compte = (role) => fiche.blocFiche(fiche.resumeFamille({ nom: 'Mamie Emma', tablettes: [], membres: [], abonnement: {} }, { role }, Date.now()), Date.now());
  const lire = (t, page, role) => lireReponse(t, page, true, '', '', 'je veux appeler', page === 'appli' ? compte(role) : '');
  assert.deepStrictEqual(lire('Bien sûr !\n[CHOIX:appeler]', 'appli', 'responsable'), { reponse: 'Qui voulez-vous appeler ?', contact: true,
    choix: [{ action: 'appeler', texte: 'Appeler Mamie Emma' }, { action: 'equipe', texte: 'Contacter l’équipe' }] });
  assert.strictEqual(lire('[CHOIX:appeler]', 'site').choix[0].texte, 'Appeler votre proche');
  assert.deepStrictEqual(lire('[CHOIX:son]', 'appli', 'responsable').actions, ['volumes', 'sonnerie'], 'bulle d\'avant : ses boutons habituels');
  // Réglages fermés à un simple proche, cas inconnu, page qui ne l'a pas : la balise disparaît, rien d'autre.
  for (const [t, page, role] of [['A. [CHOIX:son]', 'appli', 'membre'], ['A. [CHOIX:inconnu]', 'appli', 'responsable'], ['A. [CHOIX:son]', 'site']]) {
    assert.deepStrictEqual(lire(t, page, role), { reponse: 'A.', contact: false });
  }
  for (const [nom, c] of Object.entries(CHOIX)) {
    assert.strictEqual(c.boutons.length, 2, nom);
    assert.ok(c.question.length <= 40, nom);
    for (const [a, texte] of c.boutons) { assert.ok(['appeler', 'equipe'].includes(a) || Object.hasOwn(ACTIONS.appli, a), a); assert.ok(texte.length <= 24, texte); }
  }
});

test('deux boutons en tout quand la main est passée', () => {
  const { lireReponse } = require('./support')._test;
  const lu = lireReponse('Voyez ici.\n[ALLER:abonnement] [ALLER:wifi]\n[CONTACT]', 'appli');
  assert.ok(lu.contact);
  assert.deepStrictEqual(lu.actions, ['abonnement']);
});

test('panne ou limite du jour : idées noires, le 3114 en plus du 15', () => {
  const { avecLe15 } = require('./support')._test;
  const dit = (content) => avecLe15('Je suis indisponible pour le moment. Touchez « Contacter l’équipe ».', [{ role: 'user', content }]);
  assert.match(dit('je veux mourir'), /le 15 ou le 112 tout de suite\. Le 3114 est là aussi/);
  assert.doesNotMatch(dit('Papa est tombé'), /3114/);
});

test('fiche et suivi : l\'offre de la famille est dite au chat (box = sans carte SIM, ni SMS)', () => {
  const f = require('./fiche-chat');
  const d = (formule) => ({ nom: 'Mamie Rose', abonnement: { statut: 'actif', formule }, tablettes: [], proches: 1, enAttente: 0, stock: [], sim: null, commande: null });
  assert.match(f.resumeFamille(d('wifi'), { role: 'membre' }, 0), /Offre : sur la box du proche, 19,90 € par mois, SANS carte SIM/);
  assert.match(f.resumeFamille(d('sim'), { role: 'membre' }, 0), /Offre : avec carte SIM, 29,90 €/);
  assert.doesNotMatch(f.resumeFamille(d(undefined), { role: 'membre' }, 0), /Offre :/);
  assert.match(f.blocCommande({ expedition: 'a-preparer', formule: 'wifi' }, 0), /SANS carte SIM/);
});

// ---------- 2e agent neuf (31/12) ----------
test('sujet de la demande : « rappelez-moi », « personne », « bénévole » n\'ouvrent plus une panne d\'appel ou un vol', () => {
  const { devinerMotif } = require('./support')._test;
  const u = (...t) => devinerMotif(t.map((content) => ({ role: 'user', content })));
  for (const q of ['Non, rappelez-moi', 'Je veux parler à une personne', 'Je m\'appelle Odile, je veux un humain', 'Pouvez-vous m\'appeler ?', 'La bénévole ne peut pas entrer', 'je suis perdue']) assert.strictEqual(u(q), null, q);
  assert.strictEqual(u('Mon paiement est refusé', 'non rappelez-moi'), 'paiement');
  for (const q of ['L\'appel vidéo ne marche pas', 'Je n\'arrive pas à appeler Mamie', 'ça ne sonne pas', 'Les appels coupent']) assert.strictEqual(u(q), 'appels', q);
  for (const q of ['On m\'a volé la tablette', 'La tablette est perdue', 'J\'ai perdu la tablette']) assert.strictEqual(u(q), 'vol', q);
});

test('demande envoyée après une panne : reconnue, même réunie avec la question restée sans réponse', () => {
  const m = nettoyer([{ role: 'user', content: 'Le chargeur est mort' }, { role: 'user', content: '(Demande de rappel envoyée)' }, { role: 'assistant', content: 'Merci !' }, { role: 'user', content: 'ok' }]);
  assert.strictEqual(etatMain(m), 'envoyee');
});

test('balises écrites un peu autrement par l\'IA : jamais montrées, toujours comprises', () => {
  const motif = lireReponse('Je vois.\n[MOTIF : panne]\n[CONTACT]', 'appli', true, '');
  assert.strictEqual(motif.motif, 'panne');
  assert.doesNotMatch(motif.reponse, /MOTIF/);
  const remarque = lireReponse('Merci.\n[ALLER:remarque]\n[REMARQUE: J\'aimerais un écran\nplus lumineux.]', 'appli', true, '');
  assert.deepStrictEqual([remarque.reponse, remarque.remarque], ['Merci.', 'J\'aimerais un écran plus lumineux.']);
  assert.strictEqual(lireReponse('Dites-moi.\n[CONTACT].', 'appli', true, '').contact, true);
});

test('suivi de commande : « peut-etre » tapé après le vrai code ne prend pas sa place', () => {
  const { trouverCodeEmail } = require('./fiche-chat');
  const u = (...t) => trouverCodeEmail(t.map((content) => ({ role: 'user', content })));
  assert.deepStrictEqual(u('ABCD-2345 et odile@exemple.fr', 'il est peut-etre au relais ?'), { code: 'ABCD2345', email: 'odile@exemple.fr' });
  assert.deepStrictEqual(u('peut-etre abcd-efgh, odile@exemple.fr'), { code: 'ABCDEFGH', email: 'odile@exemple.fr' });
  assert.strictEqual(u('odile@exemple.fr, je me suis peut-etre trompée'), null);
});

test('« rappelez-moi » : l\'objet d\'abord, sans bouton ; le bouton dès la deuxième demande (Tanguy, 31/12)', () => {
  const { filetQuelquUn, demandeQuelquUn } = require('./support')._test;
  const u = (...t) => t.flatMap((c, i) => [...(i ? [{ role: 'assistant', content: 'Oui ?' }] : []), { role: 'user', content: c }]);
  for (const q of ['Rappelez-moi', 'rappelez moi svp', 'Je veux parler à quelqu’un', 'Bonjour, je voudrais être rappelée', 'je veux un humain', 'Comment vous joindre ?', 'Un numéro ?', 'Pouvez-vous me rappeler ?', 'contactez-moi']) {
    assert.strictEqual(demandeQuelquUn(u(q)), 'premiere', q);
    assert.strictEqual(demandeQuelquUn(u('Bonjour', q)), 'premiere', q);
    assert.strictEqual(demandeQuelquUn(u('La tablette est noire', q)), 'encore', q);
  }
  assert.strictEqual(demandeQuelquUn(u('Rappelez-moi', 'Non, rappelez-moi')), 'encore');
  for (const q of ['Rappelez-moi, mon écran est cassé', 'Mon écran est cassé', 'Comment appeler Mamie ?', 'Je veux appeler', 'Je veux appeler quelqu’un', 'Je suis tombée, appelez-moi le 15', 'Bonjour', 'Quel est le numéro de la tablette ?', 'Oui']) {
    assert.strictEqual(demandeQuelquUn(u(q)), '', q);
  }
  // L'IA donne le bouton trop vite : retiré. Elle l'oublie à la deuxième demande : il est là.
  const vite = filetQuelquUn({ reponse: 'Oui.', contact: true }, u('Rappelez-moi'), 'site', false, '');
  assert.deepStrictEqual(vite, { reponse: 'Bien sûr, l\u2019équipe peut vous rappeler. Dites-moi d\u2019abord ce qu\u2019il vous faut.', contact: false });
  const encore = filetQuelquUn({ reponse: 'De quoi s\'agit-il ?', contact: false }, u('Rappelez-moi', 'je veux parler à quelqu\'un'), 'site', false, '');
  assert.strictEqual(encore.contact, true);
  assert.ok(encore.reponse.endsWith(PHRASE_RAPPEL));
  // Le reste passe tel quel : écran cassé (bouton tout de suite), demande déjà envoyée.
  const casse = { reponse: 'Un écran cassé…', contact: true };
  assert.strictEqual(filetQuelquUn(casse, u('Mon écran est cassé'), 'appli', true, ''), casse);
  const parti = { reponse: 'Votre demande est partie.', contact: false };
  assert.strictEqual(filetQuelquUn(parti, u('Mon écran est cassé', 'Rappelez-moi'), 'appli', true, 'envoyee'), parti);
});

// ───── 5e passe (1er janvier) ─────
test('5e passe : « donnez-moi le numéro » dans l\'appli, la réponse sur la tablette reste ; celui de l\'équipe, le bouton', () => {
  const { filetQuelquUn } = require('./support')._test;
  const u = (...t) => t.flatMap((c, i) => [...(i ? [{ role: 'assistant', content: 'Oui ?' }] : []), { role: 'user', content: c }]);
  const lu = { reponse: 'Il est dans « La famille ».', contact: false, actions: ['numero'] };
  assert.strictEqual(filetQuelquUn(lu, u('Je ne reconnais pas ses appels', 'Donnez-moi le numéro'), 'appli', true, ''), lu);
  for (const t of [['Mon écran est cassé', 'votre numéro de téléphone'], ['Rappelez-moi', 'donnez-moi le numéro']]) {
    assert.strictEqual(filetQuelquUn(lu, u(...t), 'appli', true, '').contact, true, t[1]);
  }
  assert.strictEqual(filetQuelquUn(lu, u('Une panne', 'Donnez-moi le numéro'), 'site', false, '').contact, true);
});

// ───── 4e passe (31/12) ─────
test('4e passe : le bouton « Contacter l\'équipe » revient dès que la réponse le cite ou que la personne accepte', () => {
  const { filetQuelquUn } = require('./support')._test;
  assert.deepStrictEqual(lireReponse('Bien sûr. Touchez « Contacter l’équipe » plus haut : réponse sous 48 h.', 'appli', true, 'proposee'),
    { reponse: 'Bien sûr. Touchez « Contacter l’équipe » juste en dessous : réponse sous 48 h.', contact: true });
  assert.strictEqual(lireReponse('Votre demande est partie, inutile de toucher « Contacter l’équipe ».', 'appli', true, 'envoyee').contact, false);
  assert.doesNotMatch(consigneMain('appli', true, 'proposee'), /plus haut : l'équipe/);
  const fil = (q) => [{ role: 'user', content: 'Mon écran est cassé' }, { role: 'assistant', content: 'Un écran cassé…\n\n' + PHRASE_DECLARATION }, { role: 'user', content: q }];
  const lu = { reponse: 'Très bien.', contact: false };
  assert.strictEqual(filetQuelquUn(lu, fil('Oui, je veux bien'), 'appli', true, 'proposee').contact, true);
  assert.strictEqual(filetQuelquUn(lu, fil('Combien de temps ?'), 'appli', true, 'proposee'), lu);
});

test('4e passe : prix demandé sur le site, « Commander » (ou « Être prévenu ») toujours là, sans contact', () => {
  const { STOCK_EPUISE } = require('./support')._test;
  const r = 'La mise en service est à 60 €, puis 29,90 € par mois tout compris.';
  assert.deepStrictEqual(lireReponse(r, 'site', false, '', '', 'c combien'), { reponse: r, contact: false, actions: ['commander'] });
  assert.deepStrictEqual(lireReponse(r, 'site', false, '', STOCK_EPUISE, 'Quel est le prix ?').actions, ['prevenir']);
  assert.strictEqual(lireReponse(r, 'site', false, '', '', 'On m’a prélevé, combien je dois ?').actions, undefined);
  assert.strictEqual(lireReponse(r, 'appli', true, '', '', 'c combien').actions, undefined);
});

test('4e passe : « combien ça coûte ? » puis « rappelez-moi » ne force pas le bouton ; fautes comprises', () => {
  const { demandeQuelquUn } = require('./support')._test;
  const u = (...t) => t.map((content) => ({ role: 'user', content }));
  assert.strictEqual(demandeQuelquUn(u('Combien ça coûte ?', 'Rappelez-moi')), '');
  assert.strictEqual(demandeQuelquUn(u('Combien ça coûte ?', 'Rappelez-moi', 'rapelez moi')), 'encore');
  assert.strictEqual(demandeQuelquUn(u('Quel bazar, rien ne marche', 'Rappelez-moi')), 'encore');
  for (const q of ['rapelez moi', 'rappeler moi', 'apelez moi svp', 'je veut parlé a quelquun']) assert.strictEqual(demandeQuelquUn(u(q)), 'premiere', q);
});

test('4e passe : une remarque ne propose pas aussi « Contacter l\'équipe » ; image de trop : on ne demande pas de la renvoyer', () => {
  const r = lireReponse('Bonne idée, l’équipe la recevra.\n[ALLER:remarque]\n[REMARQUE: Un rappel vocal]', 'appli', true, '');
  assert.strictEqual(r.contact, false);
  assert.deepStrictEqual(r.actions, ['remarque']);
  const { requeteChat, MENTION_IMAGE } = require('./support')._test;
  const q = { texte: '', page: 'appli', declaration: true, messages: [{ role: 'user', content: `${MENTION_IMAGE} écran bizarre` }] };
  const dit = (x) => requeteChat(x).system.map((b) => b.text).join('\n');
  assert.match(dit({ ...q, imageRefusee: true }), /ne lui demande pas de la renvoyer/);
  assert.match(dit(q), /propose de la renvoyer/);
});

test('4e passe : longue conversation, la demande déjà envoyée n\'est pas oubliée au bout de 6 échanges', () => {
  const m = [{ role: 'user', content: 'Écran cassé' }, { role: 'assistant', content: PHRASE_DECLARATION }, { role: 'user', content: '(Demande envoyée)' }];
  for (let i = 0; i < 8; i++) m.push({ role: 'assistant', content: `r${i}` }, { role: 'user', content: `q${i}` });
  assert.strictEqual(etatMain(nettoyer(m)), 'envoyee');
});
