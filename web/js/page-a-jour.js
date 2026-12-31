// Premier module de l'appli : la page et les scripts vont-ils ensemble ? Réseau lent plus de 6 s juste après une
// publication : sw.js rend l'ancienne page gardée, avec les scripts neufs. Un script qui y cherche un élément nouveau
// s'arrête, et l'écran reste vide (24/12, puis relecture du 30/12). La page porte donc un numéro (index.html, meta
// « papote-page ») : s'il n'est pas le bon, rien ne démarre, la nouvelle page est demandée jusqu'au bout (sw.js la
// garde en passant), puis l'appli se recharge. index.html gagne un élément lu par un script : changer les deux numéros
// (tests/page-a-jour.test.js vérifie qu'ils sont égaux).
const PAGE = '2026-12-30';

const numero = (d) => d.querySelector('meta[name="papote-page"]')?.content || '';

async function reprendre() {
  try {
    const rep = await fetch('/', { cache: 'no-store' });
    const page = rep.ok ? numero(new DOMParser().parseFromString(await rep.text(), 'text/html')) : '';
    // La bonne page est là, gardée : le rechargement la rend même si le réseau traîne encore. Sinon on ne recharge pas.
    if (page === PAGE) {
      try { sessionStorage.setItem('papote.discret', '1'); } catch (e) { /* la fine barre se verra */ }
      setTimeout(() => location.reload(), 300);
      return;
    }
  } catch (e) { /* pas de réseau : on redemande */ }
  setTimeout(reprendre, 5000);
}

if (numero(document) !== PAGE) {
  reprendre();
  throw new Error('ancienne page, nouveaux scripts : la page se met à jour');
}
