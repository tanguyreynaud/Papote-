# Appels : ce qu'il reste à essayer en vrai

Les essais automatiques (`tests/parcours-mamie/scenarios/reseaux-*.test.js`) imitent les réseaux avec de faux relais.
Ils ne remplacent pas un vrai iPhone, une vraie antenne ni la vraie tablette. À refaire à chaque changement du code
des appels, avec l'appli publiée et l'APK de la tablette à jour.

Pendant chaque essai, regarder trois choses : l'image arrive en moins de 5 s, le son n'a pas de retard, et quand le
réseau change l'écran dit « Reconnexion… » quelques secondes puis l'appel reprend sans que personne ne raccroche.

## Avec l'iPhone (Safari, puis Chrome)

1. iPhone en Wi-Fi, tablette en Wi-Fi : appel vidéo, 1 minute.
2. iPhone en 4G (Wi-Fi coupé), tablette en Wi-Fi : appel vidéo, 1 minute.
3. En plein appel, couper le Wi-Fi de l'iPhone (il passe en 4G) : l'appel reprend en moins de 10 s.
4. En plein appel, rallumer le Wi-Fi de l'iPhone : l'appel continue.
5. En plein appel, mode avion 10 s puis retour : « Reconnexion… », puis l'appel reprend.
6. En plein appel, mode avion 40 s : la tablette raccroche seule au bout de 30 s, l'iPhone affiche la fin de l'appel.
7. En plein appel, passer 5 s dans une autre appli puis revenir : image et son repartent des deux côtés.
8. En plein appel, verrouiller l'iPhone 5 s puis le rouvrir : pareil.
9. Recevoir un appel téléphonique ou un message pendant l'appel, le refuser : l'appel Papote reprend.

## Avec la tablette

10. Tablette sur sa carte SIM seule (Wi-Fi de la tablette coupé), iPhone en 4G : appel vidéo, 1 minute. C'est le cas le
    plus dur : tout passe par le relais.
11. En plein appel, débrancher la box : la tablette passe sur sa carte SIM, l'appel reprend.
12. En plein appel, rebrancher la box : l'appel continue.
13. Mamie appelle (bouton d'appel de la tablette), le proche décroche, puis coupe son Wi-Fi : ils s'entendent de nouveau.
14. Volume : au décroché, la voix du proche est forte tout de suite et le reste. Dans le journal de la tablette, la
    ligne « Volume de l'appel : cran X sur Y » donne le réglage appliqué (deux fois : au décroché, puis 1,5 s après).
15. Appel de 10 minutes sans rien toucher : pas de coupure, pas de retard qui grandit.

## Ce que les essais automatiques ne voient pas du tout

- Le relais de Cloudflare sur un réseau qui bloque tout sauf le web (Wi-Fi d'hôtel, d'hôpital, d'entreprise) : appeler
  une fois depuis un tel réseau.
- Un appel de plus de 3 heures (renouvellement des accès au relais) : imité seulement.
- La sonnerie du téléphone du proche appli fermée, et le réveil de la tablette par notification.
