/*
 * Saint ou fête de chaque jour, montré sur l'écran Météo de « Loisirs » (24/12). Liste écrite pour Papote d'après le
 * calendrier français courant : rien n'est téléchargé. Une ligne par mois, le 1er d'abord ; février a son 29.
 * « + » = « Sainte », « - » = « Saint », sinon le texte tel quel.
 */
(function () {
  'use strict';
  var MOIS = [
    'Jour de l’An|-Basile|+Geneviève|-Odilon|-Édouard|-Melaine|-Raymond|-Lucien|+Alix|-Guillaume|-Paulin|+Tatiana|+Yvette|+Nina|-Rémi|-Marcel|+Roseline|+Prisca|-Marius|-Sébastien|+Agnès|-Vincent|-Barnard|-François de Sales|Conversion de saint Paul|+Paule|+Angèle|-Thomas d’Aquin|-Gildas|+Martine|+Marcelle',
    '+Ella|Chandeleur|-Blaise|+Véronique|+Agathe|-Gaston|+Eugénie|+Jacqueline|+Apolline|-Arnaud|Notre-Dame de Lourdes|-Félix|+Béatrice|-Valentin|-Claude|+Julienne|-Alexis|+Bernadette|-Gabin|+Aimée|-Damien|+Isabelle|-Lazare|-Modeste|-Roméo|-Nestor|+Honorine|-Romain|-Auguste',
    '-Aubin|-Charles le Bon|-Guénolé|-Casimir|+Olive|+Colette|+Félicité|-Jean de Dieu|+Françoise|-Vivien|+Rosine|+Justine|-Rodrigue|+Mathilde|+Louise|+Bénédicte|-Patrick|-Cyrille|-Joseph|-Herbert|+Clémence|+Léa|-Victorien|+Catherine de Suède|Annonciation|+Larissa|-Habib|-Gontran|+Gwladys|-Amédée|-Benjamin',
    '-Hugues|+Sandrine|-Richard|-Isidore|+Irène|-Marcellin|-Jean-Baptiste de La Salle|+Julie|-Gautier|-Fulbert|-Stanislas|-Jules|+Ida|-Maxime|-Paterne|-Benoît-Joseph|-Anicet|-Parfait|+Emma|+Odette|-Anselme|-Alexandre|-Georges|-Fidèle|-Marc|+Alida|+Zita|+Valérie|+Catherine de Sienne|-Robert',
    'Fête du Travail|-Boris|Saints Philippe et Jacques|-Sylvain|+Judith|+Prudence|+Gisèle|Victoire de 1945|-Pacôme|+Solange|+Estelle|-Achille|+Rolande|-Matthias|+Denise|-Honoré|-Pascal|-Éric|-Yves|-Bernardin|-Constantin|-Émile|-Didier|-Donatien|+Sophie|-Bérenger|-Augustin de Cantorbéry|-Germain|-Aymar|-Ferdinand|Visitation',
    '-Justin|+Blandine|-Kévin|+Clotilde|-Igor|-Norbert|-Gilbert|-Médard|+Diane|-Landry|-Barnabé|-Guy|-Antoine de Padoue|-Élisée|+Germaine|-Jean-François Régis|-Hervé|-Léonce|-Romuald|-Silvère|-Rodolphe|-Alban|+Audrey|-Jean-Baptiste|-Prosper|-Anthelme|-Fernand|-Irénée|Saints Pierre et Paul|-Martial',
    '-Thierry|-Martinien|-Thomas|-Florent|-Antoine-Marie|+Mariette|-Raoul|-Thibaut|+Amandine|-Ulrich|-Benoît|-Olivier|Saints Henri et Joël|Fête nationale|-Donald|Notre-Dame du Mont-Carmel|+Charlotte|-Frédéric|-Arsène|+Marina|-Victor|+Marie-Madeleine|+Brigitte|+Christine|-Jacques|Sainte Anne et saint Joachim|+Nathalie|-Samson|+Marthe|+Juliette|-Ignace de Loyola',
    '-Alphonse|-Julien Eymard|+Lydie|-Jean-Marie Vianney|-Abel|Transfiguration|-Gaétan|-Dominique|-Amour|-Laurent|+Claire|+Clarisse|-Hippolyte|-Évrard|Assomption|-Armel|-Hyacinthe|+Hélène|-Jean Eudes|-Bernard|-Christophe|-Fabrice|+Rose de Lima|-Barthélemy|-Louis|+Natacha|+Monique|-Augustin|+Sabine|-Fiacre|-Aristide',
    '-Gilles|+Ingrid|-Grégoire|+Rosalie|+Raïssa|-Bertrand|+Reine|Nativité de Marie|-Alain|+Inès|-Adelphe|-Apollinaire|-Aimé|La Sainte Croix|-Roland|+Édith|-Renaud|+Nadège|+Émilie|-Davy|-Matthieu|-Maurice|-Constant|+Thècle|-Hermann|Saints Côme et Damien|-Vincent de Paul|-Venceslas|Saints Michel, Gabriel et Raphaël|-Jérôme',
    '+Thérèse|-Léger|-Gérard|-François d’Assise|+Fleur|-Bruno|-Serge|+Pélagie|-Denis|-Ghislain|-Firmin|-Wilfried|-Géraud|-Juste|+Thérèse d’Avila|+Edwige|-Baudouin|-Luc|-René|+Adeline|+Céline|+Élodie|-Jean de Capistran|-Florentin|-Crépin|-Dimitri|+Émeline|Saints Simon et Jude|-Narcisse|+Bienvenue|-Quentin',
    'Toussaint|Jour des Défunts|-Hubert|-Charles|+Sylvie|+Bertille|+Carine|-Geoffroy|-Théodore|-Léon|Armistice de 1918|-Christian|-Brice|-Sidoine|-Albert|+Marguerite|+Élisabeth|+Aude|-Tanguy|-Edmond|Présentation de Marie|+Cécile|-Clément|+Flora|+Catherine|+Delphine|-Séverin|-Jacques de la Marche|-Saturnin|-André',
    '+Florence|+Viviane|-François Xavier|+Barbara|-Gérald|-Nicolas|-Ambroise|Immaculée Conception|-Pierre Fourier|-Romaric|-Daniel|+Jeanne-Françoise de Chantal|+Lucie|+Odile|+Ninon|+Alice|-Gaël|-Gatien|-Urbain|-Abraham|-Pierre Canisius|+Françoise-Xavière|-Armand|+Adèle|Noël|-Étienne|-Jean|Saints Innocents|-David|-Roger|-Sylvestre'
  ];
  window.PapoteSaints = {
    // mois : 0 à 11, jour : 1 à 31
    du: function (mois, jour) {
      var s = (MOIS[mois] || '').split('|')[jour - 1] || '';
      return s.charAt(0) === '+' ? 'Sainte ' + s.slice(1) : s.charAt(0) === '-' ? 'Saint ' + s.slice(1) : s;
    }
  };
})();
