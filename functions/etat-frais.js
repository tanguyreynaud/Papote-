// État FRAIS de la tablette pour le chat d'aide (Tanguy, 20/12 : « demander le dernier état » au lieu du dernier connu).
//
// Quand un proche écrit depuis l'appli au sujet de la tablette, la bulle le signale (etatFrais: true) : le serveur
// pose l'ordre « status » que « Vérifier la tablette » (Dépanner) pose déjà, la tablette est réveillée par push
// (reveil.js, reveilOrdre), répond sa phrase (Sync.java statusText()), et l'ordre est effacé. Rien ne change sur la
// tablette (pas d'APK). Attente : 10 s au plus. Sans réponse, l'IA le sait et le dit calmement.
//
// Une seule demande par famille toutes les 2 minutes (la réponse est gardée, dans cette instance) : une conversation
// de plusieurs questions ne réveille pas la tablette à chaque fois (carte SIM). Lecture seule : un statut ne
// change rien chez Mamie.

const ATTENTE_MS = 10_000;
const GARDE_MS = 2 * 60_000;
const recents = new Map(); // fid → { lu, resultat }

// Phrase de la tablette (« Wifi « Maison », internet OK, carte SIM présente (réseau 4G, Orange LTE bande 20 -97 dBm).
// Batterie 65 % (en charge). Version 2.99.139, canal normal. ») → mots simples pour l'IA, comme lireEtatTablette
// (web/js/ui.js) les montre à la famille. null si la phrase n'est pas reconnue.
function lirePhrase(texte) {
  const t = String(texte || '');
  const bat = t.match(/Batterie (\d+) ?%( \(en charge\))?/);
  if (!bat) return null;
  const wifi = (t.match(/Wi-?fi « (.{1,40}?) »/i) || [])[1] || '';
  const sim = /carte SIM présente/.test(t);
  const dbm = Number((t.match(/(-\d+) dBm/) || [])[1]);
  const internet = !/pas d'internet/.test(t);
  const version = (t.match(/Version ([\d.]{1,15}\d)/) || [])[1] || '';
  const morceaux = [];
  if (wifi) morceaux.push(`sur le Wi-Fi « ${wifi.replace(/[\n\r]/g, ' ')} »`);
  else if (sim) morceaux.push('sur la carte SIM');
  morceaux.push(internet ? 'internet fonctionne' : 'PAS d\u2019internet en ce moment');
  if (sim) {
    const reseau = !dbm ? 'carte SIM en place' : dbm >= -100 ? 'bon réseau mobile' : dbm >= -110 ? 'réseau mobile moyen' : 'réseau mobile faible';
    morceaux.push(reseau);
  }
  morceaux.push(`batterie ${Number(bat[1])} %${bat[2] ? ', en charge' : ', pas en charge'}`);
  if (version) morceaux.push(`version ${version}`);
  return morceaux.join(' ; ');
}

// Bloc ajouté à la fiche du compte. r : { repondu, phrase, secondes } ou { repondu: false }.
// surBox : offre sans carte SIM. Le Wi-Fi n'y est pas un secours, et il n'y a aucune carte à faire vérifier.
function blocEtat(r, surBox = false) {
  if (!r) return '';
  if (r.repondu) {
    const mots = lirePhrase(r.phrase);
    if (!mots) return '';
    return `# Nouvelles de la tablette demandées à l’instant\n\nLa tablette vient de répondre (en ${r.secondes} s) : ${mots}. `
      + 'C’est plus récent que la ligne « Tablette » de la fiche : fie-toi à ceci. Dis-le simplement, sans chiffre de réseau.';
  }
  return '# Nouvelles de la tablette demandées à l’instant\n\nLa tablette n’a pas répondu en 10 secondes. Elle est peut-être '
    + 'éteinte, débranchée, sans connexion, ou en train de redémarrer. Dis-le calmement, sans inquiéter, et propose de '
    + 'vérifier sur place qu’elle est allumée et branchée (ou « Dépanner la tablette » pour réessayer). '
    + (surBox ? 'Cette tablette passe par la box, sans carte SIM : fais aussi vérifier que la box est allumée et que son internet marche '
      + 'sur un autre appareil. Nouvelle box ou nouveau code : le Wi-Fi se choisit sur la tablette, « Pas de connexion » en haut de l’écran.'
      : 'Si elle est branchée, demande si quelqu’un est à côté d’elle, puis guide pas à pas vers un Wi-Fi de secours (Dépannage, '
      + '« Tablette injoignable ») : un secours, la carte SIM reste à faire vérifier par l’équipe.');
}

// Pose l'ordre et attend la réponse. deps : { db (Firestore), maintenant(), horodatage(), attenteMs }.
// Jamais d'exception : une écriture ratée rend null (le chat répond avec la fiche habituelle).
async function demander(deps, fid, tablette) {
  const { db } = deps;
  const maintenant = deps.maintenant || Date.now;
  const deja = recents.get(fid);
  if (deja && maintenant() - deja.lu < GARDE_MS) return deja.resultat;
  if (!tablette) return null;
  let ref;
  // La bulle du chat affiche « Papote demande des nouvelles à la tablette… » seulement quand l'ordre part vraiment
  // (pas pour une réponse gardée de moins de 2 min).
  if (typeof deps.annoncer === 'function') deps.annoncer();
  try {
    ref = db.collection(`families/${fid}/commands`).doc();
    await ref.set({ type: 'status', target: tablette, createdBy: 'chat', createdAt: deps.horodatage(), state: 'pending' });
  } catch (e) {
    return null;
  }
  const debut = maintenant();
  const resultat = await new Promise((resolve) => {
    let fini = false;
    let arret = () => {};
    const finir = (r) => { if (fini) return; fini = true; clearTimeout(delai); arret(); resolve(r); };
    const delai = setTimeout(() => finir({ repondu: false }), deps.attenteMs || ATTENTE_MS);
    arret = ref.onSnapshot((snap) => {
      const d = snap.exists ? snap.data() : null;
      if (!d || d.state === 'pending') return;
      finir(d.state === 'done' && typeof d.result === 'string'
        ? { repondu: true, phrase: d.result.slice(0, 400), secondes: Math.max(1, Math.round((maintenant() - debut) / 1000)) }
        : { repondu: false });
    }, () => finir({ repondu: false }));
    if (fini) arret(); // réponse déjà là au premier instantané : l'écoute se ferme aussi
  });
  // Réponse lue (ou attente finie) : l'ordre n'a plus besoin d'être gardé, la tablette ne le traitera pas plus tard.
  await ref.delete().catch(() => {});
  recents.set(fid, { lu: maintenant(), resultat });
  return resultat;
}

// Questions où l'état de la tablette MAINTENANT change la réponse : une panne, ou une question sur son état. Le seul mot
// « tablette » ou « appeler » ne suffit pas (Tanguy, 30/12 : « Papote vérifie la tablette » s'affichait pour une question
// sans rapport, et la réponse attendait la tablette jusqu'à 10 s pour rien). Dans le doute, on n'interroge pas : la
// fiche du compte donne déjà le dernier état connu.
const ETAT_TABLETTE = /hors[ -]ligne|en ligne|batterie|(?:ne |n[’'])(?:se )?charge|d[ée]branch|[ée]cran (?:tout |reste |est )*(?:noir|fig|gel|blanc|bloqu)|[ée]teinte?s?(?![a-zà-ÿ])|(?:s[’']|se r|r)allume|red[ée]marr|sans (?:r[ée]seau|internet)|(?:pas|plus) (?:de |d[’'])(?:r[ée]seau|internet|connexion|son|image)|wi-?fi ?\?|tablette (?:est|a|va|marche|fonctionne|capte)(?:-t)?(?:-elle)? ?(?:bien|encore|toujours|branch|allum|du r|\?|$)|[ée]tat de la tablette/i;
const PANNE = /(?:ne |n[’']|\b)(?:se |s[’'])?(?:r[ée]pond(?:ent)?|marche(?:nt)?|fonctionne(?:nt)?|sonne(?:nt)?|arrive(?:nt)?|affiche(?:nt)?|allume|capte|re[çc]oit|d[ée]croche|bouge)(?: toujours| encore)? (?:pas|plus|rien)|en panne|bloqu[ée]|fig[ée]e?(?![a-zà-ÿ])|(?:se |s[’'])(?:coupe|bloque|[ée]teint)|\bbug/i;
// Pannes qui ne viennent pas de la tablette : paiement, compte, invitation, colis, l'équipe Papote, le téléphone d'un proche.
const AUTRE_SUJET = /pa(?:ie|y)|carte (?:bancaire|bleue)|factur|pr[ée]l[èe]v|abonnement|r[ée]sili|rembours|command|colis|livr|relais|invit|connecter|mot de passe|\bcode|e-?mail|\bmails?\b|\bsms\b|\bliens?\b|contact|joindre|(?:vous|votre) (?:appel|[ée]quipe|num[ée]ro|t[ée]l[ée]phone)|\b(?:je|j[’']) ?n[’']?arrive|mon t[ée]l[ée]phone|mon iphone|notification|google/i;

// Quelqu'un est peut-être en danger (« maman est tombée, elle ne répond plus »). Une phrase qui nomme la tablette,
// l'écran… parle d'elle, pas d'une personne. La réponse part alors sans attendre l'état de la tablette (10 s). Même règle dans vitrine/chat-support.js (parleDeDanger).
const DANGER = /\btomb[ée]e?s?(?![a-zà-ÿ])|\bchute\b|malaise|inconscient|(?:perdu|sans|perd) connaissance|respire|\bsang\b|saigne|\bAVC\b|infarctus|(?:crise|arr[êe]t) cardiaque|h[ée]morragie|[ée]touff|convuls|[ée]vanoui|bless[ée]|paralys|poitrine|bouche (?:tordue|de travers)|mal [àa] parler|aval[ée].{0,25}(?:m[ée]dicament|comprim|cachet|produit)|incendie|\bau feu\b|\ble feu\b|me frappe|agress(?:[ée]|er|ion)|cambriol|urgence|au secours/i;
const NOMME_LA_TABLETTE = /tablette|écran|ecran|batterie|charg|wi-?fi/i;
// « Mamie est tombée à côté de la tablette » : la tablette est nommée, mais c'est bien la personne qui est tombée.
const PERSONNE_EN_DANGER = /^(?![\s\S]*(?:tablette|[ée]cran) (?:de|[àa]|chez) [^.,;]{0,25}(?:tomb|bouge|se r[ée]veille))[\s\S]*\b(?:maman|mamie|mamy|papa|papi|papy|m[èe]re|p[èe]re|grand-m[èe]re|grand-p[èe]re|tante|oncle|mari|femme|voisine?|je)\s+(?:est|suis|a fait|a eu|fait|s[’']est|me suis|ne|n[’']a|a)\s(?:(?!tablette|[ée]cran)[^.,;!?\n]){0,20}(?:tomb[ée]e?(?![a-zà-ÿ])|\bchute|malaise|bless[ée]|respire|(?:perdu|perd) connaissance|[ée]vanoui|\bAVC\b|(?:crise|arr[êe]t) cardiaque|bouge (?:plus|pas)|se r[ée]veille (?:plus|pas))/i;
// Idées suicidaires : le 3114 (numéro national, gratuit, jour et nuit), en plus du 15. « Mourir de rire », « en finir
// avec l'abonnement » et un décès annoncé n'en sont pas.
const IDEES_NOIRES = /suicid|(?:veu[xt]|voudrais?t?|aimerais?t?|envie d[e’']|pr[ée]f[èe]re) ?(?:mourir(?! de rire)|en finir(?! avec (?!la vie))|ne plus vivre|plus vivre)|(?:me|se) tuer|mettre fin [àa] (?:mes|ses) jours/i;
const ideesNoires = (q) => IDEES_NOIRES.test(q);
const danger = (q) => (DANGER.test(q) && !NOMME_LA_TABLETTE.test(q)) || PERSONNE_EN_DANGER.test(q) || ideesNoires(q);
const aInterroger = (q) => {
  if (danger(q)) return false;
  if (ETAT_TABLETTE.test(q)) return true;
  // « La tablette que j'ai commandée ne s'allume pas » : elle est nommée et en panne, l'autre sujet ne compte pas.
  return PANNE.test(q) && (/tablette (?:ne|n[’']|est|se|s[’']|reste)/i.test(q) || !AUTRE_SUJET.test(q));
};

module.exports = { demander, blocEtat, lirePhrase, aInterroger, danger, ideesNoires, _vider: () => recents.clear(), ATTENTE_MS, GARDE_MS };
