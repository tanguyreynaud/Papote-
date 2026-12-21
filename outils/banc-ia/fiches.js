// Fausses familles pour les questions posées « depuis l'appli » : la fiche du compte est écrite par le VRAI code
// (functions/fiche-chat.js resumeFamille + blocFiche), comme en production. Aucune vraie donnée.
// maintenant : lundi 21 décembre 2026, 10 h 17 (Paris).
'use strict';
const MIN = 60e3;
const H = 3600e3;
const J = 864e5;

module.exports = function familles(maintenant) {
  const tab = (o) => ({ appVersion: '2.99.145', sim: { reseau: 'Orange', signal: 3, dataCycleMo: 180 }, ...o });
  const base = (o = {}) => ({
    nom: 'Mamie Jeanne', veille: { de: 22, a: 7 }, proches: 6, enAttente: 0,
    abonnement: { statut: 'actif', finPeriode: new Date(maintenant + 12 * J) },
    sim: { statut: 'active', go: 1, activation: new Date(Date.parse('2026-11-02T10:00:00Z')) },
    commande: { recuLe: new Date(maintenant - 19 * J), expedition: 'envoyee' },
    ...o,
  });
  return {
    enLigne: { role: 'proprietaire', d: base({ tablettes: [tab({ lastOnline: new Date(maintenant - 2 * MIN), battery: { level: 100, charging: true }, lastSeen: new Date(maintenant - 25 * MIN), lastActive: new Date(maintenant - 3 * H) })] }) },
    horsLigne: { role: 'proprietaire', d: base({ tablettes: [tab({ lastOnline: new Date(maintenant - 6 * H - 15 * MIN), sim: { reseau: 'Orange', signal: 1, dataCycleMo: 240 }, battery: { level: 0, charging: false, unpluggedAt: new Date(maintenant - 2 * J) } })] }) },
    batterieFaible: { role: 'proprietaire', d: base({ tablettes: [tab({ lastOnline: new Date(maintenant - MIN), sim: { reseau: 'Orange', signal: 4, dataCycleMo: 300 }, battery: { level: 14, charging: false, unpluggedAt: new Date(maintenant - 5 * H) }, lastSeen: new Date(maintenant - 2 * H) })] }) },
    forfaitMoitie: { role: 'proprietaire', d: base({ tablettes: [tab({ lastOnline: new Date(maintenant - 3 * MIN), sim: { reseau: 'Orange', signal: 3, dataCycleMo: 560 }, battery: { level: 96, charging: true } })] }) },
    membre: { role: 'membre', d: base({ nom: 'Papi Louis', proches: 4, commande: { recuLe: new Date(maintenant - 70 * J), expedition: 'envoyee' }, tablettes: [tab({ lastOnline: new Date(maintenant - 4 * MIN), battery: { level: 88, charging: true } })] }) },
    impaye: { role: 'proprietaire', d: base({ abonnement: { statut: 'impaye', graceJusqua: new Date(maintenant + 3 * J) }, commande: { recuLe: new Date(maintenant - 75 * J), expedition: 'envoyee' }, tablettes: [tab({ lastOnline: new Date(maintenant - 5 * MIN), sim: { reseau: 'Orange', signal: 3, dataCycleMo: 150 }, battery: { level: 100, charging: true } })] }) },
  };
};
