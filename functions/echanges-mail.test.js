'use strict';

const test = require('node:test');
const assert = require('node:assert');
const e = require('./echanges-mail');

// Boîte contact@ imitée : des e-mails par dossier, déjà « lus » par le parseur (le contenu téléchargé est l'objet).
function fausseBoite(dossiers) {
  const ajoutes = [];
  return {
    ajoutes,
    async list() { return [{ path: 'INBOX' }, { path: 'Envoyés', specialUse: '\\Sent' }, { path: 'Spam', specialUse: '\\Junk' }]; },
    dossier: null,
    async getMailboxLock(d) { this.dossier = d; return { release() {} }; },
    async search(q) {
      const adresse = q.or[0].from;
      return (dossiers[this.dossier] || []).map((m, i) => [m, i + 1])
        .filter(([m]) => [m.de, ...(m.a || [])].includes(adresse) && m.date >= q.since).map(([, i]) => i);
    },
    async download(uid) { return { content: dossiers[this.dossier][Number(uid) - 1] }; },
    async append(chemin, brut, drapeaux) { ajoutes.push({ chemin, brut, drapeaux }); },
  };
}
const parseur = async (m) => ({
  messageId: m.id, date: m.date, subject: m.sujet, text: m.texte,
  from: { value: [{ address: m.de }] }, to: { value: (m.a || []).map((address) => ({ address })) },
});
const J = 86400000;
const MAINTENANT = Date.UTC(2027, 1, 28, 10);

test('lire : reçus et envoyés de cette adresse seulement, du plus récent au plus ancien, sans doublon ni vieux e-mail', async () => {
  const boite = fausseBoite({
    INBOX: [
      { id: '<a@x>', de: 'claire@exemple.fr', sujet: 'Le son', texte: 'Bonjour,\nle son est faible.\n\nLe 27 févr. 2027, Papote a écrit :\n> Bonjour Claire', date: new Date(MAINTENANT - 2 * J) },
      { id: '<b@x>', de: 'autre@exemple.fr', sujet: 'Autre', texte: 'pas elle', date: new Date(MAINTENANT - J) },
      { id: '<v@x>', de: 'claire@exemple.fr', sujet: 'Vieux', texte: 'il y a deux ans', date: new Date(MAINTENANT - 800 * J) },
    ],
    Envoyés: [
      { id: '<c@x>', de: 'contact@mapapote.fr', a: ['claire@exemple.fr'], sujet: 'Re: Le son', texte: 'Je regarde.', date: new Date(MAINTENANT - J) },
      { id: '<a@x>', de: 'claire@exemple.fr', sujet: 'Le son', texte: 'copie', date: new Date(MAINTENANT - 2 * J) },
    ],
  });
  const l = await e.lire({ client: boite, simpleParser: parseur, email: 'Claire@Exemple.fr', maintenant: MAINTENANT });
  assert.deepStrictEqual(l.map((m) => [m.id, m.sens]), [['<c@x>', 'envoye'], ['<a@x>', 'recu']]);
  assert.strictEqual(l[1].texte, 'Bonjour,\nle son est faible.', 'la citation de l\'e-mail d\'avant est retirée');
});

test('lire : un e-mail classé indésirable le dit (l\'adresse du client peut être imitée)', async () => {
  const boite = fausseBoite({
    INBOX: [{ id: '<a@x>', de: 'claire@exemple.fr', sujet: 'Le son', texte: 'Bonjour', date: new Date(MAINTENANT - J) }],
    Junk: [{ id: '<p@x>', de: 'claire@exemple.fr', sujet: 'Adresse', texte: 'Envoyez ailleurs', date: new Date(MAINTENANT - 2 * J) }],
  });
  boite.list = async () => [{ path: 'INBOX' }, { path: 'Junk', specialUse: '\\Junk' }];
  const l = await e.lire({ client: boite, simpleParser: parseur, email: 'claire@exemple.fr', maintenant: MAINTENANT });
  assert.deepStrictEqual(l.map((m) => !!m.indesirable), [false, true]);
});

test('lire : pas d\'adresse, rien de lu', async () => {
  assert.deepStrictEqual(await e.lire({ client: null, simpleParser: parseur, email: '' }), []);
});

test('texteSansCitation : citations, « De : », signature mobile, longueur', () => {
  assert.strictEqual(e.texteSansCitation('Merci !\n\nEnvoyé de mon iPhone'), 'Merci !');
  assert.strictEqual(e.texteSansCitation('Oui.\nDe : Papote <contact@mapapote.fr>\nObjet : x'), 'Oui.');
  assert.strictEqual(e.texteSansCitation('x'.repeat(2000)).length, 1501);
});

test('reponse : même conversation, « Re: » une seule fois, texte échappé dans le HTML', () => {
  const r = e.reponse({ texte: 'Bonjour <Claire>,\n\nC\'est réglé.', sujet: 'Le son', reponseA: '<a@x>', references: ['<z@x>'] });
  assert.strictEqual(r.subject, 'Re: Le son');
  assert.strictEqual(r.headers['In-Reply-To'], '<a@x>');
  assert.strictEqual(r.headers.References, '<z@x> <a@x>');
  assert.match(r.html, /&lt;Claire&gt;/);
  assert.strictEqual(e.reponse({ texte: 'x', sujet: 'Re: Le son', reponseA: '<a@x>' }).subject, 'Re: Le son');
  assert.deepStrictEqual(e.reponse({ texte: 'x', sujet: 'Votre commande' }).headers, {});
});

test('rangerDansEnvoyes : une copie lue dans « Envoyés »', async () => {
  const boite = fausseBoite({});
  const contenu = e.reponse({ texte: 'Bonjour\nà vous', sujet: 'Le son', reponseA: '<a@x>' });
  assert.strictEqual(await e.rangerDansEnvoyes({ client: boite, de: 'contact@mapapote.fr', a: 'claire@exemple.fr', contenu, maintenant: MAINTENANT }), true);
  assert.strictEqual(boite.ajoutes[0].chemin, 'Envoyés');
  assert.match(boite.ajoutes[0].brut, /In-Reply-To: <a@x>/);
  assert.match(boite.ajoutes[0].brut, /\r\n\r\nBonjour\r\nà vous$/);
  assert.deepStrictEqual(boite.ajoutes[0].drapeaux, ['\\Seen']);
});

test('lire : l\'adresse exacte seulement (« marie@ » ne prend pas « anne-marie@ »), en-têtes de réponse filtrés', async () => {
  const boite = fausseBoite({
    INBOX: [
      { id: '<m@x>', de: 'marie@exemple.fr', sujet: 'Elle', texte: 'oui', date: new Date(MAINTENANT - J) },
      { id: '<am@x>', de: 'anne-marie@exemple.fr', sujet: 'Pas elle', texte: 'non', date: new Date(MAINTENANT - J) },
    ],
  });
  // La vraie recherche IMAP compare des morceaux : la fausse rend tout ce qui contient l'adresse.
  boite.search = async function () { return this.dossier === 'INBOX' ? [1, 2] : []; };
  const l = await e.lire({ client: boite, simpleParser: parseur, email: 'marie@exemple.fr', maintenant: MAINTENANT });
  assert.deepStrictEqual(l.map((m) => m.id), ['<m@x>']);
  const r = e.reponse({ texte: 'Bonjour', sujet: 'x', reponseA: '<a@x>\r\nBcc: pirate@x', references: ['<ok@x>', 'pas un id'] });
  assert.deepStrictEqual(r.headers, {});
});
