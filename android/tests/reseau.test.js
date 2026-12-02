// Tous les réseaux, un par un (Tanguy, 02/12 : « avec 4G, sans 4G, avec 4G + wifi, tout ») : ce que la page fait
// sur le Wi-Fi seul, la carte SIM seule, les deux, une box sans internet relayée par la carte SIM, et sans rien ;
// puis les bascules de l'un à l'autre. Pour chaque cas : l'étiquette « Pas d'internet », la radio (jamais sur la
// carte SIM), un envoi qui s'affiche et se ferme, et le SOS (carte SIM dès qu'elle peut téléphoner).
// Ce que seul un vrai réseau montre (antenne, push de Google, box qui redémarre) est dans la liste du vendredi.
// Lancement : node --test android/tests/reseau.test.js
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, envoi, lot } = require('./banc');

const PROCHES = {
  faces: {}, birthdays: [],
  people: [
    { uid: 'paul', name: 'Paul', tel: '0700000000', responsable: true },
    { uid: 'julie', name: 'Julie', tel: '0612345678', responsable: false },
  ],
};
const RADIO = { lecture: true, sos: true, meteo: true, rappelsAccueil: true, radio: { nom: 'France Bleu', url: 'https://radio.exemple/flux.mp3' } };

// reseau : ce que Wifi.status donne à la page ; telephone : la carte SIM peut passer un appel (réseau téléphonique).
const RESEAUX = {
  'Wi-Fi seul (pas de carte SIM)': { reseau: { wifi: 'Box', internet: true, mobile: false, sim: false, via: 'wifi' }, telephone: false, radio: true, etiquette: false, sos: 'internet' },
  '4G seule': { reseau: { wifi: '', internet: true, mobile: true, sim: true, via: 'mobile' }, telephone: true, radio: false, etiquette: false, sos: 'sim' },
  '4G + Wi-Fi': { reseau: { wifi: 'Box', internet: true, mobile: true, sim: true, via: 'wifi' }, telephone: true, radio: true, etiquette: false, sos: 'sim' },
  'box sans internet, la 4G prend le relais': { reseau: { wifi: 'Box', internet: true, mobile: true, sim: true, via: 'mobile' }, telephone: true, radio: false, etiquette: false, sos: 'sim' },
  'Wi-Fi qui marche, carte SIM sans réseau téléphonique': { reseau: { wifi: 'Box', internet: true, mobile: false, sim: true, via: 'wifi' }, telephone: false, radio: true, etiquette: false, sos: 'internet-puis-sim' },
  'aucun internet, mais la carte SIM téléphone encore': { reseau: { wifi: '', internet: false, mobile: false, sim: true, via: 'aucun' }, telephone: true, radio: false, etiquette: true, sos: 'sim' },
  'plus rien du tout (ni internet ni réseau téléphonique)': { reseau: { wifi: '', internet: false, mobile: false, sim: true, via: 'aucun' }, telephone: false, radio: false, etiquette: true, sos: 'attente' },
};

async function tablette(cas, posts = []) {
  const b = await ouvrir('2026-10-26T10:00:00', { reseau: cas.reseau, telephone: cas.telephone });
  await b.android('onPosts', lot(posts, { options: RADIO }));
  await b.android('onFamily', PROCHES);
  await b.avancer(8000);
  // Appel par internet imité : on note chaque départ ; etat.internetKo : il ne part pas (pas d'internet).
  await b.page.evaluate(() => {
    window.__internet = [];
    window.papoteCallFamily = (o) => {
      window.__internet.push(o.sos || o.to);
      if (window.__etat.internetKo) setTimeout(() => o.onState('failed', {}), 500);
      return { hangup() {}, abandon() {} };
    };
  });
  return b;
}
const noms = async (b, nom) => (await b.appels(nom)).map((a) => a.args);
const internet = (b) => b.page.evaluate(() => window.__internet);
const sosGarde = (b) => b.page.evaluate(() => JSON.parse(localStorage.getItem('papote.sos') || 'null'));
async function sansErreur(b) {
  assert.deepStrictEqual((await b.appels('erreurJS')).concat(await b.appels('logError')), [], 'erreurs JavaScript');
}

for (const [nom, cas] of Object.entries(RESEAUX)) {
  test(`réseau « ${nom} » : étiquette, radio, envoi`, async () => {
    const b = await tablette(cas, [envoi({ text: 'Bonjour Mamie' })]);
    try {
      // Un envoi déjà sur la tablette s'affiche quel que soit le réseau, et « OK » le ferme et le compte vu
      // (l'écriture attend le retour d'internet côté Android, Sync.java).
      assert.ok(await b.visible('#overlay'), 'l\'envoi est affiché en grand');
      await b.toucher('#overlay-close');
      await b.avancer(1000);
      assert.ok(!(await b.visible('#overlay')), 'fermé par OK');
      assert.strictEqual((await noms(b, 'markSeen')).length, 1, 'compté vu une fois');
      await b.avancer(100000); // plus d'une minute : l'étiquette a eu le temps de venir
      assert.strictEqual(await b.visible('.net-banner'), cas.etiquette, 'étiquette « Pas d\'internet »');
      assert.strictEqual(await b.visible('.radio-btn'), cas.radio, 'bouton Radio (jamais sur la carte SIM)');
      assert.ok(await b.visible('#sos-btn'), 'le SOS reste là');
      assert.ok(await b.visible('.call-btn'), '« Appeler » reste là');
      await sansErreur(b);
    } finally { await b.fermer(); }
  });

  test(`réseau « ${nom} » : le SOS part par le bon chemin`, async () => {
    const b = await tablette(cas);
    try {
      await b.etat({ internetKo: !cas.reseau.internet });
      await b.toucher('#sos-btn');
      await b.avancer(5500);
      const sms = await noms(b, 'sendSms');
      const tel = (await noms(b, 'phoneCall')).map((a) => a[0]);
      if (cas.sos === 'sim') {
        assert.strictEqual(sms.length, 1, 'un SMS à la famille');
        assert.match(sms[0][0], /0700000000/);
        assert.match(sms[0][0], /0612345678/);
        assert.deepStrictEqual(tel, ['0700000000'], 'le responsable est appelé par la carte SIM');
        assert.deepStrictEqual(await internet(b), [], 'pas d\'appel par internet (0 Mo)');
      } else if (cas.sos === 'internet') {
        assert.deepStrictEqual(sms, [], 'pas de carte SIM : pas de SMS');
        assert.deepStrictEqual(tel, []);
        assert.deepStrictEqual(await internet(b), [1], 'toute la famille sonne par internet');
      } else if (cas.sos === 'internet-puis-sim') {
        assert.deepStrictEqual(await internet(b), [1], 'internet d\'abord');
        assert.deepStrictEqual(tel, []);
        // Le réseau téléphonique revient pendant que ça sonne : SMS et appels par la carte SIM aussitôt.
        await b.etat({ telephone: true });
        await b.avancer(3500);
        assert.strictEqual((await noms(b, 'sendSms')).length, 1, 'SMS parti au retour du réseau téléphonique');
        assert.deepStrictEqual((await noms(b, 'phoneCall')).map((a) => a[0]), ['0700000000']);
      } else {
        // Rien ne passe : le SOS attend le réseau téléphonique (10 min au plus), il n'est pas perdu.
        await b.avancer(2000);
        const ecran = (await b.texte('.call-out')).replace(/\s+/g, ' ');
        assert.match(ecran, /Pas de réseau pour le moment/, 'l\'écran dit ce qui se passe');
        assert.match(ecran, /Si c’est grave, appelez le 15\./);
        assert.doesNotMatch(ecran, /L’appel part dans|On réessaie/, 'pas d\'écran figé');
        await b.avancer(20000);
        assert.ok(!(await b.visible('.call-out')), 'retour à l\'accueil après 20 s');
        assert.deepStrictEqual(sms, []);
        assert.strictEqual((await sosGarde(b)).phase, 'attente-gsm', 'le SOS attend le réseau téléphonique');
        assert.deepStrictEqual(await b.appels('gardeFou'), [], 'pas besoin du garde-fou des 3 minutes');
        await b.etat({ telephone: true });
        await b.avancer(4000);
        assert.strictEqual((await noms(b, 'sendSms')).length, 1, 'SMS parti dès que le réseau revient');
        assert.deepStrictEqual((await noms(b, 'phoneCall')).map((a) => a[0]), ['0700000000']);
      }
      await sansErreur(b);
    } finally { await b.fermer(); }
  });
}

// ---------- Bascules ----------

test('bascule : le Wi-Fi tombe, la 4G prend le relais, puis le Wi-Fi revient : jamais d\'étiquette, la radio suit', async () => {
  const b = await tablette(RESEAUX['4G + Wi-Fi']);
  try {
    assert.ok(await b.visible('.radio-btn'));
    await b.etat({ reseau: RESEAUX['4G seule'].reseau });
    await b.avancer(120000);
    assert.ok(!(await b.visible('.net-banner')), 'internet par la carte SIM : pas d\'étiquette');
    assert.ok(!(await b.visible('.radio-btn')), 'plus de radio sur la carte SIM');
    await b.etat({ reseau: RESEAUX['4G + Wi-Fi'].reseau });
    await b.avancer(31000);
    assert.ok(await b.visible('.radio-btn'), 'la radio revient avec le Wi-Fi');
    assert.ok(!(await b.visible('.net-banner')));
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('bascule : tout tombe (box et 4G) 3 minutes, puis la 4G seule revient : l\'étiquette vient puis s\'en va seule', async () => {
  const b = await tablette(RESEAUX['4G + Wi-Fi']);
  try {
    await b.etat({ reseau: RESEAUX['plus rien du tout (ni internet ni réseau téléphonique)'].reseau });
    await b.avancer(40000);
    assert.ok(!(await b.visible('.net-banner')), 'coupure de moins d\'une minute : rien à l\'écran');
    await b.avancer(140000);
    assert.ok(await b.visible('.net-banner'), 'après une minute : « Pas d\'internet »');
    assert.ok(await b.visible('#sos-btn'), 'le SOS reste');
    await b.etat({ reseau: RESEAUX['4G seule'].reseau });
    await b.avancer(4000);
    assert.ok(!(await b.visible('.net-banner')), 'partie en quelques secondes');
    assert.ok(!(await b.visible('.radio-btn')), 'revenue par la carte SIM : pas de radio');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('bascule : coupures courtes à répétition (30 s toutes les 2 min, une heure) : l\'étiquette ne vient jamais', async () => {
  const b = await tablette(RESEAUX['Wi-Fi seul (pas de carte SIM)']);
  try {
    const coupe = { wifi: 'Box', internet: false, mobile: false, sim: false, via: 'aucun' };
    for (let i = 0; i < 30; i++) {
      await b.etat({ reseau: coupe });
      await b.avancer(30000);
      assert.ok(!(await b.visible('.net-banner')), `coupure ${i + 1} : pas d'étiquette`);
      await b.etat({ reseau: RESEAUX['Wi-Fi seul (pas de carte SIM)'].reseau });
      await b.avancer(90000);
    }
    assert.ok(await b.visible('.radio-btn'));
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('bascule pendant un envoi affiché : le réseau tombe puis revient, l\'envoi reste et se ferme normalement', async () => {
  const b = await tablette(RESEAUX['4G + Wi-Fi'], [envoi({ text: 'Bonjour Mamie' })]);
  try {
    assert.ok(await b.visible('#overlay'));
    await b.etat({ reseau: RESEAUX['plus rien du tout (ni internet ni réseau téléphonique)'].reseau });
    await b.avancer(90000);
    assert.ok(await b.visible('#overlay'), 'l\'envoi reste affiché sans réseau');
    await b.etat({ reseau: RESEAUX['4G seule'].reseau });
    await b.avancer(5000);
    await b.toucher('#overlay-close');
    await b.avancer(1000);
    assert.ok(!(await b.visible('#overlay')));
    assert.strictEqual((await noms(b, 'markSeen')).length, 1);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('bascule pendant un SOS par la carte SIM : internet tombe, la chaîne d\'appels continue', async () => {
  const b = await tablette(RESEAUX['4G + Wi-Fi']);
  try {
    await b.toucher('#sos-btn');
    await b.avancer(5500);
    await b.etat({ reseau: RESEAUX['aucun internet, mais la carte SIM téléphone encore'].reseau, internetKo: true });
    await b.android('onGsm', { etat: 'appel', sortant: true, numero: '0700000000', uid: 'paul', name: 'Paul' });
    await b.avancer(19000); // 18 s sans réponse : la page raccroche (phoneHangup), Android dit « fin »
    await b.android('onGsm', { etat: 'fin', cause: 'raccroche', sortant: true, numero: '0700000000' });
    await b.avancer(1000);
    assert.deepStrictEqual((await noms(b, 'phoneCall')).map((a) => a[0]), ['0700000000', '0612345678'], 'Julie appelée après Paul');
    assert.strictEqual((await noms(b, 'sendSms')).length, 1, 'un seul SMS');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

// La nuit sans réseau : l'écran dort quand même (l'heure est sûre), et un toucher le rallume.
test('nuit sans aucun réseau : la veille tient, un toucher rallume, rien ne s\'affiche de plus', async () => {
  const b = await ouvrir('2026-10-26T23:30:00', { reseau: RESEAUX['plus rien du tout (ni internet ni réseau téléphonique)'].reseau, ecartHeure: 0 });
  try {
    await b.android('onPosts', lot([envoi({ seen: true })], { veille: { active: true, de: 23 * 60, a: 5 * 60 } }));
    await b.avancer(130000);
    const dort = () => b.page.evaluate(() => { const l = document.querySelectorAll('body > div'); for (const d of l) if (d.style.zIndex === '1000') return d.style.display === 'block'; return false; });
    assert.ok(await dort(), 'écran noir de veille');
    await b.page.evaluate(() => { const l = document.querySelectorAll('body > div'); for (const d of l) if (d.style.zIndex === '1000') d.dispatchEvent(new Event('touchstart', { bubbles: true, cancelable: true })); });
    await b.avancer(1500);
    assert.ok(!(await dort()), 'rallumé par le toucher');
    await b.avancer(125000);
    assert.ok(await dort(), 'rendormi 2 minutes après');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

// Démarrage sans internet : la page des appels (appels.js) n'a pas pu se charger, et pas de réseau téléphonique.
test('SOS sans rien du tout, page des appels pas chargée : pas d\'écran figé sur le décompte, le SOS attend le réseau', async () => {
  const b = await tablette(RESEAUX['plus rien du tout (ni internet ni réseau téléphonique)']);
  try {
    await b.page.evaluate(() => { delete window.papoteCallFamily; });
    await b.toucher('#sos-btn');
    await b.avancer(5500);
    const ecran = (await b.texte('.call-out')).replace(/\s+/g, ' ');
    assert.match(ecran, /Pas de réseau pour le moment/);
    assert.doesNotMatch(ecran, /L’appel part dans/, 'le décompte ne reste pas figé à « 1 seconde »');
    assert.strictEqual((await sosGarde(b)).phase, 'attente-gsm');
    // Le réseau téléphonique revient pendant que l'écran est encore là : le SOS part, l'écran passe au SOS.
    await b.etat({ telephone: true });
    await b.avancer(3500);
    assert.strictEqual((await noms(b, 'sendSms')).length, 1);
    assert.deepStrictEqual((await noms(b, 'phoneCall')).map((a) => a[0]), ['0700000000']);
    await b.avancer(21000);
    assert.match((await b.texte('.call-out')).replace(/\s+/g, ' '), /SOS/, 'l\'écran du SOS n\'est pas fermé par la fin de l\'écran d\'attente');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

// ---------- Installation chez le client, sur chaque réseau (étape « internet » puis attente de la famille) ----------

const INSTALLATIONS = {
  '4G seule': { reseau: { wifi: '', internet: true, mobile: true, sim: true, via: 'mobile' }, attendu: 'suite' },
  'Wi-Fi seul déjà connecté (pas de carte SIM)': { reseau: { wifi: 'Box', internet: true, mobile: false, sim: false, via: 'wifi' }, attendu: 'connectee' },
  '4G + Wi-Fi déjà connecté': { reseau: { wifi: 'Box', internet: true, mobile: true, sim: true, via: 'wifi' }, attendu: 'connectee' },
  'pas de carte SIM, pas encore de Wi-Fi': { reseau: { wifi: '', internet: false, mobile: false, sim: false, via: 'aucun' }, attendu: 'choisir' },
  'pas de carte SIM, box connue encore sans internet': { reseau: { wifi: 'Box', internet: false, mobile: false, sim: false, via: 'aucun' }, attendu: 'choisir' },
  'carte SIM sans internet pour l\'instant': { reseau: { wifi: '', internet: false, mobile: false, sim: true, via: 'aucun' }, attendu: 'cherche' },
};

for (const [nom, cas] of Object.entries(INSTALLATIONS)) {
  test(`installation, réseau « ${nom} » : l'étape internet`, async () => {
    const b = await ouvrir('2026-10-26T10:00:00', { reseau: cas.reseau });
    try {
      await b.android('onStatus', { state: 'welcome', step: 'wifi' });
      await b.avancer(2500); // l'écran de démarrage a fini de s'effacer : les boutons se touchent
      const faits = async () => (await b.appels('wifiDone')).length;
      if (cas.attendu === 'suite') {
        assert.strictEqual(await faits(), 1, 'internet par la carte SIM : rien à toucher, étape suivante');
      } else if (cas.attendu === 'connectee') {
        assert.match(await b.texte('.welcome-ok'), /Connectée à « Box »/);
        assert.strictEqual(await faits(), 0, 'on attend « Continuer »');
        await b.page.getByText('Continuer', { exact: true }).click();
        assert.strictEqual(await faits(), 1);
      } else if (cas.attendu === 'choisir') {
        assert.match(await b.texte('.welcome'), /Choisissez le Wi-Fi de votre box/);
        assert.ok(await b.page.getByText('Choisir un réseau').isVisible());
        assert.ok(!(await b.visible('.welcome .welcome-spin')), 'sans carte SIM, pas de « Je cherche internet… »');
        assert.strictEqual(await faits(), 0);
      } else {
        assert.match(await b.texte('.welcome-title'), /cherche internet/);
        assert.strictEqual(await faits(), 0);
      }
      assert.deepStrictEqual(await b.appels('erreurJS'), [], 'erreurs JavaScript');
    } finally { await b.fermer(); }
  });
}

test('installation sans carte SIM : la box connue donne internet pendant qu\'on lit l\'écran, il le dit et propose « Continuer »', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { reseau: { wifi: 'Box', internet: false, mobile: false, sim: false, via: 'aucun' } });
  try {
    await b.android('onStatus', { state: 'welcome', step: 'wifi' });
    await b.avancer(2500); // l'écran de démarrage a fini de s'effacer : les boutons se touchent
    assert.match(await b.texte('.welcome'), /Choisissez le Wi-Fi de votre box/);
    await b.etat({ reseau: { wifi: 'Box', internet: true, mobile: false, sim: false, via: 'wifi' } });
    await b.avancer(3500);
    assert.match(await b.texte('.welcome-ok'), /Connectée à « Box »/, 'l\'écran suit : la tablette est connectée');
    assert.strictEqual((await b.appels('wifiDone')).length, 0, 'jamais d\'étape passée sans « Continuer » sur un wifi');
    await b.page.getByText('Continuer', { exact: true }).click();
    assert.strictEqual((await b.appels('wifiDone')).length, 1);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('installation sans carte SIM : la liste des réseaux ouverte ne se referme pas quand internet arrive', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { reseau: { wifi: 'Box', internet: false, mobile: false, sim: false, via: 'aucun' } });
  try {
    await b.android('onStatus', { state: 'welcome', step: 'wifi' });
    await b.avancer(2500); // l'écran de démarrage a fini de s'effacer : les boutons se touchent
    await b.page.getByText('Choisir un réseau').click();
    await b.avancer(500);
    assert.ok(await b.visible('.welcome-modal'), 'liste des réseaux ouverte');
    await b.etat({ reseau: { wifi: 'Box', internet: true, mobile: false, sim: false, via: 'wifi' } });
    await b.avancer(7000);
    assert.ok(await b.visible('.welcome-modal'), 'rien ne bouge sous les doigts');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('installation, attente de la famille : internet tombe puis revient, l\'écran d\'attente reste et dit ce qui se passe', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { reseau: { wifi: '', internet: true, mobile: true, sim: true, via: 'mobile' } });
  try {
    await b.android('onStatus', { state: 'welcome', step: 'pair', code: 'K7J7Q45B' });
    await b.avancer(1000);
    assert.match(await b.texte('.welcome-sub'), /retrouve sa famille/);
    // Ce que la tablette envoie maintenant quand une lecture rate (Sync.java) : le même écran, sans internet.
    await b.etat({ reseau: { wifi: '', internet: false, mobile: false, sim: true, via: 'aucun' } });
    await b.android('onStatus', { state: 'welcome', step: 'pair', sansInternet: true });
    await b.avancer(1000);
    assert.ok(await b.visible('.welcome'), 'l\'écran d\'attente reste');
    assert.match(await b.texte('.welcome-sub'), /attend internet/);
    assert.ok(await b.page.getByText('Choisir un Wi-Fi').isVisible(), 'le wifi reste à portée de main');
    await b.etat({ reseau: { wifi: '', internet: true, mobile: true, sim: true, via: 'mobile' } });
    await b.android('onStatus', { state: 'welcome', step: 'pair', code: 'K7J7Q45B' });
    await b.avancer(1000);
    assert.match(await b.texte('.welcome-sub'), /retrouve sa famille/);
    assert.ok(!(await b.page.getByText('Choisir un Wi-Fi').count()), 'plus de bouton wifi : internet est revenu');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('installation : box lente, internet n\'arrive qu\'après le message d\'échec : l\'écran le dit et passe à la suite', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { reseau: { wifi: '', internet: false, mobile: false, sim: false, via: 'aucun' },
    reseaux: [{ ssid: 'Livebox-1234', level: 3, secure: true }] });
  try {
    await b.android('onStatus', { state: 'welcome', step: 'wifi' });
    await b.avancer(2500);
    await b.page.getByText('Choisir un réseau').click();
    await b.avancer(3000);
    await b.page.getByText('Livebox-1234').click();
    await b.avancer(500);
    await b.page.locator('.welcome-input').fill('motdepasse');
    await b.page.getByText('Se connecter').click();
    assert.deepStrictEqual((await b.appels('wifiConnect')).map((a) => a.args), [['Livebox-1234', 'motdepasse']]);
    await b.avancer(33000);
    assert.match(await b.texte('.welcome-error'), /n'a pas marché/);
    assert.strictEqual((await b.appels('wifiDone')).length, 0);
    // La box finit par donner internet, 45 s après.
    await b.etat({ reseau: { wifi: 'Livebox-1234', internet: true, mobile: false, sim: false, via: 'wifi' } });
    await b.avancer(2000);
    assert.match(await b.texte('.welcome-ok'), /la tablette a internet/);
    assert.ok(!(await b.page.locator('.welcome-error').count()), 'plus de message d\'échec');
    await b.avancer(2000);
    assert.strictEqual((await b.appels('wifiDone')).length, 1, 'étape suivante sans retaper le mot de passe');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('installation : mauvais mot de passe, la tablette reste sur son ancien wifi : pas de faux « C\'est bon »', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { reseau: { wifi: '', internet: false, mobile: false, sim: false, via: 'aucun' },
    reseaux: [{ ssid: 'Livebox-1234', level: 3, secure: true }] });
  try {
    await b.android('onStatus', { state: 'welcome', step: 'wifi' });
    await b.avancer(2500);
    await b.page.getByText('Choisir un réseau').click();
    await b.avancer(3000);
    await b.page.getByText('Livebox-1234').click();
    await b.avancer(500);
    await b.page.locator('.welcome-input').fill('faux');
    await b.page.getByText('Se connecter').click();
    await b.avancer(33000);
    // Un autre wifi déjà connu reprend la main : ce n'est pas celui qu'on vient de choisir.
    await b.etat({ reseau: { wifi: 'Voisin', internet: true, mobile: false, sim: false, via: 'wifi' } });
    await b.avancer(10000);
    assert.match(await b.texte('.welcome-error'), /n'a pas marché/);
    assert.ok(await b.page.getByText('Réessayer').isVisible());
    assert.strictEqual((await b.appels('wifiDone')).length, 0);
    await sansErreur(b);
  } finally { await b.fermer(); }
});
