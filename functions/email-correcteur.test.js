// Fautes de frappe dans l'e-mail sur le site (vitrine/email-correcteur.js, Tanguy 12/11 point 43).
const test = require('node:test');
const assert = require('node:assert');
const { suggestion, sure } = require('../vitrine/email-correcteur.js');

test('fautes courantes : la bonne adresse est proposée', () => {
  const cas = {
    'jean@gmail.con': 'jean@gmail.com', 'jean@gmial.com': 'jean@gmail.com', 'jean@gmal.com': 'jean@gmail.com',
    'jean@gamil.com': 'jean@gmail.com', 'jean@gmail.fr': 'jean@gmail.com', 'jean@gmail.co': 'jean@gmail.com',
    'jean@hotmial.fr': 'jean@hotmail.fr', 'jean@hotmail.f': 'jean@hotmail.fr', 'jean@hotmai.fr': 'jean@hotmail.fr',
    'jean@orange.f': 'jean@orange.fr', 'jean@ornage.fr': 'jean@orange.fr', 'jean@wanado.fr': 'jean@wanadoo.fr',
    'jean@yahooo.fr': 'jean@yahoo.fr', 'jean@laposte.fr': 'jean@laposte.net', 'jean@lapost.net': 'jean@laposte.net',
    'jean@free.f': 'jean@free.fr', 'jean@icloud.con': 'jean@icloud.com', 'jean@outlok.fr': 'jean@outlook.fr',
    'Jean.Dupont@Gmail.Con': 'jean.dupont@gmail.com', 'jean@gmail.com.': 'jean@gmail.com', 'jean@gmail,com': 'jean@gmail.com',
    'jean@monentreprise.con': 'jean@monentreprise.com', 'jean@mairie-lyon.frr': 'jean@mairie-lyon.fr',
  };
  for (const [saisie, voulu] of Object.entries(cas)) assert.strictEqual(suggestion(saisie), voulu, saisie);
});

test('adresses correctes ou inconnues : rien n\'est proposé (on ne gêne jamais pour rien)', () => {
  for (const mel of ['jean@gmail.com', 'jean@orange.fr', 'jean@free.fr', 'jean@sfr.fr', 'jean@laposte.net', 'jean@gmx.fr',
    'jean@outlook.com', 'jean@proton.me', 'jean@mapapote.fr', 'jean@cabinet-martin.fr', 'jean@univ-lyon1.fr',
    'jean@orange.com', 'jean@free.com', 'jean@sncf.fr', 'jean@edf.fr', 'jean@ac-lyon.fr', 'jean@me.com', 'jean@msn.com',
    '', 'jean', '@gmail.com', 'jean@', null]) {
    assert.strictEqual(suggestion(mel), null, String(mel));
  }
});

test('vraies boîtes d\'autres pays ou peu connues : jamais prises pour des fautes (31/12)', () => {
  for (const d of ['mail.com', 'ymail.com', 'email.com', 'mailo.com', 'hotmail.be', 'hotmail.it', 'hotmail.co.uk', 'yahoo.be', 'yahoo.es', 'yahoo.co.uk',
    'outlook.be', 'live.be', 'gmx.net', 'telenet.be', 'skynet.be', 'pt.lu', 'orange.be', 'wanadoo.es', 'laposte.fr', 'sfr.com']) {
    assert.strictEqual(sure('jean@' + d), null, d);
    if (d !== 'laposte.fr') assert.strictEqual(suggestion('jean@' + d), null, d);
  }
});

test('fautes sûres : imposées au moment de payer ; dans le doute, seulement proposées', () => {
  const sures = { 'gmial.com': 'gmail.com', 'gmial.fr': 'gmail.com', 'gmail.fr': 'gmail.com', 'gmail.con': 'gmail.com', 'gmal.com': 'gmail.com', 'hotmial.com': 'hotmail.com',
    'hotmial.fr': 'hotmail.fr', 'hotmial.be': 'hotmail.be', 'hotmail.con': 'hotmail.com', 'ornage.fr': 'orange.fr', 'wanado.fr': 'wanadoo.fr', 'yahou.fr': 'yahoo.fr',
    'outlok.com': 'outlook.com', 'lapost.net': 'laposte.net', 'iclud.com': 'icloud.com', 'monentreprise.con': 'monentreprise.com', 'free.f': 'free.fr' };
  for (const [d, voulu] of Object.entries(sures)) assert.strictEqual(sure('jean@' + d), 'jean@' + voulu, d);
  for (const d of ['tree.fr', 'grange.fr', 'orage.fr', 'cabinet.cm', 'gmail.com', 'orange.fr', 'mapapote.fr']) assert.strictEqual(sure('jean@' + d), null, d);
});
