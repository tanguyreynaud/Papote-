// Un faux relais TURN (RFC 8656), en UDP et en TCP, pour jouer les réseaux d'un appel sans rien en ligne :
// chaque « réseau » d'un appareil (son Wi-Fi, sa 4G) est un relais à part, que l'essai peut couper net (plus rien ne
// passe, comme un réseau qui tombe), ralentir, faire perdre des paquets, ou priver d'UDP (pare-feu d'entreprise,
// certaines 4G : seul le relais en TCP passe). Les appareils sont forcés à passer par leurs relais (reseaux.js) :
// couper le relais « Wi-Fi » du téléphone et ouvrir son relais « 4G », c'est le téléphone qui sort de la maison.
//
// Ce n'est pas un relais de production : pas de durée de vie des allocations, permissions jamais vérifiées, IPv4 seul.
// Ce qui compte ici est vrai : identifiants à durée limitée (401 puis MESSAGE-INTEGRITY vérifiée), allocation,
// ChannelBind / ChannelData, Send / Data, trames TCP.

const dgram = require('node:dgram');
const net = require('node:net');
const crypto = require('node:crypto');

const COOKIE = 0x2112A442;
const REALM = 'papote.test';
const A = {
  USERNAME: 0x0006, INTEGRITY: 0x0008, ERROR: 0x0009, CHANNEL: 0x000C, LIFETIME: 0x000D, PEER: 0x0012, DATA: 0x0013,
  REALM: 0x0014, NONCE: 0x0015, RELAYED: 0x0016, MAPPED: 0x0020,
};
const M = { BINDING: 0x001, ALLOCATE: 0x003, REFRESH: 0x004, SEND: 0x006, DATA: 0x007, PERMISSION: 0x008, CHANNEL: 0x009 };
const REQUETE = 0x000; const INDICATION = 0x010; const SUCCES = 0x100; const ERREUR = 0x110;

// Boucle locale : en TCP, Chromium n'atteint que 127.0.0.1 sans passer par un éventuel proxy de la machine ; en UDP, il
// y envoie aussi bien depuis sa carte réseau. PAPOTE_RELAIS_IP pour une autre adresse.
function adresseLocale() {
  return process.env.PAPOTE_RELAIS_IP || '127.0.0.1';
}

function lire(buf) {
  if (buf.length < 20 || buf.readUInt32BE(4) !== COOKIE) return null;
  const type = buf.readUInt16BE(0);
  const fin = 20 + buf.readUInt16BE(2);
  if (fin > buf.length) return null;
  const attrs = new Map();
  let debutIntegrite = -1;
  for (let i = 20; i + 4 <= fin;) {
    const t = buf.readUInt16BE(i);
    const l = buf.readUInt16BE(i + 2);
    if (t === A.INTEGRITY && debutIntegrite < 0) debutIntegrite = i;
    if (!attrs.has(t)) attrs.set(t, buf.subarray(i + 4, i + 4 + l));
    i += 4 + l + ((4 - (l % 4)) % 4);
  }
  return { methode: type & 0x3EEF, classe: type & 0x0110, tid: buf.subarray(8, 20), attrs, debutIntegrite, brut: buf };
}

const attribut = (type, valeur) => {
  const pad = (4 - (valeur.length % 4)) % 4;
  const b = Buffer.alloc(4 + valeur.length + pad);
  b.writeUInt16BE(type, 0);
  b.writeUInt16BE(valeur.length, 2);
  valeur.copy(b, 4);
  return b;
};
const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n >>> 0); return b; };
function adresseXor(ip, port) {
  const b = Buffer.alloc(8);
  b.writeUInt8(1, 1);
  b.writeUInt16BE(port ^ (COOKIE >>> 16), 2);
  const o = ip.split('.').map(Number);
  b.writeUInt32BE(((((o[0] << 24) | (o[1] << 16) | (o[2] << 8) | o[3]) >>> 0) ^ COOKIE) >>> 0, 4);
  return b;
}
function lireAdresseXor(b) {
  const port = b.readUInt16BE(2) ^ (COOKIE >>> 16);
  const n = (b.readUInt32BE(4) ^ COOKIE) >>> 0;
  return { ip: [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.'), port };
}
const erreur = (code, texte) => {
  const b = Buffer.alloc(4 + Buffer.byteLength(texte));
  b.writeUInt8(Math.floor(code / 100), 2);
  b.writeUInt8(code % 100, 3);
  b.write(texte, 4);
  return attribut(A.ERROR, b);
};

// Message complet ; avec `cle`, signé (MESSAGE-INTEGRITY : HMAC-SHA1 de tout ce qui précède, longueur comprise).
function ecrire(methode, classe, tid, attrs, cle = null) {
  const corps = Buffer.concat(attrs);
  const tete = Buffer.alloc(20);
  tete.writeUInt16BE(methode | classe, 0);
  tete.writeUInt32BE(COOKIE, 4);
  tid.copy(tete, 8);
  if (!cle) { tete.writeUInt16BE(corps.length, 2); return Buffer.concat([tete, corps]); }
  tete.writeUInt16BE(corps.length + 24, 2);
  const signature = crypto.createHmac('sha1', cle).update(tete).update(corps).digest();
  return Buffer.concat([tete, corps, attribut(A.INTEGRITY, signature)]);
}

function signatureJuste(msg, cle) {
  if (msg.debutIntegrite < 0) return false;
  const debut = Buffer.from(msg.brut.subarray(0, msg.debutIntegrite));
  debut.writeUInt16BE(msg.debutIntegrite + 24 - 20, 2);
  const attendue = crypto.createHmac('sha1', cle).update(debut).digest();
  const recue = msg.attrs.get(A.INTEGRITY);
  return recue.length === 20 && crypto.timingSafeEqual(attendue, recue);
}

/**
 * Démarre un relais. options : { nom, udp, tcp } (les deux par défaut) ; udp: false = « l'UDP ne passe pas ».
 * Renvoie { nom, port, iceServer(), couper(v), ralentir(ms), perdre(part), revoquer(), stats, arreter() }.
 */
async function demarrer({ nom = 'relais', udp = true, tcp = true } = {}) {
  const ip = adresseLocale();
  const etat = { coupe: false, delai: 0, perte: 0 };
  const stats = { allocations: 0, enCours: 0, paquets: 0, octets: 0, udp: 0, tcp: 0, refus: 0 };
  // Identifiants comme ceux du vrai service : un nom et un mot de passe par génération, l'ancienne peut être révoquée.
  let generation = 1;
  const valides = new Set();
  const motDePasse = (utilisateur) => `secret-${utilisateur}`;
  const nouvelUtilisateur = () => { const u = `${nom}-${generation++}`; valides.add(u); return u; };
  let utilisateur = nouvelUtilisateur();
  const nonce = crypto.randomBytes(8).toString('hex');
  const allocations = new Map(); // clé du client -> allocation
  const prises = new Set();

  const fermer = (alloc) => {
    if (allocations.get(alloc.client.cle) !== alloc) return;
    allocations.delete(alloc.client.cle);
    stats.enCours--;
    try { alloc.relais.close(); } catch (e) { /* déjà fermé */ }
  };

  // Un paquet relayé, dans un sens ou dans l'autre : coupé, perdu ou retardé selon l'état du « réseau ».
  const passer = (octets, transport, envoyer) => {
    if (etat.coupe) return;
    if (etat.perte && Math.random() < etat.perte) return;
    stats.paquets++;
    stats.octets += octets;
    stats[transport]++;
    if (etat.delai) setTimeout(() => { if (!etat.coupe) envoyer(); }, etat.delai);
    else envoyer();
  };

  function versLePair(alloc, pair, donnees) {
    passer(donnees.length, alloc.client.transport, () => {
      try { alloc.relais.send(donnees, pair.port, pair.ip); } catch (e) { /* relais fermé entre-temps */ }
    });
  }

  function duPair(alloc, donnees, rinfo) {
    const canal = alloc.canalDe.get(`${rinfo.address}:${rinfo.port}`);
    passer(donnees.length, alloc.client.transport, () => {
      if (canal) {
        const tete = Buffer.alloc(4);
        tete.writeUInt16BE(canal, 0);
        tete.writeUInt16BE(donnees.length, 2);
        const pad = alloc.client.transport === 'tcp' ? Buffer.alloc((4 - (donnees.length % 4)) % 4) : Buffer.alloc(0);
        alloc.client.envoyer(Buffer.concat([tete, donnees, pad]));
      } else {
        alloc.client.envoyer(ecrire(M.DATA, INDICATION, crypto.randomBytes(12),
          [attribut(A.PEER, adresseXor(rinfo.address, rinfo.port)), attribut(A.DATA, donnees)]));
      }
    });
  }

  async function traiter(buf, client) {
    if (etat.coupe) return; // réseau tombé : aucune réponse, comme un trou noir
    // ChannelData : les deux premiers bits valent 01.
    if ((buf[0] & 0xC0) === 0x40) {
      const alloc = allocations.get(client.cle);
      const pair = alloc && alloc.canaux.get(buf.readUInt16BE(0));
      if (pair) versLePair(alloc, pair, buf.subarray(4, 4 + buf.readUInt16BE(2)));
      return;
    }
    const msg = lire(buf);
    if (!msg) return;
    const repondre = (classe, attrs, cle) => client.envoyer(ecrire(msg.methode, classe, msg.tid, attrs, cle));
    if (msg.methode === M.BINDING && msg.classe === REQUETE) {
      repondre(SUCCES, [attribut(A.MAPPED, adresseXor(client.ip, client.port))]);
      return;
    }
    if (msg.methode === M.SEND && msg.classe === INDICATION) {
      const alloc = allocations.get(client.cle);
      if (alloc && msg.attrs.has(A.PEER) && msg.attrs.has(A.DATA)) versLePair(alloc, lireAdresseXor(msg.attrs.get(A.PEER)), msg.attrs.get(A.DATA));
      return;
    }
    if (msg.classe !== REQUETE) return;
    // Tout le reste demande des identifiants valables.
    const qui = msg.attrs.has(A.USERNAME) ? msg.attrs.get(A.USERNAME).toString() : '';
    const cle = crypto.createHash('md5').update(`${qui}:${REALM}:${motDePasse(qui)}`).digest();
    if (!qui || !valides.has(qui) || !signatureJuste(msg, cle)) {
      if (qui) stats.refus++;
      repondre(ERREUR, [erreur(401, 'Unauthorized'), attribut(A.REALM, Buffer.from(REALM)), attribut(A.NONCE, Buffer.from(nonce))]);
      return;
    }
    let alloc = allocations.get(client.cle);
    if (msg.methode === M.ALLOCATE) {
      if (alloc) { repondre(ERREUR, [erreur(437, 'Allocation Mismatch')], cle); return; }
      const relais = dgram.createSocket('udp4');
      await new Promise((ok) => relais.bind(0, ip, ok));
      alloc = { client, relais, canaux: new Map(), canalDe: new Map() };
      relais.on('message', (d, rinfo) => duPair(alloc, d, rinfo));
      relais.on('error', () => {});
      allocations.set(client.cle, alloc);
      stats.allocations++;
      stats.enCours++;
      repondre(SUCCES, [
        attribut(A.RELAYED, adresseXor(ip, relais.address().port)), attribut(A.LIFETIME, u32(600)),
        attribut(A.MAPPED, adresseXor(client.ip, client.port)),
      ], cle);
      return;
    }
    if (!alloc) { repondre(ERREUR, [erreur(437, 'Allocation Mismatch')], cle); return; }
    if (msg.methode === M.REFRESH) {
      const duree = msg.attrs.has(A.LIFETIME) ? msg.attrs.get(A.LIFETIME).readUInt32BE(0) : 600;
      if (duree === 0) fermer(alloc);
      repondre(SUCCES, [attribut(A.LIFETIME, u32(Math.min(duree, 600)))], cle);
    } else if (msg.methode === M.PERMISSION) {
      repondre(SUCCES, [], cle);
    } else if (msg.methode === M.CHANNEL && msg.attrs.has(A.CHANNEL) && msg.attrs.has(A.PEER)) {
      const canal = msg.attrs.get(A.CHANNEL).readUInt16BE(0);
      const pair = lireAdresseXor(msg.attrs.get(A.PEER));
      alloc.canaux.set(canal, pair);
      alloc.canalDe.set(`${pair.ip}:${pair.port}`, canal);
      repondre(SUCCES, [], cle);
    } else {
      repondre(ERREUR, [erreur(400, 'Bad Request')], cle);
    }
  }
  const prudent = (buf, client) => traiter(buf, client).catch((e) => console.warn(`# relais ${nom} : ${e && e.message}`));

  // TCP d'abord (port libre choisi par le système), puis l'UDP sur le même numéro.
  const serveurTcp = net.createServer((prise) => {
    prises.add(prise);
    const client = {
      cle: `tcp:${prise.remoteAddress}:${prise.remotePort}`, transport: 'tcp',
      ip: String(prise.remoteAddress).replace(/^::ffff:/, ''), port: prise.remotePort,
      envoyer: (b) => { if (!prise.destroyed) prise.write(b); },
    };
    let reste = Buffer.alloc(0);
    prise.on('data', (d) => {
      reste = Buffer.concat([reste, d]);
      for (;;) {
        if (reste.length < 4) return;
        const canal = (reste[0] & 0xC0) === 0x40;
        const long = canal ? 4 + reste.readUInt16BE(2) : 20 + reste.readUInt16BE(2);
        const avecPad = canal ? long + ((4 - (long % 4)) % 4) : long;
        if (reste.length < avecPad) return;
        prudent(Buffer.from(reste.subarray(0, long)), client);
        reste = reste.subarray(avecPad);
      }
    });
    const fin = () => { prises.delete(prise); const a = allocations.get(client.cle); if (a) fermer(a); };
    prise.on('close', fin);
    prise.on('error', () => {});
  });
  await new Promise((ok, non) => { serveurTcp.once('error', non); serveurTcp.listen(0, ip, ok); });
  const port = serveurTcp.address().port;
  if (!tcp) await new Promise((ok) => serveurTcp.close(ok));
  let serveurUdp = null;
  if (udp) {
    serveurUdp = dgram.createSocket('udp4');
    serveurUdp.on('message', (d, rinfo) => prudent(d, {
      cle: `udp:${rinfo.address}:${rinfo.port}`, transport: 'udp', ip: rinfo.address, port: rinfo.port,
      envoyer: (b) => { try { serveurUdp.send(b, rinfo.port, rinfo.address); } catch (e) { /* arrêté */ } },
    }));
    serveurUdp.on('error', () => {});
    await new Promise((ok) => serveurUdp.bind(port, ip, ok));
  }

  return {
    nom,
    port,
    stats,
    /** Ce que l'appareil reçoit du service des identifiants : adresses UDP et TCP, identifiants du moment. */
    iceServer: () => ({
      urls: [`turn:${ip}:${port}?transport=udp`, `turn:${ip}:${port}?transport=tcp`],
      username: utilisateur,
      credential: motDePasse(utilisateur),
    }),
    /** Réseau tombé (true) : plus rien ne passe ni ne répond, les liaisons TCP ouvertes sont rompues. Revenu (false). */
    couper: (v = true) => {
      etat.coupe = !!v;
      if (v) {
        for (const p of prises) p.destroy();
        for (const a of [...allocations.values()]) fermer(a);
      }
    },
    estCoupe: () => etat.coupe,
    /** Réseau lent : chaque paquet relayé attend `ms`. */
    ralentir: (ms) => { etat.delai = ms; },
    /** Réseau qui perd des paquets : part de 0 à 1. */
    perdre: (part) => { etat.perte = part; },
    /** Les identifiants donnés jusqu'ici ne valent plus (durée dépassée) : leurs allocations tombent, il en faut de neufs. */
    revoquer: () => {
      valides.clear();
      for (const p of prises) p.destroy();
      for (const a of [...allocations.values()]) fermer(a);
      utilisateur = nouvelUtilisateur();
    },
    arreter: async () => {
      etat.coupe = true;
      for (const p of prises) p.destroy();
      for (const a of [...allocations.values()]) fermer(a);
      if (serveurUdp) await new Promise((ok) => serveurUdp.close(ok));
      if (tcp) await new Promise((ok) => serveurTcp.close(ok));
    },
  };
}

module.exports = { demarrer, adresseLocale };
