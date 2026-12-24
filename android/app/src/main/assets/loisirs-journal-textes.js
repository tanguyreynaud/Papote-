/*
 * « Journal du jour » : les histoires, par date (mois-jour). Écrites avec nos mots, faits vérifiés sur deux sites
 * (liens dans android/journal-sources.md). Règles de Tanguy (24/12) : des histoires vraiment intéressantes, dire toujours
 * qui est la personne et pourquoi on en parle, « Ce jour-là » connu de presque tous, rien d'infantilisant ; Femme et Homme du
 * jour sont nés ce jour-là, ou ont fait leur exploit ce jour-là, et la première page le dit.
 * pages : [titre (36 lettres au plus), texte (235 au plus)] ; dessin : voir loisirs-journal.js.
 */
window.PapoteJournalTextes = {
  '01-01': {
    femme: { dessin: 'radio', pages: [
      ['Noor, la radio secrète', 'Noor Inayat Khan est née un 1er janvier, en 1914. Elle a grandi près de Paris, jouait de la harpe et écrivait pour les enfants. En 1943, les Anglais l’envoient dans la France occupée, pour tenir une radio secrète.'],
      ['Elle refuse de partir', 'Son réseau est arrêté. Londres propose de la ramener. Elle reste : il n’y a plus qu’elle pour envoyer les messages. Elle tient plus de trois mois. Prise, elle n’aide pas l’ennemi. Elle est morte à 30 ans, en héroïne.']
    ] },
    homme: { dessin: 'medaille', pages: [
      ['Le père des Jeux olympiques', 'Pierre de Coubertin est né un 1er janvier, en 1863, à Paris. Ce baron a un rêve : faire revivre les Jeux de la Grèce antique. En 1896, il y arrive : les premiers Jeux olympiques modernes ont lieu à Athènes.'],
      ['Un cœur resté en Grèce', 'C’est lui aussi qui a imaginé les cinq anneaux, en 1913. Mais il ne voulait pas de femmes aux Jeux ! Elles sont venues quand même. Il est enterré en Suisse. Son cœur, lui, repose en Grèce, à Olympie.']
    ] },
    jour: { dessin: 'franc', pages: [
      ['1960 : le nouveau franc', 'Le 1er janvier 1960, les Français changent de monnaie. Cent anciens francs deviennent un seul nouveau franc. Du jour au lendemain, il faut enlever deux zéros à tous les prix : 1 000 francs n’en font plus que 10.'],
      ['Une habitude tenace', 'Pendant des années, on a continué à compter en anciens francs. « Un million », cela voulait souvent dire 10 000 nouveaux francs. Certains le faisaient encore à l’arrivée de l’euro, en 2002. Et vous ?']
    ] },
    nature: { dessin: 'gui', pages: [
      ['Le gui vit dans les arbres', 'L’hiver, on voit de grosses boules vertes dans les arbres sans feuilles. C’est le gui. Il ne pousse jamais dans la terre : il s’accroche à une branche et boit la sève de l’arbre. Les druides le croyaient sacré.'],
      ['Semé par les oiseaux', 'Ses baies blanches sont très collantes. Quand un oiseau en mange, il s’essuie le bec sur une branche, et la graine y reste. Un nouveau gui peut pousser là. Mais pour nous, ces baies sont du poison : on n’y goûte pas.']
    ] },
    culture: { dessin: 'rose', pages: [
      ['« La Vie en rose » au fond d’un tiroir', 'En 1945, Édith Piaf écrit les paroles d’une chanson d’amour. Autour d’elle, on n’y croit pas. Elle-même est déçue du résultat, et elle la laisse de côté pendant des mois.'],
      ['Sauvée par une amie', 'Une autre chanteuse, son amie Marianne Michel, la reprend dans les cabarets de Paris. Le public adore. Alors Piaf la chante à son tour, et « La Vie en rose » fait le tour du monde.']
    ] },
    region: { dessin: 'palais', pages: [
      ['Drôme : le palais du facteur', 'En 1879, à Hauterives, le facteur Ferdinand Cheval trébuche sur une drôle de pierre. Il la garde. Puis il en ramasse d’autres, chaque jour, pendant sa tournée de 32 kilomètres. Il a une idée : bâtir un palais.'],
      ['33 ans, tout seul', 'Il transporte ses pierres à la brouette et travaille la nuit. Au village, on le traite de fou. Il lui faut 33 ans. Aujourd’hui, son Palais idéal est un monument historique, visité par 150 000 personnes par an.']
    ] }
  }
};
