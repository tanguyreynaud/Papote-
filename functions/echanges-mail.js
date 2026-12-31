// E-mails échangés avec une famille, dans sa fiche de l'admin (Tanguy, 25/12 : « répondre à une famille depuis sa
// fiche »). La boîte contact@ (OVH, la même que le relevé des factures) est lue à la demande, quand la fiche s'ouvre :
// rien n'est lu par l'IA, rien n'est copié dans la base (le texte reste dans la boîte). La réponse part de contact@
// par l'envoi habituel (Postmark), dans la même conversation (In-Reply-To), et une copie est rangée dans « Envoyés »
// pour que la messagerie de Tanguy la montre aussi.

'use strict';

const MAX_MESSAGES = 30;
const JOURS = 365;
const EXTRAIT = 1500;
const TELECHARGES_MAX = 40;
const OCTETS_MAX = 256 * 1024;

// Le texte écrit par la personne, sans la citation de l'e-mail d'avant (« > … », « Le … a écrit : »), ni la signature
// mobile. Assez court pour une fiche ; le détail reste dans la messagerie.
function texteSansCitation(texte) {
  const lignes = String(texte || '').replace(/\r\n/g, '\n').split('\n');
  const garde = [];
  for (const l of lignes) {
    if (/^\s*>/.test(l)) break;
    if (/^\s*(Le|On)\s.+(a écrit|wrote)\s*:\s*$/i.test(l)) break;
    if (/^\s*-{2,}\s*(Message d'origine|Original Message|Forwarded message)/i.test(l)) break;
    if (/^\s*(De|From)\s*:\s.+@/i.test(l) && garde.length) break;
    if (/^\s*(Envoyé de mon|Sent from my|Obtenir Outlook)/i.test(l)) break;
    garde.push(l);
  }
  const t = garde.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return t.length > EXTRAIT ? `${t.slice(0, EXTRAIT).trimEnd()}…` : t;
}

const adresses = (champ) => [].concat((champ && champ.value) || []).map((a) => String(a.address || '').toLowerCase()).filter(Boolean);

// client : ImapFlow connecté. Rend les e-mails reçus de l'adresse ou envoyés à elle, du plus récent au plus ancien.
async function lire({ client, simpleParser, email, maintenant = Date.now(), max = MAX_MESSAGES }) {
  const adresse = String(email || '').trim().toLowerCase();
  if (!adresse || !adresse.includes('@')) return [];
  const liste = await client.list();
  const indesirables = new Set(liste.filter((b) => b.specialUse === '\\Junk').map((b) => b.path));
  const dossiers = ['INBOX', ...liste.filter((b) => ['\\Sent', '\\Junk'].includes(b.specialUse)).map((b) => b.path)];
  const depuis = new Date(maintenant - JOURS * 86400000);
  const vus = new Set();
  const messages = [];
  // Au plus 40 messages téléchargés par ouverture de fiche, chacun coupé à 256 Ko (pièces jointes) : la lecture tient
  // dans le temps de la fonction (relecture admin-8, point 7).
  let telecharges = 0;
  for (const dossier of dossiers) {
    const verrou = await client.getMailboxLock(dossier);
    try {
      const uids = (await client.search({ since: depuis, or: [{ from: adresse }, { to: adresse }, { cc: adresse }] }, { uid: true })) || [];
      // Les plus récents d'abord (les UID croissent avec l'arrivée).
      for (const uid of [...uids].sort((a, b) => b - a).slice(0, max)) {
        if (telecharges >= TELECHARGES_MAX) break;
        telecharges += 1;
        const { content } = await client.download(String(uid), undefined, { uid: true, maxBytes: OCTETS_MAX });
        const m = await simpleParser(content);
        const id = String(m.messageId || `${dossier}-${uid}`).slice(0, 300);
        if (vus.has(id)) continue;
        vus.add(id);
        const de = adresses(m.from);
        // La recherche IMAP compare des morceaux d'adresse (« marie@ » trouve « anne-marie@ ») : l'adresse exacte seulement.
        if (![...de, ...adresses(m.to), ...adresses(m.cc)].includes(adresse)) continue;
        messages.push({
          id,
          le: m.date ? m.date.getTime() : null,
          sens: de.includes(adresse) ? 'recu' : 'envoye',
          // Classé indésirable : peut-être quelqu'un qui imite l'adresse du client. La fiche le dit.
          ...(indesirables.has(dossier) ? { indesirable: true } : {}),
          sujet: String(m.subject || '(sans objet)').slice(0, 200),
          texte: texteSansCitation(m.text || String(m.html || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ')),
          references: [].concat(m.references || []).slice(-10),
        });
      }
    } finally {
      verrou.release();
    }
  }
  return messages.filter((m) => m.le).sort((a, b) => b.le - a.le).slice(0, max);
}

const echapper = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Réponse écrite par Tanguy : du texte, rien d'autre (pas de mise en page d'e-mail automatique, c'est lui qui parle).
function reponse({ texte, sujet, reponseA = null, references = [] }) {
  const corps = String(texte || '').trim();
  const objet = String(sujet || '').trim() || 'Papote';
  const headers = {};
  // Identifiants de message seulement (« <…@…> ») : rien d'autre ne passe dans les en-têtes (relecture admin-8, point 13).
  const ident = (x) => typeof x === 'string' && /^<[^<>\s]{3,250}>$/.test(x);
  reponseA = ident(reponseA) ? reponseA : null;
  references = (references || []).filter(ident);
  if (reponseA) {
    headers['In-Reply-To'] = reponseA;
    headers.References = [...references.filter((r) => r !== reponseA), reponseA].slice(-10).join(' ');
  }
  return {
    subject: /^re\s*:/i.test(objet) || !reponseA ? objet : `Re: ${objet}`,
    text: corps,
    html: `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5">${corps.split(/\n{2,}/).map((p) => `<p>${echapper(p).replace(/\n/g, '<br>')}</p>`).join('')}</div>`,
    headers,
  };
}

// En-tête en UTF-8 (« Re: Votre réponse » avec accents) : mot encodé, comme le font les messageries.
const motEncode = (t) => (/^[\x20-\x7e]*$/.test(t) ? t : `=?UTF-8?B?${Buffer.from(t, 'utf8').toString('base64')}?=`);

// Copie de la réponse dans « Envoyés » de contact@ (au mieux : la réponse est déjà partie si ça échoue).
async function rangerDansEnvoyes({ client, de, a, contenu, maintenant = Date.now() }) {
  const liste = await client.list();
  const envoyes = liste.find((b) => b.specialUse === '\\Sent');
  if (!envoyes) return false;
  const entetes = [
    `From: Papote <${de}>`, `To: ${a}`, `Subject: ${motEncode(String(contenu.subject).replace(/[\r\n]+/g, ' '))}`, `Date: ${new Date(maintenant).toUTCString()}`,
    `Message-ID: <${maintenant}.${Math.random().toString(36).slice(2)}@mapapote.fr>`,
    'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: 8bit',
    ...Object.entries(contenu.headers || {}).map(([k, v]) => `${k}: ${String(v).replace(/[\r\n]+/g, ' ')}`),
  ];
  await client.append(envoyes.path, `${entetes.join('\r\n')}\r\n\r\n${contenu.text.replace(/\r?\n/g, '\r\n')}`, ['\\Seen'], new Date(maintenant));
  return true;
}

module.exports = { lire, reponse, rangerDansEnvoyes, texteSansCitation, MAX_MESSAGES };
