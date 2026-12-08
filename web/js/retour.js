// Aucun bouton sans retour (Tanguy, 30/10 : « l'utilisateur doit toujours savoir si ça charge, si le bouton a été
// appuyé »). Chargé avant tout le reste de l'app et de l'admin : tout bouton dont l'action prend du temps (appel au
// serveur, envoi…) montre une petite roue à la place de son texte et ne se touche plus, jusqu'à la fin de l'action.
// Une seule règle pour toute l'app, même pour un bouton ajouté plus tard. L'action garde son message de fin
// (réussite ou erreur) ; un bouton qui gère déjà son attente (aria-busy, « Un instant… ») est laissé tel quel.
// Tant que l'action dure, les clics suivants sur le même bouton sont ignorés : un double clic n'appelle rien deux fois.
// Vérifié par la galerie : node galerie.js --boutons (outils/galerie/boutons.js).

const ATTENTE = 120; // ms : une action plus rapide ne fait pas clignoter de roue
const MAX = 60_000; // une action qui ne finit jamais (caméra ouverte…) ne bloque pas le bouton pour toujours

const style = document.createElement('style');
style.textContent = '[data-retour]{position:relative;pointer-events:none;color:transparent !important}'
  + '[data-retour] *{visibility:hidden}'
  // Grisé par son action : la roue se lit sur le bouton à sa pleine couleur, pas sur un bouton pâle.
  + '[data-retour]:disabled{opacity:1 !important}'
  + '[data-retour]::after{content:"";position:absolute;inset:0;margin:auto;width:18px;height:18px;box-sizing:border-box;border-radius:50%;'
  + 'border:2.5px solid color-mix(in srgb,var(--retour,#4f46e5) 28%,transparent);border-top-color:var(--retour,#4f46e5);animation:retour-roue .8s linear infinite}'
  + '@keyframes retour-roue{to{transform:rotate(360deg)}}'
  + '@media (prefers-reduced-motion:reduce){[data-retour]::after{animation-duration:2.4s}}';
document.head.append(style);

// Un bouton dont l'action est en cours ne se touche plus : le 2e clic d'un double clic (avant même la roue, qui attend
// 120 ms) est ignoré, pour qu'aucune action ne parte deux fois (Tanguy, 30/10 ; vérifié par node galerie.js --double).
const occupes = new WeakMap(); // bouton → événement qui l'a occupé

// Une fenêtre est ouverte (confirmation, choix) : c'est elle, le retour ; la roue attend qu'elle se ferme.
const fenetreOuverte = () => Boolean(document.querySelector('.dialog-back:not(.closing), dialog[open]'));

function boutonDe(e, ecouteur) {
  if (e.type === 'submit') return e.submitter || e.target.querySelector?.('button[type=submit], button:not([type])') || null;
  const b = e.target?.closest?.('button, [role=button], input[type=submit], input[type=button]');
  return b && (ecouteur === b || ecouteur?.contains?.(b) || ecouteur === document || ecouteur === window) ? b : null;
}

function occuper(b, promesse, evenement) {
  if (occupes.has(b)) return;
  occupes.set(b, evenement);
  let fini = false;
  let pose = false;
  // Un bouton que son action grise sans rien montrer d'autre (même texte, pas de roue à elle) reçoit la roue lui
  // aussi (Tanguy, 08/12 : « Recevoir le lien » restait pâle plusieurs secondes, sans rien qui tourne ; avant, tout
  // bouton grisé était compté comme « gère déjà son attente »). Seuls un texte changé (« Un instant… »), aria-busy
  // ou la classe « charge » disent que l'action montre déjà son attente.
  const gereDeja = () => b.getAttribute('aria-busy') === 'true' || b.classList.contains('charge');
  const texte = b.textContent;
  const poser = () => {
    if (fini || pose || !b.isConnected || b.hidden || !b.getClientRects().length || fenetreOuverte()) return;
    // L'action a changé le bouton elle-même (texte, état) : elle montre déjà quelque chose.
    if (gereDeja() || b.textContent !== texte) return;
    b.style.setProperty('--retour', getComputedStyle(b).color);
    b.dataset.retour = '';
    b.setAttribute('aria-busy', 'true');
    pose = true;
  };
  const enlever = () => {
    if (!pose) return;
    delete b.dataset.retour;
    b.removeAttribute('aria-busy');
    b.style.removeProperty('--retour');
    pose = false;
  };
  const suivi = setInterval(() => { if (fenetreOuverte()) enlever(); else poser(); }, 150);
  const debut = setTimeout(poser, ATTENTE);
  const fin = () => { fini = true; occupes.delete(b); clearInterval(suivi); clearTimeout(debut); clearTimeout(limite); enlever(); };
  // La roue tournait encore au bout d'une minute : on ne la retire pas sans un mot.
  const limite = setTimeout(() => { const tournait = pose; fin(); if (tournait) dire(b, null); }, MAX);
  promesse.then(fin, (err) => { fin(); dire(b, err); });
}

// Tout toucher a un effet, échec compris (Tanguy, 04/12). Avant, une action qui échouait sans avoir prévu son propre
// message (erreur inattendue du serveur, de la base, du téléphone) retirait la roue et ne disait rien, et l'erreur
// n'était notée nulle part. Maintenant : un mot simple à l'écran, sauf si l'action a déjà ouvert sa propre fenêtre,
// et l'erreur part dans la boîte noire. err vide : l'action n'a pas fini au bout d'une minute.
let motEnCours = false;
// Pour une action lancée sans être attendue par son écouteur (message qui part pendant qu'on écrit le suivant…) :
// window.__papoteEchec(bouton, erreur) dit le même mot.
window.__papoteEchec = (b, err) => dire(b || document.body, err);
function dire(b, err) {
  if (err && (err.name === 'AbortError' || err.code === 'auth/popup-closed-by-user' || err.code === 'auth/cancelled-popup-request')) return;
  const nom = b.id || (b.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30);
  if (err) console.error('Action échouée', nom, err);
  try { window.__papoteNoter?.(`bouton ${nom} : ${err ? `${err.code || err.name || ''} ${err.message || err}` : 'pas fini après 60 s'}`); } catch (e) { /* rien */ }
  if (motEnCours || fenetreOuverte()) return;
  motEnCours = true;
  const admin = /admin|gestion/.test(location.pathname);
  const texte = err
    ? 'L\'action n\'a pas pu se faire. Vérifiez la connexion, puis réessayez.'
    : 'C\'est plus long que prévu. Vérifiez la connexion, puis réessayez.';
  (admin
    ? import('./dialogue.js').then((m) => m.prevenir(err ? `${texte} (${err.message || err})` : texte))
    : import('./ui.js').then((m) => m.notice(texte))
  ).catch(() => {}).then(() => { motEnCours = false; });
}

// Tous les écouteurs « click » et « submit » : si l'action rend une promesse (fonction async), le bouton touché
// montre l'attente. Les autres écouteurs ne changent pas.
const proto = EventTarget.prototype;
const ajouter = proto.addEventListener;
const retirer = proto.removeEventListener;
const enveloppes = new WeakMap();
proto.addEventListener = function (type, ecouteur, options) {
  if ((type !== 'click' && type !== 'submit') || typeof ecouteur !== 'function') return ajouter.call(this, type, ecouteur, options);
  let env = enveloppes.get(ecouteur);
  if (!env) {
    env = function (e) {
      const b = boutonDe(e, this);
      // Un envoi par requestSubmit() (message rapide) n'a pas de bouton touché : il n'est jamais bloqué.
      const enCours = b && (e.type !== 'submit' || e.submitter) && occupes.get(b);
      if (enCours && enCours !== e) { e.preventDefault(); e.stopImmediatePropagation(); return undefined; }
      const r = ecouteur.apply(this, arguments);
      if (b && r && typeof r.then === 'function') occuper(b, r, e);
      return r;
    };
    enveloppes.set(ecouteur, env);
  }
  return ajouter.call(this, type, env, options);
};
proto.removeEventListener = function (type, ecouteur, options) {
  const env = (type === 'click' || type === 'submit') && typeof ecouteur === 'function' ? enveloppes.get(ecouteur) : null;
  return retirer.call(this, type, env || ecouteur, options);
};
