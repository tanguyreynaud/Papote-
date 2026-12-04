// famille.js, chapitre 2 : Rejoindre / créer
import { db, doc, deleteDoc, joinFamily, normalizeCode, CodeInconnuError } from '../firebase.js';
import { myEmail } from '../compte.js';
import { $ } from './00-debut.js';
import { showError } from './01-invitations-de-l-accueil-une.js';
import { savedPrenom, invitePour, inviteCode, forgetInviteCode, enterApp } from './liens.js';
import { fixerDemandeEnvoyee } from './etat.js';

// ---------- Rejoindre / créer ----------

// Seul le code famille fait entrer ici (le numéro de commande ne sert plus à entrer : A53, Tanguy 16/11 ; celui qui a
// payé entre par son invitation ou le lien de l'e-mail de confirmation). Un seul appel à la fois (double appui).
let dernierCodeRefuse = null;
const CODE_INCONNU = 'Code inconnu. Vérifiez-le, ou demandez à la personne qui vous l’a envoyé de vous inviter.';
// 2e refus du même code : ton calme, et quoi vérifier (tests du 21/11 : « Toujours refusé » en rouge était vécu comme un échec).
const CODE_ENCORE_INCONNU = 'Ce code n’est toujours pas reconnu. Comparez-le lettre par lettre avec celui reçu (le tiret s’ajoute tout seul), ou demandez à la personne qui vous l’a envoyé de vous inviter avec votre adresse e-mail.';
$('form-join').addEventListener('submit', async (e) => {
  e.preventDefault();
  const button = e.target.querySelector('button[type=submit]');
  if (button.disabled) return;
  button.disabled = true;
  const libelle = button.textContent;
  button.textContent = 'Un instant…';
  const debutJoin = Date.now();
  showError($('join-error'), '');
  const code = normalizeCode($('join-code').value);
  const pour = inviteCode() ? invitePour() : null;
  try {
    const fidRejoint = await joinFamily(code, savedPrenom());
    // Invité aussi par e-mail : l'invitation est remplie, on l'efface.
    if (myEmail()) deleteDoc(doc(db, 'families', fidRejoint, 'invitations', myEmail())).catch(() => {});
    forgetInviteCode();
    // Déjà dans une autre famille : l'accueil s'ouvre sur celle-là et dit que la demande est partie.
    fixerDemandeEnvoyee({ fid: fidRejoint, pour });
    await enterApp();
  } catch (err) {
    // Réponse immédiate (code refusé) : « Un instant… » restait invisible et un 2e appui semblait ne rien faire
    // (banc d'utilisateurs du 19/11). Il reste au moins 0,6 s avant que le message revienne.
    await new Promise((r) => setTimeout(r, Math.max(0, 600 - (Date.now() - debutJoin))));
    if (err instanceof CodeInconnuError) {
      console.warn('Code refusé');
      // Code venu d'un lien : il était caché ; on le montre pour qu'il puisse être corrigé.
      forgetInviteCode();
      $('join-code-wrap').hidden = false;
    } else console.error(err);
    // Même code refusé une 2e fois : le message change pour montrer que l'app a bien réessayé (banc du 19/11).
    const encore = err instanceof CodeInconnuError && dernierCodeRefuse === code;
    if (err instanceof CodeInconnuError) dernierCodeRefuse = code;
    showError($('join-error'), encore ? CODE_ENCORE_INCONNU : err instanceof CodeInconnuError ? CODE_INCONNU
      : 'Impossible de rejoindre pour le moment. Vérifiez la connexion internet.');
  } finally {
    button.disabled = false;
    button.textContent = libelle;
  }
});
// Le code est retouché : l'ancien message d'erreur s'en va.
$('join-code').addEventListener('input', () => { if (!$('join-error').hidden) showError($('join-error'), ''); });


export { CODE_INCONNU };
