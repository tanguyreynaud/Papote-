/*
 * Culture du « Défi du jour » (24/12), écrite pour Papote : rien n'est copié d'un site ni téléchargé.
 * dates : année|événement, à remettre dans l'ordre (« Avant, après »).
 * duos : { nom, l: ['à gauche|à droite'] }, à remettre ensemble ; jamais deux réponses possibles dans un même thème ; du plus connu au moins connu.
 * intrus : trois qui vont ensemble|l'intrus|ce que les trois autres ont en commun. doux : Classique ; corses : Expert.
 * croises : mot|définition (« Les mots croisés ») ; les grilles sont fabriquées par defi-exercices.js.
 * On parle à un adulte : ni leçon, ni guerre, ni malheur.
 */
(function () {
  'use strict';
  window.PapoteDefiCulture = {
    dates: [
      '800|Charlemagne devient empereur', '1492|Christophe Colomb en Amérique', '1515|François 1er gagne à Marignan', '1598|Henri IV signe l’édit de Nantes',
      '1682|Louis XIV s’installe à Versailles', '1783|Première montgolfière', '1789|La prise de la Bastille', '1804|Le sacre de Napoléon',
      '1862|« Les Misérables », de Victor Hugo', '1869|Le canal de Suez ouvre', '1875|L’Opéra Garnier ouvre', '1885|Pasteur et le vaccin contre la rage',
      '1886|La statue de la Liberté à New York', '1889|La tour Eiffel est inaugurée', '1895|Premier film des frères Lumière', '1900|Le métro de Paris ouvre',
      '1903|Le premier Tour de France', '1909|Blériot traverse la Manche', '1924|Les Jeux d’hiver de Chamonix', '1927|Lindbergh traverse l’Atlantique',
      '1929|La première aventure de Tintin', '1936|Les premiers congés payés', '1937|« Blanche-Neige », de Walt Disney', '1939|« Autant en emporte le vent »',
      '1943|« Le Petit Prince » paraît', '1945|Les Françaises votent enfin', '1946|Le premier Festival de Cannes', '1947|Christian Dior et le « New Look »',
      '1948|La 2 CV se montre au Salon', '1953|Le couronnement d’Elizabeth II', '1954|L’appel de l’abbé Pierre', '1955|La DS de Citroën',
      '1956|Grace Kelly épouse le prince Rainier', '1957|Le traité de Rome', '1958|Les débuts de la Ve République', '1959|« Ne me quitte pas », de Jacques Brel',
      '1960|Le nouveau franc', '1961|Gagarine dans l’espace', '1961|La Renault 4L', '1963|Le premier hypermarché français',
      '1964|« Le Gendarme de Saint-Tropez »', '1965|Le tunnel du Mont-Blanc ouvre', '1966|« La Grande Vadrouille »', '1967|La télévision passe à la couleur',
      '1968|Les Jeux d’hiver de Grenoble', '1969|Le premier pas sur la Lune', '1969|Le premier vol du Concorde', '1972|La Renault 5',
      '1973|« Les Aventures de Rabbi Jacob »', '1973|La tour Montparnasse ouvre', '1974|La majorité à 18 ans', '1977|Le Centre Pompidou ouvre',
      '1977|« La Guerre des étoiles »', '1978|« La Cage aux folles » au cinéma', '1981|Le premier TGV Paris-Lyon', '1982|La première Fête de la musique',
      '1982|La cinquième semaine de congés', '1983|Noah gagne Roland-Garros', '1984|La naissance de Canal+', '1985|Coluche crée les Restos du Cœur',
      '1986|Le musée d’Orsay ouvre', '1988|« Le Grand Bleu »', '1989|La pyramide du Louvre', '1989|La chute du mur de Berlin',
      '1992|Les Jeux d’hiver d’Albertville', '1994|Le tunnel sous la Manche', '1995|Le pont de Normandie', '1996|La brebis Dolly',
      '1998|Les Bleus champions du monde', '1999|La grande éclipse d’août', '2001|« Amélie Poulain » au cinéma', '2002|Les premiers billets en euros',
      '2003|Le dernier vol du Concorde', '2004|Le viaduc de Millau', '2007|Le premier iPhone', '2008|« Bienvenue chez les Ch’tis »',
      '2018|La deuxième étoile des Bleus', '2024|Les Jeux d’été à Paris', '2024|Notre-Dame de Paris rouvre'
    ],
    duos: [
      { nom: 'Duos : gourmandises', l: ['Montélimar|le nougat', 'Dijon|la moutarde', 'Aix-en-Provence|les calissons', 'Vichy|les pastilles', 'Bayonne|le jambon', 'Marseille|la bouillabaisse', 'Le Puy|les lentilles', 'Menton|les citrons', 'Guérande|le sel', 'Lyon|les quenelles', 'Cambrai|les bêtises', 'Reims|les biscuits roses', 'Nancy|les bergamotes', 'Commercy|les madeleines', 'Espelette|le piment', 'Cavaillon|les melons', 'Agen|les pruneaux', 'Cancale|les huîtres'] },
      { nom: 'Duos : les chansons', l: ['Édith Piaf|La Vie en rose', 'Jacques Brel|Ne me quitte pas', 'Georges Brassens|Les Copains d’abord', 'Charles Trenet|La Mer', 'Charles Aznavour|La Bohème', 'Joe Dassin|Les Champs-Élysées', 'Claude François|Alexandrie Alexandra', 'Michel Sardou|Les Lacs du Connemara', 'Tino Rossi|Petit Papa Noël', 'Johnny Hallyday|Que je t’aime', 'Barbara|L’Aigle noir', 'Gilbert Bécaud|Nathalie', 'Jean Ferrat|La Montagne', 'Dalida|Gigi l’Amoroso', 'Hugues Aufray|Santiano', 'Yves Montand|Les Feuilles mortes', 'Nino Ferrer|Le Sud', 'Mireille Mathieu|Mon credo'] },
      { nom: 'Duos : les livres', l: ['Victor Hugo|Les Misérables', 'Molière|L’Avare', 'La Fontaine|La Cigale et la Fourmi', 'Marcel Pagnol|La Gloire de mon père', 'Jules Verne|Michel Strogoff', 'Alexandre Dumas|Les Trois Mousquetaires', 'Saint-Exupéry|Le Petit Prince', 'Émile Zola|Germinal', 'Albert Camus|L’Étranger', 'Charles Perrault|Le Petit Poucet', 'Gustave Flaubert|Madame Bovary', 'Stendhal|Le Rouge et le Noir', 'Edmond Rostand|Cyrano de Bergerac', 'Balzac|Le Père Goriot', 'Maupassant|Bel-Ami', 'Colette|Le Blé en herbe', 'George Sand|La Mare au diable', 'Beaumarchais|Le Mariage de Figaro'] },
      { nom: 'Duos : les films', l: ['Fernandel|Don Camillo', 'Louis de Funès|Rabbi Jacob', 'Romy Schneider|Sissi', 'Charlie Chaplin|Les Temps modernes', 'Lino Ventura|Les Tontons flingueurs', 'Humphrey Bogart|Casablanca', 'Marilyn Monroe|Certains l’aiment chaud', 'Jacques Tati|Mon oncle', 'Catherine Deneuve|Les Parapluies de Cherbourg', 'Jean Gabin|La Grande Illusion', 'Jean Marais|La Belle et la Bête', 'Gérard Philipe|Fanfan la Tulipe', 'Audrey Hepburn|Vacances romaines', 'Jean-Paul Belmondo|L’Homme de Rio', 'Alain Delon|Plein Soleil', 'Raimu|La Femme du boulanger', 'Arletty|Hôtel du Nord'] },
      { nom: 'Duos : les capitales', l: ['Portugal|Lisbonne', 'Norvège|Oslo', 'Danemark|Copenhague', 'Grèce|Athènes', 'Autriche|Vienne', 'Hongrie|Budapest', 'Pologne|Varsovie', 'Irlande|Dublin', 'Suède|Stockholm', 'Maroc|Rabat', 'Égypte|Le Caire', 'Argentine|Buenos Aires', 'Suisse|Berne', 'Finlande|Helsinki', 'Roumanie|Bucarest', 'Canada|Ottawa', 'Australie|Canberra', 'Cuba|La Havane', 'Turquie|Ankara', 'Islande|Reykjavik', 'Kenya|Nairobi', 'Pérou|Lima', 'Bulgarie|Sofia'] },
      { nom: 'Duos : au fil de l’eau', l: ['Paris|la Seine', 'Bordeaux|la Garonne', 'Nantes|la Loire', 'Avignon|le Rhône', 'Strasbourg|le Rhin', 'Londres|la Tamise', 'Rome|le Tibre', 'Budapest|le Danube', 'Le Caire|le Nil', 'New York|l’Hudson', 'Montréal|le Saint-Laurent', 'Florence|l’Arno', 'Lisbonne|le Tage', 'Metz|la Moselle', 'Grenoble|l’Isère', 'Albi|le Tarn', 'Rennes|la Vilaine', 'Besançon|le Doubs', 'Moscou|la Moskova', 'Amiens|la Somme'] },
      { nom: 'Duos : les fromages', l: ['Le camembert|la Normandie', 'Le munster|l’Alsace', 'Le reblochon|la Savoie', 'Le maroilles|le Nord', 'Le roquefort|l’Aveyron', 'Le brie|la Seine-et-Marne', 'Le gouda|les Pays-Bas', 'La feta|la Grèce', 'Le gorgonzola|l’Italie', 'Le salers|l’Auvergne', 'L’époisses|la Bourgogne', 'Le brocciu|la Corse', 'L’ossau-iraty|le Pays basque', 'Le picodon|la Drôme', 'Le valençay|l’Indre', 'Le manchego|l’Espagne'] },
      { nom: 'Duos : découvertes', l: ['Louis Braille|l’écriture en relief', 'Les frères Montgolfier|le ballon à air chaud', 'Gutenberg|l’imprimerie', 'Les frères Lumière|le cinéma', 'Louis Pasteur|le vaccin contre la rage', 'Graham Bell|le téléphone', 'Alfred Nobel|la dynamite', 'Marie Curie|le radium', 'Alexander Fleming|la pénicilline', 'Roland Moreno|la carte à puce', 'Jean Mantelet|le moulin à légumes', 'René Laennec|le stéthoscope', 'Nicéphore Niépce|la photographie', 'Blaise Pascal|la machine à calculer', 'Benjamin Franklin|le paratonnerre'] },
      { nom: 'Duos : les beaux lieux', l: ['La Croisette|Cannes', 'La baie des Anges|Nice', 'La Canebière|Marseille', 'La place Bellecour|Lyon', 'Le Capitole|Toulouse', 'Le palais des Papes|Avignon', 'Le Vieux Bassin|Honfleur', 'La grande tapisserie|Bayeux', 'Le jardin de Monet|Giverny', 'Les 24 Heures|Le Mans', 'La place Stanislas|Nancy', 'La Maison carrée|Nîmes', 'La Petite France|Strasbourg', 'Les Quinconces|Bordeaux', 'L’Ange au sourire|Reims', 'La Vieille Bourse|Lille', 'Le Lion de Bartholdi|Belfort', 'Les Hospices|Beaune', 'Le Gros-Horloge|Rouen'] },
      { nom: 'Duos : les cris', l: ['Le corbeau|croasse', 'Le hibou|hulule', 'L’âne|brait', 'Le cheval|hennit', 'La poule|caquette', 'Le lion|rugit', 'Le pigeon|roucoule', 'Le loup|hurle', 'Le mouton|bêle', 'Le cerf|brame', 'L’éléphant|barrit', 'La cigogne|craquette', 'La grenouille|coasse', 'La pie|jacasse', 'Le dindon|glougloute', 'Le chameau|blatère'] },
      { nom: 'Duos : départements', l: ['13|Bouches-du-Rhône', '29|Finistère', '06|Alpes-Maritimes', '69|Rhône', '33|Gironde', '59|Nord', '31|Haute-Garonne', '67|Bas-Rhin', '44|Loire-Atlantique', '34|Hérault', '74|Haute-Savoie', '83|Var', '76|Seine-Maritime', '63|Puy-de-Dôme', '07|Ardèche', '14|Calvados', '35|Ille-et-Vilaine', '21|Côte-d’Or', '64|Pyrénées-Atlantiques', '87|Haute-Vienne', '50|Manche', '17|Charente-Maritime', '12|Aveyron', '56|Morbihan', '38|Isère'] },
      { nom: 'Duos : plats du monde', l: ['La paella|l’Espagne', 'La moussaka|la Grèce', 'Le tajine|le Maroc', 'Les sushis|le Japon', 'La fondue|la Suisse', 'Les nems|le Vietnam', 'Le risotto|l’Italie', 'Le guacamole|le Mexique', 'Le strudel|l’Autriche', 'Le goulasch|la Hongrie', 'La poutine|le Québec', 'La feijoada|le Brésil', 'Le bortsch|l’Ukraine', 'Le waterzooi|la Belgique', 'Les pastéis de nata|le Portugal', 'Le haggis|l’Écosse'] },
      { nom: 'Duos : inséparables', l: ['Roméo|Juliette', 'Bonnie|Clyde', 'Napoléon|Joséphine', 'Laurel|Hardy', 'Don Quichotte|Sancho Pança', 'Sherlock Holmes|le docteur Watson', 'Astérix|Obélix', 'Tintin|Milou', 'Boule|Bill', 'Tom|Jerry', 'Tristan|Iseut', 'Héloïse|Abélard', 'Orphée|Eurydice', 'Paul|Virginie', 'Ulysse|Pénélope', 'Quasimodo|Esmeralda', 'Fred Astaire|Ginger Rogers', 'Simone Signoret|Yves Montand'] },
      { nom: 'Duos : savoir-faire', l: ['Limoges|la porcelaine', 'Calais|la dentelle', 'Grasse|les parfums', 'Lyon|la soie', 'Besançon|les montres', 'Clermont-Ferrand|les pneus', 'Toulouse|les avions', 'Thiers|les couteaux', 'Cholet|les mouchoirs', 'Baccarat|le cristal', 'Quimper|la faïence', 'Aubusson|la tapisserie', 'Romans|les chaussures', 'Épinal|les images', 'Millau|les gants'] }
    ],
    intrus: {
      doux: [
        'Chambord|Chenonceau|Amboise|Versailles|Des châteaux de la Loire', 'Seine|Loire|Garonne|Vosges|Des fleuves', 'Camargue|Sologne|Beauce|Toscane|Des régions de France', 'Valjean|Javert|Cosette|Quasimodo|Dans « Les Misérables »',
        'Brel|Brassens|Trenet|Pagnol|Des chanteurs', 'Marteau|Tenaille|Tournevis|Passoire|Des outils', 'Piaf|Barbara|Dalida|Sagan|Des chanteuses', 'Lyon|Nantes|Lille|Genève|Des villes de France',
        'Harpagon|Tartuffe|Scapin|Cyrano|Chez Molière', 'Voltaire|Crapaud|Bergère|Commode|Des fauteuils', 'Clarinette|Hautbois|Flûte|Violoncelle|On souffle dedans', 'Bourgogne|Bordeaux|Beaujolais|Calvados|Des vins',
        'Renoir|Monet|Cézanne|Debussy|Des peintres', 'Ravel|Bizet|Berlioz|Matisse|Des compositeurs', 'Belote|Rami|Tarot|Pétanque|Des jeux de cartes', 'Béret|Casquette|Canotier|Écharpe|Pour la tête',
        'Mocassin|Escarpin|Espadrille|Bretelle|Des chaussures', 'Zola|Balzac|Flaubert|Rodin|Des écrivains', 'Basilic|Thym|Romarin|Radis|Des herbes pour la cuisine', 'Vénus|Mars|Saturne|Lune|Des planètes',
        'Saphir|Rubis|Émeraude|Ivoire|Des pierres précieuses', 'Peugeot|Renault|Citroën|Fiat|Des marques françaises', 'Madeleine|Financier|Cannelé|Quiche|Des douceurs', 'Soie|Laine|Coton|Nylon|Des matières naturelles',
        'Escrime|Judo|Boxe|Natation|Des sports de combat', 'Gilet|Pull|Chemise|Bermuda|Pour le haut du corps', 'Fernandel|Gabin|Raimu|Bocuse|Des acteurs', 'Corse|Sardaigne|Sicile|Bretagne|Des îles',
        'Cannes|Nice|Antibes|Biarritz|Des villes de la Côte d’Azur', 'Girolle|Cèpe|Morille|Endive|Des champignons', 'Saumon|Thon|Sardine|Moule|Des poissons', 'Anquetil|Hinault|Poulidor|Platini|Des cyclistes',
        'Saint-Lazare|Montparnasse|Austerlitz|Perrache|Des gares de Paris', 'Louvre|Orsay|Orangerie|Bercy|Des musées de Paris', 'Mont Blanc|Ventoux|Puy de Dôme|Vésuve|Des sommets français', 'Tisane|Thé|Café|Limonade|Des boissons chaudes'
      ],
      corses: [
        'Dauphin|Baleine|Cachalot|Requin|Des mammifères', 'Manchot|Autruche|Émeu|Pingouin|Des oiseaux qui ne volent pas', 'Tomate|Courgette|Aubergine|Carotte|Des fruits, pour les botanistes', 'Ottawa|Canberra|Brasilia|Sydney|Des capitales',
        'Garonne|Rhône|Loire|Marne|Des fleuves, jusqu’à la mer', 'Mercure|Vénus|Mars|Jupiter|Des planètes de roche', 'Violon|Alto|Contrebasse|Mandoline|Des instruments à archet', 'Sherlock Holmes|Hercule Poirot|Maigret|Fantômas|Des enquêteurs',
        'Rabbi Jacob|Le Corniaud|L’Aile ou la Cuisse|Mon oncle|Des films avec de Funès', 'Baeckeoffe|Choucroute|Flammekueche|Bouillabaisse|Des recettes d’Alsace', 'Kayak|Radar|Rotor|Radio|Ils se lisent dans les deux sens', 'Athos|Porthos|Aramis|Richelieu|Des mousquetaires',
        'Cumulus|Stratus|Cirrus|Mistral|Des nuages', 'Tramontane|Sirocco|Autan|Geyser|Des vents', 'Austerlitz|Iéna|Wagram|Waterloo|Des victoires de Napoléon', 'Merlot|Chardonnay|Pinot noir|Armagnac|Des cépages',
        'Nabucco|Carmen|La Traviata|Le Boléro|Des opéras', 'Hugo|Zola|Voltaire|Molière|Ils sont au Panthéon', 'Mirage|Concorde|Caravelle|Normandie|Des avions', 'Portugal|Espagne|Italie|Suisse|Des pays au bord de la mer',
        'Belgique|Espagne|Pays-Bas|Portugal|Des royaumes', 'Paris-brest|Saint-honoré|Opéra|Pissaladière|Des gâteaux', 'Amandine|Charlotte|Ratte|Reinette|Des pommes de terre', 'Golden|Reinette|Gala|Williams|Des pommes',
        'Comté|Beaufort|Cantal|Feta|Du lait de vache', 'Safran|Cannelle|Muscade|Ciboulette|Des épices', 'Cobalt|Outremer|Turquoise|Vermillon|Des bleus', 'Carmin|Écarlate|Garance|Indigo|Des rouges',
        'Colette|Sagan|Duras|Prévert|Des romancières', 'Ajaccio|Bastia|Calvi|Cagliari|Des villes de Corse', 'Ré|Oléron|Yeu|Porquerolles|Des îles de l’Atlantique', 'Tarn|Lot|Dordogne|Durance|Des rivières du Sud-Ouest',
        'Fémur|Tibia|Cubitus|Aorte|Des os', 'Gémeaux|Balance|Verseau|Centaure|Des signes du zodiaque', 'Tennis|Volley|Badminton|Escrime|Un filet au milieu', 'Rodin|Maillol|Bourdelle|Ravel|Des sculpteurs'
      ]
    },
    croises: [
      'PLAGE|On y pose sa serviette', 'LIVRE|Il se dévore sans fourchette', 'RADIO|Elle parle dans la cuisine', 'SABLE|Il s’écoule dans le sablier', 'MARCHE|On y va le panier au bras',
      'VALSE|Elle se danse à trois temps', 'BOUGIE|On la souffle à son anniversaire', 'JARDIN|On y cultive son bonheur', 'FACTEUR|Il passe avec le courrier', 'PHARE|Il guide les marins',
      'POMME|Newton la vit tomber', 'ORANGE|Fruit et couleur à la fois', 'CITRON|On le presse, même sans être en retard', 'MOULIN|Daudet en a envoyé des lettres', 'TRAIN|Il ne passe pas toujours à l’heure',
      'GARE|Lieu des retrouvailles', 'QUAI|Au bord du train ou du fleuve', 'OPERA|On y chante au lieu de parler', 'PIANO|Il a des touches noires et blanches', 'VIOLON|Il ne va pas sans archet',
      'TANGO|Il vient de Buenos Aires', 'CINEMA|Le septième art', 'ECRAN|La toile du projectionniste', 'ACTEUR|Il joue la comédie', 'SCENE|On y monte pour jouer',
      'BRIE|Un fromage de Meaux', 'BEURRE|Salé, pour les Bretons', 'CREPE|On la retourne à la Chandeleur', 'CIDRE|Il pétille en Normandie', 'HUITRE|Elle cache parfois une perle',
      'PERLE|Trésor de l’huître', 'BAGUE|Bijou de fiançailles', 'COLLIER|Il se porte autour du cou', 'MONTRE|Elle donne l’heure au poignet', 'HORLOGE|Son tic-tac remplit la maison',
      'NUAGE|Il passe dans le ciel', 'ORAGE|Il gronde les soirs d’été', 'NEIGE|Le manteau blanc de l’hiver', 'VERGLAS|Il transforme la route en patinoire', 'BRUME|Elle voile le petit matin',
      'SOLEIL|Celui de minuit brille au nord', 'ETOILE|Le berger a la sienne', 'LUNE|On la décroche par amour', 'AURORE|Quand la nuit s’en va', 'MATIN|Il commence au chant du coq',
      'CERISE|La dernière touche du gâteau', 'FRAISE|La gariguette en est une', 'MELON|Fruit ou chapeau', 'PECHE|Fruit ou loisir au bord de l’eau', 'RAISIN|En grappe avant d’être en bouteille',
      'VIGNE|Elle court sur les coteaux', 'CAVE|Les bonnes bouteilles y dorment', 'VERRE|On le lève à votre santé', 'TASSE|Elle attend le café', 'SUCRE|En morceaux ou en poudre',
      'SALADE|Verte, avec sa vinaigrette', 'OLIVE|Elle donne son huile', 'TOMATE|Farcie, elle régale', 'CAROTTE|Elle rend aimable, dit-on', 'POIREAU|Asperge du pauvre',
      'OIGNON|Il fait pleurer le cuisinier', 'RECETTE|Le secret du cuisinier', 'TABLIER|On l’enfile pour cuisiner', 'MARMITE|Obélix y tomba petit', 'CASSEROLE|Elle va sur le feu',
      'ROSE|Reine des fleurs', 'TULIPE|Fleur de Hollande', 'MUGUET|On l’offre le premier mai', 'LILAS|Mauve ou blanc, il embaume', 'VIOLETTE|Fleur modeste de Toulouse',
      'SAPIN|Roi des forêts à Noël', 'CHENE|Il donne des glands', 'FORET|Le domaine des grands arbres', 'SENTIER|Petit chemin', 'COLLINE|Plus douce que la montagne',
      'CHAMOIS|Acrobate des Alpes', 'MARMOTTE|Championne de la sieste', 'RENARD|Il flatte le corbeau', 'CORBEAU|Il lâche son fromage', 'CIGALE|Elle chante tout l’été',
      'FOURMI|Elle n’est pas prêteuse', 'ABEILLE|Ouvrière du miel', 'MIEL|Il coule de la ruche', 'RUCHE|Maison des abeilles', 'PAPILLON|Ancienne chenille',
      'CANARD|En confit, ou à l’orange', 'CYGNE|Noble oiseau du lac', 'HIBOU|Il veille quand on dort', 'MOUETTE|Elle rit au-dessus du port', 'DAUPHIN|Fils de roi ou roi des vagues',
      'BALEINE|Géante des mers', 'REQUIN|Spielberg en a fait une vedette', 'BATEAU|Il tangue sur les flots', 'VOILE|Le vent la gonfle', 'ANCRE|On la lève pour partir',
      'PORT|Abri des bateaux', 'MAREE|Elle monte et descend deux fois par jour', 'CORSE|L’île de Beauté', 'PARIS|Capitale des amoureux',
      'VENISE|La ville aux gondoles', 'ROME|Tous les chemins y mènent', 'ESPAGNE|On y danse le flamenco', 'EGYPTE|Pays des pyramides', 'BRETAGNE|Terre de menhirs',
      'VALISE|On la boucle avant de partir', 'VOYAGE|Il forme la jeunesse', 'BILLET|Pour le train ou dans la poche', 'CARTE|Postale, routière ou à jouer', 'LETTRE|Elle voyage sous enveloppe',
      'TIMBRE|Il fait voyager le courrier', 'STYLO|Il a remplacé la plume', 'PLUME|Légère, elle écrivait bien', 'PAPIER|Celui de verre est rugueux', 'JOURNAL|On y lit les nouvelles',
      'ROMAN|Une histoire à lire', 'POEME|Il a souvent des rimes', 'THEATRE|Il fait lever le rideau', 'RIDEAU|Il se tire à la fenêtre', 'FENETRE|On y prend l’air',
      'PORTE|On y frappe avant d’entrer', 'CLEF|Elle ouvre la porte', 'MAISON|Rien ne vaut la sienne', 'GRENIER|On y retrouve de vieux trésors', 'ESCALIER|Une marche après l’autre',
      'BALCON|Juliette y écoutait Roméo', 'FAUTEUIL|On s’y installe le soir', 'LAMPE|Aladin la frotta', 'MIROIR|Il réfléchit sans penser', 'TAPIS|Il vole dans les contes',
      'COUSSIN|Doux ami du canapé', 'LAINE|Elle se tricote l’hiver', 'AIGUILLE|Dans une botte de foin', 'BOUTON|Il ferme la chemise', 'CHAPEAU|On le tire pour féliciter',
      'ECHARPE|Elle tient chaud au cou', 'MANTEAU|On le sort aux premiers froids', 'ROBE|Longue pour le bal', 'SOIE|Le ver la file', 'DENTELLE|Fierté de Calais',
      'PARFUM|Quelques gouttes suffisent', 'BIJOU|Il se range dans un coffret', 'CADEAU|On le déballe', 'FETE|On y danse jusqu’au matin', 'MUSIQUE|Elle adoucit les mœurs',
      'REFRAIN|On le reprend en chœur', 'GUITARE|Brassens ne la quittait pas', 'ACCORDEON|Le piano du bal musette', 'TROMPETTE|L’instrument de Louis Armstrong', 'BELOTE|Quatre joueurs et un atout',
      'ATOUT|Il coupe à la belote', 'DAMIER|Plateau noir et blanc', 'TIERCE|Pari sur les chevaux', 'CHEVAL|Il galope', 'SELLE|Pour monter à cheval ou à vélo',
      'VELO|La petite reine', 'PEDALE|On appuie dessus pour avancer', 'BALLON|Le footballeur court après', 'TENNIS|On y joue à Roland-Garros', 'MAILLOT|Jaune pour le premier du Tour',
      'SOURIRE|Celui de la Joconde est célèbre', 'AMOUR|Il rend aveugle', 'BAISER|Celui de Rodin est en marbre', 'COPAIN|Il partage le pain', 'VOISIN|Il habite à côté',
      'SECRET|Il ne se répète pas', 'REVE|Il vient en dormant', 'SIESTE|Le petit somme d’après déjeuner', 'DIMANCHE|Jour du gigot', 'AUTOMNE|Saison des feuilles mortes'
    ]
  };
})();
