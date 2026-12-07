package android.net;

/**
 * Le réseau d'Android, imité : la vraie classe ne se charge pas hors d'Android. Par défaut l'appli n'en reçoit pas
 * (PontTablette.getSystemService rend null, comme avant) ; un scénario qui veut « la tablette passe par sa carte SIM »
 * (Forfait.surSim : vidéos retenues par le forfait) demande la commande « sim », et reçoit alors celui-ci.
 */
public class ConnectivityManager {
    public static final int TYPE_MOBILE = 0;

    public static class NetworkCallback {
        public void onAvailable(Network network) { }
        public void onLost(Network network) { }
        public void onCapabilitiesChanged(Network network, NetworkCapabilities caps) { }
    }

    private final Network reseau = new Network(7);
    private final NetworkCapabilities sim = new NetworkCapabilities();

    public Network getActiveNetwork() { return reseau; }
    public Network[] getAllNetworks() { return new Network[] { reseau }; }
    public NetworkCapabilities getNetworkCapabilities(Network n) { return sim; }
    public void registerDefaultNetworkCallback(NetworkCallback c) { }
    public void requestNetwork(NetworkRequest r, NetworkCallback c) { }
    public void unregisterNetworkCallback(NetworkCallback c) { }
}
