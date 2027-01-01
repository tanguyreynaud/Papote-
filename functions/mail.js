// E-mails envoyés aux clients (commande, colis parti, rappels, abonnement, retour de la tablette) et à Papote,
// par SMTP. Gmail au départ (mot de passe d'application) ; Brevo plus tard en changeant MAIL_SMTP dans .env.
// Mot de passe dans Secret Manager (MAIL_MOT_DE_PASSE), jamais dans le dépôt.
//
// Tous les e-mails passent par message(titre, blocs, bouton, options) : une seule mise en page (page()),
// aux couleurs du site, qui tient sur un téléphone et dans Gmail, Outlook et Apple Mail (tableaux et styles
// en ligne, pas de police à charger). Un bloc est un paragraphe (texte HTML) ou un objet :
//   { fiche: [[libellé, valeur], …] }   encadré clair avec les infos à retenir (numéro, date, montant)
//   { etapes: ['…', '…'] }               liste numérotée (brancher, ouvrir l'appli…)
//   { encadre: '…' }                     phrase importante, mise en avant (date limite, somme prélevée)
//   { section: { titre, items } }        titre + liste à puces (e-mails internes : récap, livres)
//   { petit: '…' }                       ligne discrète
//   { petit: '…', texte: '…' }          ligne discrète, avec son propre texte brut (un lien du HTML n'y a pas sa place)
//   { html: '…' }                        HTML tel quel (texte brut : balises retirées)
//   { html: '…', texte: '…' }           HTML tel quel, avec son propre texte brut (un lien y garde son adresse)
// outils/galerie (emails.js) affiche chaque e-mail de ce fichier dans la galerie des écrans.

const APPLI = 'https://app.mapapote.fr';
const SITE = 'https://mapapote.fr';
// Le chat du site, ouvert d'emblée (vitrine/chat-support.js lit #aide). Tanguy 27/11 : le pied des e-mails renvoie vers
// l'assistant, plus vers une réponse par e-mail ; un e-mail qui demande déjà de répondre (deuil, hospitalisation,
// somme contestée) n'a pas ce pied (inviteARepondre).
const AIDE = `${SITE}/#aide`;
const inviteARepondre = (blocs) => /[Rr]épond(ez|re) à cet e-mail/.test(JSON.stringify(blocs));
const ADMIN = 'https://app.mapapote.fr/admin.html';
// Lien vers l'appli qui garde le code de commande : la famille créée s'y rattache toute seule.
const lienAppli = (code) => (code ? `${APPLI}/?commande=${encodeURIComponent(code)}` : APPLI);
const lienCommandeAdmin = (commande) => `${ADMIN}#commande/${encodeURIComponent(commande)}`;
// Désinscription des e-mails d'information (A4, Tanguy 12/11/2026) : sur mapapote.fr, jamais sur cloudfunctions.net.
// /desinscription est relié à la fonction desinscription (firebase.vitrine.json) : un GET mène à la page
// desinscription.html du site, un POST (bouton de la page, ou « Se désabonner » de la messagerie) retire l'accord.
const DESINSCRIPTION = `${SITE}/desinscription`;
const lienDesinscription = (c, j) => `${DESINSCRIPTION}?c=${encodeURIComponent(c)}&j=${encodeURIComponent(j)}`;
// Les seuls e-mails qui portent un lien et un en-tête de désinscription : ceux envoyés avec l'accord de la personne
// (rappels de commande, « Être prévenu », ouverture des commandes, nouvelles de l'admin). Jamais un e-mail de service
// (commande, livraison, facture, paiement, SOS…) : se désinscrire ne doit pas couper ceux-là (Tanguy 12/11/2026).
// Qui est Papote, mot pour mot comme vitrine/mentions.html (mentions légales) : pour un courrier formel.
const IDENTITE = 'Papote Famille, SAS au capital de 1 000 €, RCS Lyon 134 405 984, 111 avenue Thiers, 69006 Lyon';
const MARKETING = ['relancePanier', 'listeAttenteConfirmee', 'lancement', 'information'];

// « de Jeanne », « d'Anne », « d'Henri » : l'élision devant une voyelle ou un h (relecture du 26/11, Tanguy 27/11).
const deOuD = (nom) => (/^[aeiouyhàâäéèêëîïôöùûü]/i.test(String(nom || '').trim()) ? 'd\'' : 'de ');

function echapper(t) {
  return String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

// Espaces insécables avant : ; ! ? € % » et après « (le texte seul, pas les balises) :
// « 20 € » ou « limite : 25 novembre » ne se coupent plus en fin de ligne. Pareil dans « 1 000 € », « 10 h 30 » et
// « e-mail » (24/12 : « cet e- » en bout de ligne sur un téléphone ; un vrai trait d'union insécable manque à Outlook).
const insecables = (h) => String(h).split(/(<[^>]*>)/).map((m) => (m.startsWith('<') ? m
  : coupable(m).replace(/ ([:;!?€%»])/g, '&nbsp;$1').replace(/« /g, '«&nbsp;')
    .replace(/(\d) (?=\d{3}(?!\d))/g, '$1&nbsp;').replace(/(\d) h (?=\d{2}(?!\d))/g, '$1&nbsp;h&nbsp;')
    .replace(/(?<![\p{L}\d@./-])e-mails?(?![\p{L}\d@/-])/gu, '<span style="white-space:nowrap">$&</span>'))).join('');

// Un « mot » trop long pour une ligne de téléphone (adresse e-mail, numéro de suivi, adresse web, nom sans espace)
// reçoit des points de coupure <wbr> : après @ . / - _ etc., et au moins tous les 12 caractères. Certaines messageries
// (Mail Orange sur iPhone, 02/12) ignorent word-break et overflow-wrap : sans cela le mot sort de la carte et tout
// l'e-mail s'élargit. <wbr> n'ajoute aucun caractère : l'adresse copiée reste juste.
const LONG = 20;
function coupable(texte) {
  return texte.replace(/[^\s]+/g, (mot) => {
    const morceaux = mot.split(/(&(?:[a-z]+|#\d+);)/);
    if (morceaux.reduce((n, x, i) => n + (i % 2 ? 1 : x.length), 0) <= LONG) return mot;
    let suite = 0;
    return morceaux.map((x, i) => {
      if (i % 2) { suite++; return x; }
      let r = '';
      for (const c of x) {
        r += c; suite++;
        if (/[@.\/\\_?=:,;+-]/.test(c) || suite >= 12) { r += '<wbr>'; suite = 0; }
      }
      return r;
    }).join('').replace(/(<wbr>)+$/, '');
  });
}

const sansBalises = (h) => String(h == null ? '' : h).replace(/<br\s*\/?>/g, '\n').replace(/<\/(p|li|tr|h\d)>/g, '\n').replace(/<[^>]+>/g, '')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/[ \t]+\n/g, '\n').trim();

// ---------- Mise en page commune ----------

const C = {
  fond: '#fdfaf5', carte: '#ffffff', texte: '#24212f', doux: '#5f5a6b', ligne: '#e7e1d6',
  indigo: '#4f46e5', indigoDoux: '#eef2ff', indigoFonce: '#3730a3',
};
const POLICE = "'Atkinson Hyperlegible', 'Helvetica Neue', Helvetica, Arial, sans-serif";
const POLICE_TITRE = "'Bricolage Grotesque', 'Helvetica Neue', Helvetica, Arial, sans-serif";
const P = `margin:0 0 16px;font-family:${POLICE};font-size:17px;line-height:1.6;color:${C.texte}`;

// Un bloc en HTML.
function blocHtml(b) {
  if (b == null || b === '') return '';
  if (typeof b === 'string') return `<p style="margin:0 0 16px">${insecables(b)}</p>`;
  if (b.html) return b.html;
  if (b.petit) return `<p style="margin:0 0 16px;font-size:14px;line-height:1.5;color:${C.doux}">${insecables(b.petit)}</p>`;
  if (b.encadre) {
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px;border-collapse:separate">
<tr><td style="background:${C.indigoDoux};border-left:4px solid ${C.indigo};border-radius:0 12px 12px 0;padding:14px 16px;font-family:${POLICE};font-size:17px;line-height:1.5;color:${C.texte}">${insecables(b.encadre)}</td></tr></table>`;
  }
  if (b.fiche) {
    const lignes = b.fiche.filter((l) => l && l[1] != null && l[1] !== '');
    if (!lignes.length) return '';
    // Fond doux sans bordure, libellés en gras à gauche, valeurs sans gras à droite (Tanguy 27/11).
    const bord = (i) => (i ? `border-top:1px solid ${C.ligne};` : '');
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;margin:2px 0 20px;background:${C.fond};border-radius:12px;border-collapse:separate;table-layout:fixed">
${lignes.map(([k, v], i) => `<tr><td width="104" valign="top" style="width:104px;padding:${i === 0 ? 13 : 9}px 10px ${i === lignes.length - 1 ? 13 : 9}px 16px;font-family:${POLICE};font-size:15px;line-height:1.45;font-weight:bold;color:${C.texte};${bord(i)}">${insecables(echapper(k))}</td>
<td valign="top" style="padding:${i === 0 ? 13 : 9}px 16px ${i === lignes.length - 1 ? 13 : 9}px 0;font-family:${POLICE};font-size:16px;line-height:1.4;color:${C.texte};word-break:break-word;${bord(i)}">${insecables(v)}</td></tr>`).join('\n')}
</table>`;
  }
  // Numéro d'étape : une cellule de 32 × 32 (Outlook ignore la taille d'un <div> ; le rond devient un carré, lisible).
  if (b.etapes) {
    return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 18px;border-collapse:separate">
${b.etapes.map((e, i) => `<tr><td valign="top" width="32" style="width:32px;padding:0 12px 12px 0"><table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:separate"><tr><td width="32" height="32" align="center" valign="middle" style="width:32px;height:32px;border-radius:50%;background:${C.indigo};color:#ffffff;font-family:${POLICE_TITRE};font-size:16px;font-weight:bold;line-height:32px;text-align:center;mso-line-height-rule:exactly">${i + 1}</td></tr></table></td>
<td valign="top" style="padding:4px 0 12px;font-family:${POLICE};font-size:17px;line-height:1.5;color:${C.texte}">${insecables(e)}</td></tr>`).join('\n')}
</table>`;
  }
  if (b.section) {
    const { titre, items } = b.section;
    return `<h2 style="margin:22px 0 8px;font-family:${POLICE_TITRE};font-size:19px;line-height:1.3;color:${C.texte}">${insecables(echapper(titre))}</h2>
<ul style="margin:0 0 16px;padding-left:22px;font-family:${POLICE};font-size:16px;line-height:1.55;color:${C.texte}">${items.map((i) => `<li style="margin:0 0 6px">${insecables(i)}</li>`).join('')}</ul>`;
  }
  return '';
}

// Le même bloc en texte brut (clients sans HTML, aperçu dans la boîte de réception).
function blocTexte(b) {
  if (b == null || b === '') return null;
  if (b.texte) return b.texte; // bloc HTML qui donne lui-même son texte brut (un lien garde son adresse)
  if (typeof b === 'string') return sansBalises(b);
  if (b.html || b.petit || b.encadre) return sansBalises(b.html || b.petit || b.encadre);
  if (b.fiche) return b.fiche.filter((l) => l && l[1] != null && l[1] !== '').map(([k, v]) => `${k} : ${sansBalises(v)}`).join('\n');
  if (b.etapes) return b.etapes.map((e, i) => `${i + 1}. ${sansBalises(e)}`).join('\n');
  if (b.section) return [b.section.titre.toUpperCase(), ...b.section.items.map((i) => `- ${sansBalises(i)}`)].join('\n');
  return null;
}

// Première phrase visible dans la boîte de réception (sous l'objet), avant d'ouvrir l'e-mail.
function apercuDe(blocs, options) {
  if (options.apercu) return options.apercu;
  const premier = blocs.map(blocTexte).find((t) => t && !/^Bonjour\b[^\n]{0,60},?$/.test(t)) || '';
  const t = premier.split('\n')[0];
  return t.length > 140 ? `${t.slice(0, 137)}…` : t;
}

// options.interne : e-mail pour Papote (pied « message automatique », lien vers l'admin), sans « Une question ? » ;
// options.desinscription (lien) + options.pourquoi : e-mail envoyé avec l'accord de la personne (relances, nouvelles) ;
// options.formel : courrier formel (mise en demeure) : ni « Une question ? » ni pied amical, l'identité de Papote à la place ;
// options.apercu : texte d'aperçu dans la boîte de réception (sinon le premier paragraphe). Plus de bourrage de
// caractères invisibles après l'aperçu (07/12) : c'est un signal que les filtres d'Outlook comptent contre nous.
// Téléphone d'abord (02/12) : les marges étroites sont écrites dans les balises, les marges larges de l'ordinateur
// viennent du bloc <style>. Une messagerie qui retire ce bloc (Gmail sur iPhone avec une adresse Orange, par exemple)
// garde ainsi la bonne largeur sur un petit écran ; avant, la colonne des fiches tombait à 84 px et coupait les mots.
// Pour Outlook bureau seulement ([if mso]) : 96 dpi (sinon tout grossit sur les écrans à 120 dpi) et Arial
// partout (sans police installée, Word peut passer en Times New Roman au lieu de suivre la liste de repli).
// options.alerte : alerte ou message de service à une famille (tablette qui ne répond plus, SOS, téléphone qui ne sonne
// plus, forfait). Gmail rangeait « La tablette ne répond plus » dans Promotions (Tanguy, 09/12) alors que l'e-mail part
// bien dans le flux de service de Postmark, sans désinscription ni suivi : restait le texte, qui ressemblait à une
// lettre d'information (« Vous recevez cet e-mail parce que… », slogan et lien du site en pied). Une alerte n'a donc ni
// slogan ni lien vers le site en pied, et dit « Bonjour Prénom » quand on connaît le prénom.
// options.apres : blocs placés sous le bouton (lien de secours, « si vous n'avez rien demandé »).
function page(titre, blocs, bouton, options = {}) {
  const corps = blocs.map(blocHtml).join('\n');
  const apres = (options.apres || []).filter((x) => x != null && x !== '').map(blocHtml).join('\n');
  // Bouton « à toute épreuve » : cellule colorée ; Outlook (Word) ignore le padding du lien, mso-padding-alt le
  // remet sur la cellule pour lui seul (sinon le bouton se réduit à son texte).
  const btn = bouton
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 10px;border-collapse:separate">
<tr><td align="center" style="background:${C.indigo};border-radius:999px;mso-padding-alt:15px 24px"><a href="${echapper(bouton.lien)}" style="display:inline-block;padding:15px 24px;font-family:${POLICE};font-size:17px;font-weight:bold;line-height:1.2;color:#ffffff;text-decoration:none;border-radius:999px">${insecables(echapper(bouton.texte))}&nbsp;→</a></td></tr></table>`
    : '';
  const question = options.interne || options.formel || options.sansQuestion || inviteARepondre(blocs) ? '' : `<p style="margin:22px 0 0;font-size:15px;line-height:1.5;color:${C.doux}">Une question&nbsp;? <a href="${AIDE}" style="color:${C.indigo};text-decoration:none">Demandez à notre assistant&nbsp;→</a></p>`;
  const pourquoi = options.desinscription
    ? `<p style="margin:12px 0 0;font-size:13px;line-height:1.5;color:${C.doux}">${insecables(echapper(options.pourquoi || 'Vous recevez cet e-mail car vous avez accepté les nouvelles de Papote.'))} <a href="${echapper(options.desinscription)}" style="color:${C.doux}">Se désinscrire des e-mails d'information</a>.</p>`
    : '';
  const pied = options.interne
    ? `Message automatique de Papote pour l'administrateur · <a href="${ADMIN}" style="color:${C.doux}">Espace admin</a>`
    : options.formel ? insecables(echapper(IDENTITE))
    : options.alerte ? 'Message de service de Papote pour votre famille.'
    : `Papote · <a href="${SITE}" style="color:${C.doux};text-decoration:none">mapapote.fr</a> · la tablette qui relie les familles`;
  const apercu = apercuDe(blocs, options);
  return `<!doctype html>
<html lang="fr" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${echapper(titre)}</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript>
<style>body, table, td, p, a, h1, h2, ul, li, div, span { font-family:Arial, Helvetica, sans-serif !important; }
.enveloppe { padding:28px 16px 32px !important; } .carte { padding:30px 28px 24px !important; } .titre { font-size:27px !important; }</style><![endif]-->
<style>
body { margin:0; padding:0; background:${C.fond}; -webkit-text-size-adjust:100%; }
a { color:${C.indigo}; }
@media (min-width: 481px) {
  .enveloppe { padding:28px 16px 32px !important; }
  .carte { padding:30px 28px 24px !important; border-radius:18px !important; }
  .titre { font-size:27px !important; }
}
</style>
</head>
<body style="margin:0;padding:0;background:${C.fond}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.fond};font-size:1px;line-height:1px">${echapper(apercu)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.fond}">
<tr><td align="center" class="enveloppe" style="padding:16px 10px 24px">
<!--[if mso]><table role="presentation" width="560" align="center" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
<table role="presentation" width="100%" align="center" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px;margin:0 auto;border-collapse:separate;table-layout:fixed">
<tr><td style="padding:0 6px 16px">
<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:separate"><tr>
<td width="34" height="34" align="center" valign="middle" style="width:34px;height:34px;border-radius:9px;background:${C.indigo};color:#ffffff;font-family:${POLICE_TITRE};font-size:20px;font-weight:bold;line-height:34px;text-align:center">P</td>
<td style="padding-left:10px;font-family:${POLICE_TITRE};font-size:21px;font-weight:bold;line-height:1;color:${C.indigo}">Papote${options.interne ? `<span style="font-family:${POLICE};font-size:14px;font-weight:normal;color:${C.doux}"> · pour Tanguy</span>` : ''}</td>
</tr></table>
</td></tr>
<tr><td class="carte" style="background:${C.carte};border:1px solid ${C.ligne};border-radius:14px;padding:22px 18px;font-family:${POLICE};font-size:17px;line-height:1.6;color:${C.texte};word-break:break-word;overflow-wrap:anywhere">
<h1 class="titre" style="margin:0 0 20px;font-family:${POLICE_TITRE};font-size:24px;line-height:1.2;color:${C.texte}">${insecables(echapper(titre))}</h1>
${corps}
${btn}
${apres}
${question}
</td></tr>
<tr><td style="padding:18px 6px 0;font-family:${POLICE};font-size:13px;line-height:1.5;color:${C.doux};word-break:break-word;overflow-wrap:anywhere">${pied}${pourquoi}</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>`;
}

function texteBrut(titre, blocs, bouton, options = {}) {
  return [titre, '', ...blocs.map(blocTexte).filter((t) => t != null).map((t) => `${t}\n`), bouton ? `${bouton.texte} : ${bouton.lien}` : '', '',
    ...(options.apres || []).map(blocTexte).filter((t) => t != null).map((t) => `${t}\n`),
    ...(options.interne ? [`Espace admin : ${ADMIN}`] : options.formel ? [IDENTITE] : options.sansQuestion || inviteARepondre(blocs) ? [] : [`Une question ? Demandez à notre assistant : ${AIDE}`]),
    ...(options.desinscription ? ['', `${options.pourquoi || 'Vous recevez cet e-mail car vous avez accepté les nouvelles de Papote.'}`, `Se désinscrire des e-mails d'information : ${options.desinscription}`] : [])]
    .join('\n').replace(/\n{3,}/g, '\n\n');
}

// options.desinscription : aussi l'en-tête List-Unsubscribe (et le désabonnement en un clic, RFC 8058) que Gmail,
// Outlook ou Apple Mail affichent en « Se désabonner » à côté de l'expéditeur.
function message(titre, blocs, bouton, options = {}) {
  const b = blocs.filter((x) => x != null && x !== '');
  const m = { subject: titre, html: page(titre, b, bouton, options), text: texteBrut(titre, b, bouton, options) };
  if (options.desinscription) m.headers = { 'List-Unsubscribe': `<${options.desinscription}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' };
  // E-mail pour Papote : marque non énumérable (comme « confort »), lue par expedier() pour l'expéditeur « Papote admin ».
  if (options.interne) Object.defineProperty(m, 'interne', { value: true });
  return m;
}

function relaisEnTexte(r) {
  if (!r) return '';
  return [r.nom, r.adresse, [r.cp, r.ville].filter(Boolean).join(' ')].filter(Boolean).map(echapper).join(', ');
}

function dateEnClair(ms) {
  return new Date(ms).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' }).replace(/(^| )1 /, '$11er ');
}

function euros(centimes) {
  const e = centimes / 100;
  return `${Number.isInteger(e) ? e : e.toFixed(2).replace('.', ',')} €`;
}

const bonjour = (nom) => `Bonjour${nom ? ` ${echapper(nom)}` : ''},`;
const lienHtml = (lien, texte) => `<a href="${echapper(lien)}" style="color:${C.indigo}">${texte}</a>`;

// Les trois gestes à l'arrivée de la tablette (colis parti, remise en main propre, rappels de jumelage).
// Famille préparée dès la commande (famille-preparee.js, 05/11) : la tablette retrouve sa famille toute seule.
// Plus aucun code à scanner (Tanguy 12/11, A29) ; « bouton d'allumage (Power) », jamais « bouton de la tranche » (M9).
const GESTES = { etapes: [
  'Branchez la tablette, puis appuyez 3 secondes sur le bouton d\'allumage (Power). Si l\'écran reste noir, laissez-la charger un quart d\'heure.',
  'Elle retrouve votre famille toute seule : rien à régler, aucun code. Personne n\'a besoin d\'être dans l\'appli Papote pour la brancher.',
  'Invitez vos proches depuis l\'appli : ils pourront envoyer des photos et appeler en vidéo.',
] };
// Offre sur la box (formule « wifi ») : pas de carte SIM, la tablette demande le Wi-Fi au premier allumage. Écrire
// « rien à régler, aucun code » laissait le client devant un écran qui en demande un (passe « vrai client », 24/12).
const GESTES_BOX = { etapes: [
  GESTES.etapes[0],
  'Elle demande le Wi-Fi : choisissez la box, puis tapez son code (il est écrit dessous). Ensuite, elle retrouve votre famille toute seule.',
  GESTES.etapes[2],
] };
const gestes = (formule) => (formule === 'wifi' ? GESTES_BOX : GESTES);
const arriveeTablette = (formule) => (formule === 'wifi'
  ? 'À son arrivée, branchez la tablette et entrez le code Wi-Fi de la box : elle retrouve votre famille toute seule.'
  : 'À son arrivée, la tablette se branche et retrouve votre famille toute seule.');

// ---------- Commande et livraison ----------

// Sans point relais (relais null : livraison à l'adresse), jamais « au point relais » (relecture des e-mails, 10/12).
// Le bouton suit le colis : l'appli, citée dans les gestes, a son lien juste en dessous (règle « lien direct », 05/12).
function colisParti({ nom, suivi, lien, relais, formule }) {
  return message('Votre tablette Papote est en route', [
    bonjour(nom),
    relais
      ? '<b>Votre tablette vient de partir.</b> Mondial Relay vous prévient dès qu\'elle est au point relais.'
      : '<b>Votre tablette vient de partir.</b> Elle est livrée à l\'adresse indiquée à la commande.',
    { fiche: [['Numéro de suivi', echapper(suivi)], ['Point relais', relais ? relaisEnTexte(relais) : null]] },
    'À son arrivée, trois gestes :',
    gestes(formule),
  ], { texte: 'Suivre mon colis', lien }, {
    apres: [{
      html: `<p style="margin:0 0 16px">Vous pouvez déjà inviter vos proches&nbsp;: <a href="${APPLI}" style="color:${C.indigo}">ouvrir l'appli Papote</a>.</p>`,
      texte: `Vous pouvez déjà inviter vos proches : ${APPLI}`,
    }],
  });
}

// Tablette réparée ou de remplacement (« Colis déposé », 24/12) : avant, elle repartait sans un mot ni numéro de suivi.
function tabletteRepartie({ nom, reparee, suivi, lien, relais, formule }) {
  return message('Votre tablette Papote est en route', [
    bonjour(nom),
    `<b>${reparee ? 'Votre tablette est réparée et vient de repartir.' : 'La nouvelle tablette vient de partir.'}</b>${suivi && relais ? ' Mondial Relay vous prévient dès qu\'elle est au point relais.' : ''}`,
    suivi ? { fiche: [['Numéro de suivi', echapper(suivi)], ['Point relais', relais ? relaisEnTexte(relais) : null]] } : null,
    formule === 'wifi'
      ? 'À son arrivée, branchez-la et appuyez 3 secondes sur le bouton d\'allumage. Si elle demande le Wi-Fi, tapez le code de la box : elle retrouve votre famille toute seule, avec ses photos.'
      : 'À son arrivée, branchez-la et appuyez 3 secondes sur le bouton d\'allumage : elle retrouve votre famille toute seule, avec ses photos.',
  ], suivi && lien ? { texte: 'Suivre mon colis', lien } : { texte: 'Ouvrir l\'appli Papote', lien: APPLI });
}

// Tablette remise en main propre par Tanguy (A1) : pas de colis à suivre, elle est déjà chez le client.
// lien : bouton qui connecte directement celui qui a payé (index.js, lienDirectPayeur) ; sans lui, l'appli seule.
function tabletteRemise({ nom, code, lien, formule }) {
  return message('Votre tablette Papote est chez vous', [
    bonjour(nom),
    '<b>Votre tablette vous a été remise en main propre : elle est prête.</b> Trois gestes :',
    gestes(formule),
    // Plus de « 30 jours pour changer d'avis » (Tanguy, 2026-10-29) : même règle que l'e-mail de commande, les CGV couvrent le droit.
  ], { texte: 'Ouvrir l\'appli Papote', lien: lien || lienAppli(code) });
}

// Offre unique depuis le 29/10/2026 (Tanguy) : un seul prix, carte SIM toujours fournie.
const OFFRE = '29,90 € par mois, tout compris (carte SIM incluse)';
// Deuxième offre (Tanguy, 24/12/2026), formule « wifi » dans le code : la tablette passe par la box du proche, sans carte SIM.
const OFFRE_BOX = '19,90 € par mois, tout compris (sur la box internet de votre proche)';
// Le prix du mois selon la formule : personne sur la box ne doit lire (ni payer) le prix de la carte SIM.
const prixMois = (formule) => (formule === 'wifi' ? '19,90 €' : '29,90 €');
const offre = (formule) => (formule === 'wifi' ? OFFRE_BOX : OFFRE);
const ficheOffre = (formule) => (formule === 'wifi' ? FICHE_OFFRE.map((l) => (l[0] === 'Ensuite' ? ['Ensuite', `${OFFRE_BOX}, sans engagement`] : l)) : FICHE_OFFRE);
const FICHE_OFFRE = [
  ['À la commande', '60 € de mise en service'],
  ['Ensuite', `${OFFRE}, sans engagement`],
  ['Livraison', 'offerte, en point relais'],
  ['Changer d\'avis', 'jusqu\'à 30 jours après la réception, rien à payer et les 60 € remboursés'],
];

// Un seul délai annoncé, quel que soit le stock (Tanguy, 29/10/2026 : « expédié sous 3 à 5 jours ouvrés ») :
// Tanguy tient le stock de tablettes et de cartes SIM pour le respecter.
// Règle de Tanguy (12/11/2026, A4) : le proche âgé n'a rien à installer ; la famille utilise l'appli Papote.
// Jamais « rien à installer » adressé à un membre de la famille, jamais « chacun installe » non plus.
const RIEN_A_INSTALLER = { petit: 'Votre proche n\'a rien à installer : la tablette est prêtée et arrive configurée, prête à brancher.' };

const DELAI = 'Votre tablette est préparée à la main et part sous 3 à 5 jours ouvrés';
// Le prix en une ligne, pour les e-mails qui n'ont pas besoin de la fiche complète (épuration, Tanguy 27/11).
const rappelPrix = (formule) => `Pour rappel : 60 € à la commande, puis ${prixMois(formule)} par mois tout compris, sans engagement.`;

// reprise : abonnement repris après une résiliation, tablette restée chez le proche (C3) : pas de mise en service,
// pas de délai pour changer d'avis.
// CGV en PDF jointes à chaque confirmation (A13, Tanguy 12/11/2026) : le client les garde (support durable).
// Fichier fabriqué depuis vitrine/cgv.html par outils/cgv-pdf/generer.js.
const CGV_PDF = { filename: 'Conditions générales de vente Papote.pdf', path: require('node:path').join(__dirname, 'documents', 'cgv.pdf'), contentType: 'application/pdf' };
const CGV_JOINTES = { petit: 'Nos conditions générales de vente sont jointes à cet e-mail (PDF), à garder.' };

function commandeConfirmee(infos) {
  return { ...commandeConfirmeeTexte(infos), attachments: [CGV_PDF] };
}

// Code promo de la commande (Tanguy, 23/12/2026) : ce qui a été réglé et ce qui vient ensuite, en mots.
// → { regle, ensuite, offert } ; null sans code promo (les textes habituels restent).
function textesCodePromo(codePromo, payeAujourdhui, formule, le = Date.now()) {
  if (!codePromo) return null;
  const regle = payeAujourdhui === 0 ? 'rien (code promo)'
    : typeof payeAujourdhui === 'number' ? `${euros(payeAujourdhui)} de mise en service (code promo déduit)` : null;
  // Code limité à la mise en service : les mois restent au prix habituel.
  if (codePromo.horsAbonnement) return { regle, ensuite: null, offert: false };
  if (codePromo.pourcent === 100 && codePromo.duree === 'forever') {
    return { regle, ensuite: 'rien non plus : votre code promo couvre aussi l\'abonnement, sans limite de durée. Sans engagement.', offert: true };
  }
  if (codePromo.duree === 'repeating' && codePromo.mois) {
    // Stripe compte ces mois à partir de la commande, et le premier prélèvement tombe plus d'un mois après : une date est
    // juste, « pendant 3 mois » promettait un prélèvement offert de trop.
    const fin = new Date(le);
    fin.setMonth(fin.getMonth() + codePromo.mois);
    const remise = codePromo.pourcent === 100 ? 'rien à payer' : `${prixMois(formule)} par mois moins votre code promo`;
    return { regle, ensuite: `${remise} jusqu'au ${dateEnClair(fin.getTime())}, puis ${prixMois(formule)} par mois, tout compris, sans engagement. Chaque mois est payé une fois écoulé.`, offert: false };
  }
  if (codePromo.duree === 'forever') {
    return { regle, ensuite: `${prixMois(formule)} par mois moins votre code promo, tout compris, sans engagement. Chaque mois est payé une fois écoulé.`, offert: false };
  }
  return { regle, ensuite: null, offert: false };
}

function commandeConfirmeeTexte({ nom, code, relais, formule, dejaInstallee, reprise, famille, codePromo, payeAujourdhui }) {
  const promo = textesCodePromo(codePromo, payeAujourdhui, formule) || {};
  // La formule donne le prix du mois (24/12/2026) : « wifi » = l'offre sur la box, 19,90 €.
  // Abonnement pris dans l'appli, tablette déjà installée : ni envoi ni installation à annoncer.
  if (dejaInstallee) {
    return message(reprise ? 'Votre abonnement Papote reprend' : 'Merci pour votre abonnement Papote', [
      bonjour(nom),
      '<b>La tablette fonctionne déjà : vous n\'avez rien d\'autre à faire.</b>',
      { fiche: [
        // Mêmes mots que la commande (relecture du 30/11) : « Commande », « Réglé », « Ensuite ».
        ['Commande', code ? echapper(code) : null],
        ['Réglé', promo.regle || (reprise ? 'rien aujourd\'hui' : '60 € de mise en service')],
        ['Ensuite', promo.ensuite || `${prixMois(formule)} par mois, tout compris, sans engagement. Chaque mois est payé une fois écoulé.`],
        promo.offert ? null : ['Premier mois', 'prélevé dans 30 jours'],
      ] },
      CGV_JOINTES,
    ], { texte: 'Ouvrir l\'appli Papote', lien: APPLI });
  }
  // Épuration (Tanguy, 27/11) : le titre dit déjà merci ; la première ligne dit quand la tablette part.
  return message('Merci pour votre commande Papote', [
    bonjour(nom),
    // Plus de « vous pouvez annuler à tout moment avant » (Tanguy, 2026-10-27, A2) : les CGV couvrent le droit,
    // l'e-mail n'invite pas à reculer. « Une question ? Répondez à cet e-mail » reste en pied.
    `<b>${DELAI}.</b> Vous recevrez un e-mail à son départ.`,
    { fiche: [
      ['Commande', code ? echapper(code) : null],
      ['Livraison', relais && relais.transporteur
        ? `offerte, au point relais ${relaisEnTexte(relais)}${relais.destinataire ? ` (retrait par ${echapper(relais.destinataire)})` : ''}`
        : 'offerte, à l\'adresse indiquée'],
      ['Réglé', promo.regle || '60 € de mise en service'],
      ['Ensuite', promo.ensuite || `${prixMois(formule)} par mois, tout compris, sans engagement. Chaque mois est payé une fois écoulé, à partir du premier allumage de la tablette.`],
    ] },
    // Plus de ligne « Changer d'avis » après la vente (Tanguy 27/11) : elle rassure avant l'achat (relances de panier,
    // site) ; ensuite, les CGV jointes (article sur la rétractation, avec le formulaire) suffisent.
    // Famille préparée (05/11) : l'espace famille existe dès le paiement, la tablette y entrera seule.
    famille
      // Le bouton connecte directement (Tanguy, 09/12) : plus de « ouvrez l'appli avec cette adresse » puis un 2e e-mail.
      ? `<b>Votre espace famille est déjà prêt.</b> Touchez le bouton ci-dessous pour y entrer : vous pouvez dès maintenant préparer les premières photos et inviter la famille. ${arriveeTablette(formule)}`
      : `<b>En attendant, ouvrez l\'appli Papote sur votre téléphone</b> : c\'est par elle que la famille envoie les photos et appelle. ${arriveeTablette(formule)}`,
    // Pour plus tard (autre téléphone, lien déjà utilisé) : avec quoi se connecter, en une ligne.
    famille ? { petit: 'Plus tard, pour revenir dans l\'appli Papote : connectez-vous avec cette adresse e-mail.' } : null,
    CGV_JOINTES,
  ], famille ? { texte: 'Ouvrir mon espace famille', lien: famille } : { texte: 'Ouvrir l\'appli Papote', lien: APPLI });
}

// Payée par prélèvement SEPA, réponse de la banque attendue (31/12) : la commande est bien arrivée, rien à faire.
function commandeRecue({ nom, code, relais, formule, codePromo, payeAujourdhui }) {
  const promo = textesCodePromo(codePromo, payeAujourdhui, formule) || {};
  return message('Votre commande Papote est bien reçue', [
    bonjour(nom),
    '<b>Votre banque doit encore confirmer le prélèvement : cela prend quelques jours.</b> Vous n\'avez rien à faire.',
    'Dès que c\'est fait, vous recevez un e-mail de confirmation, avec le bouton pour entrer dans votre espace famille. Votre tablette part ensuite sous 3 à 5 jours ouvrés.',
    { fiche: [
      ['Commande', code ? echapper(code) : null],
      ['Livraison', relais && relais.transporteur ? `offerte, au point relais ${relaisEnTexte(relais)}` : 'offerte, à l\'adresse indiquée'],
      ['En cours', `prélèvement de ${promo.regle || '60 € de mise en service'}`],
      ['Ensuite', promo.ensuite || `${prixMois(formule)} par mois, tout compris, sans engagement. Chaque mois est payé une fois écoulé, à partir du premier allumage de la tablette.`],
    ] },
  ]);
}

// Panier abandonné (functions/relances.js) : depuis le 14/12, seul le texte 2 (lendemain soir) part ; 1 et 3 restent pour l'historique.
function relancePanier({ etape = 1, nom, formule, lien, desinscription }) {
  const textes = {
    1: ['Votre commande Papote vous attend', [
      '<b>Votre commande est gardée de côté.</b> Vous la reprenez en un clic, avec le même point relais.',
      { fiche: ficheOffre(formule) },
      RIEN_A_INSTALLER,
    ]],
    2: ['Une question avant de vous décider ?', [
      '<b>Vous avez 30 jours après la réception pour changer d\'avis</b> : rien à payer et les 60 € remboursés.',
    ]],
    3: ['Dernier rappel pour votre commande Papote', [
      '<b>Votre commande est toujours prête.</b> C\'est notre dernier rappel : nous ne vous écrirons plus à ce sujet.',
      rappelPrix(formule),
    ]],
  };
  const [titre, corps] = textes[etape] || textes[1];
  return message(titre, [bonjour(nom), ...corps], { texte: 'Reprendre ma commande', lien }, {
    desinscription: desinscription || '',
    pourquoi: 'Vous recevez cet e-mail car vous avez accepté les nouvelles de Papote.',
  });
}

// « Être prévenu » sur le site, à stock 0 (listeAttente) : la personne sait que c'est noté.
function listeAttenteConfirmee({ prenom, telephone, desinscription }) {
  return message('C\'est noté : nous vous préviendrons', [
    bonjour(prenom),
    '<b>Vous recevrez un e-mail avec le lien pour commander</b> dès qu\'une tablette est prête pour vous.',
    telephone ? `Nous avons aussi votre numéro, le <b>${echapper(telephone)}</b> : nous vous appelons si c\'est plus simple.` : null,
    rappelPrix(),
  ], { texte: 'Découvrir Papote', lien: SITE }, {
    desinscription: desinscription || '',
    pourquoi: 'Vous recevez cet e-mail car vous avez demandé un e-mail dès qu\'une tablette Papote est disponible.',
  });
}

// « Une tablette est disponible », pour la liste d'attente du site (lancementListeAttente) : à l'ouverture des commandes
// comme à chaque retour de stock (Tanguy 27/11 : un seul e-mail pour les deux, les gens s'inscrivent quand il n'y a plus de tablette).
function lancement({ prenom, desinscription }) {
  return message('Une tablette Papote est disponible', [
    bonjour(prenom),
    '<b>Vous pouvez commander dès maintenant.</b> Les premières commandes partent en premier.',
    'La tablette arrive prête à brancher. Votre proche n\'a rien à régler : c\'est la famille qui envoie les photos et qui appelle.',
    { fiche: FICHE_OFFRE },
  ], { texte: 'Commander ma tablette', lien: `${SITE}/commande.html` }, {
    desinscription: desinscription || '',
    pourquoi: 'Vous recevez cet e-mail car vous avez demandé un e-mail dès qu\'une tablette Papote est disponible.',
  });
}

// Prévient Papote qu'une tablette est à préparer. commande : identifiant (page de la commande dans l'admin).
// Ligne « Code promo » de l'e-mail à Papote : le code et sa remise.
function ligneCodePromo(p) {
  if (!p) return null;
  const remise = p.pourcent ? `${p.pourcent} %` : p.montant ? euros(p.montant) : '?';
  const duree = { forever: 'pour toujours', once: 'une fois (mise en service)', repeating: `pendant ${p.mois || '?'} mois` }[p.duree] || '';
  return ['Code promo', `${echapper(p.code || 'sans nom')} : ${remise} ${duree}`.trim()];
}

function nouvelleCommande({ nom, email, telephone, code, relais, proche, formule, delai, dejaInstallee, reprise, commande, codePromo }) {
  const bouton = commande ? { texte: 'Ouvrir la commande', lien: lienCommandeAdmin(commande) } : null;
  const client = [['Client', echapper(nom || '?')], ['E-mail', echapper(email || 'sans e-mail')], ['Téléphone', telephone ? echapper(telephone) : null]];
  if (dejaInstallee) {
    return message(`${reprise ? 'Abonnement repris' : 'Nouvel abonnement'} ${code || ''}`.trim(), [
      { fiche: [...client, ['Offre', offre(formule)], ligneCodePromo(codePromo)] },
      reprise
        ? '<b>Rien à envoyer, pas de mise en service.</b> Abonnement repris après une résiliation, tablette restée chez le proche. Premier prélèvement dans 30 jours.'
        : '<b>Rien à envoyer.</b> Abonnement pris dans l\'appli, tablette déjà installée chez le proche. Premier prélèvement dans 30 jours.',
    ], bouton, { interne: true });
  }
  return message(`Nouvelle commande ${code || ''}`.trim(), [
    { fiche: [
      ...client,
      // Sur la box : surtout pas de ligne ouverte ni de carte dans la tablette, on le dit à Tanguy en toutes lettres.
      ['Offre', formule === 'wifi' ? '<b>Sur la box du proche : 19,90 € par mois. PAS de carte SIM, aucune ligne à ouvrir</b>' : `${OFFRE}. Ligne SIM à ouvrir pour cette commande`],
      ligneCodePromo(codePromo),
      relais && relais.transporteur
        ? ['Point relais', `${relaisEnTexte(relais)} (n° ${echapper(relais.id)})`]
        : ['Livraison', relaisEnTexte(relais) || 'adresse non trouvée, voir Stripe'],
      relais && relais.transporteur ? ['Retrait par', echapper(relais.destinataire || nom || '?')] : null,
      // Sur la box, pas de carte à mettre : la ligne « Offre » le dit déjà (30/12, elle se contredisait ici).
      proche && proche.adresse ? ['Chez le proche', formule === 'wifi' ? echapper(proche.adresse) : `${echapper(proche.adresse)}<br><b>${proche.sim && ['Bouygues', 'Free'].includes(proche.sim.carte) ? `Carte SIM à mettre : ${proche.sim.carte}` : 'Réseau à vérifier'}</b>`] : null,
      ['Stock', { stock: 'tablette en stock', precommande: 'plus de tablette en stock, à préparer vite (expédition promise sous 3 à 5 jours ouvrés)', long: 'plus de 10 commandes au-delà du stock, à préparer vite (expédition promise sous 3 à 5 jours ouvrés)' }[delai] || 'tablette en stock'],
    ] },
    '<b>Tablette à préparer</b>, puis à marquer « envoyée » dans l\'admin.',
  ], bouton, { interne: true });
}

// recue : colis déjà retiré au point relais, ou tablette remise en main propre (2e passe du 09/12) : on ne dit plus
// « elle devrait être arrivée au point relais » à quelqu'un qui l'a chez lui.
// ou : « relais » (par défaut), « adresse » (colis livré chez soi) ou « main-propre » (remise par Papote) : on ne parle
// du point relais qu'à celui qui y retire son colis (passe « qui reçoit quoi », 09/12).
// attend : le suivi dit que le colis est au point relais, pas encore retiré (livraison.js, colisAuRappel). Sans cette
// information, l'e-mail ne l'affirme pas (Tanguy, 31/12).
function rappelJumelage({ nom, numero, code, lien, ou = 'relais', recue = false, attend = false, formule }) {
  const titre = numero === 1 ? 'Votre tablette Papote vous attend' : 'Besoin d\'un coup de main avec Papote ?';
  const arrivee = recue || ou === 'main-propre' ? '' : ou === 'adresse' ? ' Elle devrait être arrivée.' : attend ? ' Elle vous attend au point relais.' : ' Elle arrive au point relais ou vous y attend déjà : le suivi du colis vous le dit.';
  return message(titre, [
    bonjour(nom),
    numero === 1
      ? `<b>Votre tablette n'est pas encore branchée.</b>${arrivee} Trois gestes :`
      : '<b>Votre tablette n\'est toujours pas branchée.</b>' + (attend && !recue ? arrivee : '') + ' Si quelque chose bloque, notre assistant vous aide tout de suite (lien en bas de cet e-mail). Pour rappel :',
    gestes(formule),
  ], { texte: 'Ouvrir l\'appli Papote', lien: lien || lienAppli(code) });
}

// ---------- Famille ----------

// Invitation d'un proche par e-mail, depuis l'appli famille (inviterParEmail).
// direct : le bouton connecte tout de suite avec l'adresse invitée (lien de connexion à usage unique, 03/12).
function invitation({ prenom, tablette, lien, email, direct = false, deces = false }) {
  const qui = prenom ? echapper(prenom) : 'Un proche';
  return message(`${prenom || 'Un proche'} vous invite sur Papote`, [
    'Bonjour,',
    // Après un décès déclaré (6e passe « états de transition », 10/12) : plus de « envoyer des photos à Mamie et
    // l'appeler en vidéo » ; la famille fait venir un proche pour retrouver ce qui a été partagé.
    deces
      ? `${qui} vous invite à rejoindre la famille sur Papote, pour retrouver les photos, les vidéos et les messages partagés avec <b>${echapper(tablette || 'votre proche')}</b>.`
      : `${qui} vous invite à rejoindre la famille sur Papote, pour envoyer des photos et des messages à <b>${echapper(tablette || 'votre proche')}</b> et l'appeler en vidéo.`,
    { etapes: direct ? [
      // Rien sur la connexion : il touche, il arrive dans l'appli (Tanguy, 03/12 : « trop d'info, c'est stressant »).
      'Touchez le bouton « Rejoindre la famille » ci-dessous.',
      'Donnez votre prénom, une photo de vous, votre numéro et votre anniversaire : c\'est tout.',
    ] : [
      'Touchez le bouton « Rejoindre la famille » ci-dessous.',
      `Connectez-vous avec cette adresse e-mail : <b>${echapper(email)}</b>.`,
      'Donnez votre prénom, une photo de vous, votre numéro et votre anniversaire : c\'est tout.',
    ] },
    // 30 jours : firestore.rules (invitationValable) et l'appli (compte.js INVITATION_JOURS), Tanguy 20/11.
    { petit: 'L\'appli Papote s\'ouvre directement dans le navigateur de votre téléphone. Cette invitation est valable 30 jours.' },
  ], { texte: 'Rejoindre la famille', lien });
}

// Lien de connexion à l'appli famille (connexion.js, lienConnexion) : remplace l'e-mail anglais de Firebase
// (Tanguy 20/11 : « moche et pas travaillé »). Urgent, jamais retenu : sans lui, personne n'entre dans l'appli.
function lienConnexion({ lien }) {
  // Le moins de mots possible (Tanguy, 03/12) : il touche le bouton, il arrive dans l'appli. Rien sur le mot de
  // passe, l'adresse ou le compte : ces précisions inquiètent plus qu'elles n'aident.
  return message('Votre lien pour ouvrir Papote', [
    'Bonjour,',
    '<b>Touchez le bouton ci-dessous</b> pour vous connecter à Papote.',
    // « Me connecter à Papote » et plus « Ouvrir l'appli Papote » (Tanguy, 09/12) : le bouton dit ce qu'il fait.
  ], { texte: 'Me connecter à Papote', lien }, {
    apercu: 'Touchez le bouton pour vous connecter à Papote.',
    apres: [
      // Jamais l'adresse brute ici : sans coupure possible, elle élargissait tout l'e-mail sur iPhone (Mail Orange, 02/12).
      // Même mot que le bouton (« Me connecter », 09/12) ; en texte brut, l'adresse est déjà juste au-dessus (3e relecture, 10/12).
      { petit: `Ce lien marche une seule fois, pendant 1 heure. Le bouton ne marche pas ? Touchez ce lien : ${lienHtml(lien, 'me connecter à Papote')}.`,
        texte: 'Ce lien marche une seule fois, pendant 1 heure.' },
      { petit: 'Si vous n\'avez rien demandé, ignorez cet e-mail.' },
    ],
  });
}

// Code de connexion à 6 chiffres (connexion.js) : appli installée sur l'écran d'accueil d'un iPhone, où un lien ne peut
// pas ouvrir l'appli. Le code est dans l'objet : il se lit dans la notification de l'e-mail, sans même l'ouvrir.
function codeConnexion({ code }) {
  const lisible = `${code.slice(0, 3)} ${code.slice(3)}`;
  // Le code est dans l'objet (notification), pas répété dans le titre de l'e-mail : une seule fois, en grand.
  const m = message('Votre code Papote', [
    'Bonjour,',
    'Tapez ce code dans l\'appli Papote :',
    { html: `<p style="margin:0 0 20px;font-family:${POLICE_TITRE};font-size:36px;line-height:1.2;font-weight:bold;letter-spacing:4px;color:${C.texte}">${lisible.replace(' ', '&nbsp;')}</p>` },
    { petit: 'Ce code marche une seule fois, pendant 15 minutes.' },
    { petit: 'Si vous n\'avez rien demandé, ignorez cet e-mail.' },
  ], null, { apercu: 'Tapez ce code dans l\'appli Papote.' });
  m.subject = `${lisible} : votre code Papote`;
  return m;
}

// Demande pour rejoindre la famille, envoyée aux responsables (nouveauMembre).
function demandeRejoindre({ prenom, email, famille, lien }) {
  return message(`${prenom || 'Quelqu\'un'} veut rejoindre la famille`, [
    'Bonjour,',
    `<b>Acceptez ou refusez dans l'appli.</b> D'ici là, cette personne ne peut rien envoyer à la tablette ${deOuD(famille || 'votre proche')}${echapper(famille || 'votre proche')}.`,
    { fiche: [['Prénom', echapper(prenom || 'non indiqué')], ['E-mail', email ? echapper(email) : null]] },
  // lien : l'appli ouverte sur les membres, là où la demande s'accepte (lien direct, Tanguy 07/12).
  ], { texte: 'Ouvrir l\'appli Papote', lien: lien || APPLI });
}

// Demande acceptée par un responsable : la personne peut entrer (membreAccepte).
// moment (3e passe « états de transition », 10/12) : 'arrete' (abonnement arrêté, décès, tablette à rendre : plus rien ne
// part vers la tablette), 'attente' (tablette pas encore arrivée), sinon la tablette est là.
function demandeAcceptee({ prenom, famille, lien, moment = null }) {
  const suite = {
    arrete: '<b>Votre demande est acceptée.</b> Vous retrouvez dans l\'appli les photos, les vidéos et les messages de la famille.',
    attente: '<b>Votre demande est acceptée.</b> Vous pouvez déjà envoyer une photo ou un message : la tablette les affichera dès son arrivée. Les appels en vidéo seront possibles une fois la tablette branchée.',
  }[moment] || '<b>Votre demande est acceptée.</b> Vous pouvez dès maintenant envoyer une photo ou un message à la tablette, et appeler en vidéo : l\'appel démarre dès que votre proche regarde l\'écran ou touche « Décrocher ».';
  // Nom pas encore choisi : « Bienvenue dans la famille sur Papote » (plus « dans la famille de votre proche »).
  return message(famille ? `Bienvenue dans la famille ${deOuD(famille)}${famille}` : 'Bienvenue dans la famille sur Papote', [
    bonjour(prenom),
    suite,
  ], { texte: 'Ouvrir l\'appli Papote', lien: lien || APPLI });
}

// Proche retiré de la famille par un responsable (retrait-proche.js, Tanguy 03/12) : neutre, sans dire qui, sans
// reproche, et avec la façon de revenir. Pas de bouton : l'appli ne lui montre plus rien de cette famille.
function retireDeLaFamille({ prenom, famille }) {
  const qui = `${deOuD(famille || 'votre proche')}${echapper(famille || 'votre proche')}`;
  return message(`Vous ne faites plus partie de la famille ${deOuD(famille || 'votre proche')}${famille || 'votre proche'}`, [
    bonjour(prenom),
    `Vous ne faites plus partie de la famille ${qui} sur Papote : votre téléphone ne reçoit plus ses appels ni ses nouvelles.`,
    'Si c\'est une erreur, demandez à un proche de la famille de vous inviter de nouveau : cela prend une minute.',
  ]);
}

// Installation terminée (finirInstallation) : le mode d'emploi en trois lignes, à garder.
function installationFinie({ prenom, famille, lien }) {
  const qui = echapper(famille || 'votre proche');
  return message(`La tablette ${deOuD(famille || 'votre proche')}${famille || 'votre proche'} est prête`, [
    bonjour(prenom),
    `<b>C'est fait : la tablette ${deOuD(qui)}${qui} est reliée à votre famille.</b>`,
    { etapes: [
      '<b>Envoyer une photo ou un message</b> : touchez « Envoyer une photo » ou « Messages ». La tablette l\'affiche tout de suite.',
      `<b>Appeler en vidéo</b> : touchez « Appel vidéo ». La tablette sonne ; l'appel démarre dès que ${qui} regarde l'écran ou touche « Décrocher ».`,
      '<b>Inviter la famille</b> : bouton « Inviter », en haut de l\'accueil. Chacun reçoit un lien et utilise l\'appli Papote sur son téléphone.',
      `<b>Être prévenu</b> : si la tablette est débranchée ou si ${qui} appuie sur SOS, votre téléphone vous prévient.`,
    ] },
  ], { texte: 'Ouvrir l\'appli Papote', lien: lien || APPLI });
}

// Appel ou SOS de la tablette qui n'a fait sonner aucun téléphone (D1) : tous les proches le savent par e-mail.
// « L'appli » (25/12) : la carte SIM de la tablette a pu faire sonner un téléphone, le serveur ne le sait pas.
// surBox : tablette sans carte SIM (offre sur la box), elle n'appelle jamais un numéro de téléphone (CGV, article 2) :
// on ne promet donc pas qu'elle appellera « comme un téléphone » (31/12).
function appelSansTelephone({ nom, sos, lien, surBox = false }) {
  const qui = echapper(nom || 'Votre proche');
  return message(sos ? `SOS ${deOuD(nom || 'votre proche')}${nom || 'votre proche'} : l'appli n'a fait sonner aucun téléphone` : `${nom || 'Votre proche'} a appelé, l'appli n'a fait sonner aucun téléphone`, [
    'Bonjour,',
    sos
      ? { encadre: `<b>${qui} a appuyé sur le bouton SOS, mais l'appli Papote n'a fait sonner aucun téléphone.</b> Rappelez votre proche dès que possible. En cas d'urgence : 15 ou 112.` }
      : `<b>${qui} a appelé depuis sa tablette, mais l'appli Papote n'a fait sonner aucun téléphone.</b>`,
    'Pour que les appels sonnent la prochaine fois :',
    { etapes: [
      'Dans l\'appli Papote : Réglages, « Mon profil ». Sous « Ce téléphone », activez « Notifications ».',
      // Pas de chemin de menu ici (03/12) : il dépend du navigateur (Safari, Chrome, Firefox…) et l'e-mail ne sait pas
      // lequel sera utilisé. Le bouton de l'appli, lui, montre les étapes du vrai navigateur.
      'Sur iPhone, ajoutez d\'abord l\'appli à l\'écran d\'accueil : dans Papote, touchez la carte « Installer Papote », en haut de l\'accueil (ou Réglages, « Mon profil », « Installer l\'appli »), et suivez les étapes. Sinon, les notifications n\'arrivent pas.',
      surBox ? null : 'Ajoutez votre numéro de portable (« Mon profil », « Mon numéro de portable ») : la tablette vous appellera comme un téléphone.',
    ].filter(Boolean) },
  ], { texte: 'Ouvrir l\'appli Papote', lien }, { alerte: true });
}

// Le dernier téléphone d'un proche ne reçoit plus les notifications (sonnerie-perdue.js ; Tanguy, 03/12) : téléphone
// vidé (Safari d'iPhone après 7 jours sans visite), données effacées, appli désinstallée. Un e-mail, un rappel au plus.
function telephoneNeSonnePlus({ prenom, nom, email, rappel, lien }) {
  const qui = echapper(nom || 'votre proche');
  return message(rappel ? 'Rappel : votre téléphone ne sonne plus' : 'Votre téléphone ne sonne plus sur Papote', [
    bonjour(prenom),
    rappel
      ? `<b>Quand ${qui} vous appelle depuis sa tablette, votre téléphone ne sonne toujours pas.</b> C'est notre dernier rappel.`
      : `<b>Quand ${qui} vous appelle depuis sa tablette, votre téléphone ne sonne plus.</b> Il n'est plus relié à Papote : il suffit de rouvrir l'appli.`,
    { etapes: [
      'Touchez « Ouvrir l\'appli Papote » ci-dessous.',
      `Si l'appli demande votre adresse, donnez celle-ci : <b>${echapper(email)}</b>.`,
      'Dans Réglages, « Mon profil », sous « Ce téléphone », vérifiez que « Notifications » est activé.',
    ] },
    // Pas de chemin de menu (règle du 03/12) : il dépend du navigateur ; la carte de l'appli montre les étapes du vrai.
    { petit: 'Sur iPhone, ajoutez l\'appli à l\'écran d\'accueil (dans Papote, carte « Installer Papote ») : elle y reste connectée.' },
  ], { texte: 'Ouvrir l\'appli Papote', lien: lien || APPLI }, { alerte: true });
}

// Alertes de la tablette aux responsables, par e-mail quand la notification n'a atteint aucun téléphone (Tanguy,
// 03/12 : des téléphones débranchés ne doivent pas faire rater « pas vue depuis N jours » ni « n'a pas vu vos envois »).
// titre et texte : ceux de la notification (alertes.js), pour dire la même chose partout.
// prenom : celui du proche (fiche de la famille), pour un e-mail adressé à quelqu'un et non à une liste.
function alerteProche({ titre, texte, lien, prenom }) {
  return message(titre, [
    bonjour(prenom),
    // Le titre est déjà au-dessus : la première phrase en gras, puis la suite (pas de doublon).
    echapper(texte).replace(/^(.*?[.?!])(\s|$)/, '<b>$1</b>$2'),
    // Dit pourquoi un e-mail et pas une notification, sans la tournure des lettres d'information (09/12).
    { petit: 'Papote vous écrit par e-mail parce qu\'aucun téléphone de la famille n\'a reçu la notification.' },
  ], { texte: 'Ouvrir l\'appli Papote', lien: lien || APPLI }, { alerte: true });
}

// « Une photo pour Mamie ? » (relances-photos.js) quand la notification n'a atteint aucun téléphone.
// titre, texte : ceux de la notification du jour (« X n'a rien reçu depuis N jours », 09/12) ; reglage : lien direct vers « Mon profil »,
// où se coupe « Petits rappels ». Message du service à un proche de la famille : PAS de options.desinscription (ce
// n'est pas une nouvelle de Papote, il part dans le flux de service, sans rapport avec la case « nouvelles »).
// nouvelle : pour le petit coucou, « Votre dernière nouvelle à Mamie Emma date de 15 jours. » (Tanguy 16/12), avant l'invitation.
function relancePhoto({ prenom, nom, lien, titre, texte, reglage, nouvelle }) {
  return message(titre || `${nom || 'Votre proche'} n'a rien reçu depuis longtemps`, [
    bonjour(prenom),
    ...(nouvelle ? [echapper(nouvelle)] : []),
    `<b>${echapper(texte || 'Envoyez-lui une photo de votre journée : elle s\'affiche tout de suite sur sa tablette.')}</b>`,
    { petit: reglage
      ? `<a href="${echapper(reglage)}" style="color:${C.doux}">Ne plus recevoir ces rappels</a> : coupez « Me rappeler d’envoyer » dans « Mon profil ».`
      : 'Pour ne plus recevoir ces rappels : dans l\'appli, Réglages, « Mon profil », coupez « Me rappeler d\'envoyer ».' },
  ], { texte: 'Envoyer une photo', lien: lien || APPLI });
}

// Deux jours après la commande, aucune photo encore envoyée (Tanguy, 07/12 : J+2) : à celui qui a payé, une seule fois.
// La photo attend sur la tablette et s'affiche dès qu'elle est branchée (famille préparée : envoi possible avant
// l'arrivée). Sans reproche, comme relancePhoto.
function premierePhoto({ nom, proche, lien }) {
  const qui = proche ? echapper(proche) : 'votre proche';
  return message(proche ? `Une première photo pour ${proche} ?` : 'Préparez une première photo', [
    bonjour(nom),
    `<b>Envoyez dès maintenant une première photo : elle attendra ${qui} sur sa tablette.</b> Elle s'affichera en grand dès que la tablette sera branchée.`,
    'Invitez aussi la famille : bouton « Inviter », en haut de l\'accueil de l\'appli.',
  ], { texte: 'Envoyer une photo', lien: lien || APPLI });
}

// À Papote : le site affiche « complet » à cause de pages de paiement ouvertes et jamais payées (index.js).
function tablettesRetenues({ n }) {
  return message('Le site dit « complet », mais personne ne paie', [
    `<b>${n} tablettes sont mises de côté par des pages de paiement ouvertes, et aucune commande n'a été payée depuis une demi-heure.</b>`,
    'Chaque tablette revient en vente toute seule 32 minutes après l\'ouverture de sa page. En général, il n\'y a rien à faire.',
    'Si vous recevez encore cet e-mail plus tard, dites-le à Claude : quelqu\'un ouvre peut-être des pages sans vouloir acheter.',
  ], null, { interne: true });
}

// Tablette pas encore partie après le délai annoncé (index.js, envoisEnRetard) : à celui qui a payé, une seule fois. La
// vérité et ce que ça change pour lui (rien). Pas de « Vous préférez ne pas attendre ? » (Tanguy, 29/12 : « horrible »).
function envoiEnRetard({ nom }) {
  return message('Votre tablette Papote part un peu plus tard', [
    bonjour(nom),
    '<b>Votre tablette n\'est pas encore partie. Je la prépare à la main, et cela prend un peu plus de temps que prévu.</b> Vous recevrez un e-mail dès son départ, avec le suivi du colis.',
    'Rien n\'est prélevé d\'ici là : votre premier mois commence seulement quand la tablette est chez votre proche.',
    'Merci de votre patience,<br>Tanguy, de Papote',
  ]);
}

// Un mois après la mise en service (avis-un-mois.js, Tanguy 15-16/12) : un seul e-mail aux responsables, qui demande
// leur avis. « Donner mon avis » ouvre l'appli directement sur la carte « Votre remarque ou idée » du chat d'aide
// (?avis=1) ; répondre à l'e-mail marche aussi (la réponse arrive à contact@). Signé de Tanguy, sans jargon.
function avisUnMois({ prenom, famille, lien }) {
  const qui = famille || 'votre proche';
  return message('Papote, un mois après : votre avis ?', [
    bonjour(prenom),
    `<b>Cela fait un mois que ${echapper(qui)} a sa tablette Papote. Comment ça se passe ?</b>`,
    'Ce qui vous plaît, ce qui vous gêne, ce qui manque : tout m\'aide à améliorer Papote. Je lis chaque message moi-même.',
    'Touchez « Donner mon avis » : l\'appli Papote s\'ouvre, il n\'y a plus qu\'à écrire. Vous pouvez aussi répondre à cet e-mail.',
    'Merci,<br>Tanguy, de Papote',
  ], { texte: 'Donner mon avis', lien: lien || `${APPLI}/?avis=1` });
}

// Attestation fiscale annuelle (NOVA, attestations.js) : le PDF joint, le montant dans l'e-mail, comment déclarer.
function attestationFiscale({ nom, annee, montant, pdf }) {
  const m = message(`Votre attestation fiscale ${annee} Papote`, [
    bonjour(nom),
    `<b>Voici votre attestation fiscale ${annee} : ${echapper(montant)} payés pour Papote.</b>`,
    'Au printemps, dans votre déclaration de revenus, reportez ce montant dans la rubrique « Emploi d\'un salarié à domicile / services à la personne » (case 7DB en général). Les impôts vous rendent la moitié, même si vous ne payez pas d\'impôts, selon votre situation.',
    'L\'attestation est jointe à cet e-mail (PDF), à garder. Elle est aussi dans l\'appli, Réglages, « Mon profil », « Factures et résiliation ».',
    'Merci de votre confiance,<br>Tanguy, de Papote',
  ]);
  m.attachments = [{ filename: `Attestation fiscale ${annee} Papote.pdf`, content: pdf, contentType: 'application/pdf' }];
  return m;
}

// SOS alors que personne n'est encore entré dans l'appli (M6, Tanguy 12/11) : à celui qui a payé.
// Objets courts (Tanguy 30/11) : un téléphone en montre environ 40 caractères, l'essentiel doit tenir au début.
// L'heure du SOS et « 15 ou 112 » tout en haut (Tanguy 20/11). le : moment du SOS (ms) ; par défaut maintenant,
// l'e-mail part dans la seconde qui suit le SOS (appelsSonnerie).
function sosSansProche({ nom, lien, le = Date.now() }) {
  const qui = echapper(nom || 'Votre proche');
  const d = new Date(le);
  const heure = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).replace(':', ' h ');
  const jour = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Paris' }).replace(/(^| )1 /, '$11er ');
  return message(`SOS ${deOuD(nom || 'votre proche')}${nom || 'votre proche'} à ${heure} : personne n'a pu être appelé`, [
    'Bonjour,',
    { encadre: `<b>${qui} a appuyé sur le bouton SOS</b> de sa tablette, ${jour} à <b>${heure}</b>. Appelez votre proche dès que possible.<br><b>S'il y a un danger, appelez tout de suite le 15 (Samu) ou le 112.</b>` },
    'Personne de la famille n\'est encore entré dans l\'appli Papote : la tablette n\'a pu appeler personne. Pour qu\'elle puisse vous appeler la prochaine fois, ouvrez l\'appli et entrez avec l\'adresse e-mail de la commande.',
  ], { texte: 'Ouvrir l\'appli Papote', lien }, { alerte: true });
}

// Tablette entrée dans sa famille, toujours personne dans l'appli 2 jours plus tard (M7, Tanguy 12/11) : à celui qui a payé.
// client : nom de la commande (« Bonjour Julie », comme les autres e-mails) ; on propose aussi d'inviter la famille (20/11).
function tabletteSansProche({ nom, lien, client }) {
  const qui = nom && nom !== 'Votre proche' ? echapper(nom) : 'votre proche';
  return message('La tablette est branchée : envoyez la première photo', [
    bonjour(client),
    `<b>La tablette ${deOuD(qui)}${qui} est branchée, mais personne n'est encore entré dans l'appli.</b> Tant que personne n'y est, aucune photo n'arrive et elle ne peut appeler personne.`,
    { etapes: [
      'Ouvrez l\'appli Papote avec le bouton ci-dessous.',
      'Connectez-vous avec l\'adresse e-mail de la commande.',
      'Envoyez une première photo : elle s\'affiche tout de suite sur la tablette.',
    ] },
    'Invitez ensuite la famille : bouton « Inviter », en haut de l\'accueil.',
  ], { texte: 'Ouvrir l\'appli Papote', lien });
}

// Forfait internet de la tablette presque épuisé (95 %, forfait-alerte.js) : aux responsables, une seule fois par
// forfait. Ton calme (Tanguy, 5/11) : ce qui va changer, jusqu'à quand, et le seul geste utile (le wifi).
// type : 'reduit' (débit réduit au bout du forfait) ou 'bloque' (internet coupé) ; fin : jour où le forfait repart (ms).
function forfaitPresqueEpuise({ nom, type, fin, lien }) {
  const qui = nom || 'votre proche';
  const date = new Date(fin).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Europe/Paris' }).replace(/(^| )1 /, '$11er ');
  return message(`Tablette ${deOuD(qui)}${qui} : forfait internet presque épuisé`, [
    'Bonjour,',
    type === 'bloque'
      ? `<b>Jusqu'au ${date}, internet sera coupé sur la tablette</b>, sauf si elle est branchée au Wi-Fi.`
      : `<b>Jusqu'au ${date}, les appels se feront sans image et les vidéos attendront le Wi-Fi.</b> Photos et messages continuent d'arriver.`,
    `Rien n'est cassé : le forfait repart tout seul le ${date}. Si vous pouvez, branchez la tablette au Wi-Fi.`,
  ], { texte: 'Ouvrir l\'appli Papote', lien: lien || APPLI }, { alerte: true });
}

// ---------- Abonnement ----------

// Paiement de l'abonnement échoué (C1) : la famille est prévenue par Papote, pas seulement par Stripe.
// pauseLe : date de la pause si rien n'est réglé (ms). Le bouton ouvre l'appli sur la page Abonnement (?abonnement=1,
// A4, Tanguy 12/11/2026), là où se trouve « Régler ».
const LIEN_ABONNEMENT = `${APPLI}/?abonnement=1`;
// Responsable de deux familles (01/01) : l'appli s'ouvre sur l'abonnement de la famille dont parle l'e-mail, pas sur la
// dernière ouverte. Le contenu est changé sur place : ses marques (confort, interne) ne se recopient pas.
function pourFamille(contenu, fid) {
  if (!contenu || !fid) return contenu;
  const complet = (et) => (lien) => `${lien}${et}famille=${encodeURIComponent(fid)}`;
  const motif = /\?abonnement=[a-z0-9]+(?![a-z0-9&])/g;
  contenu.html = contenu.html.replace(motif, complet('&amp;'));
  contenu.text = contenu.text.replace(motif, complet('&'));
  return contenu;
}
// deces : un prélèvement refusé après un décès déclaré (5e passe « états de transition », 10/12) : jamais « la tablette
// se mettra en pause » à une famille en deuil, rien ne presse ; Papote ne met rien en pause de lui-même (prevenirPaiement).
// carte : payé par carte. Le RIB est proposé pour la suite, après le règlement : il met des jours à passer et ne règle pas
// à temps la somme refusée (Tanguy, 29/12).
const SUITE_RIB = '<b>Et pour la suite ?</b> Une fois ce paiement réglé, l\'appli vous proposera le prélèvement sur votre compte bancaire : un RIB n\'expire pas, contrairement à une carte.';
function paiementEchoue({ nom, famille, pauseLe, lien = LIEN_ABONNEMENT, deces = false, carte = false }) {
  if (deces) {
    return message('Un prélèvement Papote n\'a pas abouti', [
      bonjour(nom),
      `La banque n'a pas accepté le dernier prélèvement de l'abonnement Papote${famille ? ` ${deOuD(famille)}${echapper(famille)}` : ''}.`,
      { encadre: 'Rien ne presse. Quand vous le pourrez : dans l\'appli Papote, Réglages, « Mon profil » puis, sous Abonnement, « Régler ».' },
      'Nous pensons bien à vous et à votre famille.',
    ], { texte: 'Régler', lien });
  }
  return message('Le paiement de Papote n\'a pas abouti', [
    bonjour(nom),
    `<b>La banque a refusé le prélèvement de l'abonnement Papote${famille ? ` ${deOuD(famille)}${echapper(famille)}` : ''}.</b>`,
    { encadre: `Tout continue de fonctionner pour l'instant. Sans règlement, la tablette se mettra en pause le <b>${dateEnClair(pauseLe)}</b>.` },
    'Prenez la carte de votre choix : elle servira aussi pour les prochains mois.',
    carte ? SUITE_RIB : null,
  ], { texte: 'Régler', lien });
}

// Papote en pause (délai de grâce dépassé) : la tablette affiche « Papote est en pause, la famille a été prévenue ».
function papoteEnPause({ nom, famille, lien = LIEN_ABONNEMENT, carte = false }) {
  return message('Papote est en pause', [
    bonjour(nom),
    `<b>La tablette${famille ? ` ${deOuD(famille)}${echapper(famille)}` : ''} est en pause : plus de photos, de messages ni d'appels.</b> Seul le bouton SOS fonctionne. Le prélèvement de l'abonnement est refusé depuis 7 jours.`,
    { encadre: 'Dès que le paiement est réglé, tout revient tout seul, sans toucher à la tablette, et l\'abonnement continue. Les jours de pause ne sont pas comptés.' },
    carte ? SUITE_RIB : null,
  ], { texte: 'Régler', lien });
}

// Hospitalisation du proche (pauseHospitalisation) : la date de sortie prévue et chaque prélèvement qu'elle touche. Avant
// (24/12) : « Rien ne sera prélevé jusqu'au… », faux quand la pause est à cheval sur deux mois (CGV art. 5 : un mois
// n'est pas prélevé s'il compte plus de 2 semaines d'hôpital).
//   prelevements : abonnement.prelevementsHospitalisation ; montant : prix du mois (centimes), null s'il n'est pas sûr
//   (code promo) ; change : date de sortie changée depuis le premier e-mail.
function pausePrelevements({ nom, famille, jusqua, prelevements = [], montant = null, change = false }) {
  const paye = montant ? euros(montant) : 'prélevé comme d\'habitude';
  return message(change ? 'Hospitalisation : la nouvelle date est notée' : 'Hospitalisation : c\'est noté', [
    bonjour(nom),
    `<b>Nous avons noté l'hospitalisation ${famille ? `${deOuD(famille)}${echapper(famille)}` : 'de votre proche'} jusqu'au ${dateEnClair(jusqua)}.</b> La tablette continue de fonctionner normalement.`,
    prelevements.length ? (prelevements.some((p) => p.offert)
      ? 'Un mois avec plus de 2 semaines à l\'hôpital n\'est pas prélevé. Voici ce que cela donne :'
      : 'Seul un mois avec plus de 2 semaines à l\'hôpital n\'est pas prélevé. Ici, ce n\'est le cas d\'aucun mois. Vos prochains prélèvements :') : null,
    prelevements.length ? { fiche: prelevements.map((p) => [dateEnClair(p.le), p.offert ? '<b>rien à payer</b>' : paye]) } : null,
    'Si la date de sortie change, répondez à cet e-mail : nous recalculons.',
  ], { texte: 'Ouvrir l\'appli Papote', lien: `${APPLI}/?abonnement=1` });
}

// « Rembourser un mois » (gestionCommande, rembourserMois) : dit au client ce qui revient, et sur quoi.
function moisRembourse({ nom, famille, montant }) {
  return message('Un mois de Papote vous est remboursé', [
    bonjour(nom),
    `<b>Nous vous remboursons ${euros(montant)}</b>, votre dernier mois d'abonnement Papote${famille ? ` ${deOuD(famille)}${echapper(famille)}` : ''}.`,
    'La somme revient sur le moyen de paiement qui a servi, sous quelques jours. Rien à faire de votre côté.',
  ], { texte: 'Ouvrir l\'appli Papote', lien: `${APPLI}/?abonnement=1` });
}

// Jours sans tablette pendant une panne, au prorata du mois payé (panne-prorata.js).
function panneRemboursee({ nom, famille, montant, jours }) {
  const n = `${jours} jour${jours > 1 ? 's' : ''}`;
  return message(`Panne de la tablette : ${euros(montant)} vous sont remboursés`, [
    bonjour(nom),
    `La tablette Papote${famille ? ` ${deOuD(famille)}${echapper(famille)}` : ''} a été en panne : <b>${n} sans tablette</b>.`,
    `<b>Nous vous remboursons ${euros(montant)}</b>, la part de votre abonnement pour ces jours-là.`,
    'La somme revient sur le moyen de paiement qui a servi, sous quelques jours. Rien à faire de votre côté.',
  ], { texte: 'Ouvrir l\'appli Papote', lien: `${APPLI}/?abonnement=1` });
}

// Hospitalisation notée après le prélèvement (hospitalisation.js) : mois rendus, ou refusés par la banque et annulés.
//   rembourses, annules : [{ mois (ms, fin du mois), montant (centimes) }].
function moisHospitalisation({ nom, famille, rembourses = [], annules = [] }) {
  const total = rembourses.reduce((t, m) => t + m.montant, 0);
  const n = rembourses.length || annules.length;
  const sujet = rembourses.length
    ? `Hospitalisation : ${n > 1 ? `${n} mois vous sont remboursés` : 'un mois vous est remboursé'}`
    : `Hospitalisation : ${n > 1 ? `${n} mois ne sont plus à payer` : 'un mois n\'est plus à payer'}`;
  return message(sujet, [
    bonjour(nom),
    `Un mois avec plus de 2 semaines à l'hôpital n'est pas dû. ${famille ? `Pour l'abonnement Papote ${deOuD(famille)}${echapper(famille)}, voici` : 'Voici'} ce que cela donne :`,
    { fiche: [
      ...rembourses.map((m) => [`Mois fini le ${dateEnClair(m.mois)}`, `<b>${euros(m.montant)} remboursés</b>`]),
      ...annules.map((m) => [`Mois fini le ${dateEnClair(m.mois)}`, '<b>rien à payer</b>']),
    ] },
    total ? `Les ${euros(total)} reviennent sur le moyen de paiement qui a servi, sous quelques jours. Rien à faire de votre côté.` : 'Rien à faire de votre côté.',
  ], { texte: 'Ouvrir l\'appli Papote', lien: `${APPLI}/?abonnement=1` });
}

// prochain : { le, offert } du prochain prélèvement (les jours passés à l'hôpital comptent encore pour ce mois).
// auto : la date de sortie prévue est passée sans nouvelle de la famille ; le proche est peut-être encore à l'hôpital.
function reprisePrelevements({ nom, famille, prochain = null, montant = null, auto = false }) {
  return message(auto ? 'Hospitalisation : la date de sortie prévue est passée' : 'Hospitalisation terminée : la suite', [
    bonjour(nom),
    `<b>L'hospitalisation ${famille ? `${deOuD(famille)}${echapper(famille)}` : 'de votre proche'} est notée comme terminée.</b> ${auto
      ? 'Toujours à l\'hôpital ? Répondez à cet e-mail avec la nouvelle date : nous prolongeons.' : 'Rien à faire de votre côté.'}`,
    prochain ? (prochain.offert
      ? `Le mois qui finit le <b>${dateEnClair(prochain.le)}</b> compte plus de 2 semaines à l'hôpital : <b>il n'est pas prélevé</b>. L'abonnement reprend normalement ensuite.`
      : `Prochain prélèvement : le <b>${dateEnClair(prochain.le)}</b>${montant ? `, ${euros(montant)}` : ''}.`) : 'L\'abonnement reprend normalement.',
    auto ? null : 'Nous espérons que tout va bien.',
  ], { texte: 'Ouvrir l\'appli Papote', lien: `${APPLI}/?abonnement=1` });
}

// Passer de la carte au prélèvement SEPA (Tanguy, 10/11) : 15 jours après le premier prélèvement mensuel par carte,
// puis une seule relance 30 jours plus tard (relance: true). Le geste se fait dans l'appli : la carte « Plus jamais de
// souci de carte » des cartes « à faire » en haut de l'accueil (plus dorée depuis le 03/12, relecture des e-mails 10/12).
// raison (Tanguy, 29/12) : 'expire' (carte qui finit bientôt, expire : « AAAA-MM ») ou 'refus' (carte refusée, réglé depuis).
function passerAuSepa({ nom, famille, relance, raison, expire, lien }) {
  const de = famille ? ` ${deOuD(famille)}${echapper(famille)}` : '';
  if (raison === 'expire' && expire) {
    const fin = `fin ${new Intl.DateTimeFormat('fr-FR', { month: 'long', timeZone: 'UTC' }).format(new Date(`${expire}-15T12:00:00Z`))}`;
    return message(`Votre carte bancaire expire ${fin}`, [
      bonjour(nom),
      `L'abonnement Papote${de} est réglé avec une carte qui expire <b>${fin}</b>. Aujourd'hui, tout fonctionne : c'est juste à prévoir.`,
      { encadre: '<b>Le plus simple : passer au prélèvement sur votre compte bancaire.</b> Un RIB n\'expire pas, vous n\'aurez plus de carte à mettre à jour. Même montant, même date, toujours sans engagement.' },
      { etapes: [
        'Ouvrez l\'appli Papote : la carte « Votre carte expire » est en haut de l\'accueil (faites glisser les cartes s\'il y en a plusieurs).',
        'Touchez « Passer au prélèvement » et entrez votre IBAN (il est sur votre RIB).',
      ] },
      'Vous préférez payer par carte ? Au même endroit, touchez « Changer de carte ».',
    ], { texte: 'Ouvrir l\'appli Papote', lien: lien || APPLI });
  }
  if (raison === 'refus') {
    return message('Paiement Papote réglé, merci', [
      bonjour(nom),
      `<b>Le paiement de l'abonnement Papote${de} est bien passé.</b> Tout continue normalement.`,
      { encadre: '<b>Pour les prochains mois, passez au prélèvement sur votre compte bancaire.</b> Un RIB n\'expire pas, contrairement à une carte. Même montant, même date, toujours sans engagement.' },
      { etapes: [
        'Ouvrez l\'appli Papote : la carte « Passer au prélèvement » est en haut de l\'accueil (faites glisser les cartes s\'il y en a plusieurs).',
        'Touchez-la, puis entrez votre IBAN (il est sur votre RIB).',
      ] },
    ], { texte: 'Ouvrir l\'appli Papote', lien: lien || APPLI });
  }
  return message(relance ? 'Un petit rappel : le prélèvement pour Papote' : 'Plus jamais de souci de carte pour Papote', [
    bonjour(nom),
    relance
      ? `Il est encore temps de régler l'abonnement Papote${de} par prélèvement plutôt que par carte : une minute suffit.`
      : `L'abonnement Papote${de} est réglé par carte. Une carte expire un jour, et il faut alors penser à la changer.`,
    { encadre: '<b>Avec le prélèvement sur votre compte bancaire, plus rien à mettre à jour.</b> Même montant, même date, toujours sans engagement.' },
    { etapes: [
      'Ouvrez l\'appli Papote : la carte « Plus jamais de souci de carte » est en haut de l\'accueil (faites glisser les cartes s\'il y en a plusieurs).',
      'Touchez « Passer au prélèvement » et entrez votre IBAN (il est sur votre RIB).',
    ] },
  ], { texte: 'Ouvrir l\'appli Papote', lien: lien || APPLI });
}

// Prélèvement SEPA de la commande refusé par la banque : commande annulée (papote : message pour Papote).
// installee : abonnement pris dans l'appli, la tablette est déjà chez le proche (rien à envoyer ni à recommander).
function sepaRefuse({ nom, email, papote, commande, installee = false }) {
  if (papote) {
    return message('Commande annulée : prélèvement refusé par la banque', [
      { fiche: [['Client', echapper(nom || '?')], ['E-mail', echapper(email || 'sans e-mail')]] },
      installee
        ? '<b>La tablette est déjà chez le client.</b> La banque a refusé le prélèvement de la mise en service : l\'abonnement est arrêté et la tablette est en pause. Sans nouveau paiement, voyez avec la famille pour la récupérer.'
        : '<b>Ne pas envoyer la tablette.</b> La banque a refusé le prélèvement de la mise en service : la commande et l\'abonnement sont annulés.',
    ], commande ? { texte: 'Ouvrir la commande', lien: lienCommandeAdmin(commande) } : null, { interne: true });
  }
  if (installee) {
    return message('Votre paiement Papote n\'a pas abouti', [
      bonjour(nom),
      '<b>Votre banque a refusé le prélèvement : l\'abonnement est arrêté et rien ne vous a été prélevé.</b> La tablette est en pause.',
      'Pour la remettre en marche, reprenez l\'abonnement dans l\'appli Papote : Réglages, « Mon profil », Abonnement, par carte bancaire ou avec un autre compte.',
    ], { texte: 'Ouvrir l\'appli Papote', lien: LIEN_ABONNEMENT });
  }
  return message('Votre paiement Papote n\'a pas abouti', [
    bonjour(nom),
    '<b>Votre banque a refusé le prélèvement : la commande est annulée et rien ne vous a été prélevé.</b>',
    'Vous pouvez recommander quand vous voulez, par carte bancaire ou avec un autre compte.',
  ], { texte: 'Commander à nouveau', lien: `${SITE}/commande.html` });
}

// ---------- Fin de contrat et retour de la tablette ----------

// Sur la box (formule « wifi ») : pas de carte SIM.
const cartonEtape = (formule) => `Mettez la tablette${formule === 'wifi' ? '' : ' (sa carte SIM reste dedans)'}, son support, son chargeur et son câble dans un carton. Inutile d'effacer la tablette : nous nous en chargeons.`;
const etapesRetourQr = (formule) => [
  'Dans l\'appli Papote : Réglages, « Mon profil », Abonnement, « Je renvoie la tablette ». Affichez le QR code, ou imprimez le bon de retour : le retour est offert.',
  cartonEtape(formule),
  'Déposez le colis dans un point relais Mondial Relay en montrant le QR code, ou avec le bon de retour collé dessus. Rien à payer.',
];
const APPLI_RETOUR = { texte: 'Ouvrir l\'appli Papote', lien: LIEN_ABONNEMENT };
// Colis revenu avec la tablette mais incomplet. Sur la box (formule « wifi »), pas de carte SIM.
const manquantsDits = (formule) => `S'il manque seulement un accessoire dans le colis, vous ne payez que lui : chargeur 5 €, câble 5 €${formule === 'wifi' ? '' : ', carte SIM 10 €'}.`;

// Abonnement terminé ou commande annulée après l'envoi : la tablette prêtée est attendue.
// retractation : montant remboursé au retour (centimes), sinon null.
// deces : arrêt après le décès du proche (resilierAbonnement { motif: 'deces' }) : pas de « Merci de nous avoir fait
// confiance ! », pas de somme en gras ; la règle du matériel facturé reste écrite, en petit, avec une porte ouverte.
// Où va l'argent (25/12). Après un changement de payeur, une somme rendue revient à celui qui l'avait payée, et une
// somme due est prise chez l'ancien tant que la carte du nouveau manque : « votre compte » serait faux
// (carte-attendue.js, compteDe).
// compte : { change, chez }, chez = le prénom de l'ancien payeur tant que sa carte sert encore.
const remboursons = (compte) => (compte.change ? 'nous remboursons' : 'nous vous remboursons');
const surRendu = (compte) => (compte.change ? 'sur le moyen de paiement qui a servi' : 'sur votre compte');
const surAVenir = (compte) => (compte.chez ? 'sur le moyen de paiement enregistré' : 'sur votre compte');
const surPris = (compte) => (compte.chez ? `chez ${echapper(compte.chez)}` : 'sur votre compte');

// La banque met parfois quelques jours : « ont été prélevés » faisait chercher une somme absente du compte (24/12).
const BIENTOT = 'Il peut mettre quelques jours à apparaître.';
// « Merci de répondre » plutôt que « Répondez simplement » (Tanguy, 29/12), dans tous les e-mails.
const RETOUR_DECES = 'Rien ne presse. Si le retour est difficile en ce moment, merci de répondre à cet e-mail : nous trouverons une solution ensemble.';
function retourTablette({ nom, formule, avant, retractation, montant, deces, compte = {} }) {
  if (deces) {
    // « à votre rythme » et plus « quand vous serez prêt » (3e relecture, 10/12) : on ne sait pas si l'on écrit à un homme
    // ou à une femme, et le titre ne doit rien supposer, surtout dans un deuil.
    return message('La tablette Papote, à votre rythme', [
      bonjour(nom),
      'L\'abonnement Papote est maintenant arrêté. Nous pensons bien à vous.',
      'Quand vous le pourrez, la tablette prêtée est à nous renvoyer, sans frais, en trois gestes :',
      { etapes: etapesRetourQr(formule) },
      { encadre: `Vous avez jusqu'au <b>${dateEnClair(avant)}</b>.${retractation > 0
        ? ` Dès que la tablette nous parvient, nous vous remboursons <b>${euros(retractation)}</b>.` : ''} ${RETOUR_DECES}` },
      montant ? { petit: `Sans retour à cette date, le matériel prêté (${euros(montant)}) serait facturé. ${manquantsDits(formule)}` } : null,
    ], APPLI_RETOUR);
  }
  return message('Comment nous rendre la tablette Papote', [
    bonjour(nom),
    retractation != null
      ? '<b>Votre commande est annulée.</b> Il reste à nous renvoyer la tablette, en trois gestes :'
      : 'Votre abonnement est terminé, merci de votre confiance. <b>Il reste à nous renvoyer la tablette prêtée</b>, en trois gestes :',
    { etapes: etapesRetourQr(formule) },
    { encadre: `Date limite : <b>${dateEnClair(avant)}</b>.${retractation != null && retractation > 0
      ? ` Dès que la tablette nous parvient, ${remboursons(compte)} <b>${euros(retractation)}</b> ${surRendu(compte)}.${montant ? ` Sans retour à cette date, <b>${euros(montant)}</b> seront prélevés.` : ''}`
      : montant ? ` Sans retour à cette date, <b>${euros(montant)}</b> seront prélevés ${surAVenir(compte)}.` : ''}` },
    (retractation != null && retractation > 0) || !montant ? null : manquantsDits(formule),
  ], APPLI_RETOUR);
}

// Arrêt demandé (par le client dans l'appli, ou par Papote depuis l'admin) : confirmation écrite, avec la date
// d'arrêt et la suite (la loi demande de confirmer une résiliation sur un support durable).
// Demandée par un responsable qui ne paie pas (Tanguy, 18/11) : par = son prénom dans l'e-mail du payeur ; copie = l'e-mail
// que reçoit ce responsable (nom = son prénom, payeur = le nom de la commande).
// dette (impayé) : { montant, lien } des mois restés impayés (dette.js) : la somme est dite et le bouton ouvre la page
// Stripe pour régler (Tanguy, 10/12 : « il faut les réclamer »). Sans dette : seulement « aucun nouveau mois ».
// retard : { montant, lien } quand on résilie avec un mois impayé ; suspendue : la tablette est déjà en pause.
function resiliationEnregistree({ nom, famille, le, tablettePretee, parPapote, deces, impaye, montant, par = null, copie = false, payeur = null, dette = null, sansMois = false, enPause = false, retard = null, suspendue = false }) {
  const de = famille ? ` ${deOuD(famille)}${echapper(famille)}` : '';
  // Arrêt automatique après 30 jours de pause pour impayé (Tanguy, 11/11) : plus rien ne marche déjà, pas de
  // dernier mois, et le retour de la tablette est à faire.
  if (impaye) {
    const reste = dette && dette.montant > 0 && dette.lien;
    const retour = tablettePretee
      ? `${reste ? 'Sans règlement, aucun nouveau mois ne sera prélevé et la' : 'La'} tablette sera à nous renvoyer, sans frais : le mode d'emploi arrivera par e-mail le ${dateEnClair(le)}.${montant ? ` Si elle ne revient pas dans les 30 jours après l'arrêt, ${euros(montant)} seront prélevés pour le matériel prêté.` : ''}` : null;
    if (!reste) {
      return message(`Papote s'arrête le ${dateEnClair(le)}`, [
        bonjour(nom),
        `Le paiement de l'abonnement Papote${de} n'a pas pu être fait, et Papote est en pause depuis plus de 30 jours. <b>Aucun nouveau mois ne sera prélevé.</b>`,
        retour,
      ], APPLI_RETOUR);
    }
    return message(`Papote s'arrête le ${dateEnClair(le)}`, [
      bonjour(nom),
      sommeDue(dette.montant, `à régler avant le ${dateEnClair(le)}`),
      `Tout revient dès que c'est réglé, et l'abonnement Papote${de} continue. Les jours de pause ne sont pas comptés.`,
    ], boutonDette(dette.montant, dette.lien), retour ? { apres: [petitTexte(retour)] } : {});
  }
  if (deces) {
    return message('Nous pensons bien à vous', [
      bonjour(nom),
      `Nous avons appris avec beaucoup de tristesse le décès${famille ? ` ${deOuD(famille)}<b>${echapper(famille)}</b>` : ' de votre proche'}. Toute l'équipe de Papote vous adresse ses sincères condoléances, à vous et à toute la famille.`,
      // Plus « Vous n'avez rien d'autre à faire » (Tanguy, 10/12 : faux, la tablette est à renvoyer) : rien à faire pour l'ABONNEMENT.
      `Pour l'abonnement, aucune démarche ni justificatif : il s'arrête le <b>${dateEnClair(le)}</b>. ${sansMois ? 'Aucun nouveau mois ne sera prélevé.' : 'Le mois en cours est le dernier mois prélevé.'}`,
      { encadre: 'Les photos, les vidéos et les messages de la famille restent dans l\'appli Papote pendant trois mois après l\'arrêt. Pour tout garder : onglet Photos, « Tout télécharger ».' },
      tablettePretee
        ? `La tablette prêtée est à nous renvoyer sans frais : vous aurez deux mois après l'arrêt, et nous enverrons le mode d'emploi ${copie ? 'à la personne qui paie l\'abonnement' : 'à cette adresse'} le ${dateEnClair(le)}. ${RETOUR_DECES}`
        : null,
      // Avant (3e relecture, 10/12) : « Nous n'enverrons plus aucune nouvelle de Papote à cette adresse. », puis arrivaient le
      // mode d'emploi du retour, son rappel et l'avis avant l'effacement des photos. Dire ce qui viendra encore, rien d'autre.
      copie ? copieAuPayeur(payeur) : tablettePretee
        ? 'Nous ne vous écrirons plus que pour le retour de la tablette, puis une fois, un mois avant l\'effacement des photos.'
        : 'Nous ne vous écrirons plus qu\'une fois, un mois avant l\'effacement des photos, pour que vous puissiez les garder.',
    ].filter(Boolean), { texte: 'Ouvrir l\'appli Papote', lien: APPLI });
  }
  return message(parPapote ? 'Papote arrête votre abonnement' : 'Votre résiliation Papote est enregistrée', [
    bonjour(nom),
    par && !parPapote ? `<b>${echapper(par)}</b>, responsable de la famille, a demandé dans l'appli la résiliation de l'abonnement Papote${de}.` : null,
    retard ? `<b>L'abonnement Papote${de} s'arrête le ${dateEnClair(le)}.</b>` : `<b>L'abonnement Papote${de} s'arrête le ${dateEnClair(le)}.</b> ${enPause ? 'Régler les mois passés ne le fait plus continuer, et aucun nouveau mois ne sera prélevé.' : `Tout fonctionne jusque-là ; ${sansMois ? 'plus rien ne sera prélevé' : 'ce dernier mois est prélevé à l\'arrêt, puis plus rien'}.`}`,
    retard ? sommeDue(retard.montant, 'à régler pour les mois passés') : null,
    retard ? (enPause ? 'Régler les mois passés ne le fait plus continuer, et aucun nouveau mois ne sera prélevé.' : suspendue && sansMois ? 'Aucun nouveau mois ne sera prélevé.'
      : `${suspendue ? 'Dès que c\'est réglé, tout revient' : 'Une fois réglé, tout fonctionne'} jusqu'au ${dateEnClair(le)}. ${sansMois ? 'Aucun nouveau mois ne sera prélevé.' : `Le dernier mois est prélevé à l'arrêt${suspendue ? ', sans les jours de pause' : ''}.`}`) : null,
    copie && !parPapote ? copieAuPayeur(payeur) : null,
    tablettePretee
      ? `La tablette est à nous renvoyer, sans frais. Dès maintenant si vous voulez : dans l'appli Papote, Réglages, « Mon profil », Abonnement, « Je renvoie la tablette ». Sinon, nous enverrons le mode d'emploi par e-mail ${copie ? 'à la personne qui paie l\'abonnement' : 'à cette adresse'} le ${dateEnClair(le)}.`
      : 'La tablette est à vous : vous n\'avez rien à renvoyer.',
    parPapote || enPause || suspendue ? '' : 'Vous changez d\'avis d\'ici là ? Dans l\'appli, sous Abonnement, touchez « Garder mon abonnement ».',
  ].filter(Boolean), retard ? boutonDette(retard.montant, retard.lien) : APPLI_RETOUR);
}

// Retard réglé alors que l'arrêt automatique était annoncé (Tanguy, 29/12) : l'abonnement continue. avant : la date qui
// était prévue pour l'arrêt ; jusque-là, arrêter ne coûte aucun mois. lien : la page « Abonnement et paiement » de l'appli.
function retardRegle({ nom, famille, avant, lien, annule = false }) {
  const de = famille ? ` ${deOuD(famille)}${echapper(famille)}` : '';
  return message(annule ? 'Plus rien à régler : Papote continue' : 'Merci, votre retard est réglé : Papote continue', [
    bonjour(nom),
    `<b>${annule ? 'Vous n\'avez plus rien à régler.' : 'Merci, votre retard est réglé.'}</b> L'abonnement Papote${de} continue comme avant : la tablette remarche, gardez-la. Les jours de pause seront déduits du prochain prélèvement.`,
    {
      html: `<p style="${P}">Vous pouvez aussi ${lienHtml(lien, 'arrêter l\'abonnement')} avant le <b>${dateEnClair(avant)}</b>&nbsp;: plus rien ne sera prélevé.</p>`,
      texte: `Vous pouvez aussi arrêter l'abonnement avant le ${dateEnClair(avant)} (${lien}) : plus rien ne sera prélevé.`,
    },
  ], { texte: 'Ouvrir Papote', lien: APPLI });
}

// La copie envoyée au responsable qui a fait le geste sans payer : le payeur est prévenu lui aussi.
function copieAuPayeur(payeur) {
  return `${payeur ? `<b>${echapper(payeur)}</b>, qui paie l'abonnement,` : 'La personne qui paie l\'abonnement'} reçoit aussi un e-mail.`;
}

// Résiliation annulée (« Garder mon abonnement ») : rien ne change. par / copie / payeur : comme resiliationEnregistree.
// retourAnnule : « Je renvoie la tablette » avait déjà été touché (4e relecture, 10/12) : le retour et son QR code sont
// annulés aussi, il faut le dire, sinon « sans rien à faire » laisse croire que le colis est encore à déposer.
function resiliationAnnulee({ nom, famille, par = null, copie = false, payeur = null, retourAnnule = false }) {
  const de = famille ? ` ${deOuD(famille)}${echapper(famille)}` : '';
  return message('Votre abonnement Papote continue', [
    bonjour(nom),
    par
      ? `<b>${echapper(par)}</b>, responsable de la famille, a annulé dans l'appli la résiliation de l'abonnement Papote${de}. <b>Tout continue comme avant, sans rien à faire.</b>`
      : `<b>La résiliation de l'abonnement Papote${de} est annulée.</b> Tout continue comme avant, sans rien à faire.`,
    retourAnnule ? 'Le retour de la tablette est annulé lui aussi : gardez-la, et ne déposez pas de colis. Le QR code de retour, si vous l\'aviez reçu, ne sert plus.' : null,
    copie ? copieAuPayeur(payeur) : null,
  ].filter(Boolean), APPLI_RETOUR);
}

// « Payer à la place de… » dans l'appli (Tanguy, 09/12) : un autre responsable a mis son moyen de paiement.
// À l'ancien payeur : il n'est plus prélevé, il reste responsable.
// sansCarte : on attendait encore sa carte, rien n'a jamais été prélevé chez lui.
function payeurRemplace({ nom, famille, par, sansCarte = false }) {
  const de = famille ? ` ${deOuD(famille)}${echapper(famille)}` : '';
  return message('Vous ne payez plus l\'abonnement Papote', [
    bonjour(nom),
    `<b>${par ? echapper(par) : 'Un autre responsable de la famille'} paie maintenant l'abonnement Papote${de}.</b> ${sansCarte ? 'Vous n\'avez plus de carte à ajouter : rien ne sera prélevé chez vous.' : 'Votre moyen de paiement a été retiré : plus rien ne sera prélevé chez vous.'}`,
    'Rien d\'autre ne change : vous restez responsable de la famille, et la tablette continue comme avant.',
    // L'assistant d'abord (règle des e-mails) ; « Aide » est le bouton de la barre du bas de l'appli.
    'Ce n\'était pas prévu ? Parlez-en en famille, ou posez la question à notre assistant : bouton « Aide », en bas de l\'appli.',
  ], APPLI_RETOUR);
}
// Au nouveau payeur choisi dans l'admin (carte-attendue.js) : sa carte manque, celle de l'ancien sert encore.
// retard : un mois refusé reste à payer ; ajouter la carte le règle (index.js, payerALaPlace).
function carteDemandee({ nom, famille, ancien, code = null, relance = false, retard = false }) {
  const de = famille ? ` ${deOuD(famille)}${echapper(famille)}` : '';
  return message(relance ? 'Rappel : ajoutez votre carte pour Papote' : 'Ajoutez votre carte pour l\'abonnement Papote', [
    bonjour(nom),
    `<b>Vous payez maintenant l'abonnement Papote${de}. Il reste à ajouter votre carte ou votre compte bancaire.</b>`,
    `En attendant, les prélèvements se font encore chez ${ancien ? echapper(ancien) : 'l\'ancien payeur'}.`,
    retard ? 'Un paiement est en retard : il sera prélevé dès que vous ajoutez votre carte. La somme est écrite sur la page sécurisée de Stripe, avant de valider.'
      : 'Cela prend une minute, sur la page sécurisée de Stripe. Rien n\'est prélevé tout de suite : même montant, même date.',
    numeroDuPayeur(code),
  ], { texte: 'Ajouter ma carte', lien: LIEN_ABONNEMENT });
}
// Au nouveau payeur : c'est noté.
function payeurConfirme({ nom, famille, code = null }) {
  const de = famille ? ` ${deOuD(famille)}${echapper(famille)}` : '';
  return message('Vous payez maintenant l\'abonnement Papote', [
    bonjour(nom),
    `<b>C'est noté : l'abonnement Papote${de} est maintenant prélevé sur votre moyen de paiement.</b> Même montant, même date.`,
    'Les factures sont à votre nom, et les e-mails de paiement arrivent à cette adresse. Vous devenez responsable principal de la famille.',
    numeroDuPayeur(code),
  ], APPLI_RETOUR);
}
// Au nouveau payeur, quand c'est Papote qui a fait le changement dans l'admin, à la demande de la famille. Rien sur le
// moyen de paiement : il ne change pas à ce moment-là.
function payeurChange({ nom, famille, code }) {
  const de = famille ? ` ${deOuD(famille)}${echapper(famille)}` : '';
  return message('L\'abonnement Papote est maintenant à votre nom', [
    bonjour(nom),
    `<b>À la demande de la famille, l'abonnement Papote${de} est maintenant à votre nom.</b>`,
    'Les factures et les e-mails de paiement arrivent à cette adresse. Vous devenez responsable principal de la famille.',
    numeroDuPayeur(code),
  ], APPLI_RETOUR);
}
const numeroDuPayeur = (code) => (code
  ? `Votre numéro de commande : <b>${echapper(code)}</b>. Gardez-le : il remplace l'ancien et peut vous être demandé par notre assistant.` : null);

// fin : abonnement terminé ou commande annulée (le seul e-mail de retour, avec le mode d'emploi) ;
// sinon remplacement d'un élément du kit. qr : lien vers le QR code à montrer au point relais (sans impression).
// preleve : matériel non rendu déjà prélevé (A6) : remboursé dès que la tablette revient.
// panne : tablette en panne à renvoyer d'abord, la nouvelle part à sa réception (A9).
// deces : arrêt après un décès (2e passe « états de transition », 09/12) : comme retourTablette, pas de « merci de
// votre confiance » ni de « Date limite » sèche.
// demande : bon à imprimer demandé par la famille dans l'appli.
// cassee : tablette cassée déjà remplacée (remplacement.raison « casse ») : c'est l'ancienne tablette qui revient, pas
// « l'élément à remplacer » avec « Gardez la tablette : elle continue de fonctionner » (4e relecture, 10/12).
function etiquetteRetour({ nom, formule, lien, qr, avant, fin, retractation, montant, preleve = null, panne = false, deces = false, cassee = false, compte = {}, demande = false }) {
  const rembourse = fin && preleve
    ? `Dès que la tablette nous parvient, nous vous remboursons les <b>${euros(preleve)}</b> prélevés pour le matériel non rendu.`
    : fin && retractation != null && retractation > 0
      ? `Dès que la tablette nous parvient, ${remboursons(compte)} <b>${euros(retractation)}</b> ${surRendu(compte)}.` : '';
  // Ce qui arrive sans retour, dit aussi quand un remboursement est attendu (Tanguy, 31/12 : « 200 € doit être en gras »).
  const sansRetour = fin && montant ? ` Sans retour à cette date, <b>${euros(montant)}</b> seront prélevés${rembourse ? '' : ` ${surAVenir(compte)}`}.` : '';
  if (qr) {
    return message('Votre QR code pour nous rendre la tablette', [
      bonjour(nom),
      '<b>Voici le QR code de retour : le retour est offert, rien à imprimer.</b> Il est aussi dans l\'appli Papote, Réglages, « Mon profil », Abonnement.',
      { etapes: [
        cartonEtape(formule),
        'Déposez le colis dans un point relais Mondial Relay en montrant ce QR code sur votre téléphone.',
      ] },
      'Vous préférez un papier ? Au même endroit de l\'appli, touchez « Imprimer le bon de retour ».',
      avant && !preleve ? { encadre: deces ? `Vous avez jusqu'au <b>${dateEnClair(avant)}</b>. ${RETOUR_DECES}`
        : `Date limite : <b>${dateEnClair(avant)}</b>.${rembourse ? ` ${rembourse}` : ''}${sansRetour}` } : (rembourse || null),
    ], { texte: 'Afficher le QR code', lien });
  }
  if (demande) {
    // La famille l'a demandé dans l'appli : pas de nouveau « Votre abonnement est terminé ».
    return message('Votre bon de retour à imprimer', [
      bonjour(nom),
      '<b>Voici le bon de retour : le retour est offert, rien à payer.</b>',
      { etapes: [
        cartonEtape(formule),
        'Imprimez le bon de retour avec le bouton ci-dessous et collez-le sur le carton.',
        'Déposez le colis dans un point relais Mondial Relay.',
      ] },
      avant && !preleve ? { encadre: deces ? `Vous avez jusqu'au <b>${dateEnClair(avant)}</b>. ${RETOUR_DECES}`
        : `Date limite : <b>${dateEnClair(avant)}</b>.${rembourse ? ` ${rembourse}` : ''}${sansRetour}` } : (rembourse || null),
    ], { texte: 'Imprimer le bon de retour', lien });
  }
  return message(fin ? 'Comment nous rendre la tablette Papote' : 'Votre bon de retour Papote', [
    bonjour(nom),
    fin ? (retractation != null
      ? '<b>Votre commande est annulée.</b> Il reste à nous renvoyer la tablette.'
      : deces ? 'L\'abonnement Papote est arrêté. Quand vous le pourrez, la tablette prêtée est à nous renvoyer.'
        : 'Votre abonnement est terminé, merci de votre confiance. <b>Il reste à nous renvoyer la tablette prêtée.</b>') : null,
    `${fin ? 'Le retour est offert : rien à payer.' : `<b>Voici le bon de retour pour nous renvoyer ${panne ? 'la tablette' : cassee ? 'l\'ancienne tablette, celle qui est cassée' : 'l\'élément à remplacer'} : rien à payer.</b>`} ${fin ? 'Imprimez le bon de retour' : 'Imprimez-le'} avec le bouton ci-dessous ; un point relais peut aussi l'imprimer si vous montrez cet e-mail.`,
    { etapes: fin ? [
      cartonEtape(formule),
      'Collez le bon de retour dessus et déposez le colis dans un point relais Mondial Relay.',
    ] : panne ? [
      cartonEtape(formule),
      'Collez le bon de retour dessus et déposez le colis dans un point relais Mondial Relay.',
      'Dès que la tablette nous parvient, nous vous la renvoyons réparée, ou nous vous en envoyons une autre.',
    ] : cassee ? [
      'Mettez la tablette cassée dans un carton et collez le bon de retour dessus.',
      'Déposez le colis dans un point relais Mondial Relay.',
    ] : [
      'Mettez l\'élément à remplacer dans un carton et collez le bon de retour dessus.',
      'Déposez le colis dans un point relais Mondial Relay.',
      'Gardez la tablette : elle continue de fonctionner.',
    ] },
    fin && avant && !preleve ? { encadre: deces ? `Vous avez jusqu'au <b>${dateEnClair(avant)}</b>. ${RETOUR_DECES}` : `Date limite : <b>${dateEnClair(avant)}</b>.${rembourse ? ` ${rembourse}` : ''}${sansRetour}` } : (rembourse || null),
    fin && !rembourse && montant ? (deces ? { petit: `Sans retour à cette date, le matériel prêté (${euros(montant)}) serait facturé. ${manquantsDits(formule)}` } : manquantsDits(formule)) : null,
  ], { texte: 'Imprimer le bon de retour', lien });
}

function rappelRestitution({ nom, formule, avant, lien, qr, montant, deces, compte = {} }) {
  if (deces) {
    return message('La tablette Papote, un petit rappel', [
      bonjour(nom),
      `Nous n'avons pas encore reçu la tablette prêtée. Vous pouvez la déposer dans un point relais Mondial Relay jusqu'au <b>${dateEnClair(avant)}</b>.`,
      lien ? `Votre ${qr ? 'QR code' : 'bon'} de retour est disponible avec le bouton ci-dessous. Le retour est offert.` : 'Pour obtenir le QR code de retour (le retour est offert) :',
      lien ? null : { etapes: etapesRetourQr(formule) },
      RETOUR_DECES,
      { petit: `${montant ? `Sans retour à cette date, le matériel prêté (${euros(montant)}) serait facturé. ` : ''}Si vous avez déjà déposé le colis, ne tenez pas compte de ce message.` },
    ], lien ? { texte: qr ? 'Afficher le QR code' : 'Imprimer le bon de retour', lien } : APPLI_RETOUR);
  }
  return message('Pensez à nous rendre la tablette Papote', [
    bonjour(nom),
    { encadre: `<b>Nous n'avons pas encore reçu la tablette.</b> Déposez-la dans un point relais Mondial Relay avant le <b>${dateEnClair(avant)}</b>${montant ? ` : sans retour à cette date, <b>${euros(montant)}</b> seront prélevés ${surAVenir(compte)}` : ''}.` },
    lien ? `Votre ${qr ? 'QR code' : 'bon'} de retour est disponible avec le bouton ci-dessous. Le retour est offert.` : 'Pour obtenir le QR code de retour (le retour est offert) :',
    lien ? null : { etapes: etapesRetourQr(formule) },
    { petit: 'Si vous avez déjà déposé le colis, ne tenez pas compte de ce message.' },
  ], lien ? { texte: qr ? 'Afficher le QR code' : 'Imprimer le bon de retour', lien } : APPLI_RETOUR);
}

// Famille arrêtée depuis bientôt 3 mois (purge.js) : les photos seront effacées le … ; un mois pour les garder.
// deces : version de deuil (motif noté à l'arrêt).
function avantEffacement({ nom, famille, le, deces, lien }) {
  return message(deces ? 'Les photos de la famille, à garder' : 'Vos photos Papote seront effacées le ' + dateEnClair(le), [
    bonjour(nom),
    deces ? 'Nous pensons toujours bien à vous et à votre famille, et vous renouvelons nos sincères condoléances.' : null,
    `<b>Les photos, les vidéos et les messages de la famille${famille ? ` ${deOuD(famille)}${echapper(famille)}` : ''} seront effacés le ${dateEnClair(le)}.</b> Pour les garder :`,
    { etapes: [
      'Ouvrez l\'appli Papote avec le bouton ci-dessous, page Photos.',
      'Touchez « Tout télécharger » : tout s\'enregistre sur votre téléphone ou votre ordinateur.',
    ] },
    deces ? 'Si vous avez besoin de plus de temps, merci de répondre à cet e-mail : nous attendrons.'
      : 'Besoin de plus de temps ? Demandez à notre assistant : il nous transmet votre demande.',
  // lien : l'appli ouverte sur les photos, là où se trouve « Tout télécharger » (lien direct, Tanguy 07/12).
  ], { texte: 'Ouvrir l\'appli Papote', lien: lien || APPLI });
}

// rembourse : montant remboursé (centimes), 0 ou null s'il n'y a rien à rembourser.
// manquants : noms des éléments absents du colis, montant : ce qu'ils ont coûté (centimes), echec : prélèvement refusé.
// retenue : part de ce montant retirée du remboursement (changement d'avis) au lieu d'être prélevée.
// deces : sans point d'exclamation, avec un mot pour la famille (2e passe du 09/12).
// dette : { montant, lien } des mois d'abonnement encore impayés (dette.js) : jamais « plus rien ne sera prélevé » alors.
function tabletteRecue({ nom, rembourse, manquants, montant, retenue = 0, echec, deces = false, dette = null, compte = {}, perduEnRoute = false }) {
  const du = dette && dette.montant > 0;
  const reste = du && !deces; // après un décès, Papote décide : rien n'est réclamé ni promis ici
  const liste = !perduEnRoute && manquants && manquants.length ? manquants.map(echapper).join(', ') : '';
  const preleve = montant - retenue;
  const deduit = !retenue ? '' : `${deces ? ' ' : ' Comme prévu, '}<b>${euros(retenue)}</b> ${deces ? 'ont été' : 'sont'} retirés de votre remboursement.`;
  const sansTablette = (manquants || []).includes('tablette');
  return message(perduEnRoute ? 'Votre colis de retour s\'est perdu, rien ne vous est facturé' : sansTablette ? 'Nous avons bien reçu votre colis' : 'Nous avons bien reçu la tablette', [
    bonjour(nom),
    // Colis revenu sans la tablette (24/12) : « La tablette est bien revenue. Il manquait : tablette » se contredisait.
    perduEnRoute ? '<b>Mondial Relay a perdu votre colis de retour. La tablette ne vous est pas facturée.</b>'
      : sansTablette ? `<b>Votre colis est bien arrivé chez nous.</b>${deces ? ' Merci d\'avoir pris ce temps.' : ''}`
      : deces ? '<b>La tablette est bien revenue chez nous.</b> Merci d\'avoir pris ce temps.' : '<b>La tablette est bien revenue chez nous. Merci !</b>',
    liste
      ? { encadre: `Il manquait dans le colis : <b>${liste}</b>.${deduit}${retenue && !preleve ? '' : echec
        ? ` Le prélèvement de ${euros(preleve)} prévu pour cela n'a pas abouti. Merci de répondre à cet e-mail : nous trouvons une solution ensemble.`
        // Deuil (3e relecture, 10/12) : pas de « Comme prévu » sec, la même tournure que le prélèvement refusé.
        : deces ? ` Le prélèvement de <b>${euros(preleve)}</b> prévu pour cela est lancé.`
          : retenue ? ` Le prélèvement du reste (<b>${euros(preleve)}</b>) est lancé ${surPris(compte)}. ${BIENTOT}`
            : ` Comme prévu, le prélèvement de <b>${euros(preleve)}</b> est lancé ${surPris(compte)}. ${BIENTOT}`}` }
      : null,
    rembourse ? `Nous venons de ${compte.change ? '' : 'vous '}rembourser <b>${euros(rembourse)}</b> : la somme ${compte.change ? 'revient' : 'apparaît'} ${surRendu(compte)} sous 5 à 10 jours.` : null,
    reste ? `Il reste seulement <b>${euros(dette.montant)}</b> d'abonnement à régler, pour les mois passés : touchez le bouton ci-dessous pour régler par carte.`
      : rembourse || du ? null : (liste ? 'À part cela, plus rien ne sera prélevé.' : 'Vous n\'avez plus rien à faire, et plus rien ne sera prélevé.'),
    deces ? 'Nous pensons bien à vous et à votre famille.' : null,
  ], reste && dette.lien ? boutonDette(dette.montant, dette.lien) : undefined);
}

// Bouton « Régler » des mois impayés : toute la somme en une fois, la carte une seule fois (regler.js).
// sommeDue : la somme en grand, sa date dessous ; petitTexte : ce qui se passe sinon, sous le bouton (Tanguy, 29/12).
const sommeDue = (montant, quand) => ({
  html: `<p style="${P}"><span style="font-size:34px;line-height:1.25;font-weight:700">${insecables(euros(montant))}</span><br><b>${insecables(quand)}</b></p>`,
  texte: `${euros(montant)} ${quand}`,
});
const petitTexte = (t) => ({ html: `<p style="margin:0 0 16px;font-size:15px;line-height:1.5;color:#5f5a6b">${insecables(t)}</p>`, texte: sansBalises(t) });
const boutonDette = (montant, lien) => ({ texte: `Régler ${euros(montant)}`, lien });

// Mois restés impayés après l'arrêt (dette.js) : après un nouvel essai de prélèvement refusé, à J+7 et J+21.
// dernier : le second rappel (ensuite, Papote appelle). Calme, sans menace ni « mise en demeure ».
// finLe : l'arrêt n'a pas encore eu lieu (date, ms) : régler avant fait continuer l'abonnement.
function detteRappel({ nom, famille, montant, lien = null, dernier = false, finLe = null }) {
  const de = famille ? ` ${deOuD(famille)}${echapper(famille)}` : '';
  return message(`Il reste ${euros(montant)} à régler pour Papote`, [
    bonjour(nom),
    sommeDue(montant, finLe ? `à régler avant le ${dateEnClair(finLe)}` : 'à régler pour les mois passés'),
    `Nous venons de réessayer le prélèvement : il n'est pas passé.`,
    finLe ? `Tout revient dès que c'est réglé, et l'abonnement Papote${de} continue. Les jours de pause ne sont pas comptés.` : `L'abonnement Papote${de} est arrêté.`,
    dernier ? 'Si c\'est difficile en ce moment, demandez à notre assistant : nous vous appellerons pour trouver une solution ensemble.' : null,
  ], lien ? boutonDette(montant, lien) : APPLI_RETOUR);
}

// Carte donnée sur la page « Régler », refusée par la banque (index.js reglementEnregistre). paye : déjà passé (centimes).
// refuse false : tout ce que la page annonçait est payé, mais un autre mois est devenu dû entre-temps.
function reglementRefuse({ nom, famille, paye, reste, lien, refuse = true }) {
  if (!refuse) {
    return message(`Il reste ${euros(reste)} à régler pour Papote`, [
      bonjour(nom),
      `<b>Merci, ${euros(paye)} sont réglés</b> pour l'abonnement Papote${famille ? ` ${deOuD(famille)}${echapper(famille)}` : ''}. Un autre mois est arrivé pendant votre paiement.`,
      sommeDue(reste, 'restent à régler'),
    ], boutonDette(reste, lien));
  }
  return message('Votre paiement Papote n\'est pas passé', [
    bonjour(nom),
    `<b>La banque a refusé votre carte</b> pour l'abonnement Papote${famille ? ` ${deOuD(famille)}${echapper(famille)}` : ''}.${paye ? ` ${euros(paye)} ont bien été réglés.` : ' Rien n\'a été prélevé.'}`,
    sommeDue(reste, 'restent à régler'),
    'Essayez avec une autre carte, ou voyez avec votre banque.',
  ], boutonDette(reste, lien));
}

// Tablette jamais rendue dans les 30 jours (restitutions) : le matériel prêté est prélevé.
function materielNonRendu({ nom, montant, detail, avant, compte = {} }) {
  return message(`Tablette non rendue : prélèvement de ${euros(montant)}`, [
    bonjour(nom),
    { encadre: `<b>Le prélèvement de ${euros(montant)} est lancé ${surPris(compte)}</b> pour le matériel prêté (${detail || 'tablette, carte SIM, chargeur, câble'}) : nous n'avons pas reçu la tablette avant le ${dateEnClair(avant)}. ${BIENTOT}` },
    'Le colis est en route, ou vous pensez qu\'il y a une erreur ? Répondez à cet e-mail : nous regardons tout de suite.',
  ]);
}

// Prélèvement du matériel non rendu refusé par la banque (Tanguy, 11/11) : mise en demeure de rendre la tablette
// ou de régler sous 8 jours. impaye : l'abonnement avait été arrêté pour impayé (les mois dus sont rappelés).
// Courrier formel (Tanguy 20/11) : qui l'envoie (IDENTITE, comme les mentions légales), comment payer (la page Abonnement
// de l'appli, comme « Le paiement de Papote n'a pas abouti »), formule de politesse sobre et pas de pied amical.
// Le matériel n'est pas une facture de l'abonnement : après un changement de carte, Papote refait le prélèvement à la main.
function miseEnDemeure({ nom, montant, impaye }) {
  return message('Mise en demeure : tablette Papote non rendue', [
    bonjour(nom),
    { fiche: [
      ['De la part de', 'Papote Famille, SAS au capital de 1 000 €<br>RCS Lyon 134 405 984<br>111 avenue Thiers, 69006 Lyon'],
      ['Objet', 'Mise en demeure de rendre la tablette prêtée ou d\'en régler le prix'],
      ['Somme due', `${euros(montant)}${impaye ? ', et les mois d\'abonnement restés impayés' : ''}`],
    ] },
    `Malgré nos e-mails, la tablette Papote prêtée ne nous a pas été rendue, et le prélèvement de <b>${euros(montant)}</b> pour le matériel a été refusé par votre banque.`,
    { encadre: `Nous vous mettons en demeure, <b>sous 8 jours</b> à compter de cet e-mail :<br>• soit de nous renvoyer la tablette : dans l'appli Papote, Réglages, « Mon profil », Abonnement, « Je renvoie la tablette » (retour offert, avec un QR code ou un bon à imprimer) ;<br>• soit de régler <b>${euros(montant)}</b>${impaye ? ', ainsi que les mois d\'abonnement restés impayés' : ''}.` },
    'Sans retour ni règlement dans ce délai, nous engagerons le recouvrement de ces sommes.',
    'Si le colis est déjà en route ou si vous pensez qu\'il y a une erreur, répondez à cet e-mail : nous regardons tout de suite.',
    'Pour régler : touchez le bouton ci-dessous (appli Papote, partie Abonnement), puis « Factures et résiliation » et « Changer de moyen de paiement ». Répondez ensuite à cet e-mail : nous refaisons le prélèvement.',
  ], { texte: 'Régler', lien: LIEN_ABONNEMENT }, {
    formel: true,
    apercu: `Tablette non rendue et prélèvement refusé : merci de la renvoyer ou de régler ${euros(montant)} sous 8 jours.`,
    apres: ['Veuillez agréer nos salutations distinguées.', '<b>Papote</b>'],
  });
}

// Tablette remplacée chez le client (casse, perte ou vol) : ce qui a été prélevé et pourquoi (Tanguy, 11/11).
function remplacementPreleve({ nom, montant, raison }) {
  const sansRetour = raison === 'perte' || raison === 'vol';
  return message('Votre tablette Papote est remplacée', [
    bonjour(nom),
    sansRetour
      ? `<b>Une nouvelle tablette part chez vous</b> pour remplacer celle qui a été ${raison === 'vol' ? 'volée' : 'perdue'}.`
      : '<b>Une nouvelle tablette part chez vous</b> pour remplacer celle qui est cassée.',
    // Vrai que la banque ait déjà payé ou non (prélèvement SEPA « en attente de la banque ») : jamais « ont été prélevés ».
    { encadre: `Comme prévu dans nos conditions, le prélèvement de <b>${euros(montant)}</b> pour ${raison === 'vol' ? 'le matériel prêté (prix réduit, grâce à votre dépôt de plainte)' : sansRetour ? 'le matériel prêté' : 'la tablette cassée'} est lancé sur votre compte. Il peut mettre quelques jours à apparaître.` },
    sansRetour ? null : 'Vous recevrez aussi un e-mail pour nous renvoyer l\'ancienne tablette, sans frais.',
  ].filter(Boolean));
}

// Matériel rendu cassé à la fin de l'abonnement (casse.js ; Tanguy 17/12, conditions de vente article 9) : un e-mail
// calme AVANT tout prélèvement, avec les photos des dégâts (jointes et affichées), la date du prélèvement (14 jours
// après) et un lien pour dire « je ne suis pas d'accord ». Aucun mot qui accuse : on constate, on montre, on explique.
// Le lien mène à mapapote.fr/casse (fonction contesterCasse, page vitrine/casse.html) : ouvrir le lien ne change rien,
// seul le bouton de la page conteste (les antivirus ouvrent les liens des e-mails).
const lienContesterCasse = (c, j) => `${SITE}/casse?c=${encodeURIComponent(c)}&j=${encodeURIComponent(j)}`;
const NOMS_CASSE = { tablette: 'la tablette', chargeur: 'le chargeur', cable: 'le câble' };
const quoiCasse = (elements) => elements.map((e) => NOMS_CASSE[e]).join(', ').replace(/, ([^,]*)$/, ' et $1');
const accordCasse = (elements) => (elements.length > 1 ? 's' : elements[0] === 'tablette' ? 'e' : '');
const revenuCasse = (elements) => `nous ${elements.length > 1 ? 'sont' : 'est'} revenu${accordCasse(elements)} abîmé${accordCasse(elements)}`;
// retenue : part retirée de la somme à rendre (changement d'avis), rendu : ce qui est remboursé tout de suite, manque :
// { noms, montant } des éléments absents du colis, retirés eux aussi (centimes).
function casseAnnoncee({ nom, montant, elements = ['tablette'], cas = [], date, lien, photos = 1, precision = '', retenue = 0, rendu = 0, manque = null }) {
  const quoi = quoiCasse(elements);
  const images = Array.from({ length: photos }, (_, i) => `<img src="cid:casse-${i + 1}@papote" alt="Photo ${i + 1} des dégâts" width="520" style="display:block;width:100%;max-width:520px;height:auto;margin:0 0 12px;border-radius:12px;border:1px solid ${C.ligne}">`).join('\n');
  const titre = elements.includes('tablette') ? 'Votre tablette Papote nous est revenue abîmée'
    : elements.length > 1 ? 'Le chargeur et le câble Papote nous sont revenus abîmés' : `${elements[0] === 'cable' ? 'Le câble' : 'Le chargeur'} Papote nous est revenu abîmé`;
  return message(titre, [
    bonjour(nom),
    `Merci d'avoir renvoyé le matériel Papote. En le vérifiant, nous avons vu que <b>${quoi} ${revenuCasse(elements)}</b> :`,
    { section: { titre: 'Ce que nous avons constaté', items: cas.map((t) => echapper(t.charAt(0).toUpperCase() + t.slice(1))) } },
    // Précision écrite par Papote (où, quelle taille…), échappée : jamais de HTML venu de l'admin.
    precision ? `<i>${echapper(String(precision).slice(0, 300))}</i>` : null,
    { html: `<p style="margin:0 0 10px">${photos > 1 ? 'Les photos prises à l\'arrivée du colis' : 'La photo prise à l\'arrivée du colis'}&nbsp;:</p>\n${images}`,
      texte: photos > 1 ? 'Les photos prises à l\'arrivée du colis sont jointes à cet e-mail.' : 'La photo prise à l\'arrivée du colis est jointe à cet e-mail.' },
    manque ? `Il manquait aussi dans le colis : <b>${manque.noms.map(echapper).join(', ')}</b>. ${euros(manque.montant)} sont retirés de votre remboursement pour cela.` : null,
    retenue ? { encadre: `Comme le prévoient nos conditions de vente, le matériel abîmé est facturé <b>${euros(montant)}</b>. ${montant > retenue
      ? `<b>${euros(retenue)} sont retirés de votre remboursement</b> et le reste, <b>${euros(montant - retenue)}, sera prélevé le ${dateEnClair(date)}</b> sur le moyen de paiement de votre abonnement. Rien n'est prélevé avant cette date.`
      : '<b>Cette somme est retirée de votre remboursement</b> : rien ne sera prélevé.'}` }
      : { encadre: `Comme le prévoient nos conditions de vente, <b>${euros(montant)} seront prélevés le ${dateEnClair(date)}</b> sur le moyen de paiement de votre abonnement. Rien n'est prélevé avant cette date.` },
    rendu ? `Nous vous remboursons les autres sommes versées, <b>${euros(rendu)}</b>, sous 5 à 10 jours.` : null,
    `Vous n'êtes pas d'accord&nbsp;? Dites-le-nous avant le ${dateEnClair(date)}, avec le bouton ci-dessous ou en répondant à cet e-mail : ${retenue && montant <= retenue
      ? '<b>nous en parlons ensemble, et la somme vous est rendue si nous nous sommes trompés.</b>'
      : `<b>rien ne sera prélevé tant que nous n'en avons pas parlé ensemble.</b>${retenue ? ` Si nous nous sommes trompés, les ${euros(retenue)} vous sont rendus aussi.` : ''}`}`,
  ], { texte: 'Je ne suis pas d\'accord', lien }, { apercu: `${quoi.charAt(0).toUpperCase() + quoi.slice(1)} ${revenuCasse(elements)} : photos, et ce qui est prévu.` });
}
function cassePrelevee({ nom, montant, retenue = 0, elements = ['tablette'] }) {
  return message(`Matériel abîmé : prélèvement de ${euros(montant)}`, [
    bonjour(nom),
    // Vrai que la banque ait déjà payé ou non (SEPA « en attente de la banque ») : jamais « ont été prélevés ».
    { encadre: `Comme annoncé dans notre e-mail avec les photos, le prélèvement de <b>${euros(montant)}</b> pour ${quoiCasse(elements)} abîmé${accordCasse(elements)} est lancé sur votre compte. ${retenue ? `C'est le reste des ${euros(montant + retenue)}, après les ${euros(retenue)} retirés de votre remboursement. ` : ''}Il peut mettre quelques jours à apparaître.` },
    'Vous pensez qu\'il y a une erreur ? Répondez à cet e-mail : nous regardons tout de suite.',
  ]);
}
function casseAnnulee({ nom, rendu = 0 }) {
  return message('Rien ne sera prélevé pour le matériel', [
    bonjour(nom),
    '<b>Le prélèvement annoncé pour le matériel abîmé est annulé.</b> Vous n\'avez rien à payer ni rien à faire.',
    rendu ? `Nous vous remboursons aussi les <b>${euros(rendu)}</b> retirés de votre remboursement : la somme apparaît sur votre compte sous 5 à 10 jours.` : null,
    'Merci pour votre patience, et merci d\'avoir fait confiance à Papote.',
  ], null, { sansQuestion: true });
}
function casseRemboursee({ nom, montant, retenue = 0 }) {
  return message(`${euros(montant)} vous sont remboursés`, [
    bonjour(nom),
    `<b>Nous vous remboursons les ${euros(montant)}</b> ${retenue ? 'payés' : 'prélevés'} pour le matériel abîmé. L'argent revient sur votre compte sous 5 à 10 jours, selon votre banque.`,
    'Merci pour votre patience.',
  ], null, { sansQuestion: true });
}

// Panne déclarée puis annulée : la tablette remarche (5e passe « états de transition », 10/12). Le client avait reçu
// l'étiquette de retour « dès que la tablette en panne nous parvient, nous vous envoyons la nouvelle » : il la garde.
function panneAnnulee({ nom }) {
  return message('Gardez votre tablette Papote', [
    bonjour(nom),
    '<b>Bonne nouvelle : la tablette remarche, inutile de nous la renvoyer.</b>',
    'Le bon de retour ou le QR code reçu par e-mail n\'est plus à utiliser. Rien à payer, rien à faire.',
    'Si elle refait des siennes, le chat d\'aide de l\'appli Papote est là.',
  ]);
}

// Commande annulée avant l'envoi de la tablette.
// perdu : colis perdu par le transporteur après l'annulation.
function commandeAnnulee({ nom, rembourse, perdu = false }) {
  return message('Votre commande Papote est annulée', [
    bonjour(nom),
    perdu ? '<b>Mondial Relay a perdu votre colis : vous n\'avez rien à nous renvoyer.</b>' : '<b>C\'est fait : la tablette ne partira pas.</b>',
    rembourse ? `Nous vous avons remboursé <b>${euros(rembourse)}</b> : la somme apparaît sur votre compte sous 5 à 10 jours.` : 'Rien ne vous a été prélevé.',
  ]);
}

// Colis jamais retiré, revenu chez Papote (gestionAnnulerCommande, colisRevenu) : texte validé par Tanguy le 12/11/2026
// (A4), à la place de « la tablette ne partira pas » de commandeAnnulee. rembourse : centimes remboursés.
function colisRevenu({ nom, rembourse }) {
  return message('Votre colis Papote nous est revenu', [
    bonjour(nom),
    '<b>Votre colis n\'a pas été retiré et nous est revenu.</b>',
    rembourse
      ? `Nous vous remboursons ${rembourse === 6000 ? 'les ' : ''}<b>${euros(rembourse)}</b>.`
      : 'Il ne reste rien à vous rembourser.',
    'Écrivez-nous si vous voulez un nouvel envoi.',
    rembourse ? { petit: 'Le remboursement apparaît sur votre compte sous 5 à 10 jours.' } : null,
  ]);
}

// Colis perdu par Mondial Relay (« Colis perdu : envoyer une autre tablette », gestionReprendreColis) : un e-mail court
// au moment de la perte (Tanguy, 10/12). Le nouveau numéro de suivi part ensuite avec « votre colis est parti ».
function colisPerdu({ nom }) {
  return message('Votre colis Papote s\'est perdu, une autre tablette part', [
    bonjour(nom),
    '<b>Mondial Relay a perdu votre colis.</b>',
    'Nous vous envoyons une autre tablette. Vous recevrez son numéro de suivi par e-mail dès son départ.',
    'Vous n\'avez rien à faire, et rien ne vous est facturé.',
  ]);
}

// Prévient Papote qu'une commande pas encore partie est annulée : ne pas envoyer la tablette.
function annulationAvantEnvoi({ nom, email, code, commande }) {
  return message(`Commande annulée ${code || ''}`.trim(), [
    { fiche: [['Client', echapper(nom || '?')], ['E-mail', echapper(email || 'sans e-mail')]] },
    '<b>Ne pas envoyer la tablette.</b> Le client a annulé avant l\'envoi et a été remboursé automatiquement.',
  ], commande ? { texte: 'Ouvrir la commande', lien: lienCommandeAdmin(commande) } : null, { interne: true });
}

// Prévient Papote d'une résiliation (ou d'une commande annulée après l'envoi) : la page de la commande en lien.
// impaye : arrêt automatique après 30 jours de pause, le client n'a rien demandé.
function resiliation({ nom, email, code, commande, retractation, suivi, lienSuivi, impaye = false }) {
  const qui = nom || email || 'Un client';
  return message(`${impaye && retractation == null ? `Abonnement arrêté pour impayé : ${qui}` : `${qui} a ${retractation != null ? 'annulé sa commande' : 'résilié son abonnement'}`}${code ? ` (commande ${code})` : ''}`, [
    { fiche: [['Client', echapper(qui)], ['E-mail', email && nom ? echapper(email) : null], ['Commande', code ? echapper(code) : null]] },
    lienSuivi
      ? `<b>Rien à faire pour l'instant.</b> Le client a reçu le mode d'emploi et l'étiquette de retour. Suivi du colis : ${lienHtml(lienSuivi, echapper(suivi || 'suivre le colis'))}.`
      : '<b>Rien à faire pour l\'instant.</b> Le client reçoit le mode d\'emploi du retour ; le suivi du colis apparaîtra sur la page de la commande.',
  ], { texte: 'Ouvrir la commande', lien: lienCommandeAdmin(commande) }, { interne: true });
}

// Alerte à Papote (prélèvement refusé ou contesté…), avec le lien vers la commande dans l'admin.
function alerteAdmin({ titre, detail, commande }) {
  // detail : un texte, ou [ce qu'il faut faire ou retenir (en gras), puis les explications] (épuration du 27/11).
  const blocs = Array.isArray(detail)
    ? detail.filter(Boolean).map((t, i) => (i === 0 ? `<b>${echapper(t)}</b>` : echapper(t)))
    : [echapper(detail)];
  return message(titre, blocs, commande
    ? { texte: 'Ouvrir la commande', lien: lienCommandeAdmin(commande) } : null, { interne: true });
}

// Forfait SIM d'une tablette à 80 ou 95 %, ou forfait « internet coupé » sans doute épuisé (forfait-alerte.js).
// debut, fin : jours du forfait en cours (ms) ; type : 'reduit' | 'bloque' ; seuil : 80 | 95 ; coupee : bool.
function alerteForfait({ nom, famille, pourCent, conso, plafond, debut, fin, type, seuil, coupee, commande }) {
  const jourMois = (ms) => new Date(ms).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Europe/Paris' }).replace(/^1 /, '1er ');
  const mo = (n) => (n >= 1000 ? `${(n / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} Go` : `${Math.round(n)} Mo`);
  const qui = `${nom || 'Mamie'}${famille ? ` (famille ${famille})` : ''}`;
  const utilise = `${mo(conso)} utilisés sur ${mo(plafond)} depuis le ${jourMois(debut)}.`;
  if (coupee) {
    return alerteAdmin({
      titre: `Tablette ${deOuD(nom || 'Mamie')}${nom || 'Mamie'} : internet sans doute coupé par le forfait`,
      detail: [
        `Ce n'est sans doute pas une panne : internet revient le ${jourMois(fin)}, quand le forfait repart tout seul. Des Go en plus pris chez l'opérateur le rétablissent plus tôt.`,
        `La tablette ${deOuD(qui)}${qui} avait utilisé ${pourCent} % de son forfait « internet coupé » et ne donne plus de nouvelles depuis plus de 2 heures. ${utilise}`,
      ],
      commande,
    });
  }
  return alerteAdmin({
    titre: `Forfait SIM à ${seuil} % : tablette ${deOuD(nom || 'Mamie')}${nom || 'Mamie'}`,
    detail: [
      type === 'bloque'
        ? `Au bout du forfait, la tablette n'aura plus internet jusqu'au ${jourMois(fin)} (sauf en Wi-Fi), jour où le forfait repart tout seul. Si besoin, des Go en plus se prennent chez l'opérateur.`
        : `Rien d'obligatoire : dès 80 %, les appels se font sans image (le son seul) ; au bout du forfait, internet sera seulement ralenti jusqu'au ${jourMois(fin)}.`,
      `La tablette ${deOuD(qui)}${qui} a utilisé ${pourCent} % de son forfait internet. ${utilise}${seuil >= 95 ? ' La famille est prévenue (en journée).' : ''}`,
      'Pour changer de forfait : espace client de l\'opérateur, puis les Go sur la page de la carte (admin, Stock, cartes SIM).',
    ],
    commande,
  });
}

// Carte SIM d'une tablette sans réseau depuis plus de 2 h, puis revenue (sim-hors-service.js) : Tanguy seul.
// motif : 'service' (« hors service ») | 'antennes' (aucune antenne du réseau qui porte la carte, hote = MCC-MNC) ;
// depuis : début de la panne (ms) ; duree : texte (« 2 h 10 ») ; revenu : le mot de fin.
function alerteSimHorsService({ nom, famille, ref, operateur, motif, hote, service, depuis, duree, revenu, commande }) {
  const quand = new Date(depuis).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).replace(':', ' h ').replace(/(^| )1 /, '$11er ');
  const tablette = `tablette ${ref ? `${ref} ` : ''}${deOuD(nom || 'Mamie')}${nom || 'Mamie'}`;
  const qui = `La ${tablette}${famille ? ` (famille ${famille})` : ''}${operateur ? `, carte ${operateur}` : ''}`;
  const cas = motif === 'antennes' ? `sans antenne de son réseau${hote ? ` (${hote})` : ''}` : 'hors service';
  if (revenu) {
    return alerteAdmin({
      titre: `Carte SIM revenue : ${tablette}`,
      detail: [
        'Rien à faire : le réseau est revenu.',
        `${qui} a de nouveau ${motif === 'antennes' ? 'une antenne de son réseau' : 'du réseau mobile'}, après ${duree} (${cas} depuis le ${quand}).`,
      ],
      commande,
    });
  }
  return alerteAdmin({
    titre: `Carte SIM ${motif === 'antennes' ? 'sans son réseau' : 'hors service'} depuis ${duree} : ${tablette}`,
    detail: [
      motif === 'antennes'
        ? 'Changer la carte SIM pour un opérateur présent chez le client.'
        : 'Appeler le client : retirer puis remettre la carte SIM règle souvent le problème. Sinon, changer de carte.',
      motif === 'antennes'
        ? `${qui} est ${cas} depuis le ${quand} : elle n'entend que les antennes d'autres réseaux, et redémarrer n'y change rien. Les antennes sont dans l'admin, page de la tablette.${service && service !== 'ok' ? ` Réseau mobile : ${service}.` : ''}`
        : `${qui} est ${cas} depuis le ${quand}. Elle a déjà redémarré seule sans retrouver le réseau.`,
      'En attendant, la tablette ne marche qu\'en Wi-Fi, s\'il y en a un. La famille n\'est pas prévenue.',
    ],
    commande,
  });
}

// Carte SIM d'une tablette bloquée par un code (sim.bloquee, tablette 2bfc17b ; sim-hors-service.js) : Tanguy seul,
// quand un 2e rapport le confirme, puis un mot quand elle est débloquée. code : 'pin' | 'puk' | 'verrouillee'.
function alerteSimBloquee({ nom, famille, ref, code, depuis, duree, debloquee, commande }) {
  const quand = new Date(depuis).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).replace(':', ' h ').replace(/(^| )1 /, '$11er ');
  const tablette = `tablette ${ref ? `${ref} ` : ''}${deOuD(nom || 'Mamie')}${nom || 'Mamie'}`;
  const qui = `La ${tablette}${famille ? ` (famille ${famille})` : ''}`;
  const quoi = { pin: 'code PIN demandé', puk: 'code PUK demandé', verrouillee: 'verrouillée par l\'opérateur' }[code] || 'bloquée';
  if (debloquee) {
    return alerteAdmin({
      titre: `Carte SIM débloquée : ${tablette}`,
      detail: [
        'Rien à faire : la carte SIM est débloquée.',
        `${qui} lit de nouveau sa carte SIM, après ${duree} (bloquée depuis le ${quand} : ${quoi}).`,
      ],
      commande,
    });
  }
  const [geste, comment] = {
    pin: ['Désactiver le code PIN de la carte, ou envoyer une carte sans code PIN.',
      'La carte demande son code PIN, et l\'écran de Papote cache cette demande : la personne ne peut pas le saisir. Mettre la carte dans un téléphone, saisir le code PIN (sur le support de la carte), désactiver la demande de code PIN, puis la remettre dans la tablette.'],
    puk: ['Demander le code PUK à l\'opérateur, ou changer de carte.',
      'Trois codes PIN faux ont été saisis. Saisir le code PUK dans un téléphone avec un nouveau code PIN, désactiver la demande de code PIN, puis remettre la carte. Attention : dix codes PUK faux détruisent la carte.'],
    verrouillee: ['Appeler l\'opérateur pour faire déverrouiller la carte, sinon la changer.', null],
  }[code] || ['Regarder la carte dans un téléphone, sinon la changer.', null];
  return alerteAdmin({
    titre: `Carte SIM bloquée (${code === 'verrouillee' ? 'verrouillée' : quoi}) : ${tablette}`,
    detail: [
      geste,
      comment,
      `${qui} a sa carte SIM bloquée depuis le ${quand} (${quoi}). Une carte bloquée ne se débloque pas seule : en attendant, la tablette ne marche qu'en Wi-Fi. La famille n'est pas prévenue.`,
    ],
    commande,
  });
}

// ---------- Support du site ----------

// Le visiteur a laissé ses coordonnées au chat du site (demande de rappel) : il sait que c'est bien parti.
function rappelConfirme({ nom, telephone }) {
  // Même promesse partout (Tanguy, 23/12) : « Nous vous répondons sous 48 h, par téléphone ou par e-mail. »
  return message('Bien reçu : votre demande à Papote', [
    bonjour(nom),
    `<b>Votre demande est bien arrivée</b>${telephone ? `, avec votre numéro ${echapper(telephone)}` : ''}.`,
    'Nous vous répondons sous 48 h, par téléphone ou par e-mail.',
  ], { texte: 'Découvrir Papote', lien: SITE });
}

// Déclaration faite dans l'appli ou au chat (declaration.js : chargeur perdu, écran cassé, panne…) : accusé de réception.
// motif : le libellé choisi ; photos : nombre de photos jointes ; delai : « sous 48 h, par téléphone ou par e-mail ».
function declarationRecue({ prenom, motif, photos = 0, delai }) {
  return message('Bien reçu : votre demande à Papote', [
    bonjour(prenom),
    `<b>Votre demande « ${echapper(motif)} » est bien arrivée</b>${photos ? `, avec ${photos > 1 ? `vos ${photos} photos` : 'votre photo'}` : ''}.`,
    `Nous vous répondons ${delai}. Si vous avez quelque chose à ajouter, merci de répondre à cet e-mail.`,
  ], null);
}

// Pour Papote : le visiteur veut être rappelé, avec la conversation du chat.
function demandeRappel({ nom, telephone, email, messages }) {
  return message(`Demande de rappel : ${[nom, telephone, email].filter(Boolean).join(' · ')}`, [
    { fiche: [['Visiteur', echapper(nom || '?')], ['Téléphone', telephone ? echapper(telephone) : null], ['E-mail', email ? echapper(email) : null]] },
    'L\'assistant n\'a pas su répondre. La conversation :',
    ...(messages || []).map((m) => `<b>${m.role === 'user' ? 'Visiteur' : 'Assistant'} :</b> ${echapper(m.content).replace(/\n/g, '<br>')}`),
  ], email ? { texte: 'Répondre par e-mail', lien: `mailto:${email}` } : null, { interne: true });
}

// Pour Papote, chaque semaine : les questions posées au chat, et celles restées sans réponse.
// ia (facultatif, support.js bilanIA) : coût de l'IA sur la semaine et part de l'entrée relue dans le cache.
// Rubrique « Chat d'aide » du récap du lundi ([titre, items], pour recapSemaine). Avant le 09/12 : un e-mail à part à 9 h.
function bilanSupport({ questions, rappels, sansReponse, ia = null }) {
  const euros = (d) => d.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const s = (n) => (n > 1 ? 's' : '');
  return ['Chat d\'aide', [
    `${questions} question${s(questions)}, ${rappels} demande${s(rappels)} de rappel`,
    ia ? `Coût de l'IA : ${euros(ia.dollars)} $ (${euros(ia.dollars / ia.reponses)} $ par réponse, ${Math.round(ia.partCache * 100)} % relu dans le cache)` : null,
    sansReponse.length ? `${sansReponse.length} question${s(sansReponse.length)} sans réponse (donnez les réponses à Claude pour que le chat sache y répondre) :` : 'Le chat a su répondre à tout.',
    ...sansReponse.map((q) => `« ${q} »`),
  ].filter(Boolean)];
}

// ---------- E-mails de l'admin ----------

// E-mail d'information (campagne) : texte saisi par l'admin (paragraphes séparés par une ligne vide), {prenom} remplacé.
function information({ objet, message: texte, nom, lienDesinscription }) {
  const prenom = nom ? String(nom).trim().split(/\s+/)[0] : '';
  const contenu = String(texte).replace(/\{prenom\}/g, prenom).replace(/ ,/g, ',');
  const paragraphes = contenu.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean).map((p) => echapper(p).replace(/\n/g, '<br>'));
  return message(String(objet).trim(), paragraphes, null, { desinscription: lienDesinscription, apercu: sansBalises(paragraphes[0] || '') });
}

// Message de Papote à toutes les familles (annonces.js, Tanguy 30/12), par exemple une panne : le titre et le texte écrits
// dans l'admin. Sans bouton : l'appli est peut-être justement ce qui ne marche pas.
function messageFamilles({ titre, texte, prenom }) {
  const paragraphes = String(texte).split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean).map((p) => echapper(p).replace(/\n/g, '<br>'));
  return message(String(titre).trim(), [bonjour(prenom), ...paragraphes], null, { alerte: true });
}

// Chaque matin tant qu'une panne est annoncée (annonces.js, Tanguy 31/12 : « sinon je vais l'oublier »).
function rappelPanne({ titre, qui, depuis }) {
  return message(titre, [
    `${qui} lisent encore ce message, <b>${depuis}</b>.`,
    '<b>C\'est réparé ?</b> Touchez le bouton pour le leur dire.',
    'Sinon, rien à faire : le message reste affiché.',
  ], { texte: 'Ouvrir « Prévenir »', lien: `${ADMIN}#clients/prevenir` }, { interne: true });
}

// Récap du lundi pour Tanguy : lignes = [[titre, items], …] (Cette semaine, À faire, Franchise de TVA, Chat d'aide).
function recapSemaine({ lignes, aFaire }) {
  return message(aFaire ? `Papote : ${aFaire} chose${aFaire > 1 ? 's' : ''} à faire cette semaine` : 'Papote : tout est à jour',
    lignes.map(([titre, items]) => ({ section: { titre, items: items.map(echapper) } })),
    { texte: 'Ouvrir l\'espace admin', lien: ADMIN }, { interne: true, apercu: lignes[0] ? lignes[0][1].join(', ') : '' });
}

// Livres comptables du mois (fichiers joints par gestion.js) : resume = [[titre, items], …].
function livresComptables({ resume, titres }) {
  return message(`Papote : livres comptables (${titres.join(', ')})`, [
    '<b>Gardez cet e-mail pour votre comptabilité.</b> Le livre des recettes et le registre des achats sont joints (à ouvrir avec Excel) et rangés dans l\'admin, rubrique Comptabilité.',
    ...resume.map(([titre, items]) => ({ section: { titre, items: items.map(echapper) } })),
  ], { texte: 'Ouvrir la comptabilité', lien: `${ADMIN}#compta` }, { interne: true });
}

// Coupe-circuit des dépenses Google Cloud (budget.js). quoi : 'alerte' (20 % du plafond), 'avertissement' (2/3),
// 'economie' (plafond : mode économie), 'fin-economie' (nouveau mois), 'bond' (ça monte vite), 'urgence' (double du
// plafond), 'rappel' (chaque jour après « J'ai vu »), 'coupure-en-cours', 'coupure-ratee', 'coupee'.
// montant, plafond, economie (prochain arrêt), urgence, hausse : textes déjà en euros ; limite : heure de la coupure.
const heureParis = (t) => new Date(t).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).replace(':', ' h ').replace(/(^| )1 /, '$11er ');
function budget({ quoi, montant, plafond, familles, economie, urgence, limite, mode, hausse }) {
  const facturation = { texte: 'Ouvrir la facturation Google Cloud', lien: 'https://console.cloud.google.com/billing' };
  const versAdmin = { texte: 'Ouvrir l\'admin', lien: ADMIN };
  const fiche = { fiche: [['Facture Google du mois', montant], ['Plafond du mois', familles > 150 ? `${plafond} (1 € par famille qui paie)` : `${plafond} (minimum)`],
    ['Mode économie', economie ? `à ${economie}` : 'arrêté pour ce mois-ci'], ['Dernière marche', `à ${urgence}`]] };
  const garde = 'Les appels, le SOS, les photos, les rappels et les mises à jour continuent.';
  const pause = 'En pause : la voix naturelle des messages (la tablette lit avec sa propre voix) et le compteur de visites du site.';
  const relancer = { etapes: [
    'Trouvez ce qui a coûté : Facturation > Rapports, regroupés par service.',
    'Pour tout relancer : Facturation > Gestion des comptes > projet Papote > Associer un compte de facturation.',
    'Dites-le à Claude : il cherchera la cause avec vous.',
  ] };
  const derniere = mode === 'jamais' ? 'Rien ne sera coupé tout seul.' : mode === 'office' ? `À ${urgence}, tout serait coupé.`
    : `À ${urgence}, vous recevrez un e-mail urgent : sans réponse de votre part en 24 h, tout serait coupé.`;
  if (quoi === 'alerte') {
    return message(`Papote : la facture Google Cloud du mois atteint ${montant}`, [
      fiche,
      '<b>Rien n\'est coupé, rien à faire.</b> C\'est un simple repère.',
    ], facturation, { interne: true });
  }
  if (quoi === 'avertissement') {
    return message(`Attention : facture Google Cloud à ${montant}, mode économie à ${economie || plafond}`, [
      { encadre: `<b>La facture Google approche du plafond du mois.</b> À ${economie || plafond}, le mode économie se met en route tout seul. ${garde}` },
      fiche,
      'Si c\'est normal parce que Papote a grandi, rien à faire. Sinon, regardez ce qui coûte.',
    ], facturation, { interne: true });
  }
  if (quoi === 'bond') {
    return message(`Papote : la facture Google Cloud a pris ${hausse} aujourd'hui`, [
      { encadre: `<b>La facture Google monte vite : ${hausse} de plus depuis ce matin.</b> Rien n'est coupé.` },
      fiche,
      'Un seul e-mail de ce genre par jour. Si vous ne voyez pas pourquoi, regardez ce qui coûte.',
    ], facturation, { interne: true });
  }
  if (quoi === 'economie') {
    return message(`MODE ÉCONOMIE : facture Google Cloud à ${montant}`, [
      { encadre: `<b>Le plafond du mois est atteint : Papote est passée en mode économie.</b> ${garde}` },
      pause,
      fiche,
      `Pour en sortir : bouton « Relancer » de la ligne « Dépenses Google », dans l'admin. ${derniere}`,
    ], versAdmin, { interne: true });
  }
  if (quoi === 'fin-economie') {
    return message('Papote : nouveau mois, le mode économie est arrêté', [
      '<b>Tout est revenu comme avant</b> : la voix naturelle et le compteur de visites sont repartis.',
      'Si la cause du mois dernier n\'est pas trouvée, le mode économie reviendra au même montant.',
    ], versAdmin, { interne: true });
  }
  if (quoi === 'urgence') {
    return message(`URGENT : facture Google Cloud à ${montant}, le double du plafond`, [
      { encadre: mode === 'jamais'
        ? `<b>La facture Google a doublé le plafond du mois et continue de monter.</b> Rien ne sera coupé tout seul : c'est à vous d'agir.`
        : `<b>Sans réponse de votre part, tout sera coupé le ${limite}.</b> La facture Google a doublé le plafond du mois malgré le mode économie.` },
      mode === 'jamais' ? null : 'Pour empêcher la coupure : bouton « J\'ai vu, ne coupe pas » de la ligne « Dépenses Google », dans l\'admin.',
      mode === 'jamais' ? null : 'Si tout est coupé : l\'appli, les appels vidéo, les photos et l\'admin s\'arrêtent. Les tablettes gardent leur famille, leurs photos, l\'appel par téléphone et le SMS du SOS. Les données ne sont pas effacées tout de suite, mais Google ne garantit pas de les garder : relancez vite.',
      fiche,
    ].filter(Boolean), versAdmin, { interne: true });
  }
  if (quoi === 'rappel') {
    return message(`Rappel : facture Google Cloud à ${montant}, au-dessus du double du plafond`, [
      { encadre: '<b>Rien ne sera coupé tout seul ce mois-ci</b> : vous avez dit « ne coupe pas ». La facture continue de monter.' },
      fiche,
      'Un rappel par jour tant que ça dure.',
    ], facturation, { interne: true });
  }
  if (quoi === 'coupure-en-cours') {
    return message(`COUPE-CIRCUIT en cours : facture Google Cloud à ${montant}`, [
      { encadre: `<b>Le coupe-circuit coupe tout maintenant</b> : la facture Google Cloud a atteint ${montant} ce mois-ci${mode === 'sans-reponse' ? ', et l\'e-mail urgent est resté sans réponse 24 h' : ''}. L'appli, les appels vidéo et l'admin vont s'arrêter. Les données ne sont pas effacées tout de suite, mais Google ne garantit pas de les garder : relancez vite.` },
      'Si la coupure échoue, un second e-mail « URGENT » suit.',
      relancer,
    ], facturation, { interne: true });
  }
  if (quoi === 'coupure-ratee') {
    return message(`URGENT : facture Google Cloud à ${montant}, le coupe-circuit n'a pas pu couper`, [
      { encadre: `<b>Coupez la facturation vous-même</b> : Facturation > Gestion des comptes > projet Papote > Désactiver la facturation. La facture a atteint ${montant} et le coupe-circuit n'a pas pu couper.` },
    ], facturation, { interne: true });
  }
  return message(`COUPE-CIRCUIT : facturation Google Cloud désactivée à ${montant}`, [
    { encadre: `<b>Tout est coupé : l'appli, les appels vidéo et l'admin sont arrêtés.</b> La facture Google Cloud a atteint ${montant} ce mois-ci. Les tablettes gardent leur famille, leurs photos, l'appel par téléphone et le SMS du SOS. Les données ne sont pas effacées tout de suite, mais Google ne garantit pas de les garder : relancez vite.` },
    relancer,
  ], facturation, { interne: true });
}

// E-mails « de confort » (audit sécurité 11/11, L1 et L8, A28) : ils font plaisir mais peuvent attendre ou manquer.
// Quand il reste moins de 100 envois dans la journée, ou dans les 30 derniers pour cent du mois (quota-courriels.js), ils ne partent plus : les 100 derniers
// restent aux e-mails urgents (SOS, commande, paiement, colis, connexion, alertes pour Papote). Tout e-mail qui n'est
// pas dans cette liste est urgent : un oubli ici laisse passer un e-mail, il n'en bloque jamais un important.
// premierePhoto (J+2 après la commande) : une invitation, pas une urgence ; elle ne doit pas prendre un des derniers
// e-mails du mois à un lien de connexion (relecture du 08/12, le plafond par mois est arrivé le même jour qu'elle).
const CONFORT = ['relancePhoto', 'premierePhoto', 'listeAttenteConfirmee', 'demandeAcceptee', 'demandeRejoindre', 'rappelConfirme', 'relancePanier'];
// La marque n'est pas énumérable : elle ne part pas vers nodemailer avec le reste du contenu (...contenu).
const marquerConfort = (f) => (...args) => Object.defineProperty(f(...args), 'confort', { value: true });
const estConfort = (contenu) => Boolean(contenu && contenu.confort === true);

// smtp : « hote:port:utilisateur » (MAIL_SMTP), expediteur : adresse affichée (MAIL_EXPEDITEUR).
// Appelé après chaque e-mail parti (index.js y branche le compteur du quota Brevo, quota-courriels.js).
// enNombre : l'appelant compte lui-même ses envois en une fois (campagne, liste d'attente).
let apresEnvoi = null;
function surChaqueEnvoi(f) { apresEnvoi = f; }
// Appelé avant chaque e-mail de confort (index.js : reste-t-il plus de 100 envois aujourd'hui ?). Répond false pour
// le retenir. Une panne de ce contrôle laisse partir l'e-mail (comme le compteur, il n'empêche jamais un envoi).
let avantConfort = null;
function surEnvoiDeConfort(f) { avantConfort = f; }
// Appelé quand l'envoi d'un e-mail important échoue (ni de confort, ni en nombre) : index.js le note pour un seul
// nouvel essai à la tâche horaire suivante, puis une ligne « À faire » (courriels-perdus.js, audit des e-mails 11/11,
// point 2). Une panne de cette note ne change rien pour l'appelant : il reçoit l'erreur de l'envoi, comme avant.
let apresEchec = null;
function surEchec(f) { apresEchec = f; }
// Appelé quand un e-mail important est bien parti (ni de confort, ni en nombre) : index.js efface alors l'ancien
// « e-mail non parti » de la commande de cette adresse (Tanguy, 09/12 : le bandeau restait sans moyen de l'enlever).
// Une panne de cet effacement ne change rien pour l'appelant.
let apresReussite = null;
function surReussite(f) { apresReussite = f; }

// Renvoie true si l'e-mail est parti, false s'il a été retenu (confort, quota presque vide) : jamais d'erreur pour ça,
// l'appelant continue comme si l'e-mail était parti. Un échec d'envoi lève l'erreur (l'e-mail important est noté
// avant pour un nouvel essai, surEchec). Les envois en nombre ont leur propre plafond (permisEnNombre).
async function envoyer(options) {
  // Compte de démonstration des magasins (compte-demo.js) : son adresse n'a pas de boîte.
  if (require('./compte-demo').estAdresseDemo(options.a)) return true;
  if (avantConfort && !options.enNombre && estConfort(options.contenu)) {
    const permis = await Promise.resolve().then(() => avantConfort(options.a, options.contenu)).catch(() => true);
    if (permis === false) return false;
  }
  try {
    await module.exports.expedier(options);
  } catch (e) {
    // sansReprise : l'appelant montre l'échec à la personne, qui renvoie elle-même (réponse écrite dans l'admin).
    if (apresEchec && !options.enNombre && !options.sansReprise && !estConfort(options.contenu)) {
      await Promise.resolve().then(() => apresEchec(options, e)).catch(() => null);
    }
    throw e;
  }
  if (apresReussite && !options.enNombre && !estConfort(options.contenu)) {
    await Promise.resolve().then(() => apresReussite(options)).catch(() => null);
  }
  return true;
}

// L'envoi lui-même (la simulation des parcours le remplace : e-mails gardés dans boite[]).
// MAIL_SMTP (.env) : « hôte:port:utilisateur ». Avec Postmark (07/12, Outlook classait les e-mails Brevo en
// indésirables à cause des liens réécrits par Brevo) : « smtp.postmarkapp.com:587 », le jeton du serveur Postmark
// sert d'utilisateur ET de mot de passe (secret MAIL_MOT_DE_PASSE, jamais dans le dépôt). Chaque e-mail part alors :
//   - sans suivi des ouvertures ni des clics (X-PM-TrackOpens, X-PM-TrackLinks) : les liens restent ceux de Papote ;
//   - dans le flux des e-mails de service (« outbound »), sauf les e-mails d'information (ceux qui ont un lien de
//     désinscription : relances de panier, liste d'attente, lancement, campagne) et le message à toutes les familles, qui partent dans le flux d'annonces
//     de Postmark (serveur smtp-broadcasts, flux MAIL_FLUX_ANNONCES, « broadcast » par défaut) : Postmark interdit les
//     annonces dans le flux de service. Postmark y gère lui-même la désinscription (son en-tête et son lien) : notre
//     en-tête List-Unsubscribe est alors retiré, notre lien en pied d'e-mail reste.
const transports = new Map();
function reglagesEnvoi(smtp, motDePasse, expediteur, contenu) {
  const [hote, port, utilisateur] = String(smtp || '').split(':');
  if (!/(^|\.)postmarkapp\.com$/i.test(hote || '')) {
    return { hote, port: Number(port), utilisateur: utilisateur || expediteur, contenu };
  }
  const entetes = { ...(contenu.headers || {}) };
  const annonce = Boolean(entetes['List-Unsubscribe']) || contenu.aTous === true;
  if (annonce) { delete entetes['List-Unsubscribe']; delete entetes['List-Unsubscribe-Post']; }
  entetes['X-PM-Message-Stream'] = annonce ? (process.env.MAIL_FLUX_ANNONCES || 'broadcast') : 'outbound';
  entetes['X-PM-TrackOpens'] = 'false';
  entetes['X-PM-TrackLinks'] = 'None';
  return {
    hote: annonce ? 'smtp-broadcasts.postmarkapp.com' : hote, port: Number(port) || 587, utilisateur: motDePasse,
    contenu: { ...contenu, headers: entetes },
  };
}

async function expedier({ smtp, motDePasse, expediteur, a, contenu, enNombre = false }) {
  if (!motDePasse || !expediteur) throw new Error('E-mails non configurés (MAIL_EXPEDITEUR, MAIL_MOT_DE_PASSE).');
  const r = reglagesEnvoi(smtp, motDePasse, expediteur, contenu);
  const cle = `${r.hote}:${r.port}:${r.utilisateur}`;
  if (!transports.has(cle)) {
    transports.set(cle, require('nodemailer').createTransport({
      host: r.hote, port: r.port, secure: r.port === 465,
      auth: { user: r.utilisateur, pass: motDePasse },
    }));
  }
  // « Papote admin » pour les e-mails à Papote (4e relecture, 10/12) : Tanguy est aussi proche dans une famille, et
  // ses alertes d'admin ne se confondent plus, dans la liste de sa boîte, avec les e-mails que reçoivent les familles.
  const nomExpediteur = contenu && contenu.interne === true ? 'Papote admin' : 'Papote';
  await transports.get(cle).sendMail({ from: `${nomExpediteur} <${expediteur}>`, replyTo: expediteur, to: a, ...r.contenu });
  if (apresEnvoi && !enNombre) await Promise.resolve().then(() => apresEnvoi(1)).catch(() => null);
}

module.exports = {
  deOuD, reglagesEnvoi, pourFamille,
  // commande et livraison
  colisParti, tabletteRemise, commandeConfirmee, commandeRecue, textesCodePromo, nouvelleCommande, relancePanier, listeAttenteConfirmee, lancement, rappelJumelage, sepaRefuse, premierePhoto, envoiEnRetard, tablettesRetenues,
  // famille
  invitation, lienConnexion, codeConnexion, demandeRejoindre, demandeAcceptee, retireDeLaFamille, installationFinie, appelSansTelephone, telephoneNeSonnePlus, alerteProche, relancePhoto, sosSansProche, tabletteSansProche, forfaitPresqueEpuise,
  // abonnement
  paiementEchoue, papoteEnPause, panneAnnulee, passerAuSepa, pausePrelevements, reprisePrelevements, moisRembourse, panneRemboursee, retardRegle, moisHospitalisation,
  // fin de contrat
  retourTablette, tabletteRepartie, etiquetteRetour, resiliationEnregistree, avantEffacement, resiliationAnnulee, payeurRemplace, payeurConfirme, payeurChange, carteDemandee, rappelRestitution, tabletteRecue, detteRappel, reglementRefuse, materielNonRendu, miseEnDemeure, remplacementPreleve, casseAnnoncee, cassePrelevee, casseAnnulee, casseRemboursee, lienContesterCasse, commandeAnnulee, colisRevenu, colisPerdu, annulationAvantEnvoi, resiliation, alerteAdmin, alerteForfait, alerteSimHorsService, alerteSimBloquee,
  // support et admin
  rappelConfirme, declarationRecue, avisUnMois, attestationFiscale, demandeRappel, bilanSupport, information, messageFamilles, rappelPanne, recapSemaine, livresComptables, budget, heureParis,
  // outils
  message, envoyer, expedier, surChaqueEnvoi, surEnvoiDeConfort, surEchec, surReussite, estConfort, CONFORT, MARKETING, DESINSCRIPTION, lienDesinscription, echapper, euros, dateEnClair, sansBalises,
};
for (const nom of CONFORT) module.exports[nom] = marquerConfort(module.exports[nom]);
// Récapitulatifs envoyés à Papote : un e-mail seulement, jamais une notification sur le téléphone de l'admin
// (push-admin.js : tout autre e-mail à contact@ demande un geste et part aussi en notification, 25/12).
// Les e-mails « budget » (facture Google qui approche du plafond, coupe-circuit) demandent un geste : notifiés.
const SANS_NOTIFICATION = ['recapSemaine', 'livresComptables', 'bilanSupport'];
for (const nom of SANS_NOTIFICATION) {
  const f = module.exports[nom];
  module.exports[nom] = (...args) => Object.defineProperty(f(...args), 'sansNotification', { value: true });
}
// Marque non énumérable « marketing » (comme « confort ») : la simulation des parcours refuse tout e-mail sans elle qui
// porterait un lien ou un en-tête de désinscription.
for (const nom of MARKETING) {
  const f = module.exports[nom];
  module.exports[nom] = (...args) => Object.defineProperty(f(...args), 'marketing', { value: true });
}
// Le même texte à toutes les familles : flux d'annonces de Postmark (il refuse les envois en nombre dans le flux de service).
{
  const f = module.exports.messageFamilles;
  module.exports.messageFamilles = (...args) => Object.defineProperty(f(...args), 'aTous', { value: true });
}
const estMarketing = (contenu) => Boolean(contenu && contenu.marketing === true);
module.exports.estMarketing = estMarketing;
