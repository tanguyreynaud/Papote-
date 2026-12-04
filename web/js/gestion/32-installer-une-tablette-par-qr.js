// gestion.js, chapitre 32 : Installer une tablette par QR code (provisionnement Android, functions/installation-qr.js)
import { annoncer, boutonCharge } from '../dialogue.js';
import { appeler, messageErreur } from '../gestion-api.js';
import { $ } from './00-debut.js';
import { message } from './17-fenetres-et-formulaires.js';

// ---------- Installer une tablette par QR code (provisionnement Android, functions/installation-qr.js) ----------
// Le serveur donne le contenu du QR (APK de la dernière version, jeton de 24 h) ; le wifi, tapé ici, est ajouté
// dans le QR seulement : jamais envoyé au serveur, jamais enregistré (champs vidés à la fermeture).

let qrCharge = null;
function chargerQr() {
  qrCharge = qrCharge || new Promise((ok, ko) => {
    const script = document.createElement('script');
    script.src = 'vendor/qrcode.js';
    script.onload = ok;
    script.onerror = () => { qrCharge = null; ko(new Error('Dessin du QR code indisponible : rechargez la page.')); };
    document.head.append(script);
  });
  return qrCharge;
}

function installerRemettreAZero() {
  const f = $('f-installer');
  f.reset();
  f.hidden = false;
  f.querySelector('.f-msg').hidden = true;
  $('installer-qr').hidden = true;
  $('installer-qr-image').replaceChildren();
  $('installer-qr-info').textContent = '';
}
$('btn-installer-qr').addEventListener('click', () => {
  installerRemettreAZero();
  $('d-installer').showModal();
  $('f-installer').elements.wifi.focus();
});
// Fermée : plus rien du wifi ni du QR dans la page.
$('d-installer').addEventListener('close', installerRemettreAZero);
$('installer-autre').addEventListener('click', () => {
  installerRemettreAZero();
  $('f-installer').elements.wifi.focus();
});

let qrEnCours = false;
$('f-installer').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  // Double clic : un seul jeton.
  if (qrEnCours) return;
  qrEnCours = true;
  const bouton = f.querySelector('button[type="submit"]');
  bouton.disabled = true;
  boutonCharge(bouton, true);
  f.querySelector('.f-msg').hidden = true;
  try {
    const wifi = f.wifi.value.trim();
    const motDePasse = f.motDePasse.value;
    const [r] = await Promise.all([
      appeler('jetonInstallation', { canal: f.canal.value === 'test' ? 'test' : 'stable', essai: f.essai.checked }),
      chargerQr(),
    ]);
    if (!r || !r.provisionnement) throw new Error('Réponse du serveur incomplète : réessayez.');
    const contenu = { ...r.provisionnement };
    if (wifi) {
      contenu['android.app.extra.PROVISIONING_WIFI_SSID'] = wifi;
      if (motDePasse) {
        contenu['android.app.extra.PROVISIONING_WIFI_PASSWORD'] = motDePasse;
        contenu['android.app.extra.PROVISIONING_WIFI_SECURITY_TYPE'] = 'WPA';
      } else contenu['android.app.extra.PROVISIONING_WIFI_SECURITY_TYPE'] = 'NONE';
    }
    // Octets UTF-8 (nom de wifi accentué) : la tablette lit le QR en UTF-8.
    const avant = window.qrcode.stringToBytes;
    window.qrcode.stringToBytes = window.qrcode.stringToBytesFuncs['UTF-8'] || avant;
    // Correction « L » : plus gros carrés, plus facile à lire pour la caméra de la tablette (QR affiché sur un écran net).
    const qr = window.qrcode(0, 'L');
    try {
      qr.addData(JSON.stringify(contenu), 'Byte');
      qr.make();
    } finally {
      window.qrcode.stringToBytes = avant;
    }
    $('installer-qr-image').innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
    const expire = new Date(r.expire).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
    $('installer-qr-info').textContent = [
      `Valable jusqu'au ${expire}, pour une seule tablette.`,
      f.essai.checked ? 'Tablette d\'essai.' : null,
      f.canal.value === 'test' ? 'Canal test.' : null,
      wifi ? `Wifi « ${wifi} ».` : 'Sans wifi : par la 4G.',
      r.versionName ? `Papote ${r.versionName}.` : null,
    ].filter(Boolean).join(' ');
    f.motDePasse.value = '';
    f.hidden = true;
    $('installer-qr').hidden = false;
    annoncer('QR code prêt');
  } catch (err) {
    console.error(err);
    const code = (err && err.code) || '';
    message(f, code.endsWith('not-found') && /^not[- ]found$/i.test(err.message || '')
      ? 'L\'installation par QR n\'est pas encore en ligne (fonction jetonInstallation à publier).'
      : messageErreur(err));
  } finally {
    qrEnCours = false;
    bouton.disabled = false;
    boutonCharge(bouton, false);
  }
});

