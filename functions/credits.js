// Crédits payés d'avance (Tanguy, 29/12 : « est-ce que j'ai des infos sur les crédits restants SMS ou Claude si jamais ça
// passe en dessous ? »). Deux seulement : les SMS d'OVH et le crédit Claude (Anthropic). Vérifiés chaque heure, juste avant
// le bilan de surveillance (index.js). UN message quand il faut recharger, UN quand c'est rechargé, jamais entre les deux.
//
//   SMS     le vrai solde, lu chez OVH (la clé OVH_SMS doit avoir le droit GET /sms/*), et le réglage de la recharge
//           automatique : s'il est actif, on ne prévient que si la recharge n'est pas passée.
//   Claude  Anthropic ne donne le solde nulle part, même à une clé d'administration : c'est une ESTIMATION. Tanguy note le
//           solde de la console, puis chaque réponse de l'IA est comptée (compter) et retirée. Après un achat, il le note à nouveau.
//
// interne/credits       { sms: { solde, luLe, auto, seuilAuto, sousSeuilLe, rateLe, cause, jours: { 'AAAA-MM-JJ': envois } },
//                         claude: { note, noteLe, totalAuNote, finLe }, alertes: { [nom]: { le, bas } } }   note en dollars
// interne/creditClaude  { total, jours: { 'AAAA-MM-JJ': n }, dernierLe }   en millionièmes de dollar, jamais remis à zéro
// Modules de Firebase chargés seulement au moment d'écrire : la galerie de l'admin (balayages.yml) prend services.js et ce
// fichier seuls, sans eux.
const increment = (n) => require('firebase-admin/firestore').FieldValue.increment(n);
const alerter = (...a) => require('firebase-functions/v2').logger.warn(...a);

const DOCUMENT = 'interne/credits';
const DOCUMENT_CLAUDE = 'interne/creditClaude';
const JOUR = 864e5;
const RYTHME_JOURS = 14; // prévenu au moins deux semaines avant la fin, au rythme des deux dernières semaines
const SMS_MIN = 50;
const DOLLARS_MIN = 5;
const AUTO_DELAI = JOUR; // sous le seuil d'OVH depuis plus longtemps : la recharge automatique n'est pas passée
const AUTO_URGENT = 20;
const FIN_JOURS = 30;
const LECTURE_DELAI = JOUR;
// Claude Sonnet, en dollars par million de jetons (les mêmes que support.PRIX_IA).
const PRIX = { input_tokens: 2, cache_creation_input_tokens: 2.5, cache_read_input_tokens: 0.1, output_tokens: 10 };

const jourDe = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(t));
const jourTexte = (t) => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' }).replace(/^1 /, '1er ');
const nombre = (v) => Math.max(0, Number(v) || 0);

// Ajoute une réponse de l'IA à la dépense. Ne lève jamais d'erreur : un compteur raté ne prive personne de sa réponse.
async function compter(db, usage, maintenant = Date.now()) {
  if (!usage) return;
  const cout = Math.round(Object.entries(PRIX).reduce((s, [k, prix]) => s + nombre(usage[k]) * prix, 0));
  try {
    await db.doc(DOCUMENT_CLAUDE).set({ total: increment(cout), jours: { [jourDe(maintenant)]: increment(cout) }, dernierLe: maintenant }, { merge: true });
  } catch (e) {
    alerter('Crédit Claude : réponse pas comptée', e && e.message);
  }
}

// Ce qui part en deux semaines, d'après les jours notés. Moins d'une semaine de recul : comptée comme une semaine, pour
// qu'une première journée chargée ne fasse pas croire à la fin.
function parQuinzaine(jours, maintenant) {
  const debut = jourDe(maintenant - (RYTHME_JOURS - 1) * JOUR);
  const recents = Object.entries(jours || {}).filter(([j]) => j >= debut);
  if (!recents.length) return 0;
  const premier = Math.min(...recents.map(([j]) => Date.parse(j)));
  const recul = Math.max(7, Math.round((Date.parse(jourDe(maintenant)) - premier) / JOUR) + 1);
  return recents.reduce((s, [, n]) => s + nombre(n), 0) / recul * RYTHME_JOURS;
}

const elaguer = (jours, maintenant) => Object.fromEntries(Object.entries(jours || {}).filter(([j]) => j >= jourDe(maintenant - 30 * JOUR)));

// « environ 4 mois », ou null quand rien ne part (ou plus d'un an : le chiffre ne voudrait rien dire).
function duree(reste, quinzaine) {
  if (!quinzaine) return null;
  const j = reste / quinzaine * RYTHME_JOURS;
  if (j > 365) return 'plus d\'un an';
  if (j >= 60) return `environ ${Math.round(j / 30)} mois`;
  if (j >= 14) return `environ ${Math.round(j / 7)} semaines`;
  const n = Math.max(1, Math.round(j));
  return `environ ${n} jour${n > 1 ? 's' : ''}`;
}

function etatSms(sms, maintenant) {
  if (!sms || (sms.solde == null && !sms.rateLe)) return null;
  const lu = { luLe: sms.luLe || null, illisible: !!sms.rateLe, cause: sms.cause || null };
  if (sms.solde == null) return { ...lu, solde: null, bas: false };
  const quinzaine = parQuinzaine(sms.jours, maintenant);
  const auto = !!sms.auto;
  const seuil = auto ? sms.seuilAuto : Math.max(SMS_MIN, Math.ceil(quinzaine));
  const autoRatee = auto && sms.solde < sms.seuilAuto
    && (sms.solde <= Math.min(AUTO_URGENT, sms.seuilAuto / 2) || (!!sms.sousSeuilLe && maintenant - sms.sousSeuilLe >= AUTO_DELAI));
  return { ...lu, solde: sms.solde, auto, seuil, duree: duree(sms.solde, quinzaine), autoRatee, bas: auto ? autoRatee : sms.solde <= seuil };
}

function etatClaude(claude, depense, maintenant) {
  if (!claude || claude.note == null) return { solde: null, aNoter: true, bas: false, finProche: false };
  const d = depense || {};
  const finLe = claude.finLe || null;
  const fini = !!finLe && finLe <= maintenant;
  const solde = fini ? 0 : Math.max(0, claude.note - Math.max(0, nombre(d.total) - nombre(claude.totalAuNote)) / 1e6);
  const quinzaine = parQuinzaine(d.jours, maintenant) / 1e6;
  const seuil = Math.max(DOLLARS_MIN, quinzaine);
  return { solde: Math.round(solde * 100) / 100, estime: true, noteLe: claude.noteLe, finLe, seuil: Math.round(seuil * 100) / 100,
    duree: duree(solde, quinzaine), fini, bas: solde <= seuil, finProche: !!finLe && finLe - maintenant <= FIN_JOURS * JOUR };
}

async function lire(db, maintenant = Date.now()) {
  const [c, d] = await Promise.all([db.doc(DOCUMENT).get(), db.doc(DOCUMENT_CLAUDE).get()]);
  const v = c.data() || {};
  return { 'ovh-sms': etatSms(v.sms, maintenant), anthropic: etatClaude(v.claude, d.data(), maintenant) };
}

// Le solde vu dans la console d'Anthropic, noté par Tanguy. finLe : fin de validité (un achat vaut un an), facultative.
async function noterClaude(db, { solde, finLe = null }, maintenant = Date.now()) {
  const d = (await db.doc(DOCUMENT_CLAUDE).get()).data() || {};
  await db.doc(DOCUMENT).set({ claude: { note: solde, noteLe: maintenant, totalAuNote: nombre(d.total), finLe } }, { merge: true });
}

const dollars = (n) => `${Math.floor(n).toLocaleString('fr-FR')} $`;
const UN_SEUL = 'Un seul autre message partira, quand ce sera rechargé.';

function messages(nom, x) {
  if (nom === 'sms') {
    return {
      debut: () => ({
        titre: x.autoRatee ? `La recharge automatique des SMS n'est pas passée : ${x.solde} restants` : `Bientôt plus de SMS : ${x.solde} restants`,
        detail: [x.autoRatee ? 'Regarder le moyen de paiement dans l\'espace OVH, ou acheter des SMS : Web Cloud, puis SMS.' : 'Acheter des SMS dans l\'espace OVH : Web Cloud, puis SMS.',
          'Sans SMS, les codes de confirmation du numéro ne partent plus.', `${x.duree ? `À ce rythme, il en reste pour ${x.duree}. ` : ''}${UN_SEUL}`],
      }),
      fin: () => ({ titre: `C'est rechargé : ${x.solde} SMS`, detail: ['Rien à faire.'] }),
    };
  }
  if (nom === 'claude') {
    return {
      debut: () => ({ titre: x.fini ? 'Le crédit Claude est arrivé à sa date de fin' : `Bientôt plus de crédit Claude : environ ${dollars(x.solde)}`,
        detail: ['Recharger dans la console Anthropic (Billing), puis noter le nouveau solde dans l\'admin, page Services.',
          'Sans crédit, le chat d\'aide, l\'IA de l\'admin et la lecture des factures s\'arrêtent.',
          `C'est une estimation : Anthropic ne donne pas le solde. ${UN_SEUL}`] }),
      fin: () => ({ titre: `C'est rechargé : environ ${dollars(x.solde)} de crédit Claude`, detail: ['Rien à faire.'] }),
    };
  }
  if (nom === 'claudeFin') {
    return {
      debut: () => ({ titre: `Le crédit Claude s'arrête le ${jourTexte(x.finLe)}`,
        detail: ['Racheter un peu de crédit avant cette date dans la console Anthropic (Billing), puis noter le nouveau solde dans l\'admin, page Services.',
          `Ce jour-là, ce qui reste (environ ${dollars(x.solde)}) est perdu et le chat d'aide s'arrête. ${UN_SEUL}`] }),
      fin: () => ({ titre: 'C\'est rechargé : le crédit Claude a une nouvelle date de fin', detail: ['Rien à faire.'] }),
    };
  }
  return {
    debut: () => ({ titre: 'Le solde des SMS ne se lit plus', detail: ['Prévenir Claude dans le projet Papote.',
      'Les SMS partent toujours, mais personne ne sera prévenu avant la fin du crédit.', `Cause : ${x.cause}. Un seul autre message partira, quand ce sera revenu.`] }),
    fin: () => ({ titre: `C'est revenu : le solde des SMS, ${x.solde} restants`, detail: ['Rien à faire.'] }),
  };
}

// lireSms : rend { solde, auto, seuilAuto } ou lève une erreur ; null hors ligne. prevenir lève une erreur si l'e-mail ne
// part pas : l'état d'avant est alors remis, et le message repart à l'heure suivante.
// Rend { partis: [titres], etat } ; etat, la même chose que lire(), évite au bilan de relire les deux documents.
async function verifier(db, { lireSms = null, prevenir, maintenant = Date.now() }) {
  const ref = db.doc(DOCUMENT);
  const refClaude = db.doc(DOCUMENT_CLAUDE);
  const refEpuise = db.doc(require('./cle-ia').DOCUMENT_CREDIT);
  const [doc, depense, epuise] = (await Promise.all([ref.get(), refClaude.get(), refEpuise.get()])).map((s) => s.data() || {});
  const sms = { ...(doc.sms || {}) };
  let lectureOk = false;
  if (lireSms) {
    try {
      const r = await lireSms();
      if (!Number.isFinite(r.solde)) throw new Error('solde absent');
      const partis = sms.solde != null ? Math.max(0, sms.solde - r.solde) : 0;
      const jours = elaguer(sms.jours, maintenant);
      jours[jourDe(maintenant)] = nombre(jours[jourDe(maintenant)]) + partis;
      const sousSeuil = r.auto && r.solde < r.seuilAuto;
      Object.assign(sms, { solde: r.solde, auto: r.auto, seuilAuto: r.seuilAuto, luLe: maintenant, jours,
        sousSeuilLe: sousSeuil ? sms.sousSeuilLe || maintenant : null, rateLe: null, cause: null });
      lectureOk = true;
    } catch (e) {
      Object.assign(sms, { rateLe: sms.rateLe || maintenant, cause: require('./code-telephone').causeSms(e) });
    }
  }

  const xs = etatSms(sms, maintenant);
  const xc = etatClaude(doc.claude, depense, maintenant);
  const avant = doc.alertes || {};
  const alertes = { ...avant };
  const aDire = [];
  const suivre = (nom, x, mauvais, fini) => {
    if (!avant[nom]) {
      if (mauvais) { alertes[nom] = { le: maintenant, bas: x.solde ?? null }; aDire.push({ nom, ...messages(nom, x).debut() }); }
    } else if (fini) { delete alertes[nom]; aDire.push({ nom, ...messages(nom, x).fin() }); } else if (x.solde != null && avant[nom].bas != null && x.solde < avant[nom].bas) {
      alertes[nom] = { ...avant[nom], bas: x.solde };
    }
  };
  // Fin seulement quand le solde est vraiment remonté : un seuil qui baisse avec le rythme n'est pas une recharge.
  if (lectureOk) suivre('sms', xs, xs.bas, !xs.bas && xs.solde >= avant.sms?.bas + 10);
  if (lireSms) suivre('lectureSms', xs, !!sms.rateLe && maintenant - sms.rateLe >= LECTURE_DELAI, lectureOk);
  if (!xc.aNoter) {
    const renote = (nom) => avant[nom] && xc.noteLe > avant[nom].le;
    suivre('claude', xc, xc.bas, !xc.bas && renote('claude'));
    suivre('claudeFin', xc, xc.finProche && !xc.bas, !xc.finProche && renote('claudeFin'));
  }

  // Écriture entière : une alerte finie doit disparaître. La note de Claude appartient à noterClaude, relue ici.
  const ecrire = (a) => db.runTransaction(async (tx) => {
    const { claude = null } = (await tx.get(ref)).data() || {};
    tx.set(ref, { ...(claude ? { claude } : {}), sms, alertes: a });
  });
  // Rien lu, rien à dire : rien à écrire.
  if (lireSms || aDire.length || JSON.stringify(alertes) !== JSON.stringify(avant)) await ecrire(alertes);
  if (Object.keys(depense.jours || {}).length > 40) {
    await refClaude.update({ jours: elaguer(depense.jours, maintenant) }).catch(() => {});
  }
  let rate = null;
  for (const m of aDire) {
    try { await prevenir(m.titre, m.detail); } catch (e) {
      rate = e;
      if (avant[m.nom]) alertes[m.nom] = avant[m.nom]; else delete alertes[m.nom];
    }
  }
  if (rate) await ecrire(alertes);

  // Crédit vraiment épuisé (cle-ia.js l'a dit au premier refus) : fini dès qu'une réponse est passée depuis.
  const refus = epuise.dernierRefusLe ? epuise.dernierRefusLe.toMillis() : 0;
  if (epuise.alerteLe && nombre(depense.dernierLe) > refus) {
    await prevenir('C\'est revenu : le crédit Claude', ['Rien à faire.', 'Le chat d\'aide, l\'IA de l\'admin et la lecture des factures répondent à nouveau.']);
    await refEpuise.set({ alerteLe: null }, { merge: true });
  }
  if (rate) throw rate;
  return { partis: aDire.map((m) => m.titre), etat: { 'ovh-sms': xs, anthropic: xc } };
}

// La ligne « Crédits » de la carte « État de Papote » (surveillance.js).
function ligne(credits) {
  const s = credits['ovh-sms'];
  const c = credits.anthropic;
  const morceaux = [
    s && s.solde != null ? `${s.solde} SMS${s.illisible ? ' (solde plus lu)' : ''}` : 'SMS : solde pas lu',
    c && !c.aNoter ? `environ ${dollars(c.solde)} de crédit Claude` : 'crédit Claude : solde à noter dans Services',
  ];
  const attention = !s || s.illisible || s.solde == null || s.bas || c.aNoter || c.bas || c.finProche;
  return { sujet: 'credits', titre: 'Crédits', etat: attention ? 'attention' : 'ok', texte: `${morceaux.join(', ')}.` };
}

// Une ligne « À faire » par crédit à recharger (services.lignesAFaire). Mêmes textes que l'admin (gestion.js, creditAFaire).
function ligneAFaire(id, x) {
  if (!x) return null;
  if (id === 'ovh-sms') return x.bas ? `SMS : ${x.solde} restants, à recharger chez OVH` : null;
  if (x.aNoter) return 'Crédit Claude : solde à noter une fois';
  if (x.fini) return 'Crédit Claude : terminé, à recharger';
  if (x.bas) return `Crédit Claude : environ ${dollars(x.solde)}, à recharger`;
  return x.finProche ? `Crédit Claude : s'arrête le ${jourTexte(x.finLe)}, à recharger avant` : null;
}

module.exports = { DOCUMENT, DOCUMENT_CLAUDE, compter, parQuinzaine, duree, etatSms, etatClaude, lire, noterClaude, verifier, ligne, ligneAFaire };
