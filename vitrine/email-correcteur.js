// Faute de frappe dans l'adresse e-mail (Tanguy, 12/11, point 43) : « gmail.con », « hotmial.fr », « orange.f »…
// La page propose « Vouliez-vous dire … ? » avec un bouton « Corriger », sans bloquer. Seules les fautes sûres
// (« gmial.com ») sont refusées au moment de payer (31/12) ; une adresse rare reste valable. Aucune IA, aucun appel extérieur : une liste des boîtes courantes en France.
// Utilisé par commande.html et « Être prévenu » (accueil.html) ; testé par functions/email-correcteur.test.js.
(function (racine) {
  var DOMAINES = ['gmail.com', 'hotmail.fr', 'hotmail.com', 'yahoo.fr', 'yahoo.com', 'orange.fr', 'wanadoo.fr', 'free.fr',
    'sfr.fr', 'laposte.net', 'outlook.fr', 'outlook.com', 'live.fr', 'live.com', 'msn.com', 'icloud.com', 'me.com',
    'bbox.fr', 'neuf.fr', 'aol.com', 'gmx.fr', 'gmx.com', 'numericable.fr', 'protonmail.com', 'proton.me', 'club-internet.fr', 'aliceadsl.fr'];
  // Domaines qui n'existent pas pour des e-mails mais qu'on tape souvent.
  var DIRECTS = { 'gmail.fr': 'gmail.com', 'gmail.co': 'gmail.com', 'gmail': 'gmail.com', 'hotmail': 'hotmail.fr', 'orange': 'orange.fr',
    'free': 'free.fr', 'yahoo': 'yahoo.fr', 'icloud.fr': 'icloud.com', 'laposte.fr': 'laposte.net', 'outlook': 'outlook.fr' };
  // Fin d'adresse mal tapée, pour n'importe quel domaine (« monentreprise.con »).
  var FINS = { con: 'com', cmo: 'com', ocm: 'com', cm: 'com', comm: 'com', vom: 'com', xom: 'com', co: null,
    fe: 'fr', f: 'fr', frr: 'fr', rf: 'fr', ft: 'fr', dr: 'fr', nte: 'net', ent: 'net', nett: 'net' };

  // Vraies boîtes qui ressemblent aux nôtres (31/12) : avant, « mail.com », « hotmail.be » ou « yahoo.be » étaient pris pour
  // des fautes, alors que la Belgique est livrée. Jamais de proposition pour elles.
  var VRAIS = ['mail.com', 'mail.fr', 'email.com', 'ymail.com', 'rocketmail.com', 'googlemail.com', 'fastmail.com', 'hushmail.com', 'mailo.com', 'dbmail.com',
    'aon.com', 'aon.at', 'orange.com', 'orange.be', 'free.com', 'sfr.com', 'bbox.com', 'wanadoo.com', 'wanadoo.es', 'wanadoo.nl', 'mac.com', 'we.com', 'box.fr',
    'pm.me', 'tuta.com', 'telenet.be', 'skynet.be', 'proximus.be', 'voo.be', 'gmx.net', 'web.de', 'post.lu', 'pt.lu', 'neuf.com', 'love.com', 'five.com', 'orage.fr'];
  // Marques présentes dans beaucoup de pays : « hotmail.it », « yahoo.co.uk », « gmx.de »…
  var PAYS = /^(hotmail|live|outlook|yahoo|gmx|msn)\.(co\.|com\.)?[a-z]{2}$/;
  function vrai(d) {
    if (VRAIS.indexOf(d) >= 0) return true;
    var bout = d.slice(d.lastIndexOf('.') + 1);
    return PAYS.test(d) && !FINS[bout] && bout !== 'co' && bout !== 'om';
  }
  // Noms assez longs et assez connus pour qu'une seule faute ne laisse aucun doute (même première lettre) : « gmial »,
  // « hotmial », « wanado »… Les courts (free, sfr, live, me) sont trop près de vrais domaines : proposés, pas imposés.
  var MARQUES = { gmail: 'gmail.com', hotmail: 'hotmail.fr', outlook: 'outlook.fr', yahoo: 'yahoo.fr', wanadoo: 'wanadoo.fr',
    laposte: 'laposte.net', icloud: 'icloud.com', orange: 'orange.fr', protonmail: 'protonmail.com' };
  var MOTS = ['orage', 'orages', 'oranger', 'oranges', 'la-poste', 'cloud'];
  function marque(domaine) {
    var point = domaine.indexOf('.');
    var nom = point < 0 ? domaine : domaine.slice(0, point);
    if (MOTS.indexOf(nom) >= 0) return null;
    for (var m in MARQUES) {
      if (nom === m || (nom[0] === m[0] && distance(nom, m) === 1)) return m;
    }
    return null;
  }

  // Distance de Damerau-Levenshtein (insertion, suppression, remplacement, deux lettres inversées).
  function distance(a, b) {
    var d = [];
    for (var i = 0; i <= a.length; i++) { d[i] = [i]; }
    for (var j = 0; j <= b.length; j++) { d[0][j] = j; }
    for (i = 1; i <= a.length; i++) {
      for (j = 1; j <= b.length; j++) {
        var c = a[i - 1] === b[j - 1] ? 0 : 1;
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
    return d[a.length][b.length];
  }

  // Adresse corrigée à proposer, ou null si rien ne semble faux (ou si on ne sait pas).
  function suggestion(saisie) {
    var mel = String(saisie || '').trim().toLowerCase().replace(/\s+/g, '');
    var at = mel.lastIndexOf('@');
    if (at < 1 || at === mel.length - 1) return null;
    var nom = mel.slice(0, at);
    var domaine = mel.slice(at + 1).replace(/\.+$/, '').replace(/,/g, '.').replace(/\.{2,}/g, '.');
    if (DOMAINES.indexOf(domaine) >= 0) return domaine === mel.slice(at + 1) ? null : nom + '@' + domaine;
    if (vrai(domaine)) return null;
    // « gmial.fr », « hotmial.net » : la marque est claire, sa fin d'adresse est gardée si elle existe.
    var m = marque(domaine);
    if (m) {
      var bout = domaine.slice(domaine.lastIndexOf('.') + 1);
      bout = FINS[bout] || bout;
      if (DOMAINES.indexOf(m + '.' + bout) >= 0) return nom + '@' + m + '.' + bout;
      if (vrai(m + '.' + bout) && domaine.indexOf(m + '.') !== 0) return nom + '@' + m + '.' + bout;
      if (bout === 'co' || bout === 'om' || bout === 'cm') return nom + '@' + (m === 'orange' || m === 'wanadoo' || m === 'laposte' ? MARQUES[m] : m + '.com');
      return nom + '@' + MARQUES[m];
    }
    if (DIRECTS[domaine]) return nom + '@' + DIRECTS[domaine];
    var meilleur = null;
    var ecart = Infinity;
    DOMAINES.forEach(function (d) {
      var e = distance(domaine, d);
      if (e < ecart) { ecart = e; meilleur = d; }
    });
    // Une faute pour un domaine court, deux pour un long (« hotmial.fr », « gmal.com », « wanado.fr »).
    if (meilleur && ecart <= (meilleur.length <= 7 ? 1 : 2)) return nom + '@' + meilleur;
    var point = domaine.lastIndexOf('.');
    if (point > 0) {
      var fin = FINS[domaine.slice(point + 1)];
      if (fin) return nom + '@' + domaine.slice(0, point + 1) + fin;
    }
    return null;
  }

  // Faute SÛRE (Tanguy, 31/12 : « pour gmial, hotmial, il faut en demander une valide ») : l'adresse corrigée, que la
  // commande impose. null s'il reste un doute : l'adresse est alors seulement proposée, le client peut garder la sienne.
  function sure(saisie) {
    var propose = suggestion(saisie);
    if (!propose) return null;
    var domaine = nettoyer(saisie).split('@').pop();
    if (/,|\.\.|\.$/.test(domaine)) return propose;
    var bout = domaine.slice(domaine.lastIndexOf('.') + 1);
    if (domaine.indexOf('.') < 0 || (FINS[bout] && bout !== 'cm')) return propose; // cette fin d'adresse n'existe pas (« .con »)
    var m = marque(domaine);
    if (!m) return null;
    // Marque bien écrite, fin inattendue : sûre pour Gmail et iCloud, qui n'en ont qu'une ; « laposte.fr » est vrai.
    if (domaine.slice(0, domaine.indexOf('.')) === m) return m === 'gmail' || m === 'icloud' || /^c?om?$|^cm$/.test(bout) ? propose : null;
    return propose;
  }

  // Branche la proposition sous un champ e-mail. La proposition apparaît quand le client quitte le champ ou s'arrête
  // de taper ; « Corriger » remplace l'adresse et prévient la page (évènement input) ; rien n'est bloqué ici (« Payer », lui, impose les fautes sûres : sure).
  function brancher(champ) {
    if (!champ || champ.dataset.correcteur) return;
    champ.dataset.correcteur = '1';
    var bulle = document.createElement('p');
    bulle.className = 'mel-suggestion';
    bulle.hidden = true;
    bulle.setAttribute('role', 'status');
    var texte = document.createElement('span');
    var bouton = document.createElement('button');
    bouton.type = 'button';
    bouton.textContent = 'Corriger';
    bulle.append(texte, bouton);
    var parent = champ.closest('label') || champ;
    parent.insertAdjacentElement('afterend', bulle);
    var propose = null;
    var minuterie = null;
    function verifier() {
      propose = suggestion(champ.value);
      if (!propose) { bulle.hidden = true; return; }
      var adresse = document.createElement('b');
      adresse.textContent = propose;
      adresse.style.overflowWrap = 'anywhere';
      // Le « ? » reste collé à l'adresse (espace insécable) : jamais seul sur une ligne.
      texte.replaceChildren('Vouliez-vous dire ', adresse, '\u00a0?');
      bulle.hidden = false;
    }
    champ.addEventListener('input', function () {
      clearTimeout(minuterie);
      if (!bulle.hidden && !suggestion(champ.value)) bulle.hidden = true;
      minuterie = setTimeout(verifier, 900);
    });
    champ.addEventListener('blur', function () { clearTimeout(minuterie); verifier(); });
    bouton.addEventListener('click', function () {
      if (!propose) return;
      champ.value = propose;
      bulle.hidden = true;
      champ.dispatchEvent(new Event('input', { bubbles: true }));
      clearTimeout(minuterie);
      // Téléphone : le clavier ne se rouvre pas tout seul (Tanguy, 07/12) ; l'adresse corrigée se voit dans le champ.
      if (!(window.matchMedia && matchMedia('(hover:none) and (pointer:coarse)').matches)) champ.focus();
    });
  }

  // Adresse e-mail propre (Tanguy, 14/12) : le clavier du téléphone traitait l'adresse comme une phrase (« Francis. Parot@orange. fr »,
  // majuscule, mot souligné en rouge). Plus aucun espace, tout en minuscules.
  function nettoyer(valeur) {
    return String(valeur || '').replace(/[\s\u00a0\u200b]+/g, '').toLowerCase();
  }

  // Sur TOUS les champs e-mail de la page, même ceux créés plus tard : clavier e-mail, ni majuscule, ni correction, ni
  // soulignement ; un espace tapé disparaît aussitôt (jamais pendant qu'un mot se compose : le clavier Android se
  // mélangerait) ; en quittant le champ, l'adresse est remise en minuscules.
  var REGLAGES = [['inputmode', 'email'], ['autocapitalize', 'none'], ['autocorrect', 'off'], ['spellcheck', 'false']];
  function estEmail(el) { return el && el.tagName === 'INPUT' && el.type === 'email'; }
  function preparer(el) {
    if (!estEmail(el) || el.dataset.melPropre) return;
    el.dataset.melPropre = '1';
    REGLAGES.forEach(function (r) { if (!el.hasAttribute(r[0])) el.setAttribute(r[0], r[1]); });
  }
  function remplacer(el, propre) {
    if (el.value === propre) return;
    var fin = el.value.length - (el.selectionEnd == null ? el.value.length : el.selectionEnd);
    el.value = propre;
    try { if (document.activeElement === el) { var pos = Math.max(0, propre.length - fin); el.setSelectionRange(pos, pos); } } catch (e) { /* type email : pas de curseur sur certains navigateurs */ }
  }
  if (typeof document === 'object' && document.addEventListener) {
    var tout = function () { Array.prototype.forEach.call(document.querySelectorAll('input[type=email]'), preparer); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tout); else tout();
    document.addEventListener('focusin', function (e) { preparer(e.target); }, true);
    document.addEventListener('input', function (e) {
      var el = e.target;
      if (!estEmail(el) || e.isComposing || !/[\s\u00a0\u200b]/.test(el.value)) return;
      remplacer(el, el.value.replace(/[\s\u00a0\u200b]+/g, ''));
    }, true);
    document.addEventListener('focusout', function (e) { if (estEmail(e.target)) remplacer(e.target, nettoyer(e.target.value)); }, true);
    // Envoi du formulaire : l'adresse part propre, quel que soit le code de la page.
    document.addEventListener('submit', function (e) {
      Array.prototype.forEach.call(e.target.querySelectorAll ? e.target.querySelectorAll('input[type=email]') : [], function (el) { remplacer(el, nettoyer(el.value)); });
    }, true);
  }

  var api = { suggestion: suggestion, sure: sure, brancher: brancher, distance: distance, nettoyer: nettoyer };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else racine.papoteEmail = api;
})(this);
