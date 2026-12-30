// Premier lancement : trois pages courtes pour un nouveau membre (une seule fois par téléphone). Chacune montre le vrai
// geste : le téléphone, puis la tablette qui reçoit (js/premiers-pas.js, Tanguy 29/12).
import { poserScene, poserTitre } from './premiers-pas.js';
const KEY = 'papote.guideVu';

// enRoute : famille préparée à la commande, tablette pas encore arrivée (A43) : rien n'est promis « tout de suite ».
const STEPS = [
  { scene: 'guide-photo', title: 'Envoyez une photo', text: (n, enRoute) => (enRoute ? `${n} la verra sur sa tablette dès son arrivée.` : `${n} la voit tout de suite sur sa tablette.`) },
  // La tablette ne répond pas aux messages (Tanguy, 2/12) : on ne promet que ce qu'elle fait, les lire.
  { scene: 'guide-message', title: 'Écrivez un message', text: (n, enRoute) => (enRoute ? 'Il s\'affichera en grand sur sa tablette.' : 'Il s\'affiche en grand sur sa tablette.') },
  { scene: 'guide-appel', title: 'Appelez en vidéo', text: (n, enRoute) => (enRoute ? 'La tablette sonnera, et vous voilà en grand sur son écran.' : 'La tablette sonne, et vous voilà en grand sur son écran.') },
];

// Déjà vu : les réglages de la tablette ont été la fenêtre de démarrage (une seule à la fois, V8 du 17/11).
export function guideVu() {
  try { localStorage.setItem(KEY, '1'); } catch (e) { /* rien */ }
}

function seen() {
  try { return localStorage.getItem(KEY) === '1'; } catch (e) { return true; }
}

export function showGuideOnce(name, { enRoute = false } = {}) {
  if (seen()) return;
  let i = 0;
  const back = document.createElement('div');
  back.className = 'guide-back pas pas-plein';
  back.setAttribute('role', 'dialog');
  back.setAttribute('aria-modal', 'true');
  back.setAttribute('aria-labelledby', 'guide-titre');
  back.innerHTML = `<button type="button" class="pas-retour" aria-label="Retour"><svg aria-hidden="true"><use href="#i-back"/></svg></button>
    <div class="pas-corps">
      <div class="pas-haut"><h1 id="guide-titre"></h1><p class="pas-phrase"></p></div>
      <div class="pas-scene"></div>
    </div>
    <div class="pas-pied deux">
      <div class="pas-points">${STEPS.map(() => '<span></span>').join('')}</div>
      <button type="button" class="secondary guide-skip">Passer</button>
      <button type="button" class="primary guide-next"></button>
    </div>`;
  const $ = (sel) => back.querySelector(sel);
  const bouger = !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const render = () => {
    const step = STEPS[i];
    const fin = i === STEPS.length - 1;
    poserTitre($('h1'), step.title);
    $('.pas-phrase').textContent = step.text(name, enRoute);
    poserScene($('.pas-scene'), step.scene);
    back.querySelectorAll('.pas-points span').forEach((d, k) => d.classList.toggle('on', k === i));
    $('.pas-retour').hidden = i === 0;
    // Dernière étape : « Passer » s'efface et « C'est parti » prend toute la largeur (Tanguy, 27/11 : seul à droite).
    $('.guide-next').textContent = fin ? "C'est parti" : 'Suivant';
    $('.guide-next').classList.toggle('seul', fin);
    $('.guide-skip').hidden = fin;
    if (bouger) $('.pas-corps').animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
  };
  const close = () => { guideVu(); back.remove(); };
  $('.guide-next').addEventListener('click', () => {
    if (i === STEPS.length - 1) close();
    else { i++; render(); }
  });
  $('.pas-retour').addEventListener('click', () => { i--; render(); });
  $('.guide-skip').addEventListener('click', close);
  document.body.append(back); // d'abord dans la page : la scène se mesure
  render();
}
