// Clavier du téléphone ouvert : classe .clavier-ouvert sur <html> (famille.css cache alors la barre du bas et
// « Installer l'app »). Chargé par l'appli famille (famille.js) et l'admin (admin.js), qui ont tous deux cette barre :
// avant, l'admin n'avait pas la règle et la barre cachait les boutons au-dessus du clavier (galerie, 11/11).
//
// Clavier ouvert = un champ à remplir a la main ET la page a rétréci (interactive-widget=resizes-content).
// Le seul :focus ne suffit pas : refermé par le bouton retour d'Android, le clavier part mais le champ garde
// la main, et la barre du bas restait cachée (Tanguy, 11/11). Classe .clavier-ouvert sur <html> (famille.css).
//
// Le sens du téléphone (debout, couché) ne se lit PAS sur « plus large que haut » à chaque fois : un grand clavier
// (suggestions, barre des mots de passe) laisse une page plus large que haute sur un téléphone tenu debout
// (412 × 377 chez Tanguy, 09/12). L'appli croyait alors le téléphone couché, sans clavier, et remettait la barre
// du bas. Le clavier ne change que la hauteur : le sens n'est relu que lorsque la LARGEUR change (téléphone tourné).
const hauteurSansClavier = {};
// Téléphone tourné CLAVIER OUVERT (4e passe, 10/12) : couché avec le clavier puis remis debout, la page fait 412 × 377,
// encore « plus large que haute » : l'appli croyait le téléphone toujours couché, ne voyait plus le clavier et remettait
// la barre du bas par-dessus. Le vrai sens du téléphone (screen.orientation) ne dépend pas du clavier : il passe en
// premier ; la largeur et la hauteur de la page ne servent qu'aux navigateurs qui ne le donnent pas.
const sensDuTelephone = () => {
  const type = window.screen?.orientation?.type;
  if (type) return type.startsWith('landscape') ? 'paysage' : 'portrait';
  return innerWidth > innerHeight ? 'paysage' : 'portrait';
};
let largeurVue = innerWidth;
let sensVu = sensDuTelephone();
const CHAMP_A_CLAVIER = 'input:not([type=checkbox], [type=radio], [type=range], [type=file], [type=button], [type=submit]), textarea, [contenteditable=""], [contenteditable="true"]';
// iPhone (Safari, et tout navigateur d'iPhone) : le clavier passe PAR-DESSUS la page sans la raccourcir (innerHeight
// ne bouge pas, la balise interactive-widget est ignorée) ; seule la partie visible (visualViewport) rétrécit. Avant
// (3e passe clavier, 10/12), l'appli ne voyait donc jamais le clavier ouvert sur iPhone : la barre du bas restait, et
// une feuille du bas (« Envoyer une photo », un rappel…) restait collée au bas de la page, son « Envoyer » sous le
// clavier. La hauteur vraiment visible compte donc aussi (pas pendant un zoom à deux doigts, qui la réduit aussi).
// Classe .clavier-dessus quand le clavier est par-dessus la page : les feuilles et les fenêtres se posent sur la partie
// visible (--vue-haut, --vue-dessus), comme la fenêtre de l'assistant le fait déjà (chat-support.js, 07/12).
// Sur Android (la page rétrécit avec le clavier), partie visible = page : rien ne change.
const vueVisible = window.visualViewport || null;
function majClavier() {
  if (innerWidth !== largeurVue) { largeurVue = innerWidth; sensVu = sensDuTelephone(); }
  const sens = sensVu;
  hauteurSansClavier[sens] = Math.max(hauteurSansClavier[sens] || 0, innerHeight);
  const visible = vueVisible && vueVisible.scale < 1.05 ? Math.min(innerHeight, vueVisible.height) : innerHeight;
  const champ = document.activeElement && document.activeElement.matches && document.activeElement.matches(CHAMP_A_CLAVIER);
  const ouvert = !!champ && visible < hauteurSansClavier[sens] - 120;
  const racine = document.documentElement;
  racine.classList.toggle('clavier-ouvert', ouvert);
  if (ouvert) racine.classList.remove('clavier-vient');
  // Hauteur de l'écran sans clavier, pour les tailles qui ne doivent pas suivre la page qui rétrécit (aperçus de l'envoi).
  racine.style.setProperty('--haut-ecran', `${Math.round(hauteurSansClavier[sens])}px`);
  const dessus = ouvert && innerHeight - visible > 120;
  racine.classList.toggle('clavier-dessus', dessus);
  if (dessus) {
    racine.style.setProperty('--vue-haut', `${Math.round(visible)}px`);
    racine.style.setProperty('--vue-dessus', `${Math.max(0, Math.round(vueVisible.offsetTop))}px`);
  } else if (racine.style.getPropertyValue('--vue-haut')) {
    racine.style.removeProperty('--vue-haut');
    racine.style.removeProperty('--vue-dessus');
  }
}
for (const evenement of ['resize', 'focusin', 'focusout']) addEventListener(evenement, () => setTimeout(majClavier, 0));
// Rebond (Tanguy, 11/12, légende d'une vidéo) : l'aperçu ne rapetissait qu'une fois la page rétrécie par le clavier, après
// que le navigateur avait déjà remonté le champ : la page sautait deux fois. Au toucher d'un champ sur écran tactile,
// .clavier-vient annonce le clavier tout de suite (l'aperçu rapetisse en douceur pendant que le clavier monte) ;
// elle part dès que le clavier est vu, ou après 1,5 s s'il n'est jamais venu.
let clavierVientFin = null;
addEventListener('focusin', (e) => {
  if (!e.target?.matches?.(CHAMP_A_CLAVIER) || !matchMedia('(hover: none) and (pointer: coarse)').matches) return;
  if (document.documentElement.classList.contains('clavier-ouvert')) return;
  document.documentElement.classList.add('clavier-vient');
  clearTimeout(clavierVientFin);
  clavierVientFin = setTimeout(() => document.documentElement.classList.remove('clavier-vient'), 1500);
});
// Le champ quitté par un toucher (la croix, « Envoyer ») : l'aperçu ne reprend sa taille qu'après ce toucher. Sinon la
// feuille bougeait entre le doigt posé et le doigt levé, et le toucher tombait à côté (croix sans effet).
addEventListener('focusout', () => {
  clearTimeout(clavierVientFin);
  if (!document.documentElement.classList.contains('clavier-vient')) return;
  clavierVientFin = setTimeout(() => document.documentElement.classList.remove('clavier-vient'), 400);
});
if (vueVisible) for (const evenement of ['resize', 'scroll']) vueVisible.addEventListener(evenement, () => setTimeout(majClavier, 0));
majClavier();

// Jamais de clavier qui s'ouvre tout seul (Tanguy, 07/12 : « Rappel ouvre direct le clavier, il faut éviter, ça fait
// agressif ; s'il veut écrire il clique sur l'endroit qu'il a envie, on n'ouvre rien directement »). Sur un écran
// tactile, l'appli et l'admin ne donnent plus la main d'office à un champ à remplir (« Modifier », une fenêtre qui
// s'ouvre, un message d'erreur, une réponse de l'assistant) : le clavier ne s'ouvre que sous le doigt de la personne.
// Une règle pour tout le code, même celui écrit plus tard. Le clavier déjà ouvert (on écrit dans un champ) : passer
// au champ suivant reste permis, il ne surgit pas. Sur ordinateur, rien ne change (pas de clavier qui surgit).
const tactile = () => matchMedia('(hover: none) and (pointer: coarse)').matches;
const clavierDejaOuvert = () => !!document.activeElement?.matches?.(CHAMP_A_CLAVIER);
// Le champ refusé est quand même montré, comme l'aurait fait la prise de main (message d'erreur juste dessous, champ à
// remplir) : la page l'amène au milieu de l'écran, sans clavier.
const sansClavierToutSeul = (natif) => function garde(...args) {
  if (tactile() && this.matches?.(CHAMP_A_CLAVIER) && !this.readOnly && !clavierDejaOuvert()) {
    if (!args[0]?.preventScroll && this.getClientRects().length) {
      const r = this.getBoundingClientRect();
      if (r.top < 0 || r.bottom > innerHeight) this.scrollIntoView({ block: 'center' });
    }
    return undefined;
  }
  return natif.apply(this, args);
};
HTMLElement.prototype.focus = sansClavierToutSeul(HTMLElement.prototype.focus);
HTMLInputElement.prototype.select = sansClavierToutSeul(HTMLInputElement.prototype.select);
HTMLTextAreaElement.prototype.select = sansClavierToutSeul(HTMLTextAreaElement.prototype.select);

// Les fenêtres de l'admin (<dialog>) : en s'ouvrant, le navigateur donne lui-même la main à leur premier champ, sans
// passer par focus() : le clavier surgissait quand même (relecture du 07/12). Sur écran tactile, la main va à la
// fenêtre elle-même ; le champ attend le doigt. Un lecteur d'écran annonce toujours la fenêtre à son ouverture.
if (window.HTMLDialogElement) {
  const ouvrirNatif = HTMLDialogElement.prototype.showModal;
  HTMLDialogElement.prototype.showModal = function ouvrirSansClavier(...args) {
    if (!tactile() || clavierDejaOuvert()) return ouvrirNatif.apply(this, args);
    const pose = !this.hasAttribute('autofocus');
    if (pose) this.setAttribute('autofocus', '');
    try { return ouvrirNatif.apply(this, args); } finally {
      if (pose) this.removeAttribute('autofocus');
      // Navigateur plus ancien, qui ne connaît pas « autofocus » sur la fenêtre : le champ rend la main aussitôt.
      const a = document.activeElement;
      if (a && a !== this && this.contains(a) && a.matches(CHAMP_A_CLAVIER)) {
        a.blur();
        if (!this.hasAttribute('tabindex')) this.tabIndex = -1;
        this.focus({ preventScroll: true });
      }
    }
  };
}

// Le clavier se range tout seul après un envoi ou une validation (Tanguy, 07/12 : « le clavier doit se ranger tout seul
// quand on clique sur envoyer, il faut juste que ce soit logique ») : bouton d'envoi, bouton principal, touche Entrée
// d'un champ d'une ligne. On voit alors la réponse, le message parti ou l'erreur. Deux cas où il reste : le champ est
// encore vide (rien n'est parti, la personne va écrire), ou la main est passée à un autre champ (étape suivante).
const rangerClavier = (champ) => {
  // Vide ou non : regardé tout de suite, l'envoi vide souvent le champ (message parti).
  if (!tactile() || !champ?.matches?.(CHAMP_A_CLAVIER) || !String(champ.value ?? champ.textContent ?? '').trim()) return;
  setTimeout(() => { if (document.activeElement === champ) champ.blur(); }, 0);
};
// Le PREMIER toucher sur « Envoyer » envoie (Tanguy, 09/12, chat d'aide sur Chrome d'Android : « j'ai dû cliquer 2
// fois », le premier toucher n'avait fait que ranger le clavier). En touchant un bouton, le navigateur lui donne la
// main : le champ la perd, le clavier commence à partir et la page se remet en place sous le doigt, avant que le
// toucher soit compté. Clavier ouvert, le champ GARDE donc la main pendant le toucher d'un bouton d'envoi ou de
// validation : rien ne bouge, le toucher fait son action, et c'est seulement ensuite que le clavier se range
// (règle juste au-dessus). Vaut pour tout ce qui est dans la page, la fenêtre de l'assistant comprise.
// « Envoyer la demande » de la demande guidée du chat d'aide (chat-declaration.js) est un simple bouton : il n'était pas
// dans la liste, le champ « Dites-nous en quelques mots » perdait la main au toucher (7e passe clavier, 10/12).
const BOUTON_ENVOI = 'button.primary, button[type=submit], input[type=submit], button.ps-d-envoyer';
document.addEventListener('mousedown', (e) => {
  if (tactile() && clavierDejaOuvert() && e.target?.closest?.(BOUTON_ENVOI)) e.preventDefault();
}, true);
document.addEventListener('submit', () => rangerClavier(document.activeElement), true);
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing && e.target?.matches?.('input')) rangerClavier(e.target); }, true);
// Mot en cours de frappe (souligné par le clavier d'Android) quand on touche « Envoyer » : le champ garde la main
// (règle juste au-dessus), donc le mot n'est pas encore validé par le clavier. La page vide le champ (message parti),
// puis le clavier valide son mot en partant et le remet dans le champ vidé (claviers Samsung et certains Gboard) : on
// croit que rien n'est parti et l'on touche « Envoyer » une 2e fois (4e passe clavier, 10/12). Le mot est donc validé
// avant l'envoi : le clavier se range tout de suite (il se serait rangé juste après de toute façon).
let enFrappe = false;
document.addEventListener('compositionstart', () => { enFrappe = true; }, true);
document.addEventListener('compositionend', () => { enFrappe = false; }, true);
document.addEventListener('click', (e) => {
  if (!e.target?.closest?.(BOUTON_ENVOI)) return;
  const champ = document.activeElement;
  if (enFrappe && tactile() && champ?.matches?.(CHAMP_A_CLAVIER)) { enFrappe = false; champ.blur(); return; }
  rangerClavier(champ);
}, true);
