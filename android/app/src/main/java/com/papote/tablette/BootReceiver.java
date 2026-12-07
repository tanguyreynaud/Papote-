package com.papote.tablette;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Relance Papote au démarrage et après une mise à jour de l'app. */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent == null ? null : intent.getAction())) Secours.nouvelleVersion(context);
        MajTache.planifier(context);
        // « Éteindre pour le colis » : au rallumage, le menu du bouton marche/arrêt est retiré ici aussi, sans
        // attendre l'écran de Papote (qui ne se charge pas en mode secours, après 3 démarrages ratés).
        String action = intent == null ? null : intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action) || Intent.ACTION_LOCKED_BOOT_COMPLETED.equals(action)) {
            try {
                android.app.admin.DevicePolicyManager dpm =
                        (android.app.admin.DevicePolicyManager) context.getSystemService(Context.DEVICE_POLICY_SERVICE);
                if (dpm != null && dpm.isDeviceOwnerApp(context.getPackageName())) {
                    dpm.setLockTaskFeatures(new android.content.ComponentName(context, AdminReceiver.class),
                            android.app.admin.DevicePolicyManager.LOCK_TASK_FEATURE_NONE);
                }
            } catch (Exception ignored) {
                // MainActivity.setupDeviceOwner le refait à l'ouverture de l'écran.
            }
        }
        Intent launch = new Intent(context, MainActivity.class);
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            context.startActivity(launch);
        } catch (Exception ignored) {
            // Android peut refuser un lancement en arrière-plan ; l'écran d'accueil HOME prend le relais.
        }
    }
}
