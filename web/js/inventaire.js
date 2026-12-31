// Inventaire (#inventaire ; Tanguy, 23/12) : compter ce qui est chez Papote, une fois par an (exercice clos le 31 décembre).
// Tablettes et cartes SIM : cocher ce qu'on voit. Articles : écrire le nombre compté. Le comptage commencé est gardé sur
// l'appareil ; « Terminer » corrige les quantités (motif « Inventaire ») et garde la photo dans inventaires/.
import { appeler, messageErreur, signalerChangement } from './gestion-api.js';
import { demander, patienter, prevenir } from './dialogue.js';

const BROUILLON = 'papote-inventaire';
// Premier exercice : clos le 31/12/2027 (statuts, article 16).
const PREMIER_EXERCICE = 2027;

// Même règle que aCompter (functions/gestion.js) : une boîte achetée, pas encore reçue, ne se compte pas.
const aCompter = (t) => ['en-stock', 'preparee', 'revenue', 'a-reparer'].includes(t.etat) && !!(t.ref || t.serieAndroid || t.commande || t.essai === true);
const simLibre = (s) => s.statut === 'stock' && !s.tablette;

// Ligne « À faire » : du 15 décembre au 31 janvier, tant que l'inventaire de l'exercice n'est pas fait (dès le 1er décembre).
export function inventaireAFaire(inventaires = [], maintenant = new Date()) {
  const mois = maintenant.getMonth();
  if (!(mois === 0 || (mois === 11 && maintenant.getDate() >= 15))) return null;
  const exercice = mois === 0 ? maintenant.getFullYear() - 1 : maintenant.getFullYear();
  if (exercice < PREMIER_EXERCICE) return null;
  if (inventaires.some((i) => i.le >= new Date(exercice, 11, 1).getTime())) return null;
  return `Inventaire ${exercice} à faire : compter le stock au 31 décembre`;
}

// outils : { h, euros, jour, csv, csvMontant, rayonDe, RAYONS, annoncer }.
export function creerPageInventaire(page, { h, euros, jour, csv, csvMontant, rayonDe, RAYONS, annoncer }) {
  const lire = () => {
    try { return JSON.parse(localStorage.getItem(BROUILLON)) || null; } catch { return null; }
  };
  const garder = (b) => { try { localStorage.setItem(BROUILLON, JSON.stringify(b)); } catch { /* appareil sans stockage : rien n'est gardé */ } };
  const oublier = () => { try { localStorage.removeItem(BROUILLON); } catch { /* idem */ } };

  const telecharger = (i) => csv('inventaire', ['Genre', 'Nom', 'Attendu', 'Compté', 'Prix unitaire', 'Valeur'], [
    ...i.tablettes.map((t) => ['Tablette', `${t.nom || ''} (${t.etat || ''})`, 1, t.la ? 1 : 0, csvMontant(t.prix), csvMontant(t.la ? t.prix : 0)]),
    ...i.sims.map((s) => ['Carte SIM', s.nom || '', 1, s.la ? 1 : 0, '', '']),
    ...i.articles.map((a) => ['Article', a.nom, a.attendu, a.compte, csvMontant(a.prix), a.prix == null ? '' : csvMontant(a.compte * a.prix)]),
    ['Total chez Papote', '', '', '', '', csvMontant(i.valeur)],
    ['Tablettes chez les clients', '', '', i.clients.nombre, '', csvMontant(i.clients.valeur)],
  ], false);

  function accueil(d) {
    const faits = d.inventaires || [];
    const commence = lire();
    page.replaceChildren(
      h('p', { class: 'colis-retour' }, h('a', { href: '#stock' }, '‹ Matériel')),
      h('a', { class: 'colis-bouton', href: '#inventaire/comptage' }, h('span', {}, h('strong', {}, commence ? 'Continuer le comptage' : 'Compter le stock'),
        h('small', {}, 'Une fois par an, le 31 décembre, ou quand vous voulez'))),
      h('h2', { class: 'colis-titre' }, 'Inventaires faits'),
      ...(faits.length ? faits.map((i) => h('div', { class: 'colis-carte' }, h('strong', {}, `Inventaire du ${jour(i.le)}`),
        h('span', {}, `Valeur du stock : ${euros(i.valeur)}`),
        h('small', {}, [i.ecarts ? `${i.ecarts} écart${i.ecarts > 1 ? 's' : ''}` : 'aucun écart', i.sansPrix ? `${i.sansPrix} sans prix d'achat` : null].filter(Boolean).join(' · ')),
        h('button', { type: 'button', class: 'secondary', onclick: () => telecharger(i) }, 'Télécharger pour Excel')))
        : [h('p', { class: 'colis-detail' }, 'Aucun pour l\'instant.')]));
  }

  function comptage(tout) {
    // Le matériel de bureau n'est pas du stock (29/12).
    const d = { ...tout, accessoires: tout.accessoires.filter((a) => rayonDe(a) !== 'bureau') };
    const tablettes = d.stock.filter(aCompter).sort((a, b) => (a.ref || '~').localeCompare(b.ref || '~'));
    const sims = d.sims.filter(simLibre);
    const b = lire() || { cle: `inv-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, tablettes: [], sims: [], articles: {} };
    // Le stock a bougé depuis le comptage de cet article : à recompter.
    for (const a of d.accessoires) if (b.articles[a.id] && b.articles[a.id].attendu !== (a.quantite || 0)) delete b.articles[a.id];

    const reste = h('p', { class: 'inventaire-reste', role: 'status' });
    const articlesRestants = () => d.accessoires.filter((a) => !b.articles[a.id]);
    const maj = () => {
      garder(b);
      const n = articlesRestants().length;
      reste.textContent = n ? `Encore ${n} article${n > 1 ? 's' : ''} à compter` : 'Tous les articles sont comptés';
      terminer.disabled = n > 0;
    };
    const cases = (liste, cle, nom, detail) => liste.map((x) => h('label', { class: 'inventaire-ligne' },
      h('span', {}, h('span', {}, nom(x)), h('small', { class: 'muted' }, detail(x))),
      h('input', { type: 'checkbox', checked: b[cle].includes(x.id), onchange: (e) => {
        b[cle] = b[cle].filter((id) => id !== x.id);
        if (e.target.checked) b[cle].push(x.id);
        maj();
      } })));
    const article = (a) => {
      const attendu = a.quantite || 0;
      const ecart = h('small', {});
      const dire = () => {
        const c = b.articles[a.id];
        const e = c ? c.n - attendu : 0;
        ecart.className = e ? 'texte-ko' : 'muted';
        ecart.textContent = `Papote en attend ${attendu}${e ? ` : ${Math.abs(e)} de ${e > 0 ? 'plus' : 'moins'}` : ''}`;
      };
      dire();
      return h('label', { class: 'inventaire-ligne' }, h('span', {}, h('span', {}, a.nom), ecart),
        h('input', { type: 'text', inputmode: 'numeric', placeholder: '?', maxlength: '5', value: b.articles[a.id] ? String(b.articles[a.id].n) : '', oninput: (e) => {
          const v = e.target.value.trim();
          if (/^\d+$/.test(v) && Number(v) <= 10000) b.articles[a.id] = { n: Number(v), attendu };
          else delete b.articles[a.id];
          dire();
          maj();
        } }));
    };
    const carte = (titre, texte, lignes) => (lignes.length ? [h('h2', { class: 'colis-titre' }, titre), h('p', { class: 'colis-detail' }, texte), h('div', { class: 'inventaire-carte' }, ...lignes)] : []);
    const rayon = (r) => carte(RAYONS[r], r === 'emballage' ? 'Écrivez combien il en reste.' : 'Écrivez combien vous en comptez.', d.accessoires.filter((a) => rayonDe(a) === r).sort((x, y) => x.nom.localeCompare(y.nom, 'fr')).map(article));

    const terminer = h('button', { type: 'button', class: 'primary', onclick: async () => {
      const manquants = [...tablettes.filter((t) => !b.tablettes.includes(t.id)).map((t) => t.ref || 'une tablette sans numéro'),
        ...sims.filter((s) => !b.sims.includes(s.id)).map((s) => `SIM ${s.numero || s.operateur || ''}`.trim())];
      const ecarts = d.accessoires.filter((a) => b.articles[a.id].n !== (a.quantite || 0)).map((a) => `${a.nom} : ${a.quantite || 0} → ${b.articles[a.id].n}`);
      const texte = [ecarts.length ? `Corrigé dans le stock :\n${ecarts.join('\n')}` : 'Les articles tombent juste.',
        manquants.length ? `Pas coché, noté introuvable :\n${manquants.join('\n')}` : null].filter(Boolean).join('\n\n');
      if (!await demander(`Terminer l'inventaire ?\n\n${texte}`, { oui: 'Terminer' })) return;
      try {
        await patienter('Inventaire en cours…', () => appeler('gestionAccessoire', { action: 'inventaire', cle: b.cle, articles: b.articles, tablettes: b.tablettes, sims: b.sims }));
        oublier();
        annoncer('Inventaire enregistré');
        location.hash = '#inventaire';
        signalerChangement();
      } catch (e) {
        prevenir(`L'inventaire n'est pas enregistré.\n\n${messageErreur(e)}`);
        signalerChangement();
      }
    } }, 'Terminer');
    page.replaceChildren(...[
      h('p', { class: 'colis-retour' }, h('a', { href: '#inventaire' }, '‹ Inventaire')),
      ...carte('Tablettes', 'Cochez les tablettes que vous avez devant vous.', cases(tablettes, 'tablettes', (t) => t.ref || 'Sans numéro', (t) => d.etats[t.etat])),
      ...carte('Cartes SIM', 'Cochez les cartes que vous avez devant vous.', cases(sims, 'sims', (s) => s.numero || (s.iccid ? `ICCID ${s.iccid.slice(-4)}` : 'Sans numéro'), (s) => s.operateur || '')),
      ...rayon('tablette'), ...rayon('emballage'),
      h('div', { class: 'colis-pied' }, reste, terminer)]);
    maj();
  }

  let vueAvant = null;
  return (d) => {
    const compte = location.hash.split('/')[1] === 'comptage';
    // Relecture des données pendant la saisie : la page en cours n'est pas redessinée sous les doigts.
    if (compte && page.contains(document.activeElement) && document.activeElement.type === 'text') return;
    if (compte) comptage(d); else accueil(d);
    // Écran suivant : il arrive en fondu ; le même écran redessiné ne bouge pas.
    if (vueAvant !== null && vueAvant !== compte) {
      page.classList.remove('arrive-tout');
      void page.offsetWidth;
      page.classList.add('arrive-tout');
    }
    vueAvant = compte;
  };
}
