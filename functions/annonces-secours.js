// Ce qui est en panne (Tanguy, 30/12 : « on pense que plus rien ne fonctionne ») : le message ne parle que de ça, et chaque
// famille lit en plus ce que devient le SOS chez elle. Avec une carte SIM, le SOS et le téléphone ne passent pas par
// Papote ; sur la box, le SOS est un appel Papote (textesSos, web/js/prix-formule.js).
const SIM = 'Les appels par téléphone et le SOS ne sont pas touchés.';
const SECOURS = {
  video: { sim: SIM, box: 'Le SOS peut ne pas marcher non plus. En attendant, prenez des nouvelles autrement.' },
  photos: { sim: SIM, box: 'Cette panne ne touche pas le SOS.' },
  tout: { sim: SIM, box: 'Le SOS ne marche pas non plus. En attendant, prenez des nouvelles autrement.' },
};

module.exports = { SECOURS };
