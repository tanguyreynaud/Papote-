// Signature de l'appli iPhone (outils/ios/) : faux App Store Connect, vrai openssl. Rien ne part chez Apple.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { execFileSync } = require('child_process');
const apple = require('../outils/ios/apple');

const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
const compte = { cle: privateKey.export({ type: 'pkcs8', format: 'pem' }), keyId: 'ABCDE12345', issuerId: '11111111-2222-3333-4444-555555555555' };

test('Apple : jeton signé comme Apple l\'attend', () => {
  const [h, c, s] = apple.jeton({ ...compte, maintenant: 1_800_000_000_000 }).split('.');
  assert.deepStrictEqual(JSON.parse(Buffer.from(h, 'base64url')), { alg: 'ES256', kid: 'ABCDE12345', typ: 'JWT' });
  const corps = JSON.parse(Buffer.from(c, 'base64url'));
  assert.strictEqual(corps.aud, 'appstoreconnect-v1');
  assert.ok(corps.exp - corps.iat <= 1200);
  assert.ok(crypto.verify('sha256', Buffer.from(`${h}.${c}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url')));
});

test('Apple : le secret collé à la main est lu, même en désordre', () => {
  const attendu = { ...compte };
  for (const colle of [
    `${compte.cle}\n${compte.keyId}\n${compte.issuerId}`,
    `Issuer ID ${compte.issuerId}\r\n  Key ID ${compte.keyId} \r\n${compte.cle.replace(/\n/g, '\r\n')}`,
    `${compte.cle.replace(/\n/g, ' ')} AuthKey_${compte.keyId}.p8 ${compte.issuerId}`,
  ]) {
    const lu = apple.lireSecret(colle);
    assert.deepStrictEqual([lu.keyId, lu.issuerId], [attendu.keyId, attendu.issuerId]);
    assert.strictEqual(crypto.createPrivateKey(lu.cle).export({ type: 'pkcs8', format: 'pem' }), attendu.cle);
  }
  assert.throws(() => apple.lireSecret(`${compte.keyId} ${compte.issuerId}`), /texte de la clé manque/);
  assert.throws(() => apple.lireSecret(`${compte.cle} ${compte.keyId}`), /Issuer ID/);
  assert.throws(() => apple.lireSecret(`${compte.cle} ${compte.issuerId}`), /Key ID/);
  assert.throws(() => apple.lireSecret(`${compte.cle.replace(/MIG.{30}/, '')} ${compte.keyId} ${compte.issuerId}`), (e) => /incomplet/.test(e.message));
});

async function fauxApple(t, { profilRefuse = false } = {}) {
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'apple-'));
  const vu = { cree: [], options: ['PUSH_NOTIFICATIONS'], bundle: null, retires: [] };
  const serveur = http.createServer(async (req, res) => {
    let brut = '';
    for await (const x of req) brut += x;
    const data = brut ? JSON.parse(brut).data : null;
    const rendre = (statut, d) => { res.writeHead(statut, { 'content-type': 'application/json' }); res.end(d ? JSON.stringify(d) : ''); };
    const chemin = req.url.split('?')[0];
    if (req.method === 'DELETE') { vu.retires.push(chemin); return rendre(204); }
    if (req.method === 'GET' && chemin === '/bundleIds') {
      return rendre(200, { data: [{ id: 'autre', attributes: { identifier: 'fr.mapapote.famille.essai', seedId: 'X' } }, ...(vu.bundle ? [vu.bundle] : [])] });
    }
    if (chemin === '/apps') return rendre(200, { data: vu.fiche ? [{ attributes: { bundleId: 'fr.mapapote.famille' } }] : [] });
    if (req.method === 'GET') return rendre(200, { data: vu.options.map((o) => ({ attributes: { capabilityType: o } })) });
    vu.cree.push(data.type);
    if (data.type === 'bundleIds') { vu.bundle = { id: 'b1', attributes: { ...data.attributes, seedId: 'EQUIPE1234' } }; return rendre(201, { data: vu.bundle }); }
    if (data.type === 'bundleIdCapabilities') { vu.options.push(data.attributes.capabilityType); return rendre(201, { data: {} }); }
    if (data.type === 'certificates') {
      fs.writeFileSync(path.join(dossier, 'recu.csr'), data.attributes.csrContent);
      const ca = (f) => path.join(dossier, f);
      execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', ca('ca.key'), '-out', ca('ca.pem'), '-subj', '/CN=Faux Apple'], { stdio: 'ignore' });
      const der = execFileSync('openssl', ['x509', '-req', '-in', ca('recu.csr'), '-CA', ca('ca.pem'), '-CAkey', ca('ca.key'), '-CAcreateserial', '-outform', 'DER'], { stdio: ['ignore', 'pipe', 'ignore'] });
      return rendre(201, { data: { id: 'c1', attributes: { certificateContent: der.toString('base64') } } });
    }
    if (profilRefuse) return rendre(409, { errors: [{ detail: 'profil non accepté' }] });
    return rendre(201, { data: { id: 'p1', attributes: { uuid: 'U-1', name: data.attributes.name, profileContent: Buffer.from('profil').toString('base64') } } });
  });
  await new Promise((r) => { serveur.listen(0, r); });
  t.after(() => { serveur.close(); fs.rmSync(dossier, { recursive: true }); });
  return { vu, dossier, api: apple.client({ ...compte, base: `http://127.0.0.1:${serveur.address().port}` }) };
}

test('Apple : identifiant et options créés une fois, certificat et profil prêts, puis retirés', async (t) => {
  const { vu, dossier, api } = await fauxApple(t);
  const infos = await apple.preparer(dossier, api);
  assert.strictEqual(infos.equipe, 'EQUIPE1234');
  assert.strictEqual(infos.urgentes, false, 'profil sans le droit des notifications urgentes');
  assert.deepStrictEqual(vu.options.sort(), [...apple.OPTIONS].sort());
  assert.strictEqual(fs.readFileSync(path.join(dossier, 'papote.mobileprovision'), 'utf8'), 'profil');
  assert.ok(!fs.existsSync(path.join(dossier, 'signature.key')), 'clé en clair effacée');
  const mdp = fs.readFileSync(path.join(dossier, 'signature.mdp'), 'utf8');
  const p12 = execFileSync('openssl', ['pkcs12', '-in', path.join(dossier, 'signature.p12'), '-nodes', '-passin', `pass:${mdp}`], { stdio: ['ignore', 'pipe', 'ignore'] }).toString();
  assert.match(p12, /PRIVATE KEY/);
  assert.match(p12, /BEGIN CERTIFICATE/);
  assert.deepStrictEqual(await apple.nettoyer(dossier, api), ['profil', 'certificat']);
  assert.deepStrictEqual(vu.retires, ['/profiles/p1', '/certificates/c1']);
  // Deuxième envoi : l'identifiant et ses options sont déjà là.
  vu.cree.length = 0;
  await apple.preparer(dossier, api);
  assert.deepStrictEqual(vu.cree, ['certificates', 'profiles']);
});

test('Apple : échec au milieu, le certificat déjà créé est quand même retiré ; l\'erreur ne montre pas la clé', async (t) => {
  const { vu, dossier, api } = await fauxApple(t, { profilRefuse: true });
  await assert.rejects(apple.preparer(dossier, api), (e) => /409 profil non accepté/.test(e.message) && !/Bearer|PRIVATE/.test(e.message));
  assert.deepStrictEqual(await apple.nettoyer(dossier, api), ['certificat']);
  assert.deepStrictEqual(vu.retires, ['/certificates/c1']);
});

test('Apple : sans fiche de l\'appli, l\'identifiant est créé et l\'envoi s\'arrête là', async (t) => {
  const { vu, api } = await fauxApple(t);
  await assert.rejects(apple.fiche(api), /créer la fiche/);
  assert.strictEqual(vu.bundle.attributes.identifier, 'fr.mapapote.famille');
  vu.fiche = true;
  await apple.fiche(api);
});

test('Projet iPhone à signer : ios/project.yml a toujours les lignes attendues', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'projet-'));
  const yml = path.join(d, 'project.yml');
  fs.copyFileSync(path.join(__dirname, '..', 'ios', 'project.yml'), yml);
  fs.writeFileSync(path.join(d, 'infos.json'), JSON.stringify({ equipe: 'EQUIPE1234', profilNom: 'Papote envoi' }));
  execFileSync('python3', [path.join(__dirname, '..', 'outils', 'ios', 'projet-signe.py'), yml, path.join(d, 'infos.json'), '7']);
  const lu = fs.readFileSync(yml, 'utf8');
  for (const mot of ['CURRENT_PROJECT_VERSION: "7"', 'aps-environment: production', 'DEVELOPMENT_TEAM: "EQUIPE1234"', 'PROVISIONING_PROFILE_SPECIFIER: "Papote envoi"']) assert.ok(lu.includes(mot), mot);
  assert.match(lu, /time-sensitive/);
  // Droit pas encore coché chez Apple : l'appli est signée sans.
  fs.copyFileSync(path.join(__dirname, '..', 'ios', 'project.yml'), yml);
  fs.writeFileSync(path.join(d, 'infos.json'), JSON.stringify({ equipe: 'EQUIPE1234', profilNom: 'Papote envoi', urgentes: false }));
  execFileSync('python3', [path.join(__dirname, '..', 'outils', 'ios', 'projet-signe.py'), yml, path.join(d, 'infos.json'), '7']);
  assert.doesNotMatch(fs.readFileSync(yml, 'utf8'), /developer\.usernotifications\.time-sensitive/);
  fs.rmSync(d, { recursive: true });
});
