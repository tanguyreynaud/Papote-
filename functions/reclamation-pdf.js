// Les papiers de reclamation.js : la lettre recommandée, la plainte, et la demande au tribunal (formulaire officiel
// n° 12948*06 rempli, suivi de sa feuille jointe). Textes validés par Tanguy le 30/12. Une phrase n'est écrite que si Papote
// a le fait correspondant : ces papiers vont à un juge ou à un procureur.
const path = require('node:path');
const { ORGANISME } = require('./attestations');
const regles = require('./abonnement');

const A4 = [595.28, 841.89];
const MARGE = 60;
const euros = (c) => `${(c / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, ' ')} €`;
const jour = (v) => {
  const ms = regles.enMillis(v);
  return ms ? new Date(ms).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long', year: 'numeric' }).replace(/^1 /, '1er ').replace(/ /g, '\u00a0') : null;
};
const chiffresDate = (ms) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(ms)).replace(/\D/g, '');
const SOCIETE = `${ORGANISME.nom.replace(/ SAS$/, '')}`;
const RCS = `RCS Lyon ${ORGANISME.siren}`;
const SIEGE = ORGANISME.adresse.join(', ');
const PRESIDENT = 'Tanguy Reynaud';
const MAIL = 'contact@mapapote.fr';
// « de Annecy » → « d'Annecy », « de Le Mans » → « du Mans ».
const de = (ville) => (/^Le /.test(ville) ? `du ${ville.slice(3)}` : /^Les /.test(ville) ? `des ${ville.slice(4)}` : /^[aeiouyhàâéèêîôû]/i.test(ville) ? `d'${ville}` : `de ${ville}`);

// Les polices standard d'un PDF n'ont que l'alphabet d'Europe de l'Ouest : une lettre absente perd son accent (ș → s).
function ecrivable(police, t) {
  let r = '';
  for (const ch of String(t == null ? '' : t).replace(/[\u202f\u2009]/g, '\u00a0').replace(/[\r\n\t]+/g, ' ')) {
    let bon = '?';
    for (const essai of [ch, ch.normalize('NFD').replace(/[\u0300-\u036f]/g, ''), { ł: 'l', Ł: 'L', đ: 'd', Đ: 'D', ı: 'i' }[ch]]) {
      if (!essai) continue;
      try { police.encodeText(essai); bon = essai; break; } catch { /* lettre absente de la police */ }
    }
    r += bon;
  }
  return r;
}

// Petite mise en page : paragraphes (« **gras** »), lignes à montant, retour à la ligne et nouvelle page tout seuls.
async function feuille(doc) {
  const { StandardFonts, rgb } = require('pdf-lib');
  const [normal, gras] = [await doc.embedFont(StandardFonts.Helvetica), await doc.embedFont(StandardFonts.HelveticaBold)];
  let page = doc.addPage(A4);
  let y = A4[1] - 58;
  const place = (h) => { if (y - h < 50) { page = doc.addPage(A4); y = A4[1] - 58; } };
  // Mots avec leur police, puis lignes qui tiennent dans la largeur.
  const lignesDe = (t, taille, largeur, toutGras) => {
    const mots = [];
    String(t).split('**').forEach((bout, i) => {
      const police = toutGras || i % 2 ? gras : normal;
      ecrivable(police, bout).split(/( +)/).forEach((m) => { if (m) mots.push({ m, police, l: police.widthOfTextAtSize(m, taille) }); });
    });
    const lignes = [[]];
    let l = 0;
    for (const x of mots) {
      if (l + x.l > largeur && x.m.trim() && l) { lignes.push([]); l = 0; }
      if (!lignes[lignes.length - 1].length && !x.m.trim()) continue;
      lignes[lignes.length - 1].push(x);
      l += x.l;
    }
    return lignes;
  };
  const f = {
    normal, gras,
    vide(h) { y -= h; },
    p(t, { taille = 10.5, x = MARGE, largeur = A4[0] - MARGE - x, apres = 7, interligne = 1.38, fort = false } = {}) {
      for (const ligne of lignesDe(t, taille, largeur, fort)) {
        place(taille * interligne);
        y -= taille * interligne;
        let cx = x;
        for (const b of ligne) { page.drawText(b.m, { x: cx, y, size: taille, font: b.police }); cx += b.l; }
      }
      y -= apres;
    },
    // Tableau : [libellé, montant, gras ?]
    montants(lignes) {
      for (const [t, m, fort] of lignes) {
        const police = fort ? gras : normal;
        const l = lignesDe(t, 10.5, A4[0] - 2 * MARGE - 90, fort);
        place(l.length * 14.5 + 6);
        l.forEach((ligne, i) => {
          y -= 14.5;
          let cx = MARGE;
          for (const b of ligne) { page.drawText(b.m, { x: cx, y, size: 10.5, font: b.police }); cx += b.l; }
          if (!i) { const e = ecrivable(police, m); page.drawText(e, { x: A4[0] - MARGE - police.widthOfTextAtSize(e, 10.5), y, size: 10.5, font: police }); }
        });
        y -= 5;
        if (!fort) page.drawLine({ start: { x: MARGE, y }, end: { x: A4[0] - MARGE, y }, thickness: 0.5, color: rgb(0.82, 0.8, 0.77) });
      }
      y -= 8;
    },
  };
  return f;
}

// « Deux factures » en début de phrase, plutôt que « 2 factures ».
const enLettres = (n) => ['', 'Une', 'Deux', 'Trois', 'Quatre', 'Cinq', 'Six'][n] || `Au total, ${n}`;
const nomDe = (d) => [d.adresse.prenom, d.adresse.nom].filter(Boolean).join(' ');
const adresseDe = (d) => [d.adresse.ligne1, d.adresse.ligne2, `${d.adresse.cp} ${d.adresse.ville}`].filter(Boolean);
const codeDe = (d) => (d.c.code ? regles.afficherCode(d.c.code) : d.id);
const libelleMois = (m) => `Abonnement${m.du && m.au ? ` du ${jour(m.du)} au ${jour(m.au)}` : ` prélevé le ${jour(m.le)}`}${m.numero ? ` (facture ${m.numero})` : ''}`;
const rendreAvant = (d) => (d.c.restitution ? jour(d.c.restitution.avant) : null);
const decompte = (d) => [
  ...d.mois.map((m) => [libelleMois(m), euros(m.montant)]),
  ...(d.materiel ? [[`${d.materiel.rendable ? 'Matériel prêté et non rendu' : 'Matériel prêté et manquant'} (article 10 des conditions générales de vente)${d.materiel.detail ? ` : ${d.materiel.detail}` : ''}`, euros(d.materiel.montant)]] : []),
];
// Date de réception de la tablette : retirée (ou allumée), sinon rien.
const recueLe = (d) => jour(regles.receptionDe(d.c));

function enTete(f, d, le, droite) {
  f.p(`**${SOCIETE}**, SAS au capital de 1 000 €`, { apres: 0 });
  f.p(SIEGE, { apres: 0 });
  f.p(`${RCS} · ${MAIL}`, { apres: 20 });
  droite.forEach((t) => f.p(t, { x: 320, apres: 0 }));
  f.vide(14);
  f.p(`Lyon, le ${jour(le)}`, { x: 320, apres: 20 });
}

async function lettre(d, le) {
  const doc = await require('pdf-lib').PDFDocument.create();
  const f = await feuille(doc);
  enTete(f, d, le, [nomDe(d), ...adresseDe(d)]);
  const rendable = d.materiel && d.materiel.rendable;
  f.p(`**Objet : mise en demeure de payer ${euros(d.total)}${rendable ? ' ou de rendre la tablette prêtée' : ''}**`, { apres: 0 });
  f.p(`Commande ${codeDe(d)} · Lettre recommandée avec avis de réception`, { apres: 14 });
  f.p('Bonjour,');
  const faits = [`Le ${jour(d.c.creeLe)}, vous avez souscrit un abonnement Papote et accepté nos conditions générales de vente.`];
  if (d.mois.length) faits.push(`${d.mois.length > 1 ? `${enLettres(d.mois.length)} prélèvements ont été refusés, le premier` : 'Un prélèvement a été refusé'} pour la facture du ${jour(d.mois[0].le)}. Malgré nos e-mails, la somme n'a pas été réglée.`);
  if (d.finLe && d.finLe <= le) faits.push(`L'abonnement s'est arrêté le ${jour(d.finLe)}.`);
  if (d.gardee) faits.push(`La tablette${rendreAvant(d) ? `, à rendre avant le ${rendreAvant(d)},` : ''} ne nous est pas revenue et le prélèvement du matériel a été refusé.`);
  else if (d.materiel) faits.push('Le prélèvement du matériel manquant a été refusé.');
  f.p(faits.join(' '));
  f.p(`À ce jour, vous devez à ${SOCIETE} :`, { apres: 2 });
  f.montants([...decompte(d), ['Total', euros(d.total), true]]);
  f.p(`**Je vous mets en demeure de régler cette somme dans les 15 jours qui suivent la réception de cette lettre.** Écrivez à ${MAIL} : nous vous envoyons un lien de paiement.`);
  if (rendable) {
    f.p(`**Si vous rendez la tablette complète et en bon état dans ce délai, les ${euros(d.materiel.montant)} du matériel ne sont plus dus${d.totalMois ? ` : il restera ${euros(d.totalMois)}` : ''}.** Le retour est gratuit : écrivez-nous et nous vous envoyons le bon de retour Mondial Relay.`);
  }
  f.p('Si vous avez une difficulté, répondez-nous : un paiement en plusieurs fois est possible.');
  f.p(`Sans réponse de votre part, ${SOCIETE} pourra demander au tribunal une injonction de payer${d.gardee ? ', et déposer plainte pour la tablette non rendue' : ''}. Les intérêts au taux légal courent à partir de cette mise en demeure (article 1231-6 du Code civil).`);
  f.p('En cas de désaccord, vous pouvez aussi saisir gratuitement le médiateur CM2C, 49 rue de Ponthieu, 75008 Paris, www.cm2c.net.', { apres: 16 });
  f.p(`${PRESIDENT}, président de ${SOCIETE}`);
  return doc.save();
}

// Ce que l'avis de réception a donné, pour la plainte et le tribunal.
function suiteLettre(rec) {
  const l = rec.lettre;
  if (l.resultat === 'signee') return `reçue le ${jour(l.resultatLe)}`;
  if (l.resultat === 'non-reclamee') return 'que le client n\'a pas retirée à la poste';
  if (l.resultat === 'inconnu') return 'revenue avec la mention d\'une adresse inconnue';
  return null;
}

async function plainte(d, le) {
  const doc = await require('pdf-lib').PDFDocument.create();
  const f = await feuille(doc);
  const nom = nomDe(d);
  enTete(f, d, le, ['Madame ou Monsieur le procureur', 'de la République', `Tribunal judiciaire ${de(d.rec.villeTribunal)}`]);
  f.p('**Objet : plainte pour abus de confiance (article 314-1 du Code pénal)**', { apres: 14 });
  f.p('Madame, Monsieur,');
  f.p(`Au nom de ${SOCIETE}, dont je suis le président, je porte plainte contre ${nom}, ${adresseDe(d).join(', ')}, pour les faits suivants.`);
  const t = d.tablette;
  f.p(`Le ${jour(d.c.creeLe)}, ${nom} a souscrit un abonnement Papote (commande ${codeDe(d)}). Une tablette${t && t.modele ? ` ${t.modele}` : ''}${t && t.numero ? `, n° de série ${t.numero},` : ''} lui a été ${recueLe(d) ? `remise le ${recueLe(d)}` : `envoyée le ${jour(d.c.envoyeeLe) || jour(d.c.creeLe)}`}, en prêt pour la durée de l'abonnement. Les conditions acceptées à la commande précisent que la tablette reste la propriété de Papote et qu'elle doit être rendue à la fin de l'abonnement.`);
  const suite = suiteLettre(d.rec);
  f.p(`${d.finLe && d.finLe <= le ? `L'abonnement a pris fin le ${jour(d.finLe)}. ` : ''}${rendreAvant(d) ? `La tablette devait être rendue avant le ${rendreAvant(d)}, avec un retour gratuit. ` : ''}Elle ne l'a pas été, malgré nos e-mails et une mise en demeure recommandée du ${jour(d.rec.lettre.le)}${suite ? `, ${suite}` : ''}.`);
  const joint = (d.rec.appels || []).some((a) => a.qui === 'payeur' && a.resultat === 'joint') || (d.c.relances || []).some((r) => r.resultat === 'joint');
  f.p(joint ? 'Malgré nos échanges, la tablette n\'est pas revenue. Nous pensons qu\'elle a été gardée volontairement, alors qu\'elle devait nous être rendue.'
    : 'Nous n\'avons reçu ni la tablette ni d\'explication. Nous pensons qu\'elle a été gardée volontairement, alors qu\'elle devait nous être rendue.');
  if (d.materiel) f.p(`Le préjudice est estimé à ${euros(d.materiel.montant)}, valeur du matériel prévue au contrat. ${SOCIETE} souhaite se constituer partie civile.`);
  else f.p(`${SOCIETE} souhaite se constituer partie civile.`);
  f.p(`Je joins la commande, les conditions générales de vente, la preuve de livraison, nos e-mails et la mise en demeure avec son ${suite ? 'avis de réception ou son enveloppe revenue' : 'numéro de recommandé'}.`);
  f.p('Je vous prie d\'agréer, Madame, Monsieur, l\'expression de ma considération distinguée.', { apres: 16 });
  f.p(`${PRESIDENT}, président de ${SOCIETE}`);
  return doc.save();
}

// Positions sur le formulaire officiel : x depuis la gauche, y depuis le haut (points, page 595 x 842).
async function tribunal(d, le) {
  const { PDFDocument, StandardFonts } = require('pdf-lib');
  const doc = await PDFDocument.load(require('node:fs').readFileSync(path.join(__dirname, 'documents', 'cerfa-12948-06.pdf')), { updateMetadata: false });
  const police = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const ecrire = (n, x, y, t, max = 560 - x) => {
    const s = ecrivable(police, t);
    let taille = 10;
    while (taille > 6 && police.widthOfTextAtSize(s, taille) > max) taille -= 0.5;
    pages[n - 1].drawText(s, { x, y: pages[n - 1].getHeight() - y + 1.5, size: taille, font: police });
  };
  // Un chiffre par case ; ecart : largeur d'une case.
  const cases = (n, x0, y, chiffres, ecart) => [...String(chiffres)].forEach((ch, i) => ecrire(n, x0 + i * ecart, y, ch));
  const mail = (n, x, y, adresse) => { const [a, b] = String(adresse).split('@'); if (b) { ecrire(n, x, y, a, 195); ecrire(n, 375, y, b); } };
  // Page 1 : Papote.
  ecrire(1, 300, 581, 'SAS');
  ecrire(1, 127, 601, SOCIETE);
  ecrire(1, 141, 621, `${PRESIDENT}, président`);
  ecrire(1, 176, 641, ORGANISME.adresse[0]);
  const [, cp, ville] = /^(\d{5}) (.+)$/.exec(ORGANISME.adresse[1]);
  cases(1, 116.5, 661, cp, 14);
  ecrire(1, 254, 661, ville);
  mail(1, 164, 681, MAIL);
  // Page 2 : le client. « Madame » ou « Monsieur » : Papote ne le sait pas, la case est laissée à cocher à la main.
  ecrire(2, 257, 333, d.adresse.nom);
  ecrire(2, 122, 373, d.adresse.prenom);
  ecrire(2, 118, 393, d.adresse.ligne1);
  if (d.adresse.ligne2) ecrire(2, 175, 413, d.adresse.ligne2);
  cases(2, 115.5, 433, d.adresse.cp, 14);
  ecrire(2, 268, 433, d.adresse.ville);
  ecrire(2, 79, 453, 'France');
  if (d.c.email) mail(2, 164, 474, d.c.email);
  // Page 4 : les sommes, puis la date.
  const montant = (y, c) => { const t = euros(c); ecrire(4, 345 - police.widthOfTextAtSize(t, 10), y, t); };
  if (d.totalMois) { montant(116, d.totalMois); ecrire(4, 390, 116, 'Abonnement, factures jointes'); }
  if (d.materiel) { ecrire(4, 86, 130, 'matériel non rendu', 125); montant(130, d.materiel.montant); ecrire(4, 390, 130, 'Article 10 des CGV'); }
  ecrire(4, 45, 174.5, 'X');
  ecrire(4, 390, 173, 'Voir la feuille jointe');
  const l = d.rec.lettre;
  cases(4, 118.5, 271, chiffresDate(l.resultat === 'signee' && l.resultatLe ? l.resultatLe : l.le), 10.9);
  ecrire(4, 79, 385, chiffresDate(le).replace(/^(\d\d)(\d\d)(\d{4})$/, '$1/$2/$3'));
  await feuilleJointe(doc, d, le);
  return doc.save();
}

async function feuilleJointe(doc, d, le) {
  const f = await feuille(doc);
  const nom = nomDe(d);
  const l = d.rec.lettre;
  f.p('Demande d\'injonction de payer : feuille jointe', { taille: 15, fort: true, apres: 10 });
  f.p(`**Tribunal :** tribunal judiciaire ${de(d.rec.villeTribunal)}, domicile du client`, { apres: 2 });
  f.p(`**Qui demande :** ${SOCIETE}, SAS, ${SIEGE}, ${RCS}, représentée par son président, ${PRESIDENT}`, { apres: 2 });
  f.p(`**À qui :** ${nom}, ${adresseDe(d).join(', ')}`, { apres: 14 });
  f.p('Les faits', { taille: 12, fort: true, apres: 4 });
  const t = d.tablette;
  f.p(`Le ${jour(d.c.creeLe)}, ${nom} a souscrit en ligne un abonnement Papote (commande ${codeDe(d)}), avec prêt d'une tablette${t && t.numero ? ` (n° de série ${t.numero})` : ''}, et accepté les conditions générales de vente.${recueLe(d) ? ` La tablette a été livrée le ${recueLe(d)}.` : d.c.envoyeeLe ? ` La tablette a été envoyée le ${jour(d.c.envoyeeLe)}.` : ''}`);
  const faits = [];
  if (d.mois.length) faits.push(`${d.mois.length > 1 ? `${enLettres(d.mois.length)} factures d'abonnement sont restées impayées, la première` : 'Une facture d\'abonnement est restée impayée, celle'} du ${jour(d.mois[0].le)}.`);
  if (d.finLe && d.finLe <= le) faits.push(`L'abonnement a pris fin le ${jour(d.finLe)}.`);
  if (d.gardee) faits.push(`L'article 10 prévoit le retour du matériel à la fin de l'abonnement et, à défaut, le paiement de sa valeur. Le matériel${rendreAvant(d) ? `, à rendre avant le ${rendreAvant(d)},` : ''} n'a pas été rendu et ce paiement a été refusé.`);
  else if (d.materiel) faits.push('L\'article 10 prévoit le paiement du matériel qui n\'est pas rendu. Une partie manquait au retour et ce paiement a été refusé.');
  const suite = suiteLettre(d.rec);
  faits.push(`La mise en demeure du ${jour(l.le)}${suite ? `, ${suite},` : ''} n'a pas été suivie d'un paiement complet.`);
  f.p(faits.join(' '), { apres: 14 });
  f.p('La somme demandée', { taille: 12, fort: true, apres: 2 });
  f.montants([...decompte(d), ['Total', euros(d.total), true]]);
  f.p(`Les intérêts au taux légal s'y ajoutent, à partir de la mise en demeure. ${SOCIETE} demande aussi que les dépens, dont la remise de l'ordonnance par un commissaire de justice, soient mis à la charge de ${nom}.`, { apres: 14 });
  f.p('Les pièces jointes', { taille: 12, fort: true, apres: 4 });
  [`Confirmation de la commande ${codeDe(d)} et preuve de son paiement`, `Conditions générales de vente en vigueur le ${jour(d.c.creeLe)}`, 'Preuve de livraison',
    d.mois.length ? 'Factures impayées et refus de la banque' : 'Refus de la banque', 'E-mails de relance, avec leurs dates',
    `Mise en demeure du ${jour(l.le)}${l.numero ? `, recommandé n° ${l.numero}` : ''}${l.resultat ? ', et son retour de la poste' : ''}`]
    .forEach((p, i) => f.p(`${i + 1}. ${p}`, { apres: 1 }));
  f.vide(14);
  f.p(`Lyon, le ${jour(le)}. ${PRESIDENT}, président de ${SOCIETE}`);
}

const faire = (quoi, d, le) => ({ lettre, plainte, tribunal })[quoi](d, le);
module.exports = { faire, ecrivable, de, euros };
