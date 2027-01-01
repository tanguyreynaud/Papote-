package com.papote.tablette;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Statut « chez Papote » (Tanguy, 23/12) : la tablette entre dans sa famille pendant la préparation du colis (ou y
 * reste pendant une réparation), muette : ni photo, ni rappel, ni appel. Le serveur (functions/chez-papote.js) le
 * retire à son premier allumage chez le client ; tout commence alors.
 *
 *   atelier  écran « Prête pour Mamie Jeanne » avec « Éteindre pour le colis » : le jour où elle entre dans la famille
 *   voyage   rallumée depuis : « Bonjour Mamie Jeanne » (même sans internet), puis « On prépare votre tablette… » le
 *            temps que le serveur la dise arrivée. Jamais l'écran de l'atelier chez le client.
 *
 * Les décisions sans Android, essayées par ChezPapoteTest. Le reste est dans Sync et MainActivity.
 */
final class ChezPapote {
    /** Réglages gardés sur la tablette. MOTIF absent : chez sa famille (toutes les tablettes d'avant). */
    static final String MOTIF = "chezPapote", DEMARRAGE = "chezPapoteDemarrage", ETEINTE = "colisEteintLe",
            BONJOUR = "chezPapoteBonjour", ARRIVEE = "arriveeLe", WIFI_MAISON = "wifiMaison";

    private ChezPapote() { }

    /**
     * Motif noté pour CETTE tablette dans families/{fid}.chezPapote (champs Firestore), ou null : chez sa famille.
     * Retrouvée par son code de jumelage, sinon par ses comptes.
     */
    static String motif(JSONObject famille, String code, String uid) {
        JSONObject tout = carte(famille, "chezPapote");
        if (tout == null) return null;
        JSONObject sienne = code == null ? null : carte(tout, code);
        if (sienne == null && uid != null) {
            for (java.util.Iterator<String> it = tout.keys(); sienne == null && it.hasNext(); ) {
                JSONObject e = carte(tout, it.next());
                JSONObject u = e == null ? null : e.optJSONObject("uids");
                JSONObject l = u == null ? null : u.optJSONObject("arrayValue");
                JSONArray v = l == null ? null : l.optJSONArray("values");
                for (int i = 0; v != null && i < v.length(); i++) {
                    JSONObject x = v.optJSONObject(i);
                    if (x != null && uid.equals(x.optString("stringValue", ""))) sienne = e;
                }
            }
        }
        if (sienne == null) return null;
        JSONObject m = sienne.optJSONObject("motif");
        String motif = m == null ? "" : m.optString("stringValue", "");
        return motif.isEmpty() ? "preparation" : motif;
    }

    private static JSONObject carte(JSONObject champs, String cle) {
        JSONObject v = champs == null ? null : champs.optJSONObject(cle);
        JSONObject m = v == null ? null : v.optJSONObject("mapValue");
        return m == null ? null : m.optJSONObject("fields") == null ? new JSONObject() : m.optJSONObject("fields");
    }

    /**
     * L'écran à montrer, ou null (accueil normal).
     *
     * @param motif      null : chez sa famille
     * @param demarrage  numéro du démarrage où le statut a commencé
     * @param boot       numéro du démarrage en cours (-1 : illisible)
     */
    static String ecran(String motif, int demarrage, int boot) {
        if (motif == null) return null;
        return demarrage == boot ? "atelier" : "voyage";
    }

    /**
     * Photo ou vidéo faite avant l'arrivée et jamais vue : directement dans le diaporama, jamais en grand (Tanguy, 17 et
     * 23/12). Un message écrit n'a pas de place dans le diaporama : l'appli des proches n'en envoie plus avant l'arrivée
     * (Tanguy, 29/12). S'il en reste un (appli pas à jour), il s'affiche après « Bonjour », jamais perdu.
     */
    static boolean auDiaporama(String type, long createdAt, long arriveeLe) {
        return arriveeLe > 0 && createdAt > 0 && createdAt <= arriveeLe && ("photo".equals(type) || "video".equals(type));
    }

    /**
     * « Bonjour » vient de finir juste après l'arrivée : l'accueil n'apparaît que maintenant, une photo envoyée pendant
     * « Bonjour » attendait déjà (Tanguy, 29/12 : une arrivée propre). Pas pour un « Redire Bonjour » d'un autre jour.
     */
    static long arriveeApresBonjour(long arriveeLe, long maintenant) {
        return arriveeLe > 0 && maintenant > arriveeLe && maintenant - arriveeLe < 10 * 60_000L ? maintenant : arriveeLe;
    }

    /** Premier allumage : tours rapprochés pendant les 10 premières minutes EN LIGNE, au cas où le réveil du serveur se perd. */
    static final long ARRIVEE_TOUR_MS = 15_000, ARRIVEE_GUET_MS = 10 * 60_000L;

    /**
     * Attente avant le prochain tour. Compté depuis internet, pas depuis l'allumage (1/01) : trouver le mot de passe de la
     * box prend souvent plus de 10 minutes, et un réveil perdu la laissait alors 45 minutes sur l'écran d'attente.
     *
     * @param depuisMs  temps en ligne sur l'écran de l'arrivée, -1 : pas en ligne ou pas à l'arrivée
     */
    static long delaiArrivee(long delai, long depuisMs) {
        return depuisMs >= 0 && depuisMs < ARRIVEE_GUET_MS ? Math.min(delai, ARRIVEE_TOUR_MS) : delai;
    }

    /** Heure du démarrage : l'heure du serveur moins le temps écoulé depuis l'allumage. */
    static long demarreLe(long maintenant, long ecoule) {
        return maintenant > ecoule && ecoule >= 0 ? maintenant - ecoule : 0;
    }

    /**
     * Réparation : les Wi-Fi de la maison de Mamie, à garder à « Éteindre pour le colis » (relecture du 24/12 : sans eux,
     * la tablette revenait sur sa carte SIM, ou sans connexion du tout). Ceux enregistrés à l'entrée chez Papote, sauf celui
     * où elle est connectée à ce moment-là : elle est sur l'établi, c'est celui de Papote. Nom illisible alors qu'elle est
     * en Wi-Fi : aucun n'est gardé, le mot de passe de Papote ne part jamais chez un client.
     *
     * @param enWifi  connectée en Wi-Fi ; actuel : son nom, null ou vide si Android ne le donne pas
     */
    static java.util.Set<String> wifiMaison(java.util.Collection<String> enregistres, boolean enWifi, String actuel) {
        java.util.Set<String> maison = new java.util.HashSet<>();
        if (enWifi && (actuel == null || actuel.isEmpty())) return maison;
        for (String s : enregistres) if (s != null && !s.isEmpty() && !(enWifi && s.equals(actuel))) maison.add(s);
        return maison;
    }

    /** « Éteindre pour le colis » : une tablette sans famille, ou chez Papote. Jamais chez la personne. */
    static boolean extinctionPermise(boolean dansUneFamille, String motif) {
        return !dansUneFamille || motif != null;
    }
}
