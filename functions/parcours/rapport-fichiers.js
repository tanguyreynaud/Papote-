// Compte rendu de lancer.js : écrit chaque fichier de parcours dont au moins un essai est allé au bout.
module.exports = async function* fichiersVus(evenements) {
  const vus = new Set();
  for await (const { type, data } of evenements) {
    if ((type !== 'test:pass' && type !== 'test:fail') || !data.file || vus.has(data.file)) continue;
    vus.add(data.file);
    yield `${data.file}\n`;
  }
};
