// Client qui ne paie plus et ne répond plus (functions/reclamation.js ; Tanguy 29 et 30/12 : « avec toi je le fais en 2 clics »).
// Sur la fiche du client : la somme à réclamer, puis les étapes dans l'ordre (appeler, lettre recommandée, plainte, tribunal).
// Les papiers sont prêts, Tanguy les envoie lui-même et le note ici. Rien ne part de l'admin.
import { appeler, messageErreur } from './gestion-api.js';
import { annoncer, boutonCharge, choisirDates, choisirReponse, demander, modifierDansFenetre, prevenir } from './dialogue.js';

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

const euros = (c) => (c / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: c % 100 ? 2 : 0 });
const jour = (ms) => new Date(ms).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }).replace(/^1 /, '1er ').replace(' ', '\u00a0');
const jourAn = (ms) => new Date(ms).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/^1 /, '1er ').replace(/ /g, '\u00a0');
const isoJour = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const tel = (t) => { const n = String(t || '').replace(/[^\d+]/g, '').replace(/^\+33/, '0'); return /^0\d{9}$/.test(n) ? n.replace(/(\d\d)(?=\d)/g, '$1\u00a0') : String(t || ''); };
const RESULTATS = { signee: 'Signée', 'non-reclamee': 'Pas retirée à la poste', inconnu: 'Inconnu à cette adresse' };

/** La commande est-elle en réclamation (à montrer sur la fiche du client) ? */
export const enReclamation = (c) => !!(c && c.reclamation && !c.reclamation.ferme);

/**
 * Les blocs de la réclamation : { chiffres, corps, menu() }. chiffres remplace les trois grands chiffres de la fiche.
 * surChange : la fiche se redessine (réclamation fermée).
 */
export function blocsReclamation(commande, { surChange = () => {} } = {}) {
  const chiffres = h('div', { class: 'fg-chiffres rec-chiffres' }, h('div', { class: 'fg-chiffre rouge' }, h('b', {}, '…'), h('span', {}, 'à réclamer')));
  const corps = h('div', { class: 'rec-corps' });
  let d = null;
  const demanderServeur = (data) => appeler('gestionReclamation', { commande, ...data });

  // Enregistre un geste et redessine. Rend true si c'est fait.
  async function noter(data, bouton = null) {
    if (bouton) { if (bouton.disabled) return false; bouton.disabled = true; boutonCharge(bouton, true); }
    try {
      d = await demanderServeur({ action: 'noter', ...data });
      dessiner();
      return true;
    } catch (e) {
      prevenir(messageErreur(e));
      return false;
    } finally {
      if (bouton) { bouton.disabled = false; boutonCharge(bouton, false); }
    }
  }

  async function ouvrirPapier(quoi, bouton) {
    if (bouton.disabled) return;
    bouton.disabled = true;
    boutonCharge(bouton, true);
    try {
      const r = await demanderServeur({ action: 'document', quoi });
      const octets = Uint8Array.from(atob(r.contenu), (x) => x.charCodeAt(0));
      const { voirDocument } = await import('./visionneuse.js');
      voirDocument({ nom: r.nom, type: r.type, octets });
    } catch (e) {
      prevenir(messageErreur(e));
    } finally {
      bouton.disabled = false;
      boutonCharge(bouton, false);
    }
  }

  const nomComplet = () => [d.adresse.prenom, d.adresse.nom].filter(Boolean).join(' ') || d.nom;
  const modifierAdresse = () => modifierDansFenetre('Adresse du client', [
    ['prenom', 'Prénom'], ['nom', 'Nom'], ['ligne1', 'Adresse'], ['ligne2', 'Complément'], ['cp', 'Code postal', 'numeric'], ['ville', 'Ville'],
  ].map(([nom, libelle, mode]) => ({ nom, libelle, valeur: d.adresse[nom], mode })), (v) => noter({ quoi: 'adresse', adresse: v }));

  async function noterAppel(qui, nom) {
    const resultat = await choisirReponse(`Appel à ${nom}`, 'Quelqu\'un a répondu ?', [
      { libelle: 'Oui', valeur: 'joint', principal: true }, { libelle: 'Pas de réponse', valeur: 'sans-reponse' }]);
    if (resultat) await noter({ quoi: 'appel', qui, resultat });
  }

  async function noterResultat() {
    const resultat = await choisirReponse('Lettre recommandée', 'Qu\'a donné la lettre ?', Object.entries(RESULTATS).map(([valeur, libelle]) => ({ valeur, libelle })));
    if (!resultat) return;
    let le = null;
    if (resultat === 'signee') {
      const r = await choisirDates('Signée quel jour ?', [{ nom: 'le', libelle: 'Date sur l\'avis de réception', valeur: isoJour(Date.now()), min: isoJour(d.lettre.le), max: isoJour(Date.now()) }], { oui: 'Enregistrer' });
      if (!r || !r.le) return;
      le = Math.min(new Date(`${r.le}T12:00:00`).getTime(), Date.now());
    }
    await noter({ quoi: 'resultat', resultat, ...(le ? { le } : {}) });
  }

  // La fenêtre d'un papier : ce qu'il dit, l'ouvrir, puis noter qu'il est parti.
  async function preparer(quoi) {
    if (!d.adresseComplete && !await modifierAdresse()) return;
    const lettre = quoi === 'lettre';
    const titre = { lettre: `Lettre à ${nomComplet()}`, plainte: 'Plainte pour la tablette', tribunal: 'Demande au tribunal' }[quoi];
    const champ = h('input', { type: 'text', class: 'feuille-champ', id: 'rec-champ', autocomplete: 'off', placeholder: lettre ? 'Facultatif' : 'Exemple : Privas' });
    if (!lettre) champ.value = d.villeTribunal || '';
    const garderVille = async () => {
      const ville = champ.value.trim();
      if (!ville) { champ.focus(); prevenir('Écrivez d\'abord la ville du tribunal.'); return false; }
      return ville === d.villeTribunal || noter({ quoi: 'tribunal-ville', ville });
    };
    const ouvrir = h('button', { type: 'button', class: 'secondary rec-ouvrir', onclick: async () => { if (lettre || await garderVille()) await ouvrirPapier(quoi, ouvrir); } },
      { lettre: 'Ouvrir la lettre (PDF)', plainte: 'Ouvrir la plainte (PDF)', tribunal: 'Ouvrir la demande (PDF)' }[quoi]);
    const non = h('button', { type: 'button', class: 'secondary' }, 'Annuler');
    const fait = h('button', { type: 'button', class: 'primary' }, 'Je l\'ai envoyée');
    const lignes = {
      lettre: [['À payer', euros(d.total)], d.siRendu != null ? ['Si la tablette revient', euros(d.siRendu)] : null, ['Délai', '15 jours']],
      plainte: [['Contre', nomComplet()], ['Coût', 'Gratuit'], ['Avant l\'envoi', 'Signer et joindre les pièces citées']],
      tribunal: [['À payer', euros(d.total)], ['À avancer', 'Environ 45 €'], ['Page 2', 'Cocher Madame ou Monsieur'], ['Page 4', 'Signer'], ['À joindre', 'Les pièces citées']],
    }[quoi].filter(Boolean);
    const feuille = h('dialog', { class: 'feuille-saisie rec-feuille', 'aria-label': titre }, h('h2', { class: 'feuille-titre' }, titre),
      h('div', { class: 'fg-lignes' }, lignes.map(([k, v]) => h('div', { class: 'fg-ligne' }, h('span', { class: 'fg-libelle' }, k), h('b', { class: 'fg-valeur' }, v)))),
      lettre ? ouvrir : null,
      h('label', { class: 'feuille-etiquette', for: 'rec-champ' }, h('span', {}, lettre ? 'N° du recommandé' : 'Ville du tribunal judiciaire'), h('span', { class: 'feuille-ligne' }, champ)),
      lettre ? null : ouvrir,
      h('a', { class: 'rec-lien', target: '_blank', rel: 'noopener', href: lettre ? 'https://www.laposte.fr/envoi-courrier-en-ligne' : 'https://www.justice.gouv.fr/annuaire' },
        lettre ? 'L\'envoyer sur laposte.fr' : 'Trouver le tribunal du client'),
      h('div', { class: 'feuille-boutons' }, non, fait));
    const fermer = () => { if (feuille.open) feuille.close(); };
    const adresse = location.hash;
    const surAdresse = () => { if (location.hash !== adresse) fermer(); };
    addEventListener('hashchange', surAdresse);
    feuille.addEventListener('close', () => { removeEventListener('hashchange', surAdresse); feuille.remove(); });
    non.addEventListener('click', fermer);
    fait.addEventListener('click', async () => {
      if (await noter({ quoi, ...(lettre ? { numero: champ.value.trim() } : {}) }, fait)) { fermer(); annoncer('Noté'); }
    });
    document.body.append(feuille);
    feuille.showModal();
    ouvrir.focus();
  }

  function etape(n, titre, detail, { fait = false, attend = false, bouton = null, texte = null, tout = null } = {}) {
    return h('li', { class: `rec-etape${fait ? ' fait' : ''}${attend ? ' attend' : ''}${n ? '' : ' suite'}` },
      h('span', { class: 'rec-rond', 'aria-hidden': 'true' }, fait ? '✓' : n || ''),
      h('div', { class: 'rec-texte' }, h('b', {}, titre), detail ? h('span', {}, detail) : null, texte ? h('q', {}, texte) : null), bouton || tout);
  }
  const bouton = (libelle, faire, principal = false) => h('button', { type: 'button', class: `${principal ? 'primary' : 'secondary'} rec-bouton`, onclick: faire }, libelle);

  function dessiner() {
    if (!d || !d.visible || d.ferme) { surChange(); return; }
    const prenom = d.adresse.prenom || d.nom;
    const appelsDe = (qui) => d.appels.filter((a) => a.qui === qui);
    const dernier = (qui) => appelsDe(qui).slice(-1)[0];
    const dit = (a) => `${jour(a.le)}, ${a.resultat === 'joint' ? 'a répondu' : 'pas de réponse'}`;
    const appele = dernier('payeur');
    const lien = (t) => h('a', { href: `tel:${String(t).replace(/[^\d+]/g, '')}` }, tel(t));
    const enAttente = d.suitesLe && Date.now() < d.suitesLe;
    const suitesOuvertes = d.suitesLe && !enAttente;
    const quand = d.suitesLe ? (enAttente ? `À partir du ${jour(d.suitesLe)}` : null) : '15 jours après la lettre';
    const refaire = d.lettre && d.lettre.resultat === 'inconnu';
    chiffres.replaceChildren(
      h('div', { class: 'fg-chiffre rouge' }, h('b', {}, euros(d.total)), h('span', {}, 'à réclamer')),
      h('div', { class: 'fg-chiffre' }, h('b', {}, d.gardee ? d.tablette || 'Tablette' : euros(d.totalMois)), h('span', {}, d.gardee ? 'jamais rendue' : 'de mois impayés')));
    const etapes = [
      etape('1', `Appeler ${prenom}`, appele ? dit(appele) : d.telephone ? lien(d.telephone) : 'Pas de numéro',
        { fait: !!appele, bouton: d.telephone && !d.lettre ? bouton(appele ? 'Rappelé' : 'Appel fait', () => noterAppel('payeur', prenom), !appele) : null }),
      // Les autres responsables : seulement tant que la lettre n'est pas partie et que le client n'a pas répondu ; jamais la dette.
      ...(appele && appele.resultat === 'sans-reponse' && !d.lettre ? d.responsables : []).map((r) => {
        const a = dernier(r.id);
        return etape(null, `Sinon, ${r.nom}`, a ? dit(a) : h('span', {}, 'Responsable aussi · ', lien(r.telephone)),
          { texte: a ? null : `On n'arrive pas à joindre ${prenom}. Vous pouvez lui demander de nous rappeler ?`, bouton: a ? null : bouton('Appel fait', () => noterAppel(r.id, r.nom)) });
      }),
      etape('2', 'Lettre recommandée', !d.lettre ? 'Environ 9 €' : d.lettre.resultat ? `${RESULTATS[d.lettre.resultat]}${d.lettre.resultat === 'signee' ? ` le ${jour(d.lettre.resultatLe)}` : ''}` : `Envoyée le ${jour(d.lettre.le)}`,
        { fait: !!d.lettre && !refaire, bouton: !d.lettre || refaire ? bouton(refaire ? 'Refaire' : 'Préparer', () => preparer('lettre'), !!appele) : !d.lettre.resultat ? bouton('Résultat', noterResultat) : null }),
      d.gardee || d.plainte ? etape('3', 'Plainte pour la tablette', d.plainte ? `Envoyée le ${jour(d.plainte.le)}` : quand || 'Gratuit',
        { fait: !!d.plainte, attend: !suitesOuvertes && !d.plainte, bouton: suitesOuvertes && !d.plainte ? bouton('Préparer', () => preparer('plainte'), true) : null }) : null,
      etape(d.gardee || d.plainte ? '4' : '3', 'Demande au tribunal', d.tribunal ? `Envoyée le ${jour(d.tribunal.le)}` : quand || `Environ 45 €${d.limiteLe ? `, avant le ${jourAn(d.limiteLe)}` : ''}`,
        { fait: !!d.tribunal, attend: !suitesOuvertes && !d.tribunal, bouton: suitesOuvertes && !d.tribunal ? bouton('Préparer', () => preparer('tribunal'), true) : null }),
    ].filter(Boolean);
    const a = d.adresse;
    const ou = [a.ligne1, a.ligne2, `${a.cp} ${a.ville}`.trim()].filter(Boolean).join(', ');
    corps.replaceChildren(...[
      h('ol', { class: 'rec-etapes' }, etapes),
      suitesOuvertes && !d.tribunal ? h('div', { class: 'rec-avis' },
        h('h3', {}, 'Le tribunal vaut le coup ?', h('span', { class: d.avis.oui ? 'bon' : 'mauvais' }, d.avis.oui ? 'Plutôt oui' : 'Plutôt non')),
        h('div', { class: 'fg-lignes' }, d.avis.lignes.map((l) => h('div', { class: 'fg-ligne' }, h('span', { class: 'fg-libelle' }, h('i', { class: `rec-point ${l.signe}`, 'aria-hidden': 'true' }), l.quoi), h('b', { class: 'fg-valeur' }, l.texte))))) : null,
      h('div', { class: 'fg-lignes' }, h('div', { class: 'fg-ligne rec-adresse' }, h('span', { class: 'fg-libelle' }, 'Adresse'),
        h('b', { class: `fg-valeur ${d.adresseComplete ? 'long' : 'manque'}` }, d.adresseComplete ? ou : 'À compléter'), h('button', { type: 'button', class: 'link', onclick: modifierAdresse }, 'Modifier'))),
    ].filter(Boolean));
  }

  async function lire() {
    try {
      d = await demanderServeur({ action: 'lire' });
      dessiner();
    } catch (e) {
      corps.replaceChildren(h('div', { class: 'card' }, h('p', {}, messageErreur(e)), h('button', { type: 'button', class: 'secondary', onclick: lire }, 'Réessayer')));
    }
  }
  lire();

  const fermer = async (motif, question, oui) => {
    if (await demander(question, { oui }) !== true) return;
    if (await noter({ quoi: 'fermer', motif })) annoncer('Réclamation terminée');
  };
  return {
    chiffres, corps,
    // Actions rares, dans le ⋮ de la fiche.
    menu: () => [
      { libelle: 'C\'est réglé', faire: () => fermer('regle', 'Tout est réglé ?\n\nLa réclamation s\'arrête. L\'argent reçu hors de Stripe se note dans Stripe.', 'C\'est réglé') },
      { libelle: 'Abandonner', faire: () => fermer('abandon', 'Abandonner cette réclamation ?\n\nPlus rien ne sera rappelé. Vous pourrez la reprendre.', 'Abandonner') },
      { libelle: 'Annuler la dernière étape', faire: async () => {
        if (!d || !(d.lettre || d.plainte || d.tribunal)) { prevenir('Aucun envoi n\'est noté.'); return; }
        if (await demander('Annuler le dernier envoi noté ?\n\nL\'étape redevient à faire.', { oui: 'Annuler l\'envoi', non: 'Garder' }) === true) await noter({ quoi: 'annuler' });
      } },
    ],
  };
}

/** Reprendre une réclamation fermée (⋮ de la fiche). */
export const reprendreReclamation = (commande) => appeler('gestionReclamation', { commande, action: 'noter', quoi: 'rouvrir' });
