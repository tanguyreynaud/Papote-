// « C'est l'anniversaire de Mamie ! » (Tanguy, 30/12) : à la première ouverture de l'appli ce jour-là, une page pour
// l'appeler ou lui envoyer une photo. Une fois par an et par téléphone ; jamais pendant autre chose (famille.js).
import { poserScene, poserTitre, deQui } from './premiers-pas.js';

const CLE = 'papote.feteVue.';
const vue = (fid, annee) => { try { return localStorage.getItem(CLE + fid) === String(annee); } catch (e) { return true; } };

/** naissance : { day, month } ; vrai le jour même (un 29 février se fête le 28 les années sans 29, comme la tablette). */
export function estSaFete(naissance, jour = new Date()) {
  if (!Number.isInteger(naissance?.day) || !Number.isInteger(naissance?.month)) return false;
  const bissextile = new Date(jour.getFullYear(), 1, 29).getMonth() === 1;
  const d = naissance.month === 2 && naissance.day === 29 && !bissextile ? 28 : naissance.day;
  return jour.getMonth() + 1 === naissance.month && jour.getDate() === d;
}
export const feteAMontrer = (fid, naissance) => estSaFete(naissance) && !vue(fid, new Date().getFullYear());

export function montrerFete({ fid, nom, photo, photos, appeler, envoyer }) {
  try { localStorage.setItem(CLE + fid, String(new Date().getFullYear())); } catch (e) { /* rien */ }
  const page = document.createElement('div');
  page.className = 'guide-back pas pas-plein fete';
  page.setAttribute('role', 'dialog');
  page.setAttribute('aria-modal', 'true');
  page.setAttribute('aria-labelledby', 'fete-titre');
  // « Retour » du téléphone : la même chose que « Plus tard » (famille.js).
  page.innerHTML = `<div class="pas-corps">
      <div class="pas-haut"><h1 id="fete-titre" tabindex="-1"></h1></div>
      <div class="pas-scene"></div>
    </div>
    <div class="pas-pied">
      <button type="button" class="primary fete-appeler"></button>
      <button type="button" class="secondary fete-envoyer">Envoyer une photo</button>
      <button type="button" class="link fete-tard">Plus tard</button>
    </div>`;
  const $ = (sel) => page.querySelector(sel);
  const fermer = () => page.remove();
  document.body.append(page);
  poserTitre($('h1'), `C'est l'anniversaire ${deQui(nom)} !`, nom);
  $('.fete-appeler').textContent = `Appeler ${nom}`;
  $('.fete-appeler').hidden = !appeler;
  $('.fete-envoyer').classList.toggle('primary', !appeler);
  $('.fete-envoyer').classList.toggle('secondary', !!appeler);
  poserScene($('.pas-scene'), 'fete', { nom, photo, photos });
  $('h1').focus({ preventScroll: true });
  $('.fete-appeler').addEventListener('click', () => { fermer(); appeler(); });
  $('.fete-envoyer').addEventListener('click', () => { fermer(); envoyer(); });
  $('.fete-tard').addEventListener('click', fermer);
}
