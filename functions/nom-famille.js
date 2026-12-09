// Nom du proche dans les phrases écrites à la famille (Tanguy, 09/12). Une famille préparée à la commande porte le
// nom d'attente « Votre proche » tant que celui qui a payé n'a pas répondu à « Comment appelez-vous la personne ? »
// (families/{fid}.nomAChoisir). Ce nom d'attente ne doit jamais sortir tel quel : on lisait « La tablette de Votre
// proche est débranchée », « Une photo pour Votre proche ? ». Pur, testé.

// La famille : ses données, ou son document lu (snapshot).
function champs(f) {
  if (!f) return {};
  return typeof f.get === 'function' ? { name: f.get('name'), nomAChoisir: f.get('nomAChoisir') } : f;
}

// Le nom donné par la famille, ou null tant qu'il ne l'est pas (les e-mails écrivent alors « votre proche »).
function nomDonne(f) {
  const c = champs(f);
  return c.nomAChoisir ? null : (c.name || null);
}

// Dans une phrase : le nom, sinon « votre proche » en minuscules (« la tablette de votre proche »).
function nomOuProche(f) {
  return nomDonne(f) || 'votre proche';
}

// En début de phrase ou de titre : « Votre proche n'a pas vu vos 3 derniers envois ».
function enTete(texte) {
  const t = String(texte || '');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

// Le nom du proche donné à la commande, sur le site (« Comment l'appelez-vous ? », obligatoire depuis le 09/12) :
// espaces rangés, 40 caractères au plus, au moins une lettre, rien qui ressemble à du code. '' s'il ne vaut rien :
// la famille garde alors son nom d'attente et l'appli le demande, comme avant.
function nomALaCommande(saisie) {
  const nom = typeof saisie === 'string' ? saisie.replace(/\s+/g, ' ').trim() : '';
  return nom && nom.length <= 40 && /\p{L}/u.test(nom) && !/[<>{}[\]\\]/.test(nom) ? nom : '';
}

module.exports = { nomDonne, nomOuProche, enTete, nomALaCommande };
