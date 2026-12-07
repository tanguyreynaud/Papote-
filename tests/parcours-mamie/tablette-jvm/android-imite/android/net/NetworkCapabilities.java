package android.net;

/** Ce qu'Android dit d'un réseau, imité : ici toujours la carte SIM, avec internet (voir ConnectivityManager). */
public class NetworkCapabilities {
    public static final int TRANSPORT_CELLULAR = 0;
    public static final int TRANSPORT_WIFI = 1;
    public static final int NET_CAPABILITY_INTERNET = 12;
    public static final int NET_CAPABILITY_VALIDATED = 16;

    public boolean hasTransport(int t) { return t == TRANSPORT_CELLULAR; }
    public boolean hasCapability(int c) { return c == NET_CAPABILITY_INTERNET || c == NET_CAPABILITY_VALIDATED; }
}
