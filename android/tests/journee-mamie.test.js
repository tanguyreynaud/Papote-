// Journée de Mamie rejouée (10/12/2026) : une journée entière sur la tablette, avec des prénoms et des textes longs,
// pour attraper deux familles de défauts vus ce jour-là :
//  1. « texte trop long » : un texte ou un bouton qui sort de l'écran (la légende du diaporama dépassait à droite,
//     « Julie, aujourd'hui » coupé) ;
//  2. « rien ne se passe au toucher » : un vocal dont le lecteur d'Android ne répond jamais restait sur « Écoute… »,
//     sans bouton OK, une dizaine de minutes.
// Lancement : node --test android/tests/journee-mamie.test.js
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot, envoi, ORIGIN } = require('./banc');

const LONG = 'Marie-Christine';
const PROCHES = {
  faces: { julie: `${ORIGIN}/photos/visage-julie.jpg` },
  birthdays: [{ id: 'membre-marie', name: LONG, day: 14, month: 12, year: 1968 }],
  people: [
    { uid: 'julie', name: 'Julie', tel: '0612345678', responsable: true },
    { uid: 'marie', name: LONG, tel: '0611111111' },
    { uid: 'jean', name: 'Jean-Baptiste', tel: '0622222222' },
  ],
};
const OPTIONS = { options: { lecture: true, sos: true, meteo: true, rappelsAccueil: true, jeux: { paires: true, mots: true } } };

// Textes et boutons visibles qui sortent de l'écran (un bouton, ou un élément qui porte du texte sans enfant).
const horsEcran = (b) => b.page.evaluate(() => {
  const W = innerWidth, H = innerHeight, out = [];
  const vu = (e) => { for (let x = e; x; x = x.parentElement) { const s = getComputedStyle(x); if (x.hidden || s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) return false; } return true; };
  for (const e of document.querySelectorAll('body *')) {
    if (e.closest('svg') || /^(SCRIPT|STYLE|AUDIO|VIDEO)$/.test(e.tagName)) continue;
    const texte = (e.textContent || '').trim();
    const feuille = texte && [...e.children].every((c) => !(c.textContent || '').trim());
    if (e.tagName !== 'BUTTON' && !feuille) continue;
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height || !vu(e)) continue;
    if (r.right > W + 1 || r.left < -1 || r.bottom > H + 1 || r.top < -1) out.push(`« ${texte.replace(/\s+/g, ' ').slice(0, 50)} » [${Math.round(r.left)}, ${Math.round(r.top)} → ${Math.round(r.right)}, ${Math.round(r.bottom)}]`);
  }
  return out;
});

async function verifier(b, ecran) {
  assert.deepStrictEqual(await horsEcran(b), [], `${ecran} : rien ne doit sortir de l'écran`);
}

test('journée avec des prénoms et des textes longs : aucun texte ni bouton ne sort de l\'écran', async () => {
  const b = await ouvrir('2026-12-14T09:01:00', { telephone: true, push: true });
  const posts = [
    envoi({ seen: true, authorUid: 'julie', authorName: 'Julie', text: 'Coucou Mamie, regarde Léo à l\'école ce matin avec son nouveau cartable !', createdAt: Date.parse('2026-12-14T07:15:00+01:00') }),
    envoi({ seen: true, authorUid: 'marie', authorName: LONG, text: '', createdAt: Date.parse('2026-12-13T18:30:00+01:00') }),
  ];
  try {
    await b.android('onStatus', { state: 'ok' });
    await b.android('onPosts', lot(posts, OPTIONS));
    await b.android('onFamily', PROCHES);
    await b.avancer(30000);
    await b.android('onReminders', { reminders: [{ id: 'r1', title: 'Prendre les comprimés pour la tension avec un grand verre d\'eau avant le petit déjeuner', kind: 'medicament', time: '09:03', repeat: 'daily', date: '', days: [], lastAck: '', avanceMin: 0, finLe: '', enPauseJusquau: '', voice: '' }] });
    await b.avancer(7000);
    // Anniversaire (grand écran à partir de 9 h), puis l'accueil avec son bandeau.
    assert.ok(await b.visible('#bday-alert'), 'anniversaire affiché');
    await verifier(b, 'anniversaire');
    await b.toucher('#bday-ok');
    await b.avancer(1500);
    await verifier(b, 'accueil');
    // Le rappel de 9 h 03.
    await b.page.clock.fastForward(2 * 60000);
    await b.avancer(2000);
    assert.ok(await b.visible('#reminder-alert'), 'rappel affiché');
    await verifier(b, 'rappel');
    await b.toucher('#reminder-done');
    await b.avancer(1500);
    // Le diaporama : la légende en carte à côté de « Accueil » (défaut du 10/12).
    for (const i of [0, 1]) {
      await b.page.evaluate(() => document.getElementById('home-frame').click());
      await b.avancer(1500);
      if (i) { await b.toucher('#photo-prev'); await b.avancer(1500); }
      assert.ok(await b.visible('#view-photos'), 'diaporama ouvert');
      await verifier(b, `diaporama, photo ${i + 1}`);
      const legende = await b.page.evaluate(() => {
        const c = document.querySelector('#view-photos .photo-caption').getBoundingClientRect();
        const a = document.querySelector('#view-photos [data-home]').getBoundingClientRect();
        return { droite: c.right, gauche: c.left, accueil: a.right, largeur: innerWidth };
      });
      assert.ok(legende.droite <= legende.largeur, `la légende reste dans l'écran (${Math.round(legende.droite)} > ${legende.largeur})`);
      assert.ok(legende.gauche >= legende.accueil, 'la légende ne passe pas sous « Accueil »');
      await b.toucher('#view-photos [data-home]');
      await b.avancer(1500);
    }
    // Un message long, une photo à légende longue.
    posts.unshift(envoi({ type: 'message', image: null, authorUid: 'marie', authorName: LONG, text: 'Bonjour Maman, je passerai te voir samedi après-midi avec les enfants, on apportera la galette et on regardera les photos de l\'été ensemble. Gros bisous, on t\'aime fort !' }));
    await b.android('onPosts', lot(posts, OPTIONS));
    await b.avancer(3000);
    assert.ok(await b.visible('#overlay'), 'message affiché');
    await verifier(b, 'message long');
    await b.toucher('#overlay-close');
    await b.avancer(1500);
    // Liste « Qui voulez-vous appeler ? », appel, sonnerie d'un proche au prénom long.
    await b.toucher('#view-home .call-btn');
    await b.avancer(800);
    await verifier(b, 'qui appeler');
    await b.page.evaluate(() => [...document.querySelectorAll('.call-out button')].find((x) => /Accueil/.test(x.textContent)).click());
    await b.avancer(800);
    await b.android('onGsm', { etat: 'sonne', sortant: false, numero: '0611111111', uid: 'marie', name: LONG });
    await b.avancer(1500);
    await verifier(b, 'sonnerie');
    await b.android('onGsm', { etat: 'fin', sortant: false, cause: 'manque', uid: 'marie', name: LONG });
    await b.avancer(10000);
    await verifier(b, 'accueil après un appel manqué');
    // Les jeux.
    await b.toucher('.jeux-btn');
    await b.avancer(800);
    await verifier(b, 'choix des jeux');
    await b.toucher('[data-jeu=mots]');
    await b.avancer(800);
    await verifier(b, 'mots mêlés');
    const erreurs = (await b.appels('erreurJS')).concat(await b.appels('logError'));
    assert.deepStrictEqual(erreurs.map((a) => a.args.join(' ')), [], 'aucune erreur JavaScript');
  } finally { await b.fermer(); }
});

test('vocal dont le lecteur d\'Android ne répond jamais : « Écoute… » ne reste pas coincé, OK revient après la durée + 30 s', async () => {
  const b = await ouvrir('2026-12-14T10:00:00', { telephone: true, push: true });
  const posts = [envoi({ seen: true })];
  try {
    await b.android('onStatus', { state: 'ok' });
    await b.android('onPosts', lot(posts));
    await b.android('onFamily', PROCHES);
    await b.avancer(7000);
    posts.unshift(envoi({ type: 'voice', image: null, audio: `${ORIGIN}/photos/vocal.m4a`, duration: 20, authorUid: 'jean', authorName: 'Jean-Baptiste' }));
    await b.android('onPosts', lot(posts));
    await b.avancer(3000);
    assert.ok(await b.visible('#overlay-play'), '« Écouter » proposé');
    assert.ok(!(await b.visible('#overlay-close')), 'pas encore de OK avant l\'écoute');
    await b.toucher('#overlay-play');
    await b.avancer(500);
    assert.strictEqual((await b.appels('playVoice')).length, 1, 'lecture demandée à Android');
    // Le banc ne répond jamais onVoiceEnded : comme un lecteur bloqué ou un fichier effacé.
    await b.avancer(45000);
    assert.ok(!(await b.visible('#overlay-close')), 'pas coupé pendant la durée du vocal');
    await b.avancer(10000);
    assert.ok(await b.visible('#overlay-close'), 'OK revenu : Mamie peut fermer');
    assert.strictEqual((await b.appels('stopVoice')).length >= 1, true, 'lecteur arrêté');
    assert.ok((await b.appels('gardeFou')).some((a) => /vocal/.test(a.args[0])), 'noté au journal');
    await b.toucher('#overlay-close');
    await b.avancer(1500);
    assert.ok(!(await b.visible('#overlay')), 'fermé au toucher');
  } finally { await b.fermer(); }
});

test('vocal lu normalement : la garde ne coupe rien après la fin, et ne se déclenche pas plus tard', async () => {
  const b = await ouvrir('2026-12-14T10:00:00', { telephone: true, push: true });
  const posts = [envoi({ seen: true })];
  try {
    await b.android('onStatus', { state: 'ok' });
    await b.android('onPosts', lot(posts));
    await b.android('onFamily', PROCHES);
    await b.avancer(7000);
    posts.unshift(envoi({ type: 'voice', image: null, audio: `${ORIGIN}/photos/vocal.m4a`, duration: 20, authorUid: 'jean', authorName: 'Jean-Baptiste' }));
    await b.android('onPosts', lot(posts));
    await b.avancer(3000);
    await b.toucher('#overlay-play');
    await b.avancer(20000);
    await b.android('onVoiceEnded', {});
    await b.avancer(500);
    assert.ok(await b.visible('#overlay-close'), 'OK après la fin du vocal');
    await b.avancer(60000);
    assert.ok(!(await b.appels('gardeFou')).some((a) => /vocal/.test(a.args[0])), 'aucune garde déclenchée');
  } finally { await b.fermer(); }
});
