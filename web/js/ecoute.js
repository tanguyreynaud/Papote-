// Écoute en direct qui ne meurt jamais (Tanguy, 29/12 : « un gros problème de logique d'actualisation »).
// Firestore remet en route tout seul une écoute coupée par le réseau, mais une écoute REFUSÉE une fois (jeton expiré
// au retour en 4G, vu le 25/12) est finie pour toujours : les photos, les messages ou l'état de la famille ne bougeaient
// plus jusqu'à la prochaine ouverture de l'appli, sans rien dire. Seuls les membres étaient réécoutés.
// Ici elle est rouverte après 5 s, 15 s, 1 min, puis toutes les 5 min, et tout de suite au retour dans l'appli.
const DELAIS_MS = [5000, 15_000, 60_000, 300_000];
const TENUE_MS = 60_000; // une écoute qui a tenu une minute marchait : le prochain refus repart de 5 s

/**
 * ouvrir(rate) : ouvre l'écoute et rend de quoi l'arrêter ; rate(err) est appelé quand elle est morte.
 * surErreur(err) : rendre false pour ne pas rouvrir. Rend stop().
 */
export function ecouteDurable(ouvrir, surErreur, { page = globalThis.document, delais = DELAIS_MS } = {}) {
  let stop = null;
  let fini = false;
  let rates = 0;
  let minuterie = null;
  let ouverteLe = 0;
  const relancer = () => {
    clearTimeout(minuterie);
    minuterie = null;
    page?.removeEventListener('visibilitychange', retour);
    if (!fini) demarrer();
  };
  // Appli derrière : la minuterie du téléphone peut dormir longtemps, le retour relance sans attendre.
  function retour() { if (page.visibilityState === 'visible') relancer(); }
  function demarrer() {
    ouverteLe = Date.now();
    stop = ouvrir((err) => {
      if (fini) return;
      if (surErreur?.(err) === false || fini) return;
      if (Date.now() - ouverteLe > TENUE_MS) rates = 0;
      minuterie = setTimeout(relancer, delais[Math.min(rates, delais.length - 1)]);
      rates += 1;
      page?.addEventListener('visibilitychange', retour);
    });
  }
  demarrer();
  return () => {
    fini = true;
    clearTimeout(minuterie);
    page?.removeEventListener('visibilitychange', retour);
    stop?.();
  };
}
