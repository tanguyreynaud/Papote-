// Premier lancement : une seule page pour un nouveau membre (une seule fois par téléphone), qui mène droit à l'envoi
// d'une première vraie photo (Tanguy, 30/12). La page est la fenêtre d'envoi elle-même, dans le style des premiers pas
// jusqu'au bout (openAdd, « premier », dans famille.js) ; ici, seulement ce que le téléphone en retient.
const KEY = 'papote.guideVu';
const EN_COURS = 'papote.premierEnvoi'; // ouverte en ce moment : Papote fermée pendant la photo la rouvre pareille

const lire = (cle, sinon) => { try { return localStorage.getItem(cle) === '1'; } catch (e) { return sinon; } };
const ecrire = (cle, oui) => { try { if (oui) localStorage.setItem(cle, '1'); else localStorage.removeItem(cle); } catch (e) { /* rien */ } };

// Déjà vu : les réglages de la tablette ont été la fenêtre de démarrage (une seule à la fois, V8 du 17/11).
export const guideVu = () => { ecrire(KEY, true); ecrire(EN_COURS, false); };
export const guideDejaVu = () => lire(KEY, true);
export const premierEnvoiEnCours = () => lire(EN_COURS, false);
export const premierEnvoiOuvert = () => ecrire(EN_COURS, true);
