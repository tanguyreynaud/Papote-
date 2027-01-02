// Dit tout de suite pourquoi un essai est rouge. Le rapport « spec » ne le dit qu'à la toute fin : un morceau arrêté
// avant (durée de GitHub dépassée, 02/01) ne laissait que les noms.
const { inspect } = require('node:util');

module.exports = async function* rapportRouge(source) {
  for await (const { type, data } of source) {
    if (type !== 'test:fail') continue;
    const cause = data.details?.error?.cause || data.details?.error;
    yield `\n>>> ROUGE : ${data.name}\n${inspect(cause).split('\n').slice(0, 30).join('\n')}\n<<<\n`;
  }
};
