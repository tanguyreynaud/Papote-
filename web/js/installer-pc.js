// « Installer une tablette » dans Papote Admin (28/12, demande de Tanguy : « que papote admin lancé depuis mon PC fasse tout »).
// Un site ne peut pas parler à une tablette branchée en USB : le programme du PC (installation/installer-fenetre.ps1,
// branche de la tablette) fait le travail, Papote Admin l'ouvre et affiche sa page dans un cadre.
//   1. Papote Admin tire un port et un jeton au hasard, puis ouvre « papote-installer:<port>/<jeton> » ; Windows lance le
//      programme (adresse posée par l'icône du bureau « Installer une tablette », ouverte au moins une fois sur ce PC).
//   2. Le programme sert sa page sur http://localhost:<port>, que seul Papote Admin a le droit d'afficher.
//   3. La page dit où elle en est (postMessage) ; tous les boutons sont dans la page. Seul « Reprendre » (28/12) vient de Papote
//      Admin : il lui donne le n° de série de la tablette arrêtée, et le programme vérifie que c'est elle qui est branchée.
//   4. PC pas encore relié à Papote : la page envoie l'empreinte de sa clé, Papote Admin demande, puis la relie (28/12).
//      Demandé par une personne qui n'est pas responsable : il attend un accord (« À faire », Réglages › Personnes).
//   5. À chaque ouverture, Papote Admin donne à la page le laissez-passer de la personne connectée : ce qu'on peut faire sur
//      ce PC dépend d'elle, pas de celle qui l'a relié (Tanguy, 28/12).
//      Le PC n'a ainsi jamais la clé d'administration (functions/postes.js). Retirer un PC : Réglages, Personnes.
// PC neuf : « Préparer ce PC » (web/Preparer-ce-PC.bat) installe tout, sans rien taper (installation/preparer-pc.ps1).
// Le fichier téléchargé porte le port et le jeton de la page ouverte : une fois prêt, le PC s'ouvre dans ce cadre, qui l'attend.
// Chrome et Edge demandent une fois si Papote Admin peut joindre une application de ce PC : tant que cette question est à
// l'écran, le cadre ne finit pas de charger et ne doit pas être relancé (la question disparaîtrait).
const ATTENTE_AIDE = 12000; // rien ne vient : ce PC n'est sans doute pas encore prêt
const RELANCE = 1200;

// Installer une tablette ne se fait que sur le PC (Tanguy, 28/12) : ailleurs, les boutons n'existent pas.
export const surPc = () => /Windows NT/i.test(navigator.userAgent);

/** Adresse à ouvrir et page à afficher, pour un port entre 20000 et 45000 et un jeton de 32 caractères. */
export function nouvelleLiaison(hasard = (n) => crypto.getRandomValues(new Uint8Array(n))) {
  const o = hasard(18);
  const port = 20000 + ((o[0] * 256 + o[1]) % 25001);
  const jeton = [...o.slice(2)].map((x) => x.toString(16).padStart(2, '0')).join('');
  return { origine: `http://localhost:${port}`, lien: `papote-installer:${port}/${jeton}`, page: `http://localhost:${port}/?k=${jeton}` };
}

/** « Préparer ce PC » (web/Preparer-ce-PC.bat) avec l'adresse que la page attend. */
export const fichierPour = (bat, lien) => bat.replace('set "LIEN="', `set "LIEN=${lien}"`);

export function creerInstallationPc(fenetre, { demander, relier, ouvrir: laisserPasser, responsable = () => true, aVendre = async () => null, vendre = async () => {}, fini = () => {}, lancer = (lien) => { location.href = lien; } }) {
  const zone = fenetre.querySelector('.installer-pc-zone');
  const attente = fenetre.querySelector('.installer-pc-attente');
  const aide = fenetre.querySelector('.installer-pc-aide');
  const preparer = fenetre.querySelector('.installer-pc-preparer');
  const autorisation = fenetre.querySelector('.installer-pc-autorisation');
  let liaison = null;
  let cadre = null;
  let etat = null; // null (pas encore là), ouverte, accueil, en-cours, fin, perdu
  let minuteurs = [];
  let prete = null; // tablette qui vient d'être installée et peut être mise en vente
  let reprise = null; // tablette de « Reprendre » : { serie, nom, essai }

  const plusTard = (f, ms) => { minuteurs.push(setTimeout(f, ms)); };
  const arreterMinuteurs = () => { minuteurs.forEach(clearTimeout); minuteurs = []; };

  function retirer() {
    arreterMinuteurs();
    cadre?.remove();
    cadre = null; liaison = null; etat = null;
  }
  function commencer() {
    retirer();
    liaison = nouvelleLiaison();
    attente.hidden = false; aide.hidden = true; autorisation.hidden = true;
    lancer(liaison.lien);
    cadre = document.createElement('iframe');
    cadre.title = 'Installer une tablette';
    cadre.allow = 'local-network-access; loopback-network; local-network; clipboard-write';
    // Chargé sans que la page se présente : le programme n'est pas encore prêt, on redemande.
    cadre.addEventListener('load', () => { if (!etat) plusTard(charger, RELANCE); });
    zone.append(cadre);
    plusTard(charger, RELANCE);
    // Jamais ouvert dans ce navigateur : sans doute un PC neuf, l'aide vient plus vite.
    plusTard(expliquer, dejaOuvert() ? ATTENTE_AIDE : ATTENTE_AIDE / 3);
  }
  const dejaOuvert = () => { try { return localStorage.getItem('papote-pc-ouvert') === '1'; } catch { return true; } };
  // Le fichier « Préparer ce PC », avec l'adresse de cette page dedans. Pas pu le faire : le lien simple télécharge le
  // même fichier, il faudra juste toucher « Réessayer » à la fin.
  preparer?.addEventListener('click', async (e) => {
    if (!liaison) return;
    e.preventDefault();
    let adresse = preparer.href;
    try {
      const r = await fetch(preparer.href);
      if (!r.ok) throw new Error(r.status);
      adresse = URL.createObjectURL(new Blob([fichierPour(await r.text(), liaison.lien)], { type: 'application/octet-stream' }));
    } catch { /* lien simple */ }
    Object.assign(document.createElement('a'), { href: adresse, download: 'Preparer-ce-PC.bat' }).click();
  });
  function charger() { if (cadre && !etat) cadre.src = liaison.page; }
  async function expliquer() {
    if (etat) return;
    // « Bloquer » touché par erreur dans la question du navigateur : l'aide n'est pas la même.
    let bloque = false;
    for (const name of ['loopback-network', 'local-network-access']) {
      try { bloque = (await navigator.permissions.query({ name })).state === 'denied'; break; } catch { /* nom inconnu de ce navigateur */ }
    }
    if (etat || !cadre) return;
    aide.hidden = bloque;
    autorisation.hidden = !bloque;
  }

  async function direQui(empreinte) {
    if (!/^[0-9a-f]{64}$/.test(empreinte)) return;
    const pour = cadre;
    const { origine } = liaison;
    const { passe = null, raison = null } = await laisserPasser(empreinte);
    if (pour === cadre) cadre.contentWindow.postMessage({ papote: 'admin', passe, raison }, origine);
  }
  // Installation réussie : « Mettre en vente ? » sur la même page (Tanguy, 28/12). La page ne choisit pas la tablette : c'est
  // toujours celle que Papote Admin vient de vérifier ici.
  async function vente(etape, ref) {
    const pour = cadre;
    const { origine } = liaison;
    const dire = (m) => { if (pour === cadre) cadre.contentWindow.postMessage({ papote: 'admin', ...m }, origine); };
    if (etape === 'installee') {
      prete = null;
      const t = await aVendre(ref).catch(() => null);
      if (t && pour === cadre) { prete = t; dire({ vente: 'demander' }); }
      return;
    }
    const t = prete;
    prete = null;
    if (!t) return;
    try { await vendre(t); dire({ vente: 'vendue' }); } catch (e) { dire({ vente: 'refusee', raison: e.message }); }
  }
  // La page redemande au serveur toute seule : rien à lui répondre.
  let question = false;
  async function relierPc(empreinte, nom) {
    if (question || !/^[0-9a-f]{64}$/.test(empreinte)) return;
    question = true;
    try {
      if (await demander(`Relier ce PC à Papote ?\n\n« ${nom} » pourra installer des tablettes et les noter dans le stock.${responsable() ? '' : '\nUn responsable devra d\'abord l\'autoriser.'}`, { oui: responsable() ? 'Relier' : 'Demander' })) await relier(empreinte, nom);
    } finally { question = false; }
  }

  window.addEventListener('message', (e) => {
    if (!cadre || e.source !== cadre.contentWindow || e.origin !== liaison.origine || e.data?.papote !== 'installer') return;
    if (e.data.etat === 'qui') { direQui(String(e.data.empreinte)); return; }
    if (e.data.etat === 'relier') { relierPc(String(e.data.empreinte), String(e.data.nom || 'PC').slice(0, 40)); return; }
    if (e.data.etat === 'installee' || e.data.etat === 'vendre') { vente(e.data.etat, String(e.data.ref || '')); return; }
    etat = String(e.data.etat);
    try { localStorage.setItem('papote-pc-ouvert', '1'); } catch { /* navigation privée */ }
    arreterMinuteurs();
    attente.hidden = true; aide.hidden = true; autorisation.hidden = true;
    cadre.classList.add('prete');
    if (reprise && etat === 'ouverte') { cadre.contentWindow.postMessage({ papote: 'admin', reprendre: reprise }, liaison.origine); }
    if (etat === 'ferme') { retirer(); fenetre.close(); }
  });
  // Fermer pendant l'installation : on prévient. Ce qui est commencé finit sur le PC, jusqu'à la prochaine question.
  const fermer = async () => {
    if (etat === 'en-cours' && !await demander('Fermer l\'installation ?\n\nLa tablette n\'est pas encore prête. Tu pourras la reprendre dans « Stocks et envois ».', { oui: 'Fermer', non: 'Continuer', danger: true })) return;
    retirer();
    fenetre.close();
  };
  fenetre.querySelector('.fermer-pc').addEventListener('click', fermer);
  fenetre.addEventListener('cancel', (e) => { e.preventDefault(); fermer(); });
  fenetre.querySelectorAll('.installer-pc-reessayer').forEach((b) => b.addEventListener('click', commencer));
  // Fermée par autre chose pendant l'installation : elle revient, le cadre n'a pas été touché.
  fenetre.addEventListener('close', () => { if (cadre && etat === 'en-cours') fenetre.showModal(); });
  window.addEventListener('beforeunload', (e) => { if (etat === 'en-cours') e.preventDefault(); });

  fenetre.addEventListener('close', () => fini());

  // Aussi branché tel quel sur des boutons : sans n° de série (un évènement), c'est une nouvelle tablette.
  return function installer(tablette) {
    reprise = tablette?.serie ? { serie: tablette.serie, nom: tablette.nom, essai: tablette.essai === true } : null;
    if (!fenetre.open) fenetre.showModal();
    commencer();
  };
}

// « Branchez la tablette » (Tanguy 31/12, étape 1 de Préparer l'envoi) : le même programme du PC, ouvert en cachette,
// dit quelle tablette est branchée et quelle carte SIM est dedans (n° de série et ICCID, rien d'écrit). Toutes les 2 s
// tant que la zone est affichée : on peut changer de tablette ou de carte, puis rebrancher. quandLue reçoit
// { serie, iccid, carte, pin } ou { erreur } ('aucune', 'autoriser', 'plusieurs', 'adb', 'pc' : le PC ne répond pas).
// Essais et galerie : window.__lecteurTablette remplace le programme (même rappel).
export function lireTablette(zone, quandLue, { lancer = (lien) => { location.href = lien; } } = {}) {
  if (typeof window.__lecteurTablette === 'function') return window.__lecteurTablette(zone, quandLue);
  const liaison = nouvelleLiaison();
  const cadre = document.createElement('iframe');
  cadre.title = 'Lecture de la tablette branchée';
  cadre.className = 'lecteur-tablette';
  cadre.allow = 'local-network-access; loopback-network; local-network';
  cadre.setAttribute('aria-hidden', 'true');
  cadre.tabIndex = -1;
  let ouverte = false;
  let fin = false;
  const ecouter = (e) => {
    if (e.source !== cadre.contentWindow || e.origin !== liaison.origine || e.data?.papote !== 'installer') return;
    if (e.data.etat === 'ouverte' && !ouverte) { ouverte = true; demander(); }
    if (e.data.etat === 'lue') {
      const d = e.data;
      quandLue(d.erreur ? { erreur: String(d.erreur) } : { serie: String(d.serie || ''), iccid: String(d.iccid || ''), carte: d.carte === true, pin: d.pin === true });
    }
  };
  const demander = () => { if (!fin && ouverte) cadre.contentWindow.postMessage({ papote: 'admin', lire: true }, liaison.origine); };
  const arreter = () => { fin = true; clearInterval(tour); window.removeEventListener('message', ecouter); cadre.remove(); };
  window.addEventListener('message', ecouter);
  lancer(liaison.lien);
  document.body.append(cadre);
  let essais = 0;
  const tour = setInterval(() => {
    if (!zone.isConnected || !zone.closest('dialog[open]')) { arreter(); return; }
    if (ouverte) { demander(); return; }
    essais++;
    cadre.src = liaison.page; // le programme met une ou deux secondes à démarrer
    if (essais === Math.round(ATTENTE_AIDE / 2000)) quandLue({ erreur: 'pc' });
  }, 2000);
  return arreter;
}
