// gestion.js, chapitre 31 : Réception d'une tablette, pas à pas
import { demander, prevenir } from '../dialogue.js';
import { appeler, donnees as lireDonnees, signalerChangement } from '../gestion-api.js';
import { ouvrirParcours, fermerParcours } from '../parcours.js';
import { $ } from './00-debut.js';
import { jour, h } from './01-mise-en-forme.js';
import { scanner } from './23-scan-des-numeros-de-serie.js';
import { lierRecevoirTablette } from './liens.js';
import { donnees } from './etat.js';

lierRecevoirTablette(recevoirTablette);

// ---------- Réception d'une tablette, pas à pas ----------
// Vérifier, noter le n° de série, préparer, installer Papote (qui donne le numéro T-…), vérifier, ranger.

const libelleTablette = (t) => [t.ref, t.numero, t.modele, t.fournisseur, t.acheteeLe ? `achetée le ${jour(t.acheteeLe)}` : null]
  .filter(Boolean).join(' · ') || 'Tablette sans nom';

function etapesReceptionTablette() {
  const fiche = (e) => donnees.stock.find((t) => t.id === e.id);
  return [
    {
      cle: 'reception',
      titre: 'Réception',
      texte: 'Ouvrez le carton du vendeur. Quel achat est-ce ?',
      contenu(zone, e, maj) {
        const achats = donnees.stock.filter((t) => t.id === e.id || (['commandee', 'en-stock'].includes(t.etat) && !t.ref && !t.commande))
          .sort((a, b) => (a.acheteeLe || 0) - (b.acheteeLe || 0));
        if (e.id === undefined) e.id = achats.length ? achats[0].id : null;
        const choix = h('select', { 'aria-label': 'Achat' },
          ...achats.map((t) => h('option', { value: t.id, selected: t.id === e.id }, libelleTablette(t))),
          h('option', { value: '', selected: !e.id }, 'Pas dans la liste (facture pas encore enregistrée)'));
        const abimee = h('button', { type: 'button', class: 'link small danger' }, 'La tablette est abîmée');
        choix.addEventListener('change', () => { e.id = choix.value || null; maj(); });
        abimee.addEventListener('click', async () => {
          if (!e.id) { prevenir('Enregistrez d\'abord sa facture. Ajoutez l\'achat, puis notez la tablette « À réparer ».'); return; }
          if (!await demander('Noter cette tablette « À réparer » ? Contactez ensuite le vendeur pour l\'échanger.', { oui: 'À réparer' })) return;
          await appeler('gestionStock', { action: 'modifier', id: e.id, champs: { etat: 'a-reparer' } });
          signalerChangement();
          fermerParcours();
        });
        e.id = choix.value || null;
        zone.append(choix, abimee);
      },
      cases: ['L\'écran n\'est ni rayé ni fissuré', 'La coque n\'est pas abîmée', 'Le chargeur et le câble sont dans la boîte'],
    },
    {
      cle: 'donnees',
      titre: 'Les informations',
      texte: 'Notez le numéro de série (sur la boîte, ou dans Paramètres > À propos de la tablette).',
      contenu(zone, e, maj) {
        const t = fiche(e) || {};
        e.numero = e.numero || t.numero || '';
        e.modele = e.modele || t.modele || '';
        e.fournisseur = e.fournisseur || t.fournisseur || '';
        const form = h('form', { class: 'grille', onsubmit: (ev) => ev.preventDefault() },
          h('label', {}, 'N° de série ', h('span', { class: 'avec-bouton' }, h('input', { name: 'numero', value: e.numero, autocomplete: 'off' }),
            'BarcodeDetector' in window ? h('button', { type: 'button', class: 'secondary small-btn', onclick: () => scanner(form, 'numero') }, 'Scanner') : null)),
          h('label', {}, 'Modèle ', h('input', { name: 'modele', value: e.modele, placeholder: 'ex. M107' })),
          h('label', {}, 'Vendeur ', h('input', { name: 'fournisseur', value: e.fournisseur, placeholder: 'ex. Cdiscount' })));
        const lire = () => {
          e.numero = form.numero.value.trim(); e.modele = form.modele.value.trim(); e.fournisseur = form.fournisseur.value.trim(); maj();
        };
        form.addEventListener('input', lire);
        $('d-scan').addEventListener('close', lire);
        zone.append(form);
      },
      pret: (e) => !!e.numero,
      async valider(e) {
        if (e.id) await appeler('gestionStock', { action: 'modifier', id: e.id, champs: { numero: e.numero, modele: e.modele, ...(e.fournisseur ? { fournisseur: e.fournisseur } : {}) } });
        // Facture pas encore là : une fiche sans achat, que l'installation reprendra et que la facture complétera.
        else e.id = (await appeler('gestionStock', { action: 'recue', numero: e.numero, modele: e.modele, fournisseur: e.fournisseur })).id;
      },
    },
    {
      cle: 'preparer',
      titre: 'Préparer la tablette',
      texte: 'Allumez la tablette et faites la configuration de départ.',
      cases: [
        'Configuration passée SANS ajouter de compte Google ni Samsung',
        'Paramètres > À propos > « Numéro de build » : touché 7 fois',
        'Paramètres > Options pour les développeurs > « Débogage USB » : activé',
      ],
    },
    {
      cle: 'installation',
      titre: 'Installer Papote',
      texte: 'Branchez la tablette au PC en USB. Dans PowerShell, dans le dossier Papote, lancez :',
      contenu(zone, e, maj) {
        const commande = '.\\installation\\installer-tablette.bat';
        const copier = h('button', { type: 'button', class: 'secondary small-btn' }, 'Copier');
        copier.addEventListener('click', () => navigator.clipboard.writeText(commande).then(() => { copier.textContent = 'Copié'; }).catch(() => null));
        const ref = h('input', { placeholder: 'T-012', value: e.ref || '', autocomplete: 'off', 'aria-label': 'Numéro donné par l\'installation' });
        ref.addEventListener('input', () => { e.ref = ref.value.trim(); maj(); });
        // L'installation note le T-0… sur la fiche de cette réception (preparer-tablette.js) : il s'affiche tout seul.
        const attente = h('p', { class: 'small muted' }, 'En attente de la fin de l\'installation…');
        const chercher = async () => {
          if (!zone.isConnected || /^T-\d+$/.test(e.ref || '')) return;
          const t = e.id && (await lireDonnees(true).catch(() => null))?.stock.find((x) => x.id === e.id);
          if (t && t.ref) {
            e.ref = t.ref;
            ref.value = t.ref;
            attente.textContent = `Installation terminée : ${t.ref}.`;
            maj();
            return;
          }
          setTimeout(chercher, 6000);
        };
        if (e.id) setTimeout(chercher, 6000);
        else attente.hidden = true;
        zone.append(
          h('div', { class: 'pc-commande' }, h('code', {}, commande), copier),
          h('ol', { class: 'pc-liste' },
            h('li', {}, 'Sur la tablette, acceptez « Autoriser le débogage USB » (cochez « Toujours »).'),
            h('li', {}, 'Quand le script demande un code, appuyez sur Entrée sans rien taper.'),
            h('li', {}, 'À la fin, il affiche « Écrivez T-0… sur le carton ». Le numéro arrive ici tout seul (sinon, tapez-le) :')),
          ref, attente);
      },
      pret: (e) => /^T-?\d{1,5}$/i.test(e.ref || ''),
      async valider(e) {
        const r = await appeler('gestionParcours', { type: 'lier', id: e.id || null, ref: e.ref });
        const sansFiche = !e.id;
        e.id = r.id;
        e.ref = r.ref;
        if (sansFiche && e.numero) await appeler('gestionStock', { action: 'modifier', id: e.id, champs: { numero: e.numero, modele: e.modele } });
      },
    },
    {
      cle: 'verification',
      titre: 'Vérifier la tablette',
      texte: 'Bientôt ici : une vérification guidée de toutes les fonctions (appel vidéo, photos, son). Pour l\'instant :',
      cases: ['La tablette affiche l\'écran « Bienvenue » de Papote'],
    },
    {
      cle: 'rangement',
      titre: 'Ranger la tablette',
      texte: 'Écrivez ce numéro au feutre au dos de la tablette (sur un autocollant) et sur sa boîte :',
      contenu(zone, e) { zone.append(h('p', { class: 'pc-gros' }, e.ref || '')); },
      cases: ['Numéro écrit au dos de la tablette', 'Numéro écrit sur la boîte', 'Tablette rangée dans sa boîte avec son chargeur'],
      bouton: 'Terminer',
    },
  ];
}

// id : la tablette commandée dont on fait la réception (depuis sa page) ; sinon on la choisit dans le parcours.
async function recevoirTablette(id) {
  if (!donnees) return;
  const pour = typeof id === 'string' ? id : null;
  const enCours = donnees.stock.find((t) => t.reception && !t.reception.fini && (!pour || t.id === pour));
  const reprendre = enCours && (pour || await demander(`Reprendre la réception de ${libelleTablette(enCours)} ?`));
  const etat = reprendre
    ? { ...enCours.reception, id: enCours.id, ref: enCours.ref || '', numero: enCours.numero || '', modele: enCours.modele || '' }
    : { etape: 0, faits: {}, ...(pour ? { id: pour } : {}) };
  await ouvrirParcours({
    titre: 'Recevoir une tablette',
    etapes: etapesReceptionTablette(),
    etat,
    sauver: (e) => (e.id ? appeler('gestionParcours', { type: 'reception', id: e.id, reception: e }) : null),
  });
  signalerChangement();
}
$('btn-recevoir').addEventListener('click', recevoirTablette);

