package com.papote.tablette;

/**
 * Essais du son demandés par l'app famille (« Écouter » dans Réglages > Volumes, et à l'installation) :
 * « sonnerie » (6 s de la sonnerie d'appel), « voix » (une phrase au volume des vidéos et messages lus),
 * « appel » (une phrase au volume des appels). La phrase est dite par la voix Google quand la tablette a reçu son
 * fichier (functions/voix.js, voixEssai ; Tanguy, 11/12 : plus de voix robotique), sinon par la voix d'Android.
 *
 * Un seul son à la fois (Tanguy, 19/11) : chaque essai coupe celui en cours avant de jouer. Avant, une
 * sonnerie d'essai continuait sous la voix de l'essai suivant, et la fin programmée d'une ancienne sonnerie
 * coupait la nouvelle en plein milieu.
 *
 * Chaque essai a un numéro (l'ordre du téléphone) et dit quand il commence et finit VRAIMENT (Tanguy, 29/12 : « ça met
 * ça sonne alors que ce n'est même pas en même temps ») : le téléphone affiche « La tablette sonne » à cet instant-là.
 * « Arrêter » sur le téléphone coupe le son (arreter). Sans Android : MainActivity fournit la sortie, EssaiSonTest une fausse.
 */
final class EssaiSon {
    /** 6 s (3 s avant le 29/12) : le temps d'entendre, et de toucher « Arrêter ». */
    static final long SONNERIE_MS = 6_000;
    static final String DEBUT = "debut";
    static final String FIN = "fin";
    /** Le son n'a pas pu être joué. */
    static final String ECHEC = "echec";
    /** Un vrai appel prend la place. */
    static final String APPEL = "appel";
    /** Un autre essai prend la place. */
    static final String REMPLACE = "remplace";
    static final String PHRASE = "Bonjour, vous m'entendez bien ?";

    /** Ce que la tablette sait faire (fil principal). */
    interface Sortie {
        /** Volume du flux de l'essai : sonnerie, ou médias pour « voix » et « appel ». */
        void volume(String quoi, int pourcent);
        /** Faux : la sonnerie n'a pas pu être lancée. */
        boolean sonnerie(boolean on);
        /** La voix rappelle voixCommence et voixFinie avec ce numéro, quand on l'entend et quand elle se tait. */
        void parler(String texte, String id);
        /** Coupe la voix en cours (essai, fichier de la voix Google compris, ou lecture d'un message). */
        void taire();
        void plusTard(Runnable r, long ms);
        void annuler(Runnable r);
        /** Où en est l'essai : DEBUT, puis FIN, APPEL ou REMPLACE ; ECHEC. Rien après arreter(). */
        void etat(String id, String etat);
    }

    private final Sortie sortie;
    private boolean sonnerieEnCours;
    private String enCours;
    private final Runnable finSonnerie = () -> { arreterSonnerie(); terminer(FIN); };

    EssaiSon(Sortie sortie) {
        this.sortie = sortie;
    }

    /** « sonnerie », « appel » ou « voix » (tout le reste, comme les tablettes d'avant). */
    static String quoi(String quoi) {
        return "sonnerie".equals(quoi) || "appel".equals(quoi) ? quoi : "voix";
    }

    /**
     * Le fichier de la voix Google ne remplace la voix d'Android que s'il dit EXACTEMENT la phrase demandée
     * (texteFichier : le texte écrit par le serveur à côté du fichier). Un autre texte : la voix d'Android.
     */
    static boolean memeTexte(String aDire, String texteFichier) {
        return aDire != null && texteFichier != null && !aDire.trim().isEmpty() && aDire.trim().equals(texteFichier.trim());
    }

    /** Jamais sous 10 % : la tablette doit toujours s'entendre. */
    static int niveau(int volume) {
        return Math.max(10, Math.min(100, volume));
    }

    void jouer(String quoi, int volume, String texte, String id) {
        couper();
        terminer(REMPLACE);
        enCours = id == null ? "" : id;
        String q = quoi(quoi);
        sortie.volume(q, niveau(volume));
        if ("sonnerie".equals(q)) {
            sonnerieEnCours = true;
            if (!sortie.sonnerie(true)) {
                arreterSonnerie();
                terminer(ECHEC);
                return;
            }
            sortie.plusTard(finSonnerie, SONNERIE_MS);
            sortie.etat(enCours, DEBUT);
        } else {
            sortie.parler(texte == null || texte.trim().isEmpty() ? PHRASE : texte, enCours);
        }
    }

    /** « Arrêter » sur le téléphone : cet essai se tait. Un essai déjà fini ou remplacé : rien. */
    boolean arreter(String id) {
        if (enCours == null || !enCours.equals(id)) return false;
        enCours = null; // avant de couper : la voix coupée ne raconte plus rien
        couper();
        return true;
    }

    /** On entend la voix de cet essai. */
    void voixCommence(String id) {
        if (enCours != null && enCours.equals(id)) sortie.etat(id, DEBUT);
    }

    /** La voix de cet essai s'est tue (ok), ou n'a pas pu parler. */
    void voixFinie(String id, boolean ok) {
        if (enCours != null && enCours.equals(id)) terminer(ok ? FIN : ECHEC);
    }

    /** Une sonnerie d'essai joue en ce moment (pas celle d'un vrai appel). */
    boolean sonne() {
        return sonnerieEnCours;
    }

    /** Coupe l'essai en cours : sonnerie d'essai et voix. */
    void couper() {
        arreterSonnerie();
        sortie.taire();
    }

    /**
     * Un vrai appel sonne : la sonnerie d'essai devient la sienne, sa fin programmée ne doit pas la couper
     * (CallAudio.ring ne relance pas une sonnerie qui joue déjà). Une phrase d'essai se tait.
     */
    void appelReel() {
        sortie.annuler(finSonnerie);
        if (enCours != null && !sonnerieEnCours) sortie.taire();
        sonnerieEnCours = false;
        terminer(APPEL);
    }

    private void terminer(String etat) {
        if (enCours == null) return;
        String id = enCours;
        enCours = null;
        sortie.etat(id, etat);
    }

    private void arreterSonnerie() {
        sortie.annuler(finSonnerie);
        if (!sonnerieEnCours) return;
        sonnerieEnCours = false;
        sortie.sonnerie(false);
    }
}
