// La suite d'une liste qu'on fait défiler (Tanguy, 25/12 : « il faut une animation quand on scrolle vers le bas en
// attendant que le reste des photos, vidéos, messages, notifs apparaissent ») : trois points qui sautillent au bout de
// la liste, les mêmes partout. Sans internet, l'animation s'arrête : le bandeau du haut le dit déjà (26/12), ici seulement que la
// suite viendra.
import { horsReseau } from './firebase.js';

const LENT_MS = 12_000;
const DOUTE_MS = 2500; // la suite tarde : on demande au serveur s'il est là

/** Le signe d'attente, posé dans `el` (au bout de la liste) : attend() puis fini(). */
export function signeSuite(el) {
  let points = el.querySelector('.suite-points');
  let mot = el.querySelector('.suite-mot');
  if (!points) {
    el.classList.add('suite');
    points = document.createElement('div');
    points.className = 'suite-points';
    points.setAttribute('aria-hidden', 'true');
    points.append(...[0, 1, 2].map(() => document.createElement('span')));
    mot = document.createElement('p');
    mot.className = 'suite-mot muted small';
    mot.setAttribute('role', 'status');
    el.append(points, mot);
  }
  let lent;
  let doute;
  let attente = false;
  const dire = (texte, visible) => {
    if (mot.textContent !== texte) mot.textContent = texte;
    mot.classList.toggle('sr-only', !visible);
  };
  const maj = (tropLong = false) => {
    if (!attente) return;
    const coupe = horsReseau();
    el.classList.toggle('coupe', coupe);
    if (coupe) dire('La suite arrivera toute seule.', true);
    else if (tropLong) dire('La connexion est lente, la suite arrive.', true);
    else dire('Chargement de la suite', false);
  };
  const reseau = () => maj();
  const fini = () => {
    if (!attente) return;
    attente = false;
    clearTimeout(lent);
    clearTimeout(doute);
    removeEventListener('papote-connexion', reseau);
    removeEventListener('online', reseau);
    removeEventListener('offline', reseau);
    el.classList.remove('attend', 'coupe');
    dire('', false);
  };
  return {
    // La place du signe est gardée une fois prise : la liste ne saute pas quand il s'efface.
    reserver() { el.classList.add('place'); },
    attend() {
      if (attente) return;
      attente = true;
      el.classList.add('place', 'attend');
      addEventListener('papote-connexion', reseau);
      addEventListener('online', reseau);
      addEventListener('offline', reseau);
      doute = setTimeout(() => window.papoteConnexion?.sonder(), DOUTE_MS);
      lent = setTimeout(() => maj(true), LENT_MS);
      maj();
    },
    fini,
    /** Page quittée : tout est remis à zéro, place comprise. */
    fermer() { fini(); el.classList.remove('place'); },
  };
}

/** Prévient quand le bout de la liste approche de l'écran. revoir() : la liste a changé, regarder de nouveau. */
export function guetterBout(el, approche) {
  const guet = new IntersectionObserver((vus) => { if (vus[vus.length - 1].isIntersecting) approche(); }, { rootMargin: '600px' });
  guet.observe(el);
  return { revoir() { guet.unobserve(el); guet.observe(el); }, fermer() { guet.disconnect(); } };
}

/**
 * Une liste d'envois lue par morceaux : la suite est demandée un peu avant le bout. lire(combien, rendre, reponse)
 * s'abonne et rend de quoi arrêter ; rendre(envois, lus) : lus compte aussi ceux d'une personne masquée ; reponse(serveur) : false tant que seule la copie du téléphone a répondu.
 */
export function listeParMorceaux({ el, depart, pas, lire, rendre }) {
  const signe = signeSuite(el);
  let limite = depart;
  let compte = 0; // rien de compté avant la première réponse : la page qui s'ouvre ne demande pas déjà la suite
  let stop = null;
  let guet = null;
  const abonner = () => {
    stop?.();
    stop = lire(limite, (envois, lus = envois.length) => { compte = lus; rendre(envois); }, (serveur) => {
      if (!serveur && compte < limite) return;
      if (compte >= limite) signe.reserver();
      signe.fini();
      guet?.revoir();
    });
  };
  const plus = () => {
    if (compte < limite) return; // tout est déjà là, ou la suite est en route
    limite += pas;
    signe.attend();
    abonner();
  };
  abonner();
  guet = guetterBout(el, plus);
  return { plus, fermer() { guet.fermer(); stop?.(); signe.fermer(); } };
}

/** Des lignes vont s'ajouter plus haut : la première ligne visible retrouve sa place (fonction à appeler après). */
export function garderPlace(liste) {
  const repere = [...liste.children].find((li) => li.dataset.post && li.getBoundingClientRect().bottom > 80);
  if (!repere) return () => {};
  const { post } = repere.dataset;
  const haut = repere.getBoundingClientRect().top;
  return () => {
    const li = [...liste.children].find((x) => x.dataset.post === post);
    if (li) window.scrollBy(0, li.getBoundingClientRect().top - haut);
  };
}
