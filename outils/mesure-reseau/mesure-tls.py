#!/usr/bin/env python3
"""Mesure, sur le vrai internet (GitHub Actions), ce que coûte un échange de la tablette avec les serveurs Google,
octets réels sur le fil (capturés par tcpdump, en-têtes IP/TCP compris) :
  - connexion neuve (poignée de main TLS complète) + une requête comme celles de la tablette ;
  - connexion reprise (ticket TLS gardé de la fois d'avant) + la même requête ;
  - requête sur une connexion restée ouverte ;
  - combien de temps le serveur garde une connexion ouverte sans rien dire (4, 9, 16 et 31 min).
Les requêtes sont volontairement sans compte (réponse 401/403/400) mais avec des en-têtes de la même taille que
ceux de la tablette (jeton d'identité ~1 Ko, jeton App Check ~0,9 Ko). Aucune donnée de Papote n'est lue."""
import json, os, socket, ssl, subprocess, sys, threading, time

HOTES = {
    'firestore': ('firestore.googleapis.com', 'GET',
                  '/v1/projects/papote-famille/databases/(default)/documents/families/x?mask.fieldPaths=name&mask.fieldPaths=rev', None),
    'jeton': ('securetoken.googleapis.com', 'POST', '/v1/token?key=AIzaFAUSSE', 'grant_type=refresh_token&refresh_token=' + 'A' * 300),
    'fonction': ('europe-west1-papote-famille.cloudfunctions.net', 'GET', '/jetonAppCheck', None),
}
CTX = ssl.create_default_context()
FAUX_ID = 'eyJ' + 'a' * 1000
FAUX_AC = 'eyJ' + 'b' * 900

def requete(hote, methode, chemin, corps):
    h = [f'{methode} {chemin} HTTP/1.1', f'Host: {hote}', 'Accept: application/json',
         'User-Agent: Papote (+https://mapapote.fr)', f'Authorization: Bearer {FAUX_ID}',
         f'X-Firebase-AppCheck: {FAUX_AC}', 'Connection: keep-alive', 'Accept-Encoding: gzip']
    if corps:
        h += ['Content-Type: application/x-www-form-urlencoded', f'Content-Length: {len(corps)}']
    return ('\r\n'.join(h) + '\r\n\r\n' + (corps or '')).encode()

def lire_reponse(s):
    buf = b''
    while b'\r\n\r\n' not in buf:
        d = s.recv(65536)
        if not d: return None
        buf += d
    tete, reste = buf.split(b'\r\n\r\n', 1)
    lignes = tete.decode('latin1').split('\r\n')
    code = int(lignes[0].split()[1])
    n = None
    for l in lignes:
        if l.lower().startswith('content-length:'): n = int(l.split(':')[1])
    if n is None:  # chunked : lire jusqu'au 0\r\n\r\n
        while not reste.endswith(b'0\r\n\r\n'):
            d = s.recv(65536)
            if not d: break
            reste += d
    else:
        while len(reste) < n:
            d = s.recv(65536)
            if not d: break
            reste += d
    return code

def capture(port_local, fichier):
    return subprocess.Popen(['sudo', 'tcpdump', '-i', 'any', '-w', fichier, '-U', f'tcp port {port_local}'],
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

def octets(fichier):
    out = subprocess.run(['sudo', 'tcpdump', '-r', fichier, '-nn', '-q', '-tttt', '-v'], capture_output=True, text=True).stdout
    total = 0
    for l in out.splitlines():
        if ', length ' in l and '(tos' in l:
            total += int(l.split(', length ')[1].split(')')[0])
    return total

def mesurer(nom, fois_session=None, garder=None):
    hote, m, c, b = HOTES[nom]
    ctx = CTX
    raw = socket.create_connection((hote, 443))
    port = raw.getsockname()[1]
    f = f'/tmp/{nom}-{port}.pcap'
    p = capture(port, f); time.sleep(1.5)
    t0 = time.time()
    s = ctx.wrap_socket(raw, server_hostname=hote, session=fois_session)
    repris = s.session_reused
    s.sendall(requete(hote, m, c, b)); code = lire_reponse(s)
    session = s.session
    s.sendall(requete(hote, m, c, b)); code2 = lire_reponse(s)
    time.sleep(1.5); p.terminate(); p.wait()
    total_deux = octets(f)
    s.close()
    return dict(hote=nom, code=code, code2=code2, repris=repris, octets_deux_requetes=total_deux), session

import random
def prise():
    """Socket liée d'avance à un port local choisi : la capture démarre avant le SYN."""
    while True:
        port = random.randint(40000, 60000)
        raw = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        try:
            raw.bind(('0.0.0.0', port)); return raw, port
        except OSError:
            raw.close()

def un_echange(nom, session=None):
    """Connexion + 2 requêtes (comme un tour : lecture + signal) + fermeture, octets totaux sur le fil."""
    hote, m, c, b = HOTES[nom]
    ctx = CTX
    raw, port = prise()
    f = f'/tmp/e-{nom}-{port}.pcap'
    p = capture(port, f); time.sleep(1.5)
    raw.connect((socket.gethostbyname(hote), 443))
    s = ctx.wrap_socket(raw, server_hostname=hote, session=session)
    s.sendall(requete(hote, m, c, b)); code = lire_reponse(s)
    s.sendall(requete(hote, m, c, b)); lire_reponse(s)
    sess, repris = s.session, s.session_reused
    try: s.unwrap()
    except Exception: pass
    s.close(); time.sleep(1.5); p.terminate(); p.wait()
    return octets(f), sess, repris, code

def requete_seule(nom):
    """Coût d'une requête de plus sur une connexion déjà ouverte."""
    hote, m, c, b = HOTES[nom]
    ctx = CTX
    s = ctx.wrap_socket(socket.create_connection((hote, 443)), server_hostname=hote)
    s.sendall(requete(hote, m, c, b)); lire_reponse(s)
    port = s.getsockname()[1]
    f = f'/tmp/r-{nom}-{port}.pcap'
    p = capture(port, f); time.sleep(1.5)
    s.sendall(requete(hote, m, c, b)); lire_reponse(s)
    time.sleep(1.5); p.terminate(); p.wait(); s.close()
    return octets(f)

def tenue(nom, minutes, res):
    hote, m, c, b = HOTES[nom]
    ctx = CTX
    s = ctx.wrap_socket(socket.create_connection((hote, 443)), server_hostname=hote)
    s.sendall(requete(hote, m, c, b)); lire_reponse(s)
    time.sleep(minutes * 60)
    try:
        s.settimeout(20)
        s.sendall(requete(hote, m, c, b)); code = lire_reponse(s)
        res[f'{nom}-{minutes}min'] = 'ouverte' if code else 'fermée'
    except Exception as e:
        res[f'{nom}-{minutes}min'] = 'fermée (' + type(e).__name__ + ')'

def main():
    res = {'echanges': {}, 'tenue': {}}
    attente = [] if '--court' in sys.argv else [4, 9, 16, 31]
    fils = [threading.Thread(target=tenue, args=(n, mi, res['tenue'])) for n in ('firestore', 'jeton') for mi in attente]
    for t in fils: t.start()
    for nom in HOTES:
        # « 2 requêtes » : comme un tour (lecture de la fiche + signal « en ligne »).
        neuf, sess, r1, code = un_echange(nom)
        repris, _, r2, _ = un_echange(nom, sess)
        une = requete_seule(nom)
        res['echanges'][nom] = dict(code=code, neuve_2_requetes=neuf, reprise_2_requetes=repris, reprise_ok=r2,
                                    requete_sur_connexion_ouverte=une)
        print(nom, res['echanges'][nom], flush=True)
    for t in fils: t.join()
    print(json.dumps(res, indent=2, ensure_ascii=False))
    os.makedirs('resultats', exist_ok=True)
    json.dump(res, open('resultats/mesure-tls.json', 'w'), indent=2, ensure_ascii=False)

main()
