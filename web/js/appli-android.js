// Appli Android Papote (dossier telephone/ du dépôt) : depuis le 23/12, la page y tourne dans la fenêtre de l'appli
// (WebView), plus dans Chrome. L'appli pose window.PapoteAndroid (Ouverture.java, classe Pont) et ajoute
// « PapoteAndroid/x » à l'agent du navigateur. Une page web ordinaire n'a ni l'un ni l'autre, et un lien ne peut pas
// les donner.
//
// Ce que la page lui dit :
//   limitePhotos(n) : juste avant la galerie, photos qu'il reste à choisir (le sélecteur d'Android bloque à n)
//   envoi(etat, fait, total, titre, texte) : avancée d'un envoi ; l'appli reste en vie tant qu'il est en route,
//                                            même quittée ou écran éteint (volet du téléphone)
//   reglages() : la page Android de Papote (Autorisations), quand caméra ou micro sont refusés pour de bon
//   autorisation(quoi) / demander(quoi) : notifications, caméra et micro (page « Configurer votre téléphone »)
//   agenda(titre, texte, debut, fin, regle) : l'agenda du téléphone, évènement rempli (mon-agenda.js)
//   contact(nom, tel) : fiche « Créer un contact » d'Android ; évènement 'papote-contact' {ok}
//   enregistrer(id, nom, type, morceau, dernier) : fichier rangé dans le téléphone (photo, vidéo, zip), par morceaux en
//                                            base64 ; renvoie faux si ce n'est pas possible
//   preparerVideo(nom, taille, maxSecondes, pour) / annulerVideo() : vidéo rendue légère par le téléphone

export const dansAppliAndroid = () => !!window.PapoteAndroid && typeof window.PapoteAndroid === 'object'
  && /PapoteAndroid\//.test(navigator.userAgent);

const appeler = (nom, ...args) => {
  if (!dansAppliAndroid()) return;
  try { window.PapoteAndroid[nom](...args); } catch (e) { /* appli d'avant cette fonction */ }
};

/** Galerie de l'appli : le sélecteur d'Android ne laisse pas choisir plus que `reste` photos. */
export const limiterGalerie = (reste) => appeler('limitePhotos', Math.max(1, Math.min(5, reste | 0)));

/** « Ouvrir les réglages de Papote » (Android). */
export const ouvrirReglagesAndroid = () => appeler('reglages');

// Envois suivis par l'appli : plusieurs peuvent se suivre (photos puis vidéo) ; l'appli reste en vie jusqu'au dernier.
let enRoute = 0;
let dernier = { titre: '', fait: 0, total: 0 };

/** Un envoi part. quoi : 'photos' | 'video' ; n : nombre de photos ; qui : le prénom de la personne. */
export function envoiCommence(quoi, n, qui) {
  if (!dansAppliAndroid()) return;
  enRoute++;
  const titre = `Envoi à ${qui}`;
  const texte = quoi === 'video' ? 'La vidéo part…' : n > 1 ? `${n} photos partent…` : 'La photo part…';
  dernier = { titre, fait: 0, total: 100 };
  appeler('envoi', 'envoi', 0, 100, titre, texte);
}

/** Avancée : quoi = « Photo 2 sur 5 », « Photo », « Vidéo » (famille.js, avancementEnvoi) ; part de 0 à 1. */
export function envoiAvance(quoi, part) {
  if (!dansAppliAndroid() || !enRoute) return;
  const m = /Photo (\d+) sur (\d+)/.exec(quoi || '');
  const p = Math.min(1, Math.max(0, part || 0));
  const total = m ? Number(m[2]) : 1;
  const faites = m ? Number(m[1]) - 1 : 0;
  const pct = Math.round(((faites + p) / total) * 100);
  const texte = m ? `${faites} photo${faites > 1 ? 's' : ''} sur ${total} envoyée${faites > 1 ? 's' : ''}` : /Vidéo/.test(quoi) ? `Vidéo · ${Math.round(p * 100)} %` : `Photo · ${Math.round(p * 100)} %`;
  appeler('envoi', 'envoi', pct, 100, dernier.titre, texte);
}

/** Fin d'un envoi : ok = parti ; sinon gardé sur le téléphone, il repartira tout seul. */
export function envoiFini(ok, quoi, n, qui) {
  if (!dansAppliAndroid() || !enRoute) return;
  enRoute = Math.max(0, enRoute - 1);
  if (enRoute) return; // un autre envoi est encore en route : l'appli reste tenue
  if (ok) {
    const titre = quoi === 'video' ? `Vidéo envoyée à ${qui}` : n > 1 ? `Photos envoyées à ${qui}` : `Photo envoyée à ${qui}`;
    appeler('envoi', 'fini', 0, 0, titre, quoi === 'video' ? 'Elle est partie vers sa tablette.' : n > 1 ? `Les ${n} photos sont parties vers sa tablette.` : 'Elle est partie vers sa tablette.');
  } else {
    appeler('envoi', 'attente', 0, 0, `Envoi à ${qui} en attente`, 'Il reprendra tout seul dès que le réseau revient.');
  }
}

/**
 * « Ouvrir les réglages de Papote », puis, au retour dans l'appli, suite() (redemande la caméra, relit l'état).
 * Rend ce que rend suite(). Retour jamais vu en 10 min : suite() quand même.
 */
export function reglagesPuis(suite) {
  return new Promise((fini) => {
    let parti = false;
    const vu = () => {
      if (document.visibilityState === 'hidden') { parti = true; return; }
      if (!parti) return;
      document.removeEventListener('visibilitychange', vu);
      clearTimeout(minuterie);
      fini(suite());
    };
    const minuterie = setTimeout(() => { document.removeEventListener('visibilitychange', vu); fini(suite()); }, 600_000);
    document.addEventListener('visibilitychange', vu);
    ouvrirReglagesAndroid();
  });
}

/**
 * Vidéo rendue légère par le téléphone (VideoPrete.java, 23/12) : continue même Papote quittée. null si l'appli ne
 * sait pas le faire ou ne connaît pas ce fichier (la page la prépare alors elle-même, video.js). Sinon, une promesse
 * du fichier prêt (Blob MP4). onPart(part de 0 à 1) ; renvoie false pour annuler (feuille fermée).
 */
// Le téléphone n'en prépare qu'une : la nouvelle arrête l'ancienne sans rien dire (VideoPrete.java). Celle de l'autre
// famille restait « en préparation » sans fin (1/01) : elle échoue ici, et la page la prépare elle-même.
let laisserPlace = null;
export function preparerVideoNative(file, maxSecondes, pour, onPart) {
  if (!dansAppliAndroid() || typeof window.PapoteAndroid.preparerVideo !== 'function' || !file) return null;
  let id = '';
  try { id = window.PapoteAndroid.preparerVideo(file.name || '', file.size || 0, maxSecondes, pour || ''); } catch (e) { id = ''; }
  if (!id) return null;
  laisserPlace?.();
  return new Promise((ok, ko) => {
    laisserPlace = () => { fin(); ko(new Error('le téléphone prépare une autre vidéo')); };
    const ecoute = (e) => {
      const d = e.detail || {};
      if (d.id !== id) return;
      if (d.fini) {
        fin();
        fetch(`/__natif/video/${id}`).then((r) => (r.ok ? r.blob() : Promise.reject(new Error('vidéo introuvable')))).then(ok, ko);
      } else if (d.erreur) {
        fin();
        ko(new Error('préparation du téléphone échouée'));
      } else if (onPart?.(Math.max(0, Math.min(1, d.part || 0))) === false) {
        fin();
        appeler('annulerVideo');
        ko(new Error('feuille fermée'));
      }
    };
    function fin() { window.removeEventListener('papote-video', ecoute); }
    window.addEventListener('papote-video', ecoute);
  });
}

// ---------- Garder un fichier (photo, vidéo, zip) ----------
// La fenêtre de l'appli (WebView) ne range aucun fichier : un téléchargement de la page n'y faisait rien, alors que
// Papote disait « Enregistré dans le téléphone » (30/12). L'appli le range elle-même ; si elle ne sait pas encore le
// faire, la page ouvre la photo dans le navigateur du téléphone.
const MORCEAU = 768 * 1024; // multiple de 3 : les morceaux en base64 se suivent sans rien ajouter
export const sansTelechargement = () => dansAppliAndroid() && typeof window.PapoteAndroid.enregistrer !== 'function';
const enBase64 = (blob) => new Promise((ok, ko) => {
  const l = new FileReader();
  l.onload = () => ok(String(l.result).slice(String(l.result).indexOf(',') + 1));
  l.onerror = () => ko(l.error);
  l.readAsDataURL(blob);
});
/** Range le fichier dans le téléphone. Faux si ce n'est pas l'appli Android ; erreur si elle n'a pas pu. */
export async function enregistrerDansTelephone(blob, nom) {
  if (!dansAppliAndroid()) return false;
  const id = `f${Date.now().toString(36)}`;
  for (let i = 0; i === 0 || i < blob.size; i += MORCEAU) {
    const dernier = i + MORCEAU >= blob.size;
    if (!window.PapoteAndroid.enregistrer(id, nom, blob.type || '', await enBase64(blob.slice(i, i + MORCEAU)), dernier)) {
      throw new Error('fichier pas enregistré par l\'appli');
    }
  }
  return true;
}
