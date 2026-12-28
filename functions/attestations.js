// Attestation fiscale annuelle (NOVA, Tanguy 21/12 : « prépare les deux »). Avec un numéro de déclaration services à
// la personne, Papote doit remettre à chaque client, avant le 31 mars, une attestation des sommes payées l'année
// précédente (art. D.7233-1 du code du travail) : c'est elle que le client recopie dans sa déclaration de revenus.
//
// Éteint tant que nova.NUMERO est vide. Ensuite, chaque jour à 6 h (avec la copie des factures de vente), du 10 janvier
// au 31 mars : pour chaque client qui a payé l'année d'avant, un PDF (Storage gestion/attestations/{année}/), envoyé
// par e-mail à l'adresse du client Stripe et gardé dans attestations/{année}_{client} (l'appli et l'admin le lisent).
// Une attestation déjà envoyée ne repart jamais ; un client sans adresse postale chez Stripe attend (« À faire »).
//
// À qui : à celui qui a vraiment payé, lu sur chaque paiement (titulaire de la carte ou du compte bancaire), pas au client
// Stripe (28/12). Un enfant commande avec sa carte puis met le RIB de son parent : le client Stripe reste le même, mais
// les mois prélevés chez le parent vont sur une attestation au nom du parent, les autres sur celle de l'enfant.
//
// Montant : ce que le client a payé dans l'année (date du paiement, heure de Paris), abonnement et mise en service,
// codes promo déduits, moins ce qui lui a été remboursé dans l'année. Jamais le matériel non rendu ou remplacé, qui
// est une vente de marchandise (BOFiP BOI-IR-RICI-150-20 §80 : « à l'exclusion de toute fourniture de marchandises »).

const ORGANISME = {
  nom: 'Papote Famille SAS',
  nomCommercial: 'Papote',
  adresse: ['111 avenue Thiers', '69006 Lyon'],
  siren: '134 405 984', // RCS Lyon, immatriculation du 21/12/2026
  dirigeant: 'Tanguy Reynaud, président',
  activite: 'Téléassistance et visio-assistance (article D.7231-1 du code du travail)',
};

// Ligne de facture hors crédit d'impôt : la tablette non rendue ou remplacée (gestion.js, descriptionNonRendu).
const HORS_SERVICE = /non rendu|remplac|casse|matériel/i;
const ligneEligible = (l) => !HORS_SERVICE.test(String((l && l.description) || ''));

// Année civile à Paris d'un instant (ms).
const anneeParis = (ms) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', year: 'numeric' }).format(new Date(ms)));

// Bornes (ms) de l'année civile `annee` à Paris.
function bornesAnnee(annee) {
  const debut = (a) => {
    // Minuit à Paris le 1er janvier : UTC+1 en hiver.
    return Date.UTC(a, 0, 1) - 3600e3;
  };
  return { debut: debut(annee), fin: debut(annee + 1) };
}

// L'année dont on envoie les attestations aujourd'hui, ou null : du 10 janvier au 31 mars, l'année d'avant.
function anneeAEnvoyer(ms) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', year: 'numeric', month: 'numeric', day: 'numeric' })
    .formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  const mois = Number(p.month); const jour = Number(p.day);
  if ((mois === 1 && jour >= 10) || mois === 2 || mois === 3) return Number(p.year) - 1;
  return null;
}

// Même personne : « M. Jean DUPONT » et « dupont jean ». Civilité, accents, majuscules et ordre des mots ignorés.
const cleNom = (nom) => String(nom || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .split(/[^a-z0-9]+/).filter((mot) => mot && !['m', 'mr', 'mme', 'mlle', 'monsieur', 'madame', 'mademoiselle'].includes(mot)).sort().join(' ');

// Factures de l'année, séparées par payeur (pure, testée) : { [id]: { client, payeur, factures } }. id = le client Stripe
// quand une seule personne a payé dans l'année (le cas courant), sinon client + empreinte du nom : il ne change pas d'un
// jour à l'autre, une attestation déjà partie ne repart pas. payeur : la fiche du dernier paiement de cette personne.
function parPayeur(factures, annee) {
  const { debut, fin } = bornesAnnee(annee);
  const clients = {};
  for (const f of factures || []) {
    if (!f.client || f.payeeLe < debut || f.payeeLe >= fin || !(f.lignes || []).some((l) => ligneEligible(l) && l.montant > 0)) continue;
    const groupes = clients[f.client] || (clients[f.client] = {});
    const cle = cleNom(f.payeur && f.payeur.nom);
    (groupes[cle] || (groupes[cle] = [])).push(f);
  }
  const res = {};
  for (const [client, groupes] of Object.entries(clients)) {
    const seul = Object.keys(groupes).length === 1;
    for (const [cle, liste] of Object.entries(groupes)) {
      const id = seul ? client : `${client}_${require('node:crypto').createHash('sha1').update(cle).digest('hex').slice(0, 8)}`;
      const recentes = [...liste].sort((a, b) => b.payeeLe - a.payeeLe).map((f) => f.payeur || {});
      const premier = (champ) => (recentes.find((p) => p[champ]) || {})[champ] || null;
      res[id] = { client, payeur: { nom: premier('nom'), adresse: premier('adresse'), email: premier('email') }, factures: liste };
    }
  }
  return res;
}

// Nom, adresse et e-mail de l'attestation (pure, testée). c : client Stripe, dont l'adresse ne sert que s'il s'agit bien
// de la même personne : jamais l'adresse de l'enfant sous le nom du parent.
function destinataire(payeur, c) {
  const lui = !payeur.nom || cleNom(payeur.nom) === cleNom(c && c.name);
  return {
    nom: (lui && c && c.name) || payeur.nom || null,
    adresse: payeur.adresse || (lui ? adresseClient(c) : null),
    email: (lui ? c && c.email : payeur.email || (c && c.email)) || null,
  };
}

// Ce qu'on écrit sur la fiche du client Stripe quand le moyen de paiement change (sepaEnregistre, payeurEnregistre) :
// le nom et l'adresse du titulaire, pour que les factures suivantes soient au même nom que l'attestation.
function ficheDuTitulaire(moyen) {
  const b = (moyen && moyen.billing_details) || {};
  return { ...(b.name ? { name: String(b.name).trim().slice(0, 80) } : {}), ...(adresseClient(b) ? { address: b.address } : {}) };
}

// Somme par client (pure, testée).
//   factures : [{ id, client, payeeLe (ms), lignes: [{ description, montant (centimes, remises déduites) }], fid }]
//   remboursements : [{ facture, montant, le (ms) }]
// → { [client]: { centimes, factures: [id], fid } } ; seulement les clients à plus de 0 €.
function montantsParClient({ factures, remboursements, annee }) {
  const { debut, fin } = bornesAnnee(annee);
  const dans = (ms) => ms >= debut && ms < fin;
  const eligibleDe = {};
  const clientDe = {};
  const res = {};
  for (const f of factures || []) {
    const eligible = (f.lignes || []).filter(ligneEligible).reduce((t, l) => t + Math.max(0, Number(l.montant) || 0), 0);
    eligibleDe[f.id] = eligible;
    clientDe[f.id] = f.client;
    if (!f.client || !dans(f.payeeLe) || !eligible) continue;
    const r = res[f.client] || (res[f.client] = { centimes: 0, factures: [], fid: null });
    r.centimes += eligible;
    r.factures.push(f.id);
    r.fid = r.fid || f.fid || null;
  }
  // Remboursement dans l'année : déduit, sans dépasser la part « service » de sa facture.
  const deja = {};
  for (const rb of remboursements || []) {
    if (!dans(rb.le) || !clientDe[rb.facture] || !res[clientDe[rb.facture]]) continue;
    const reste = (eligibleDe[rb.facture] || 0) - (deja[rb.facture] || 0);
    const moins = Math.min(reste, Math.max(0, Number(rb.montant) || 0));
    deja[rb.facture] = (deja[rb.facture] || 0) + moins;
    res[clientDe[rb.facture]].centimes -= moins;
  }
  for (const c of Object.keys(res)) if (res[c].centimes <= 0) delete res[c];
  return res;
}

const euros = (c) => `${(c / 100).toFixed(2).replace('.', ',')} €`;
// « le 1er février » (la règle des dates de mail.js, dates.test.js).
const dateFr = (ms) => require('./mail').dateEnClair(ms);

// Lignes de l'attestation (pure, testée) : [{ texte, taille?, gras?, espace? }].
function contenu({ numero, annee, centimes, client, le, organisme = ORGANISME }) {
  const L = (texte, o = {}) => ({ texte, ...o });
  return [
    L(`${organisme.nom} (${organisme.nomCommercial})`, { gras: true }),
    ...organisme.adresse.map((a) => L(a)),
    L(`Déclaration de services à la personne n° ${numero}${organisme.siren ? ` - SIREN ${organisme.siren}` : ''}`),
    L(`Attestation fiscale ${annee}`, { taille: 18, gras: true, espace: 26 }),
    L('Bénéficiaire du service', { gras: true, espace: 18 }),
    L(client.nom),
    ...client.adresse.map((a) => L(a)),
    L(`${organisme.nom} atteste que ${client.nom} a payé, du 1er janvier au 31 décembre ${annee},`, { espace: 22 }),
    L(`pour le service de ${organisme.activite.charAt(0).toLowerCase()}${organisme.activite.slice(1)}`),
    L('rendu à son domicile, la somme de :'),
    L(euros(centimes), { taille: 20, gras: true, espace: 22 }),
    L('Ce montant comprend l\'abonnement mensuel et la mise en service du service Papote, après remises et', { espace: 22 }),
    L('remboursements. Il ne comprend aucune vente de matériel : la tablette est prêtée. Aucun CESU préfinancé'),
    L('ni aucune aide n\'a été reçue par Papote pour ces sommes.'),
    L('À reporter dans votre déclaration de revenus, rubrique « Emploi d\'un salarié à domicile / services à la', { espace: 18 }),
    L('personne » (case 7DB en général). Crédit d\'impôt de 50 %, selon votre situation (article 199 sexdecies'),
    L('du code général des impôts).'),
    L(`Fait à Lyon, le ${dateFr(le)}.`, { espace: 26 }),
    L(organisme.dirigeant),
  ];
}

// PDF A4 d'une page, texte seul, police Helvetica (pure, testée). Accents et « € » en WinAnsi.
const WIN = { '€': 0x80, '’': 0x92, '«': 0xab, '»': 0xbb, '\u00a0': 0x20, 'œ': 0x9c, 'Œ': 0x8c, '…': 0x85, '–': 0x96, '—': 0x97 };
function winAnsi(t) {
  let s = '';
  for (const ch of String(t)) {
    const code = WIN[ch] != null ? WIN[ch] : ch.charCodeAt(0);
    const c = code < 256 ? code : 0x3f;
    const o = String.fromCharCode(c);
    s += o === '(' || o === ')' || o === '\\' ? `\\${o}` : o;
  }
  return s;
}
function pdf(lignes) {
  let y = 790;
  const flux = ['BT'];
  for (const l of lignes) {
    const taille = l.taille || 11;
    y -= (l.espace || 0) + taille + 4;
    flux.push(`/${l.gras ? 'F2' : 'F1'} ${taille} Tf 1 0 0 1 60 ${y} Tm (${winAnsi(l.texte)}) Tj`);
  }
  flux.push('ET');
  const corps = flux.join('\n');
  const objets = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    `<< /Length ${Buffer.byteLength(corps, 'latin1')} >>\nstream\n${corps}\nendstream`,
  ];
  let sortie = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';
  const positions = [];
  objets.forEach((o, i) => { positions.push(Buffer.byteLength(sortie, 'latin1')); sortie += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = Buffer.byteLength(sortie, 'latin1');
  sortie += `xref\n0 ${objets.length + 1}\n0000000000 65535 f \n${positions.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}`;
  sortie += `trailer\n<< /Size ${objets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(sortie, 'latin1');
}

// Adresse postale lisible d'un client Stripe, ou null.
function adresseClient(c) {
  const a = (c && c.address) || (c && c.shipping && c.shipping.address);
  if (!a || !a.line1 || !a.postal_code || !a.city) return null;
  return [a.line1, a.line2, `${a.postal_code} ${a.city}`].filter(Boolean);
}

// Factures Stripe → forme de montantsParClient.
function versFacture(f) {
  const meta = (f.subscription_details && f.subscription_details.metadata)
    || (f.parent && f.parent.subscription_details && f.parent.subscription_details.metadata) || f.metadata || {};
  const titulaire = (f.charge && typeof f.charge === 'object' && f.charge.billing_details) || {};
  return {
    id: f.id,
    client: typeof f.customer === 'string' ? f.customer : f.customer && f.customer.id,
    payeeLe: ((f.status_transitions && f.status_transitions.paid_at) || f.created) * 1000,
    fid: meta.fid || null,
    // Titulaire de la carte ou du compte prélevé ; sans paiement lisible, le nom écrit sur la facture ce jour-là.
    payeur: { nom: titulaire.name || f.customer_name || null, adresse: adresseClient(titulaire), email: f.customer_email || null },
    lignes: ((f.lines && f.lines.data) || []).map((l) => ({
      description: l.description,
      montant: (l.amount || 0) - ((l.discount_amounts || []).reduce((t, d) => t + (d.amount || 0), 0)),
    })),
  };
}

// Tout lire d'une liste Stripe (auto-pagination du SDK).
async function tout(liste) { const r = []; for await (const x of liste) r.push(x); return r; }

// Le travail du jour (index.js, avec gestionCopieVentes). Rien sans numéro, rien hors du 10 janvier au 31 mars.
async function attestationsDuJour({ db, stripe, bucket, envoyerMail, mail, numero, maintenant = Date.now(), logger = console }) {
  if (!numero) return { etat: 'éteint' };
  const annee = anneeAEnvoyer(maintenant);
  if (annee == null) return { etat: 'hors période' };
  const { debut, fin } = bornesAnnee(annee);
  const s = Math.floor;
  // Une facture créée jusqu'à 2 mois avant l'année peut avoir été payée dedans (prélèvement SEPA en retard).
  const factures = (await tout(stripe.invoices.list({ status: 'paid', created: { gte: s(debut / 1000) - 62 * 86400, lt: s(fin / 1000) }, limit: 100, expand: ['data.charge'] })))
    .map(versFacture);
  const remboursements = (await tout(stripe.refunds.list({ created: { gte: s(debut / 1000), lt: s(fin / 1000) }, limit: 100, expand: ['data.charge'] })))
    .filter((r) => r.status === 'succeeded' && r.charge && typeof r.charge === 'object' && r.charge.invoice)
    .map((r) => ({ facture: typeof r.charge.invoice === 'string' ? r.charge.invoice : r.charge.invoice.id, montant: r.amount, le: r.created * 1000 }));
  const bilan = { annee, envoyees: 0, deja: 0, sansAdresse: [], erreurs: [] };
  for (const [id, { client, payeur, factures: siennes }] of Object.entries(parPayeur(factures, annee))) {
    const m = montantsParClient({ factures: siennes, remboursements, annee })[client];
    if (!m) continue; // tout remboursé
    const ref = db.doc(`attestations/${annee}_${id}`);
    const avant = await ref.get();
    if (avant.exists && avant.get('envoyeeLe')) { bilan.deja++; continue; }
    try {
      const c = await stripe.customers.retrieve(client);
      const { nom, adresse, email } = destinataire(payeur, c);
      const base = { annee, client, fid: m.fid, centimes: m.centimes, factures: m.factures, email, nom };
      if (!adresse || !nom || !email) {
        await ref.set({ ...base, statut: 'adresse-manquante', majLe: maintenant }, { merge: true });
        // Prévenu une seule fois par client (pas un e-mail chaque matin jusqu'au 31 mars).
        if (!(avant.exists && avant.get('statut') === 'adresse-manquante')) bilan.sansAdresse.push(nom ? `${client} (${nom})` : client);
        continue;
      }
      const fichier = pdf(contenu({ numero, annee, centimes: m.centimes, client: { nom, adresse }, le: maintenant }));
      const chemin = `gestion/attestations/${annee}/attestation-${annee}-${id}.pdf`;
      // Jeton de téléchargement : le lien que l'appli donne au payeur (mesAttestations, index.js).
      const jeton = require('node:crypto').randomUUID();
      await bucket.file(chemin).save(fichier, { contentType: 'application/pdf', resumable: false, metadata: { metadata: { firebaseStorageDownloadTokens: jeton } } });
      const lien = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(chemin)}?alt=media&token=${jeton}`;
      await envoyerMail(email, mail.attestationFiscale({ nom, annee, montant: euros(m.centimes), pdf: fichier }));
      await ref.set({ ...base, statut: 'envoyee', chemin, lien, envoyeeLe: maintenant, majLe: maintenant }, { merge: true });
      // L'appli montre la ligne « Attestation fiscale » seulement aux familles qui en ont une (pas d'appel inutile).
      if (m.fid) await db.doc(`families/${m.fid}`).set({ attestationFiscale: annee }, { merge: true }).catch((e) => logger.error(`Famille ${m.fid} : attestation non notée`, e.message));
      bilan.envoyees++;
    } catch (e) {
      logger.error(`Attestation ${annee} du client ${id}`, e.message);
      bilan.erreurs.push(`${id} : ${e.message}`);
    }
  }
  return bilan;
}

module.exports = { ORGANISME, ligneEligible, anneeAEnvoyer, bornesAnnee, anneeParis, montantsParClient, parPayeur, destinataire, ficheDuTitulaire, cleNom, contenu, pdf, winAnsi, adresseClient, versFacture, attestationsDuJour, euros };
