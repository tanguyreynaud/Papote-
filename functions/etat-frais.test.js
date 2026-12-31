const test = require('node:test');
const assert = require('node:assert');
const ef = require('./etat-frais');

test('état frais : la phrase de la tablette devient des mots simples, sans dBm ni bande', () => {
  const m = ef.lirePhrase('Wifi « Maison », internet OK, carte SIM présente (réseau 4G, Orange LTE bande 20 -97 dBm). Batterie 65 % (en charge). Version 2.99.139, canal normal.');
  assert.strictEqual(m, 'sur le Wi-Fi « Maison » ; internet fonctionne ; bon réseau mobile ; batterie 65 %, en charge ; version 2.99.139');
  assert.doesNotMatch(m, /dBm|bande|canal/);
  const sim = ef.lirePhrase('Pas de wifi, internet OK, carte SIM présente (réseau 4G, Orange LTE -112 dBm). Batterie 18 %. Version 2.99.139, canal test.');
  assert.match(sim, /sur la carte SIM ; internet fonctionne ; réseau mobile faible ; batterie 18 %, pas en charge/);
  assert.match(ef.lirePhrase('Pas de wifi, pas d\'internet. Batterie 50 %.'), /PAS d’internet/);
  assert.strictEqual(ef.lirePhrase('État indisponible.'), null);
});

test('état frais : bloc pour l\'IA, répondu ou muette', () => {
  assert.match(ef.blocEtat({ repondu: true, phrase: 'Wifi « A », internet OK. Batterie 90 %. Version 2.99.1, canal normal.', secondes: 3 }), /vient de répondre \(en 3 s\) : sur le Wi-Fi « A »/);
  assert.match(ef.blocEtat({ repondu: false }), /n’a pas répondu en 10 secondes/);
  assert.strictEqual(ef.blocEtat({ repondu: true, phrase: 'Ordre inconnu.' }), '');
  assert.strictEqual(ef.blocEtat(null), '');
});

test('état frais : la tablette est interrogée pour une panne ou son état, pas pour le seul mot « tablette » ou « appeler »', () => {
  const oui = ['La tablette ne répond plus','les photos n’arrivent pas',"Les photos n'arrivent plus",'écran noir','L’écran est noir','elle ne sonne pas','Wifi ?','La tablette est en ligne ?','La tablette est-elle allumée ?','Quelle est la batterie de la tablette ?','La tablette ne charge pas','ça ne marche pas','L’appel vidéo ne marche pas','La tablette est bloquée','Elle ne s’allume plus','La tablette que j’ai commandée ne s’allume pas','Il n’y a plus de son','La tablette marche ?','Pas d’internet chez Mamie','La tablette est tombée, elle ne répond plus','écran noir après une chute','La tablette est hors ligne depuis hier','l’image se coupe','Est-ce que la tablette va bien ?','mamie ne recoit plus mes photos','la tablette marche pas'];
  const non = ['comment vous contacter','Comment vous contacter ?','Comment vous appeler ?','Quel est votre numéro pour vous appeler ?','Je n’arrive pas à vous joindre',"je n'arrive pas à payer",'Comment rendre la tablette ?','Combien coûte la tablette ?','Commander une deuxième tablette','Comment changer le nom de la tablette ?','Mamie peut-elle appeler un médecin ?','Comment lancer un appel vidéo ?','Quel est le forfait internet ?','Comment inviter un proche ?','Mon paiement ne marche pas','Le code reçu par SMS ne marche pas','Le lien ne marche pas','Mon téléphone ne sonne pas quand Mamie appelle','Je veux résilier et rendre la tablette','Comment écrire un message ?','La tablette est-elle étanche ?','Changer le volume de la tablette','Peut-on éteindre la tablette ?','Vous ne répondez pas ?','Combien ça coûte ?','Changer mon e-mail','Ajouter un rappel de médicament','Mamie peut-elle répondre ?','Je n’ai pas reçu l’e-mail','comment allumer les jeux','La tablette fonctionne-t-elle à l’étranger ?','Où acheter un chargeur ?','Mon colis n’arrive pas','Je n’arrive pas à me connecter'];
  for (const q of oui) assert.ok(ef.aInterroger(q), q);
  for (const q of non) assert.ok(!ef.aInterroger(q), q);
});

test('état frais : seul le dernier message décide, pas la question d\'avant restée sans réponse', async () => {
  const { etatDeLaTablette, nettoyer } = require('./support')._test;
  const recus = [{ role: 'user', content: 'La tablette ne répond plus' }, { role: 'user', content: 'Comment vous contacter ?' }];
  const etapes = [];
  assert.strictEqual(await etatDeLaTablette('f', { tablettes: [{ id: 't' }] }, nettoyer(recus), (e) => etapes.push(e), recus), '');
  assert.deepStrictEqual(etapes, []);
});

// Faux Firestore : un ordre posé, une réponse de la tablette (ou rien), l'ordre effacé ensuite.
function fausseBase({ reponse, apresMs = 5 }) {
  const ecrits = [];
  const effaces = [];
  const db = {
    collection: (chemin) => ({
      doc: () => {
        let ecoute = null;
        const ref = {
          path: `${chemin}/x`,
          set: async (d) => { ecrits.push(d); if (reponse) setTimeout(() => ecoute && ecoute({ exists: true, data: () => ({ ...d, ...reponse }) }), apresMs); },
          onSnapshot: (ok) => { ecoute = ok; ok({ exists: true, data: () => ({ state: 'pending' }) }); return () => { ecoute = null; }; },
          delete: async () => { effaces.push(ref.path); },
        };
        return ref;
      },
    }),
  };
  return { db, ecrits, effaces };
}

test('état frais : ordre « status » posé pour la bonne tablette, réponse lue, ordre effacé, gardé 2 min', async () => {
  ef._vider();
  const b = fausseBase({ reponse: { state: 'done', result: 'Wifi « M », internet OK. Batterie 70 %. Version 2.99.1, canal normal.' } });
  let t = 1_000_000;
  const deps = { db: b.db, horodatage: () => 'H', maintenant: () => t };
  const r = await ef.demander(deps, 'F1', 'TAB');
  assert.strictEqual(r.repondu, true);
  assert.deepStrictEqual(b.ecrits[0], { type: 'status', target: 'TAB', createdBy: 'chat', createdAt: 'H', state: 'pending' });
  assert.deepStrictEqual(b.effaces, ['families/F1/commands/x']);
  t += 60_000;
  assert.strictEqual(await ef.demander(deps, 'F1', 'TAB'), r); // même réponse, pas de nouvel ordre
  assert.strictEqual(b.ecrits.length, 1);
  t += 61_000;
  await ef.demander(deps, 'F1', 'TAB');
  assert.strictEqual(b.ecrits.length, 2);
});

test('état frais : tablette muette → « pas répondu » après l\'attente, ordre retiré', async () => {
  ef._vider();
  const b = fausseBase({ reponse: null });
  const r = await ef.demander({ db: b.db, horodatage: () => 'H', attenteMs: 30 }, 'F2', 'TAB');
  assert.deepStrictEqual(r, { repondu: false });
  assert.strictEqual(b.effaces.length, 1);
});

test('état frais : écriture impossible → null (le chat répond avec la fiche habituelle)', async () => {
  ef._vider();
  const db = { collection: () => ({ doc: () => ({ set: async () => { throw new Error('non'); } }) }) };
  assert.strictEqual(await ef.demander({ db, horodatage: () => 'H' }, 'F3', 'TAB'), null);
  assert.strictEqual(await ef.demander({ db, horodatage: () => 'H' }, 'F3', null), null);
});

test('danger : une personne, jamais la tablette', () => {
  for (const q of ['Papa est tombé, il a très mal', 'Maman est tombée, elle ne répond plus', 'elle respire mal', 'au secours']) assert.ok(ef.danger(q), q);
  for (const q of ['La tablette est tombée', 'écran noir après une chute', 'elle ne sonne pas', 'Comment envoyer une photo ?']) assert.ok(!ef.danger(q), q);
});

test('danger : même règle dans la bulle du chat (sans connexion) et sur le serveur', () => {
  const lire = (f) => require('node:fs').readFileSync(require('node:path').join(__dirname, f), 'utf8');
  const serveur = lire('etat-frais.js');
  const bulle = lire('../vitrine/chat-support.js');
  for (const nom of ['DANGER', 'NOMME_LA_TABLETTE', 'PERSONNE_EN_DANGER', 'IDEES_NOIRES']) {
    const regle = serveur.match(new RegExp(`const ${nom} = (/.*/i);`))[1];
    assert.ok(bulle.includes(`${regle}.test(q)`), nom);
  }
});

test('quelqu\'un est peut-être en danger : la réponse n\'attend pas la tablette', () => {
  for (const q of ['Papa est tombé et ne répond plus', 'Maman est tombée, elle ne répond plus', 'Mon père a fait un malaise il ne répond pas à mes appels', 'elle respire mal, je n’arrive pas à la joindre']) {
    assert.ok(!ef.aInterroger(q), q);
  }
  for (const q of ['La tablette est tombée, elle ne répond plus', 'écran noir après une chute', 'La tablette ne répond plus', 'elle ne sonne pas']) assert.ok(ef.aInterroger(q), q);
});

test('danger : AVC, malaise cardiaque, blessure, incendie, médicaments avalés ; la personne tombée près de la tablette', () => {
  for (const q of ['ma mère a mal à la poitrine', 'elle a du mal à parler et la bouche tordue', 'elle a perdu connaissance', 'elle s’est blessée',
    'il y a le feu chez elle', 'elle a avalé trop de médicaments', 'elle a etouffe', 'Mamie est tombée, la tablette est à côté d’elle']) assert.ok(ef.danger(q), q);
  for (const q of ['Mamie a fait tomber la tablette', 'la tablette de maman est tombée', 'j’ai pris connaissance des conditions', 'ma mère a cassé l’écran', 'cadeau feutre']) assert.ok(!ef.danger(q), q);
});

test('idées noires : reconnues, sans confondre un décès, un rire ou la fin de l\'abonnement', () => {
  for (const q of ['je veux mourir', 'j’ai envie d’en finir', 'Mamie dit qu’elle veut se suicider', 'je veux en finir avec la vie', 'je ne veux plus vivre', 'elle veut mourir']) {
    assert.ok(ef.ideesNoires(q) && ef.danger(q), q);
  }
  for (const q of ['ma mère vient de mourir', 'envie de mourir de rire', 'je veux en finir avec l’abonnement', 'mon père est décédé']) assert.ok(!ef.ideesNoires(q), q);
});

test('tablette muette sur la box : on parle de la box, jamais d\'une carte SIM à vérifier', () => {
  assert.match(ef.blocEtat({ repondu: false }, true), /sans carte SIM : fais aussi vérifier que la box/);
  assert.doesNotMatch(ef.blocEtat({ repondu: false }, true), /carte SIM reste/);
  assert.match(ef.blocEtat({ repondu: false }), /carte SIM reste à faire vérifier/);
});

test('danger : crise cardiaque, hémorragie, agression, proche qui ne bouge ou ne se réveille plus (31/12)', () => {
  for (const q of ['Papa fait une crise cardiaque', 'arrêt cardiaque', 'hémorragie', 'elle se fait agresser', 'Mamie ne bouge plus', 'mon père ne se réveille pas']) assert.ok(ef.danger(q), q);
  for (const q of ['l’image ne bouge plus', 'la tablette ne se réveille pas', 'la tablette de Mamie ne bouge plus', 'c’est un peu agressif comme son']) assert.ok(!ef.danger(q), q);
});
