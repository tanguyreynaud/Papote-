// Réglages > Automatique (Tanguy, 29/12 : « on comprend rien, ça devrait lister et pouvoir les activer ou non », puis
// « plus gros, moins de choses, plus lisible, moins de texte ») : trois boutons, une ligne par tâche, un interrupteur.
// L'heure et le détail sont dans la fenêtre d'une ligne. Un interrupteur ouvre toujours une fenêtre, jamais au toucher.
// Le serveur (functions/interrupteurs.js) donne la liste ; ici, seulement les mots.
import { confirmerEtFaire, prevenir } from './dialogue.js';
import { appeler, messageErreur } from './gestion-api.js';

// quand : première phrase de la fenêtre ; sans : ce qui se passe tant que c'est coupé ; vide : rien fait ces jours-ci ;
// date : le résultat est une date (« Lundi »), pas un nombre.
const MOTS = {
  courrier: { quand: 'Toutes les heures', sans: 'Les factures reçues resteront dans la boîte mail.', vide: 'Aucune' },
  depenses: { quand: 'Chaque nuit à 4 h', sans: 'Vos abonnements ne s\'ajouteront plus aux dépenses.', vide: 'Aucune' },
  factures: { quand: 'Chaque nuit à 4 h', sans: 'Un client remboursé n\'aura pas son avoir.', vide: 'Aucun' },
  materiel: { quand: 'Chaque matin à 9 h', sans: 'Le matériel pas rendu ou cassé ne sera plus prélevé.', vide: 'Aucun' },
  impayes: { quand: 'Pause après 7 jours, arrêt après 30 jours', sans: 'Une famille qui ne paie plus gardera Papote.', vide: 'Aucun' },
  livres: { quand: 'Le 1er du mois à 5 h', sans: 'Vous ne recevrez plus vos recettes et achats du mois.', vide: 'Aucun', date: true },
  attestations: { quand: 'Du 10 janvier au 31 mars', sans: 'Vos clients n\'auront pas leur attestation pour le crédit d\'impôt.', vide: 'Aucune' },
  recap: { quand: 'Le lundi à 8 h', sans: 'Vous ne recevrez plus le récap de la semaine.', vide: 'Aucun', date: true },
  photos: { quand: 'À un proche, après 7 jours sans rien recevoir', sans: 'Les proches ne seront plus relancés.', vide: 'Aucune' },
  anniversaires: { quand: 'Le jour même à 9 h', sans: 'Les proches ne seront plus prévenus.', vide: 'Aucun' },
  demarrage: { quand: 'Chaque matin à 10 h', sans: 'Les nouveaux clients ne seront plus aidés par e-mail.', vide: 'Aucun' },
  paniers: { quand: 'Un seul e-mail, le lendemain à 19 h', sans: 'Les commandes pas finies ne seront plus relancées.', vide: 'Aucune' },
  sepa: { quand: 'Chaque matin à 11 h', sans: 'Les clients par carte ne recevront plus la proposition.', vide: 'Aucun' },
  forfait: { quand: 'À 95 % du forfait', sans: 'La famille ne sera plus prévenue avant la coupure.', vide: 'Aucune' },
};
const NIVEAUX = [['argent', 'Argent'], ['messages', 'Messages'], ['securite', 'Sécurité']];

const LIGNES = 5;

const el = (tag, attrs = {}, ...enfants) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) e.setAttribute(k, v === true ? '' : v);
  e.append(...enfants.filter((x) => x != null));
  return e;
};

const jourParis = (ms) => new Date(ms).toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' });
const heureParis = (ms) => Number(new Date(ms).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', hour: 'numeric', hourCycle: 'h23' }).replace(/\D/g, ''));
export function dateCourte(ms, maintenant = Date.now()) {
  if (jourParis(ms) === jourParis(maintenant)) { const h = heureParis(ms); return h < 6 ? 'cette nuit' : h < 12 ? 'ce matin' : 'aujourd\'hui'; }
  if (jourParis(ms) === jourParis(maintenant - 864e5)) return 'hier';
  return new Date(ms).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'short' }).replace(/^1 /, '1er ');
}
const majuscule = (t) => t.charAt(0).toUpperCase() + t.slice(1);

// Deux ou trois mots à droite de la ligne.
export function resultatCourt(t, maintenant = Date.now()) {
  if (t.coupee) return 'Coupée';
  const r = t.resultat;
  if (!r) return 'Pas encore';
  if (r.erreur) return 'Erreur';
  const m = MOTS[t.id] || { vide: 'Aucun' };
  if (!r.dernier) return m.vide;
  return m.date ? majuscule(dateCourte(r.dernier.le, maintenant)) : `${r.dernier.n} ${dateCourte(r.dernier.le, maintenant)}`;
}
export function passageCourt(l, maintenant = Date.now()) {
  if (l.jour) return l.jour === jourParis(maintenant) ? 'Ce matin' : l.jour === jourParis(maintenant - 864e5) ? 'Hier' : l.jour.split('-').reverse().slice(0, 2).join('/');
  if (l.le == null) return 'Pas encore';
  const minutes = Math.max(0, Math.round((maintenant - l.le) / 60e3));
  return minutes < 60 ? `Il y a ${minutes} min` : majuscule(dateCourte(l.le, maintenant));
}

const euros = (c) => `${(c / 100).toLocaleString('fr-FR', { minimumFractionDigits: c % 100 ? 2 : 0 })} €`;

// racine : l'élément de la page ; relire() : relit les données de l'admin puis réaffiche.
export function creerTachesAdmin({ racine, relire }) {
  let choisi = null;
  let toutVoir = null; // la partie dont on a demandé toutes les lignes
  let vues = null;
  let erreursNuit = [];

  const agir = (action, id) => async () => { await appeler('gestionTache', { action, id }); await relire(); };
  // La fenêtre se ferme, la ligne a été redessinée : le clavier y revient.
  const retourA = (id) => racine.querySelector(`[data-tache="${id}"] [role="switch"], [data-tache="${id}"] button`)?.focus({ preventScroll: true });

  async function couper(t) {
    await confirmerEtFaire(`Couper cette tâche ?\n\n**${t.nom}.** ${MOTS[t.id]?.sans || ''}`, {
      oui: 'Couper', danger: true, enCours: 'Un instant…', fait: 'Tâche coupée', erreur: messageErreur, travail: agir('couper', t.id),
    });
    retourA(t.id);
  }

  // Prélèvements et impayés : ce qui va partir est montré avant (tout ce qui a attendu part au même passage).
  async function rallumer(t, bouton) {
    let suite = 'Elle repart à son heure habituelle.';
    let titre = 'Rallumer cette tâche ?';
    if (['materiel', 'impayes'].includes(t.id)) {
      bouton.setAttribute('aria-busy', 'true');
      let r;
      try { r = await appeler('gestionTache', { action: 'apercu', id: t.id }); } catch (e) { prevenir(messageErreur(e)); return; } finally { bouton.removeAttribute('aria-busy'); }
      const n = r.lignes.length;
      const s = n > 1 ? 's' : '';
      if (n) {
        titre = t.id === 'materiel' ? `${n} prélèvement${s} ${r.demain ? 'demain' : 'aujourd\'hui'} à 9 h` : `${n} famille${s} à arrêter`;
        suite = `${r.lignes.slice(0, 6).map((l) => `${l.nom} : **${l.montant != null ? euros(l.montant) : l.quoi}**`).join('\n')}${n > 6 ? `\net ${n - 6} de plus` : ''}`;
      } else suite = t.id === 'materiel' ? 'Aucun prélèvement en attente.' : 'Aucune famille en attente.';
    } else if (t.argent) suite = 'Ce qui manque sera fait au prochain passage, une seule fois.';
    await confirmerEtFaire(`${titre}\n\n${suite}`, {
      oui: 'Rallumer', enCours: 'Un instant…', fait: 'Tâche rallumée', erreur: messageErreur, travail: agir('rallumer', t.id),
    });
    retourA(t.id);
  }

  async function detail(t) {
    const m = MOTS[t.id] || {};
    const r = t.resultat;
    const texte = `${t.nom}\n\n${m.quand}.${t.coupee ? `\n**Coupée ${dateCourte(t.coupee.le)}.**` : r && r.erreur ? `\n**Erreur : ${r.erreur}**` : r && r.dernier ? `\nDernière fois : **${resultatCourt(t).replace(/^[A-Z]/, (c) => c.toLowerCase())}**.` : ''}`;
    if (!t.lancer || t.coupee) { await prevenir(texte); return; }
    await confirmerEtFaire(texte, { oui: 'Lancer', enCours: 'En cours…', fait: 'C\'est fait', erreur: messageErreur, travail: agir('lancer', t.id) });
    retourA(t.id);
  }

  async function detailSecurite(l) {
    const erreurs = l.ok || !['colis', 'paiements'].includes(l.id) ? [] : erreursNuit;
    const texte = `${l.nom}\n\n${l.ok ? 'Toujours en marche.' : erreurs.length ? `**${erreurs.slice(0, 4).join('\n')}**` : '**Pas passée comme prévu.** Voyez « État de Papote » sur l\'accueil.'}`;
    if (!l.lancer) { await prevenir(texte); return; }
    await confirmerEtFaire(texte, { oui: 'Lancer', enCours: 'En cours…', fait: 'C\'est fait', erreur: messageErreur, travail: agir('lancer', l.id) });
    retourA(l.id);
  }

  function ligneTache(t) {
    const allumee = !t.coupee;
    const nom = el('button', { type: 'button', class: 'ta-nom action-directe' }, t.nom);
    nom.addEventListener('click', () => detail(t));
    const bouton = el('button', { type: 'button', class: 'ta-inter action-directe', role: 'switch', 'aria-checked': String(allumee), 'aria-label': t.nom });
    bouton.addEventListener('click', () => (allumee ? couper(t) : rallumer(t, bouton)));
    return el('li', { 'data-tache': t.id, class: t.coupee ? 'ta-coupee' : t.resultat?.erreur ? 'ta-erreur' : null }, nom, el('span', { class: 'ta-fait' }, resultatCourt(t)), bouton);
  }
  function ligneSecurite(l) {
    const nom = el('button', { type: 'button', class: 'ta-nom action-directe' }, l.nom);
    nom.addEventListener('click', () => detailSecurite(l));
    return el('li', { 'data-tache': l.id, class: l.ok ? null : 'ta-erreur' }, nom, el('span', { class: 'ta-fait' }, l.ok ? passageCourt(l) : 'À regarder'),
      el('span', { class: 'ta-etat', role: 'img', 'aria-label': l.ok ? 'Tout va bien' : 'À regarder' }, l.ok ? '✓' : '!'));
  }

  // fondu : la liste change sous le doigt (autre partie, « Voir plus ») ; elle arrive en fondu (balayage --fluide, 01/01).
  function dessiner(fondu = false) {
    if (!vues) { racine.replaceChildren(el('p', { class: 'ta-vide' }, 'Liste indisponible pour l\'instant.')); return; }
    const listes = { argent: vues.taches.filter((t) => t.argent), messages: vues.taches.filter((t) => !t.argent), securite: vues.securite };
    const souci = (k) => listes[k].some((x) => (k === 'securite' ? !x.ok : !x.coupee && x.resultat?.erreur));
    // Venu de « À faire » : la partie qui a un souci s'ouvre d'elle-même.
    const ouvert = choisi || (NIVEAUX.find(([k]) => souci(k)) || NIVEAUX[0])[0];
    // 5 lignes au plus, puis « Voir plus » (Tanguy, 31/12). Une ligne coupée ou en souci n'est jamais cachée.
    const lignes = listes[ouvert];
    const aVoir = (x) => (ouvert === 'securite' ? !x.ok : x.coupee || x.resultat?.erreur);
    const montrees = toutVoir === ouvert ? lignes : lignes.filter((x, i) => i < LIGNES || aVoir(x));
    const reste = lignes.length - montrees.length;
    const plus = el('button', { type: 'button', class: 'secondary ta-plus' }, `Voir plus (${reste})`);
    plus.addEventListener('click', () => { toutVoir = ouvert; dessiner(true); racine.querySelectorAll('.ta-nom')[montrees.length]?.focus({ preventScroll: true }); });
    racine.replaceChildren(...[
      el('div', { class: 'ta-parties', role: 'group', 'aria-label': 'Tâches automatiques' }, ...NIVEAUX.map(([k, nom]) => {
        const b = el('button', { type: 'button', class: 'ta-partie action-directe', 'aria-pressed': String(k === ouvert) }, nom,
          souci(k) ? el('span', { class: 'ta-point', role: 'img', 'aria-label': 'à regarder' }) : null);
        b.addEventListener('click', () => { choisi = k; toutVoir = null; dessiner(true); [...racine.querySelectorAll('.ta-partie')].find((x) => x.getAttribute('aria-pressed') === 'true')?.focus({ preventScroll: true }); });
        return b;
      })),
      el('ul', { class: fondu ? 'ta-liste arrive-tout' : 'ta-liste' }, ...montrees.map(ouvert === 'securite' ? ligneSecurite : ligneTache)),
      reste ? plus : null,
    ].filter(Boolean));
  }

  return {
    afficher(donnees) { vues = (donnees && donnees.taches) || null; erreursNuit = (donnees && donnees.automatique && donnees.automatique.erreurs) || []; dessiner(); },
  };
}
