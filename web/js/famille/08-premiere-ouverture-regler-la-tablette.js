// famille.js, chapitre 8 : Première ouverture : régler la tablette pas à pas (responsable)
import { db, doc, updateDoc, increment } from '../firebase.js';
import { deOuD } from '../ui.js';
import { guideVu } from '../guide.js';
import { showError } from './01-invitations-de-l-accueil-une.js';
import { openPage } from './03-navigation-l-accueil-et-une.js';
import { amFamilyAdmin } from './04-besoin-d-aide-l-assistant.js';
import {
  OPTIONS_COUCHER, OPTIONS_REVEIL, veilleActuelle, valeurHeure, veilleChoisie, RADIOS, sansVocal, volumeActuel,
  sonnerieActuelle, appelActuel, lierShowIntroTablette,
} from './liens.js';
import { session, tabletMembers } from './etat.js';

lierShowIntroTablette(showIntroTablette);

// ---------- Première ouverture : régler la tablette pas à pas (responsable) ----------
// La nuit (23 h – 5 h), le son, le SOS : proposé une fois à chaque responsable, sur ce téléphone, tant qu'il ne
// l'a jamais vu. Famille préparée à la commande : toujours (elle naît avec ses options, M4 du 12/11) ; famille d'avant
// toute neuve (ni veille, ni options) aussi. Tout reste modifiable ensuite dans Réglages > La tablette.
const INTRO_KEY = 'papote.introTablette.';

function introAFaire() {
  const f = session.family;
  if (!amFamilyAdmin() || f.nomAChoisir) return false;
  if (!f.installation?.preparee && (f.veille || f.options)) return false;
  try { return localStorage.getItem(INTRO_KEY + session.fid) !== '1'; } catch (e) { return false; }
}

function introVue() {
  try { localStorage.setItem(INTRO_KEY + session.fid, '1'); } catch (e) { /* rien */ }
}

function showIntroTablette() {
  if (!introAFaire()) return false;
  const nom = session.family.name;
  // Les réglages déjà en place (famille préparée : SOS allumé, lecture…) ; sinon ceux de départ.
  const o = session.family.options || {};
  const choix = { veille: veilleActuelle(), volume: volumeActuel(),
    options: { lecture: o.lecture !== false, sos: o.sos !== false, radio: { active: false, nom: RADIOS[0].nom, url: RADIOS[0].url } } };
  const back = document.createElement('div');
  back.className = 'guide-back intro-back';
  back.innerHTML = `<form class="guide intro" role="dialog" aria-modal="true" novalidate>
      <div class="guide-dots"></div>
      <div class="intro-step" data-step="0">
        <span class="guide-icon"><svg><use href="#i-settings"/></svg></span>
        <h2>Réglons la tablette</h2>
        <p></p>
      </div>
      <div class="intro-step" data-step="2" hidden>
        <h2>La nuit</h2>
        <p class="muted">Un toucher, un appel ou un rappel rallume l'écran.</p>
        <div class="toggle-list"><label class="toggle-row"><span class="toggle-text"><strong>Éteindre l'écran la nuit</strong></span><input type="checkbox" class="toggle" id="intro-veille" checked></label></div>
        <div id="intro-heures" class="sleep-hours">
          <label>De <select id="intro-de">COUCHER</select></label>
          <label>à <select id="intro-a">REVEIL</select></label>
        </div>
      </div>
      <div class="intro-step" data-step="3" hidden>
        <h2>Le son</h2>
        <div class="intro-son">
          <div class="intro-son-tete"><strong>Sonnerie</strong><span id="intro-sonnerie-val" class="setup-son-val"></span></div>
          <p class="muted small intro-son-aide">Les appels qui arrivent</p>
          <input id="intro-sonnerie" type="range" min="10" max="100" step="5" aria-label="Volume de la sonnerie">
        </div>
        <div class="intro-son">
          <div class="intro-son-tete"><strong>Vidéos et messages lus</strong><span id="intro-volume-val" class="setup-son-val"></span></div>
          <p class="muted small intro-son-aide">Les vidéos, les messages lus à voix haute, la radio</p>
          <input id="intro-volume" type="range" min="10" max="100" step="5" aria-label="Volume des vidéos et des messages">
        </div>
        <div class="intro-son">
          <div class="intro-son-tete"><strong>Appels</strong><span id="intro-appel-val" class="setup-son-val"></span></div>
          <p class="muted small intro-son-aide">La voix du proche, en visio et au téléphone</p>
          <input id="intro-appel" type="range" min="10" max="100" step="5" aria-label="Volume des appels">
        </div>
      </div>
      <div class="intro-step" data-step="4" hidden>
        <h2>Les options</h2>
        <div class="toggle-list">
          <label class="toggle-row"><span class="toggle-text"><strong>Lecture à voix haute</strong><span>Lit les messages et les rappels</span></span><input type="checkbox" class="toggle" id="intro-lecture"></label>
          <label class="toggle-row"><span class="toggle-text"><strong>SOS famille</strong><span>Prévient la famille par SMS, puis appelle les proches. Ce n\'est pas un service d\'urgence : 15 ou 112.</span></span><input type="checkbox" class="toggle" id="intro-sos"></label>
          <label class="toggle-row"><span class="toggle-text"><strong>Radio</strong><span>Seulement en Wi-Fi</span></span><input type="checkbox" class="toggle" id="intro-radio"></label>
          <label class="station" id="intro-station-wrap" hidden>Station <select id="intro-station"></select></label>
        </div>
      </div>
      <div class="intro-step" data-step="5" hidden>
        <span class="guide-icon"><svg><use href="#i-user-plus"/></svg></span>
        <h2>C'est prêt</h2>
        <p></p>
      </div>
      <p class="error small intro-error" hidden></p>
      <div class="guide-buttons">
        <button type="button" class="secondary intro-prev">Retour</button>
        <button type="submit" class="primary intro-next"></button>
      </div>
    </form>`.replace('COUCHER', OPTIONS_COUCHER).replace('REVEIL', OPTIONS_REVEIL);
  const $i = (sel) => back.querySelector(sel);
  const steps = [...back.querySelectorAll('.intro-step')];
  $i('.guide-dots').innerHTML = steps.map(() => '<span></span>').join('');
  $i('[data-step="0"] p').textContent = 'Une minute. Tout reste modifiable dans Réglages.';
  back.querySelectorAll('.intro-nom').forEach((e) => { e.textContent = nom; });
  $i('#intro-veille').checked = choix.veille.active !== false;
  $i('#intro-heures').hidden = !$i('#intro-veille').checked;
  $i('#intro-de').value = valeurHeure(choix.veille.de, choix.veille.deMin);
  $i('#intro-a').value = valeurHeure(choix.veille.a, choix.veille.aMin);
  // Les trois volumes de Réglages (Tanguy, 21/11 : un seul curseur faisait croire que tout le son était réglé).
  const sons = [['#intro-sonnerie', sonnerieActuelle()], ['#intro-volume', choix.volume], ['#intro-appel', appelActuel()]];
  for (const [id, v] of sons) {
    $i(id).value = String(v);
    $i(`${id}-val`).textContent = `${v} %`;
    $i(id).addEventListener('input', () => { $i(`${id}-val`).textContent = `${$i(id).value} %`; });
  }
  $i('#intro-lecture').checked = choix.options.lecture;
  $i('#intro-sos').checked = choix.options.sos;
  const nat = document.createElement('optgroup');
  nat.label = 'Nationales';
  const loc = document.createElement('optgroup');
  loc.label = 'Locales (ex-France Bleu)';
  RADIOS.forEach((r, k) => (r.locale ? loc : nat).append(new Option(r.nom, String(k))));
  $i('#intro-station').append(nat, loc);
  $i('#intro-veille').addEventListener('change', () => { $i('#intro-heures').hidden = !$i('#intro-veille').checked; });
  $i('#intro-radio').addEventListener('change', () => { $i('#intro-station-wrap').hidden = !$i('#intro-radio').checked; });

  // Étape plus haute que la fenêtre (téléphone couché) : un fondu en bas montre qu'il y a une suite à faire défiler.
  const suite = () => steps.forEach((s) => s.classList.toggle('suite', !s.hidden && s.scrollTop + s.clientHeight < s.scrollHeight - 4));
  steps.forEach((s) => s.addEventListener('scroll', suite, { passive: true }));
  addEventListener('resize', suite);
  $i('#intro-veille').addEventListener('change', () => requestAnimationFrame(suite));
  $i('#intro-radio').addEventListener('change', () => requestAnimationFrame(suite));
  let i = 0;
  const render = () => {
    steps.forEach((s, k) => { s.hidden = k !== i; });
    requestAnimationFrame(suite);
    back.querySelectorAll('.guide-dots span').forEach((d, k) => d.classList.toggle('on', k === i));
    $i('.intro-next').textContent = i === 0 ? 'Commencer' : i === steps.length - 1 ? 'Inviter' : 'Suivant';
    $i('.intro-prev').textContent = i === 0 ? 'Plus tard' : i === steps.length - 1 ? 'Terminer' : 'Retour';
    $i('.intro-error').hidden = true;
    // Le dernier mot dit le vrai (testeur, V7 du 17/11) : « est réglée » seulement si la tablette est là ; en route,
    // les réglages l'attendent.
    if (i === steps.length - 1) {
      const arrivee = tabletMembers.length > 0;
      $i('[data-step="5"] h2').textContent = arrivee ? "C'est prêt" : "C'est noté";
      $i('[data-step="5"] p').textContent = arrivee
        ? "Invitez la famille pour qu'elle envoie des photos."
        : `La tablette ${deOuD(nom)}${nom} prendra ces réglages dès son arrivée. Invitez la famille pour qu'elle envoie des photos.`;
    }
  };
  // Une seule fenêtre au démarrage (testeur, V8 du 17/11 : 5 écrans de réglages puis 3 de guide) : après les
  // réglages, pas de petit guide ; l'accueil le remplace (« Envoyer une photo », les tuiles).
  const close = () => { introVue(); guideVu(); back.remove(); removeEventListener('resize', suite); };

  async function enregistrer() {
    choix.veille = veilleChoisie($i('#intro-veille').checked, $i('#intro-de'), $i('#intro-a'));
    choix.volume = Number($i('#intro-volume').value);
    const r = RADIOS[Number($i('#intro-station').value)] || RADIOS[0];
    choix.options = {
      ...sansVocal(session.family.options),
      lecture: $i('#intro-lecture').checked,
      sos: $i('#intro-sos').checked,
      radio: { active: $i('#intro-radio').checked, nom: r.nom, url: r.url },
    };
    // Une écriture par réglage : chaque règle n'accepte qu'un champ (avec rev) à la fois.
    const ecrire = (data) => updateDoc(doc(db, 'families', session.fid), { ...data, rev: increment(1) });
    await ecrire({ veille: choix.veille });
    await ecrire({ volume: choix.volume, volumeSonnerie: Number($i('#intro-sonnerie').value), volumeAppel: Number($i('#intro-appel').value) });
    await ecrire({ options: choix.options });
  }

  $i('.intro-prev').addEventListener('click', () => {
    // « Plus tard » : SOS famille est quand même activé, comme à l'installation complète.
    if (i === 0 && !session.family.options) {
      updateDoc(doc(db, 'families', session.fid), { options: { sos: true }, rev: increment(1) })
        .catch((err) => console.warn('SOS non activé', err));
    }
    if (i === 0 || i === steps.length - 1) close();
    else { i--; render(); }
  });
  $i('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (i === steps.length - 2) {
      $i('.intro-next').disabled = true;
      try {
        await enregistrer();
      } catch (err) {
        console.error(err);
        showError($i('.intro-error'), "L'enregistrement a échoué. Vérifiez la connexion et réessayez.");
        return;
      } finally {
        $i('.intro-next').disabled = false;
      }
    }
    if (i === steps.length - 1) { close(); openPage('invite'); return; }
    i++;
    render();
  });
  render();
  document.body.append(back);
  return true;
}

