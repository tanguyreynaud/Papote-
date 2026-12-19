// Réponses de la tablette aux ordres de l'admin (Sync.java, Updater.java, MajGarde.java : phrases écrites pour le
// journal, avec dBm, exceptions, « refusé ») redites simplement, comme dans l'appli (ui.js lireEtatTablette).
// Mini lot 7, ad03 (Tanguy 19/12) : plus aucun message brut dans l'admin. Rend { titre, texte } ; **mot** = gras.
import { lireEtatTablette, direReponseTablette } from './ui.js';

// « Déjà à jour (version 2.99.141, canal test). », « Mise à jour vers la version X lancée… », « Impossible… ».
function direVersion(t) {
  const deja = t.match(/Déjà à jour \(version ([\d.]+)/);
  if (deja) return { ok: true, titre: 'Déjà à jour', texte: `Elle a la dernière version, **${deja[1]}**.` };
  const lancee = t.match(/Mise à jour vers la version ([\d.]+) lancée/);
  if (lancee) return { ok: true, titre: 'Mise à jour lancée', texte: `La version **${lancee[1]}** s'installe. Papote se relance dans une minute.` };
  if (/appel est en cours/.test(t)) return { ok: false, titre: 'Pas maintenant', texte: 'Un appel est en cours sur la tablette. Redemandez dans quelques minutes.' };
  if (/téléchargement raté/.test(t)) return { ok: false, titre: 'Téléchargement raté', texte: 'La tablette réessaiera toute seule.' };
  if (/Impossible de vérifier la version/.test(t)) return { ok: false, titre: 'Version pas vérifiée', texte: 'La tablette n\'a pas pu joindre le serveur. Elle réessaiera toute seule.' };
  return null;
}

export function reponseTablette(type, texte, ok) {
  const t = String(texte || '');
  const serie = /n° de série de l'ordre ne correspond pas/.test(t);
  if (serie) return { titre: 'Pas fait', texte: 'Le n° de série noté sur la fiche n\'est pas celui de cette tablette. **Rien n\'a été fait.**' };
  if (/^Ordre inconnu/.test(t)) return { titre: 'Pas fait', texte: 'Cette tablette ne connaît pas encore cet ordre. Mettez-la à jour d\'abord.' };
  if (type === 'status' || type === 'journal') {
    if (/^État indisponible/.test(t)) return { titre: 'État indisponible', texte: 'La tablette a répondu sans pouvoir donner son état. Réessayez dans un instant.' };
    const e = lireEtatTablette(t);
    if (e) return { titre: e.titre, texte: e.lignes.map((l) => `${l.nom} : **${l.valeur}**`).join('\n') };
  }
  if (type === 'maj') {
    const v = direVersion(t);
    if (v) return v;
  }
  if (type === 'canal') {
    const canal = /Canal des versions : test/.test(t) ? 'Test' : /Canal des versions : normal/.test(t) ? 'Normal' : null;
    const v = direVersion(t);
    if (canal) {
      return { titre: `Canal ${canal}`, texte: [`Elle est sur le canal **${canal}**.`, v ? v.texte : null].filter(Boolean).join('\n') };
    }
  }
  if (type === 'bonjour') {
    if (/aucune famille/.test(t)) return { titre: 'Pas fait', texte: 'La tablette n\'est dans aucune famille.' };
    if (/trop ancienne/.test(t)) return { titre: 'Pas fait', texte: 'La demande était trop ancienne. Vous pouvez la refaire.' };
    if (/s'affiche/.test(t)) return { titre: 'C\'est fait', texte: '« Bonjour » s\'affiche **6 secondes**.' };
  }
  if (type === 'recharger' && ok) return { titre: 'C\'est fait', texte: 'L\'écran de Papote se recharge.' };
  if (type === 'verrouiller' && ok) return { titre: 'Tablette verrouillée', texte: 'Elle affiche « tablette verrouillée ». **Plus rien ne répond.**' };
  if (type === 'deverrouiller' && ok) return { titre: 'Tablette déverrouillée', texte: 'Papote revient à l\'écran.' };
  if (type === 'usine' && ok) return { titre: 'Remise à zéro', texte: 'La tablette s\'efface. Elle revient comme neuve.' };
  if (type === 'restart') {
    const s = t.match(/revenue en (\d+) s/);
    if (s) {
      return /SANS le mode kiosque/.test(t)
        ? { titre: 'Redémarrée', texte: `Papote est revenue en **${s[1]} s**.\nElle n'est pas bloquée sur Papote : **vérifiez-la sur place**.` }
        : { titre: 'Redémarrée', texte: `Papote est revenue en **${s[1]} s**.` };
    }
    if (/trop ancienne/.test(t)) return { titre: 'Pas redémarrée', texte: 'La demande était trop ancienne. Vous pouvez la refaire.' };
    if (/n'a pas marché/.test(t)) return { titre: 'Pas redémarrée', texte: 'Le redémarrage n\'a pas marché. Réessayez dans un instant.' };
  }
  if (/remise à zéro n'a pas marché/.test(t)) return { titre: 'Pas fait', texte: 'La remise à zéro n\'a pas marché. Réessayez dans un instant.' };
  return { titre: ok ? 'C\'est fait' : 'Pas fait', texte: direReponseTablette(t) || (ok ? '' : 'La tablette n\'a pas pu le faire.') };
}
