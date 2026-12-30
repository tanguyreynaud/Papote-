// Premier lancement : une seule page pour un nouveau membre (une seule fois par téléphone), qui mène droit à l'envoi
// d'une première vraie photo. Les pages « Écrivez un message » et « Appelez en vidéo » sont parties (Tanguy, 30/12).
import { poserScene, poserTitre } from './premiers-pas.js';
const KEY = 'papote.guideVu';

// Déjà vu : les réglages de la tablette ont été la fenêtre de démarrage (une seule à la fois, V8 du 17/11).
export function guideVu() {
  try { localStorage.setItem(KEY, '1'); } catch (e) { /* rien */ }
}

function seen() {
  try { return localStorage.getItem(KEY) === '1'; } catch (e) { return true; }
}

/** envoyer : ouvre l'envoi d'une photo (« Choisir une photo »). */
export function showGuideOnce(name, envoyer) {
  if (seen()) return;
  const back = document.createElement('div');
  back.className = 'guide-back pas pas-plein';
  back.setAttribute('role', 'dialog');
  back.setAttribute('aria-modal', 'true');
  back.setAttribute('aria-labelledby', 'guide-titre');
  back.innerHTML = `<div class="pas-corps">
      <div class="pas-haut"><h1 id="guide-titre"></h1><p class="pas-phrase"></p></div>
      <div class="pas-scene"></div>
    </div>
    <div class="pas-pied">
      <button type="button" class="primary guide-photo">Choisir une photo</button>
      <button type="button" class="link guide-skip">Plus tard</button>
    </div>`;
  const $ = (sel) => back.querySelector(sel);
  const close = () => { guideVu(); back.remove(); };
  $('.guide-photo').addEventListener('click', () => { close(); envoyer(); });
  $('.guide-skip').addEventListener('click', close);
  document.body.append(back); // d'abord dans la page : la scène se mesure
  poserTitre($('h1'), 'Envoyez votre première photo');
  $('.pas-phrase').textContent = `${name} la voit tout de suite sur sa tablette.`;
  poserScene($('.pas-scene'), 'guide-photo');
}
