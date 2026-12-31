// Matériel rendu cassé à la fin de l'abonnement (functions/casse.js ; Tanguy 17/12 et 21/12, conditions de vente art. 9).
// Sur la page d'une commande dont le retour est enregistré (« Matériel reçu ») : « Facturer la casse » (cas des
// conditions de vente, 1 à 3 photos), puis le suivi : e-mail envoyé, date du prélèvement (14 jours après), contestation
// du client, prélèvement, remboursement. L'argent ne bouge jamais ici sans une fenêtre qui dit combien et quand.
import { appeler, messageErreur, afficherErreur } from './gestion-api.js';
import { demander, saisir, prevenir, patienter, boutonCharge } from './dialogue.js';

function h(tag, attrs = {}, ...enfants) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const e of enfants.flat()) {
    if (e == null || e === false) continue;
    el.append(e instanceof Node ? e : document.createTextNode(String(e)));
  }
  return el;
}

const euros = (c) => (c / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: 0 });
const jour = (ms) => (ms ? new Date(ms).toLocaleDateString('fr-FR') : '');
const jourLong = (ms) => new Date(ms).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/^1 /, '1er ');
const DELAI_JOURS = 14; // comme functions/casse.js (DELAI_CONTESTATION_JOURS) et les conditions de vente
const PRIX = { tablette: 13000, chargeur: 500, cable: 500 };
// Les cas des conditions de vente, mot pour mot (functions/casse.js, CAS).
const CAS = [
  ['tablette', 'La tablette (130 €)', [
    ['ecran', 'Écran fissuré, brisé ou qui n\'affiche plus correctement après un choc'],
    ['coque', 'Coque fendue, tordue ou enfoncée'],
    ['liquide', 'Traces de liquide à l\'intérieur (oxydation)'],
    ['prise', 'Prise de charge arrachée'],
  ]],
  ['chargeur', 'Le chargeur (5 €)', [['chargeur', 'Chargeur coupé ou écrasé']]],
  ['cable', 'Le câble (5 €)', [['cable', 'Câble coupé ou écrasé']]],
];
const TEXTE_CAS = Object.fromEntries(CAS.flatMap(([, , l]) => l));
const ELEMENT_CAS = Object.fromEntries(CAS.flatMap(([e, , l]) => l.map(([k]) => [k, e])));
const montantDe = (cas) => [...new Set(cas.map((k) => ELEMENT_CAS[k]))].reduce((t, e) => t + PRIX[e], 0);
const PHOTOS_MAX = 3;

// « Matériel reçu » avec la case « revenu abîmé » cochée : le formulaire s'ouvre au retour sur la commande.
let aOuvrir = null;
export function ouvrirCasseApres(commande) { aOuvrir = commande; }

// Photo réduite à 1 600 px en JPEG (une photo de téléphone fait 3 à 8 Mo ; l'e-mail au client doit rester léger).
async function reduire(fichier) {
  const image = await createImageBitmap(fichier);
  const k = Math.min(1, 1600 / Math.max(image.width, image.height));
  const canvas = h('canvas', { width: Math.round(image.width * k), height: Math.round(image.height * k) });
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  const url = canvas.toDataURL('image/jpeg', 0.85);
  return { url, base64: url.split(',')[1] };
}

const photosLues = new Map();
function vignette(commande, chemin, i) {
  const bouton = h('button', { type: 'button', class: 'decl-photo', 'aria-label': `Ouvrir la photo ${i + 1}` }, h('span', { class: 'muted small' }, 'Photo…'));
  const montrer = (url) => {
    bouton.replaceChildren(h('img', { src: url, alt: `Photo ${i + 1} des dégâts` }));
    // Ouverte dans l'admin (visionneuse), plus dans un autre onglet (29/12).
    bouton.onclick = () => import('./visionneuse.js').then((v) => v.voirDocument({ nom: `Photo ${i + 1}`, url }));
  };
  if (photosLues.has(chemin)) montrer(photosLues.get(chemin));
  else {
    appeler('gestionCasse', { action: 'photo', commande, chemin }).then(({ contenu, type }) => {
      const octets = Uint8Array.from(atob(contenu), (x) => x.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([octets], { type }));
      photosLues.set(chemin, url);
      montrer(url);
    }).catch(() => { bouton.replaceChildren(h('span', { class: 'muted small' }, 'Photo illisible')); });
  }
  return bouton;
}

// Formulaire « Facturer la casse ». fini(texte) : l'annonce à afficher et la page à relire.
function formulaire(c, fini, fermer) {
  const manquants = (c.restitution && c.restitution.manquants) || [];
  const choisis = new Set();
  const photos = [];
  const msg = h('p', { class: 'small error', role: 'alert', hidden: true });
  const total = h('p', { class: 'casse-total' });
  const majTotal = () => {
    const m = montantDe([...choisis]);
    const le = Date.now() + DELAI_JOURS * 864e5;
    total.replaceChildren(...(m ? [h('strong', {}, `${euros(m)} prélevés le ${jourLong(le)}`), ' si le client ne conteste pas d\'ici là.']
      : ['Cochez ce qui est cassé.']));
  };
  const groupes = CAS.map(([element, titre, liste]) => {
    const absent = manquants.includes(element);
    return h('fieldset', { class: 'casse-groupe' }, h('legend', {}, titre, absent ? h('span', { class: 'muted' }, ' : noté manquant, déjà facturé') : null),
      ...liste.map(([k, texte]) => {
        const caseCochee = h('input', { type: 'checkbox', value: k, disabled: absent });
        caseCochee.addEventListener('change', () => { if (caseCochee.checked) choisis.add(k); else choisis.delete(k); msg.hidden = true; majTotal(); });
        return h('label', { class: 'case' }, caseCochee, ` ${texte}`);
      }));
  });
  const apercus = h('div', { class: 'decl-photos casse-photos' });
  const choixPhoto = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, 'aria-label': 'Photos des dégâts' });
  const ajouter = h('button', { type: 'button', class: 'secondary small-btn' }, 'Ajouter une photo');
  const dessinerPhotos = () => {
    apercus.replaceChildren(...photos.map((p, i) => h('div', { class: 'casse-photo' },
      h('img', { src: p.url, alt: `Photo ${i + 1}` }),
      h('button', { type: 'button', class: 'action-directe', 'aria-label': `Retirer la photo ${i + 1}`, onclick: () => { photos.splice(i, 1); dessinerPhotos(); } }, 'Retirer'))));
    ajouter.hidden = photos.length >= PHOTOS_MAX;
    ajouter.textContent = photos.length ? 'Ajouter une autre photo' : 'Ajouter une photo';
  };
  ajouter.addEventListener('click', () => choixPhoto.click());
  choixPhoto.addEventListener('change', async () => {
    const fichiers = [...choixPhoto.files].slice(0, PHOTOS_MAX - photos.length);
    choixPhoto.value = '';
    if (!fichiers.length) return;
    boutonCharge(ajouter, true);
    try {
      for (const f of fichiers) photos.push(await reduire(f));
      msg.hidden = true;
    } catch (e) {
      msg.hidden = false;
      msg.textContent = 'Cette photo n\'a pas pu être lue : reprenez-la.';
    }
    boutonCharge(ajouter, false);
    dessinerPhotos();
  });
  // Précision libre (où, quelle taille, autre dégât vu) : écrite telle quelle dans l'e-mail, sous « Ce que nous avons
  // constaté ». Un dégât hors des cas des conditions de vente peut y être signalé, mais n'est jamais facturé (Tanguy 21/12).
  const precision = h('textarea', { rows: 2, maxlength: 300, id: 'casse-precision', placeholder: 'Ex. : fissure de 5 cm en bas à droite de l\'écran' });
  const envoyer = h('button', { type: 'button', class: 'primary small-btn' }, 'Envoyer l\'e-mail au client');
  envoyer.addEventListener('click', async () => {
    const cas = [...choisis];
    if (!cas.length || !photos.length) {
      msg.hidden = false;
      msg.textContent = !cas.length ? 'Cochez ce qui est cassé.' : 'Ajoutez au moins une photo des dégâts : elle part dans l\'e-mail au client.';
      return;
    }
    const m = montantDe(cas);
    const le = Date.now() + DELAI_JOURS * 864e5;
    if (!await demander(`Envoyer l'e-mail au client ?\n\n${c.nom || c.email} reçoit ${photos.length > 1 ? 'les photos' : 'la photo'}. **${euros(m)}** prélevés le ${jourLong(le)}, sauf s'il conteste.`, { oui: 'Envoyer l\'e-mail' })) return;
    envoyer.disabled = true;
    msg.hidden = true;
    try {
      const r = await patienter('Envoi de l\'e-mail au client…', () => appeler('gestionCasse', { action: 'annoncer', commande: c.id, cas, photos: photos.map((p) => p.base64), note: precision.value.trim() }));
      await fini(`E-mail envoyé à ${c.email}. ${euros(r.montant)} seront prélevés le ${jourLong(r.prelevementLe)}, sauf s'il conteste.`);
    } catch (e) {
      envoyer.disabled = false;
      msg.hidden = false;
      afficherErreur(msg, e);
    }
  });
  majTotal();
  dessinerPhotos();
  return h('div', { class: 'casse-form' },
    h('p', { class: 'small' }, `Seulement dans les cas des conditions de vente. Le client reçoit d'abord un e-mail avec les photos ; rien n'est prélevé avant ${DELAI_JOURS} jours, ni s'il conteste.`),
    ...groupes,
    h('div', { class: 'casse-groupe' }, h('label', { class: 'casse-titre', for: 'casse-precision' }, 'Précision pour le client (facultatif)'),
      h('p', { class: 'small muted' }, 'Écrite telle quelle dans l\'e-mail. Un autre dégât peut y être signalé, mais seuls les cas cochés sont facturés.'),
      precision),
    h('div', { class: 'casse-groupe' }, h('p', { class: 'casse-titre' }, 'Photos des dégâts'), apercus, ajouter, choixPhoto),
    total, msg,
    h('div', { class: 'boutons' }, envoyer, h('button', { type: 'button', class: 'secondary small-btn', onclick: fermer }, 'Annuler')));
}

const NOMS = { tablette: 'tablette', chargeur: 'chargeur', cable: 'câble' };
const ELEMENTS = (els) => els.map((e) => NOMS[e] || e).join(', ').replace(/^./, (x) => x.toUpperCase());

function etat(k) {
  const msgClient = k.contestation ? h('p', { class: 'casse-citation' }, `« ${k.contestation} »`) : null;
  const par = k.contesteePar === 'client' ? 'par le client, avec le lien de l\'e-mail' : k.contesteePar ? `noté par ${k.contesteePar}` : '';
  switch (k.statut) {
    case 'envoi': return [h('p', {}, k.actions.includes('annuler')
      ? 'L\'e-mail au client n\'a pas été confirmé : rien ne sera prélevé. Annulez, puis recommencez.' : 'E-mail au client en cours d\'envoi…')];
    case 'annoncee':
      if (k.bloque === 'mail') return [h('p', {}, h('strong', {}, 'L\'e-mail avec les photos n\'est pas arrivé : rien ne sera prélevé tout seul.'), ' Joignez le client, puis « Annuler la casse » et recommencez avec la bonne adresse.')];
      if (k.bloque === 'deuil') return [h('p', {}, h('strong', {}, 'Après un décès, rien n\'est prélevé tout seul.'), ` À vous de décider à partir du ${jourLong(k.prelevementLe)}.`)];
      return [h('p', {}, h('strong', {}, `Prélèvement le ${jourLong(k.prelevementLe)}`), `, sauf si le client conteste d'ici là. E-mail avec les photos envoyé le ${jour(k.annonceeLe)}.`)];
    case 'contestee': return [h('p', {}, h('strong', {}, 'Contestée : rien ne sera prélevé tout seul.'), ` Le ${jour(k.contesteeLe)}${par ? `, ${par}` : ''}. Appelez le client avant de décider.`), k.prelevementLe > Date.now() ? h('p', {}, `« Prélever quand même » possible à partir du ${jourLong(k.prelevementLe)}.`) : null, msgClient];
    case 'prelevee': return [h('p', {}, h('strong', {}, `Prélevée le ${jour(k.preleveeLe)}`), k.enAttenteBanque ? ' (en attente de la banque).' : '.'),
      k.contesteeLe ? h('p', {}, `Contestée après le prélèvement, le ${jour(k.contesteeLe)}${par ? `, ${par}` : ''}.`) : null, k.contesteeLe ? msgClient : null];
    case 'echec': return [h('p', {}, h('strong', {}, 'Non prélevée.'), ` La banque n'a pas accepté (${k.erreur || 'refus'}). Voyez avec le client.`)];
    case 'remboursee': return [h('p', {}, h('strong', {}, `Remboursée le ${jour(k.rembourseeLe)}.`), ' Le client a reçu un e-mail.')];
    default: return [];
  }
}

// Les gestes de l'admin : chacun dit ce qu'il fait et à qui avant de partir.
const GESTES = {
  contestee: { libelle: 'Le client conteste', classe: 'secondary', async faire(c) {
    const texte = await saisir('Le client n\'est pas d\'accord (réponse à l\'e-mail, appel) ?\n\nRien ne sera prélevé tout seul. Ce qu\'il dit (facultatif) :', '', { oui: 'Noter la contestation' });
    if (texte == null) return null;
    await patienter('Contestation notée…', () => appeler('gestionCasse', { action: 'contestee', commande: c.id, message: texte.trim() }));
    return 'Contestation notée : rien ne sera prélevé tout seul.';
  } },
  prelever: { libelle: (k) => (k.statut === 'echec' ? 'Prélever à nouveau' : 'Prélever quand même'), classe: 'secondary', async faire(c, k) {
    if (!await demander(`Prélever ${euros(k.montant)} maintenant ?\n\n${c.nom || c.email} reçoit un e-mail qui le dit.`, { oui: `Prélever ${euros(k.montant)}`, danger: true })) return null;
    await patienter('Prélèvement…', () => appeler('gestionCasse', { action: 'prelever', commande: c.id }));
    return `${euros(k.montant)} prélevés. Le client a reçu un e-mail.`;
  } },
  annuler: { libelle: 'Annuler la casse', classe: 'secondary', async faire(c, k) {
    if (!await demander(k.statut === 'envoi' ? 'Annuler cette casse ?\n\nRien n\'a été annoncé au client.'
      : `Annuler la casse ?\n\n${c.nom || c.email} reçoit un e-mail : **rien ne sera prélevé**.`, { oui: 'Annuler la casse', non: 'Garder' })) return null;
    await patienter('Annulation…', () => appeler('gestionCasse', { action: 'annuler', commande: c.id }));
    return k.statut === 'envoi' ? 'Casse annulée.' : 'Casse annulée : le client a reçu un e-mail, rien ne sera prélevé.';
  } },
  rembourser: { libelle: 'Rembourser', classe: 'secondary', async faire(c, k) {
    if (!await demander(`Rembourser ${euros(k.montant)} à ${c.nom || c.email} ?\n\nIl reçoit un e-mail. L'argent revient sur son compte sous 5 à 10 jours.`, { oui: `Rembourser ${euros(k.montant)}`, danger: true })) return null;
    await patienter('Remboursement…', () => appeler('gestionCasse', { action: 'rembourser', commande: c.id }));
    return `${euros(k.montant)} remboursés. Le client a reçu un e-mail.`;
  } },
  garder: { libelle: 'Garder le prélèvement', classe: 'secondary', async faire(c) {
    if (!await demander('Garder le prélèvement ?\n\nLa ligne « À faire » s\'en va. Rien n\'est envoyé au client.', { oui: 'Garder' })) return null;
    await patienter('Enregistrement…', () => appeler('gestionCasse', { action: 'garder', commande: c.id }));
    return 'Prélèvement gardé.';
  } },
};

// Bloc « Casse » de la page commande, ou null. fini(texte) : annonce en haut de la page, puis relecture.
export function blocCasse(c, fini) {
  // Colis reçu mais élément manquant pas payé (24/12) : la casse se facture aussi.
  const rendue = c.restitution && (c.restitution.statut === 'rendue' || (c.restitution.statut === 'echec' && c.restitution.recueLe));
  const k = c.casse;
  if (c.offerte || (!rendue && !k)) return null;
  const nouvelle = !k || k.statut === 'annulee';
  // Code promo à 100 % pour toujours : rien n'est jamais facturé, comme une commande offerte.
  if (nouvelle && (!rendue || c.materielOffert)) return null;
  const carte = h('div', { class: 'card bloc-casse no-print' });
  if (nouvelle) {
    const ouvrir = h('button', { type: 'button', class: 'secondary small-btn' }, 'Facturer la casse');
    const tete = h('div', { class: 'casse-tete' },
      h('p', {}, h('strong', {}, 'Matériel revenu abîmé ?'), k ? ` Casse annulée le ${jour(k.annuleeLe)}.` : ' Facturez la casse : le client est prévenu avant.'), ouvrir);
    const montrer = () => {
      tete.hidden = true;
      const form = formulaire(c, fini, () => { form.remove(); tete.hidden = false; });
      carte.append(h('h2', {}, 'Facturer la casse'), form);
      form.querySelector('input:not([disabled])')?.focus();
    };
    ouvrir.addEventListener('click', montrer);
    carte.append(tete);
    if (aOuvrir === c.id) { aOuvrir = null; requestAnimationFrame(() => { montrer(); carte.scrollIntoView({ block: 'start', behavior: 'smooth' }); }); }
    return carte;
  }
  const actions = (k.actions || []).filter((a) => GESTES[a]).map((a) => {
    const g = GESTES[a];
    const b = h('button', { type: 'button', class: `${g.classe} small-btn` }, typeof g.libelle === 'function' ? g.libelle(k) : g.libelle);
    b.addEventListener('click', async () => {
      if (b.disabled) return;
      b.disabled = true;
      try {
        const texte = await g.faire(c, k);
        if (texte) await fini(texte);
      } catch (e) {
        prevenir(messageErreur(e));
      }
      b.disabled = false;
    });
    return b;
  });
  carte.append(
    h('h2', {}, `Casse : ${euros(k.montant)}`),
    h('p', { class: 'casse-quoi' }, h('strong', {}, `${ELEMENTS(k.elements || ['tablette'])} : `), (k.cas || []).map((x) => (TEXTE_CAS[x] || x).toLowerCase()).join(' ; ')),
    k.photos && k.photos.length ? h('div', { class: 'decl-photos' }, ...k.photos.map((p, i) => vignette(c.id, p, i))) : null,
    ...etat(k),
    actions.length ? h('div', { class: 'boutons' }, ...actions) : null);
  return carte;
}
