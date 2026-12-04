// famille.js, chapitre 21 : Apparence : clair, sombre ou automatique (propre à ce téléphone)
import { $ } from './00-debut.js';
import { lierCouleurBarres } from './liens.js';

lierCouleurBarres(couleurBarres);

// ---------- Apparence : clair, sombre ou automatique (propre à ce téléphone) ----------

const THEME_KEY = 'papote.theme';

function currentTheme() {
  try { return localStorage.getItem(THEME_KEY) || 'auto'; } catch (e) { return 'auto'; }
}

// Barres du téléphone (cohérence, 23/11) : toujours la couleur du fond de l'écran. « Sombre » ou « Clair » choisi dans
// Réglages sur un téléphone réglé à l'inverse : la barre du haut suit l'app (avant, barre claire sur app sombre).
// Photo ou vidéo ouverte en grand (fond noir) : barre noire, puis sa couleur revient à la fermeture.
const COULEUR_BARRE = { light: '#fdfaf5', dark: '#121110' };
function couleurBarres() {
  const force = document.documentElement.dataset.theme;
  const noir = !document.getElementById('viewer').hidden;
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    m.content = noir ? '#16142b' : COULEUR_BARRE[force || (m.media.includes('dark') ? 'dark' : 'light')];
  });
}

function applyTheme(theme) {
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
  couleurBarres();
  document.querySelectorAll('[data-theme-choice]').forEach((b) => b.classList.toggle('active', b.dataset.themeChoice === theme));
  $('apparence-value').textContent = theme === 'light' ? 'Clair' : theme === 'dark' ? 'Sombre' : 'Automatique';
}

document.querySelectorAll('[data-theme-choice]').forEach((btn) => btn.addEventListener('click', () => {
  try { localStorage.setItem(THEME_KEY, btn.dataset.themeChoice); } catch (e) { /* rien */ }
  applyTheme(btn.dataset.themeChoice);
}));
applyTheme(currentTheme());

