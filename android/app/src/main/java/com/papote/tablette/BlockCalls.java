package com.papote.tablette;

import android.net.Uri;
import android.os.Build;
import android.telecom.Call;
import android.telecom.CallScreeningService;

import org.json.JSONObject;

/**
 * Filtre les appels de la carte SIM : Mamie ne reçoit que les appels des numéros de sa famille
 * (members/{uid}.telephone, gardés par {@link Telephone}) ; tout autre numéro, ou un numéro masqué,
 * est refusé en silence. Les appels qu'elle passe elle-même passent toujours.
 * Actif quand Papote tient le rôle « filtrage des appels » ou « Téléphone » (installer-tablette.ps1).
 * Avant le 29/10/2026 : tous les appels refusés.
 */
public class BlockCalls extends CallScreeningService {
    @Override
    public void onScreenCall(Call.Details details) {
        if (Build.VERSION.SDK_INT >= 29 && details.getCallDirection() == Call.Details.DIRECTION_OUTGOING) {
            respondToCall(details, new CallResponse.Builder().build());
            return;
        }
        Uri handle = details.getHandle();
        String numero = handle == null ? "" : handle.getSchemeSpecificPart();
        // Le proche d'abord, même dans l'heure qui suit un appel du 15 : sinon le SOS ne lui libérait pas la ligne, et
        // Android refusait son appel pendant que la tablette composait un autre numéro (passe du 01/01/2027).
        JSONObject proche = Telephone.proche(this, numero);
        if (proche != null) {
            // SOS en train d'appeler quelqu'un d'autre : la tablette libère d'abord la ligne pour ce proche.
            AppelGsm.laisserLaPlace(this, proche, () -> respondToCall(details, new CallResponse.Builder().build()));
            return;
        }
        if (Telephone.rappelUrgencePermis(this)) {
            // Mamie a appelé le 15 il y a moins d'une heure : le SAMU peut rappeler, d'un numéro inconnu ou masqué.
            Journal.log(this, "Appel téléphone accepté : rappel possible du 15 (" + (numero.isEmpty() ? "masqué" : Telephone.masquer(numero)) + ")");
            respondToCall(details, new CallResponse.Builder().build());
            return;
        }
        Journal.log(this, "Appel téléphone refusé : numéro " + (numero.isEmpty() ? "masqué" : "inconnu " + Telephone.masquer(numero)));
        respondToCall(details, new CallResponse.Builder()
                .setDisallowCall(true)
                .setRejectCall(true)
                .setSkipCallLog(true)
                .setSkipNotification(true)
                .build());
    }
}
