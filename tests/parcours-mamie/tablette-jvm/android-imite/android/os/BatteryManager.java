package android.os;

/**
 * La batterie de la tablette, imitée : le banc la règle (PontTablette, commande « batterie »), l'appli la lit comme
 * sur une vraie tablette (Sync.batteryValue, Sync.pluggedIn). Au départ : 68 %, sur son chargeur, en charge.
 */
public class BatteryManager {
    public static final String EXTRA_HEALTH = "health", EXTRA_LEVEL = "level", EXTRA_PLUGGED = "plugged",
            EXTRA_SCALE = "scale", EXTRA_STATUS = "status", EXTRA_TEMPERATURE = "temperature";
    public static final int BATTERY_STATUS_UNKNOWN = 1, BATTERY_STATUS_CHARGING = 2, BATTERY_STATUS_DISCHARGING = 3,
            BATTERY_STATUS_NOT_CHARGING = 4, BATTERY_STATUS_FULL = 5;
    public static final int BATTERY_HEALTH_UNKNOWN = 1, BATTERY_HEALTH_GOOD = 2, BATTERY_HEALTH_OVERHEAT = 3,
            BATTERY_HEALTH_DEAD = 4, BATTERY_HEALTH_OVER_VOLTAGE = 5, BATTERY_HEALTH_UNSPECIFIED_FAILURE = 6,
            BATTERY_HEALTH_COLD = 7;
    public static final int BATTERY_PLUGGED_AC = 1;
    public static final int BATTERY_PROPERTY_CAPACITY = 4;

    public static volatile int niveau = 68;
    public static volatile boolean branchee = true;
    public static volatile boolean charge = true;

    public int getIntProperty(int id) { return id == BATTERY_PROPERTY_CAPACITY ? niveau : 0; }
    public boolean isCharging() { return branchee && charge; }
}
