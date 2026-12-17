package com.papote.tablette;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.provider.Telephony;
import android.telephony.SmsManager;
import android.telephony.SmsMessage;
import android.util.Log;

import org.json.JSONObject;

/**
 * SMS reçus par la carte SIM de la tablette (17/12, faille 3) : aucune appli ne les montre à Mamie (Messages est
 * désactivée), un proche qui lui écrit par SMS croirait qu'elle l'a lu. Un proche de la famille (numéro de
 * members/{uid}.telephone, {@link Telephone#proche}) reçoit une réponse, au plus une fois par semaine : la tablette ne
 * lit pas les SMS, il faut passer par l'appli. Un numéro inconnu ne reçoit rien (publicités, arnaques, codes).
 */
public class SmsRecu extends BroadcastReceiver {
    private static final String TAG = "Papote";
    static final long UNE_SEMAINE_MS = 7L * 24 * 3600_000L;

    @Override
    public void onReceive(Context context, Intent intent) {
        if (!Telephony.Sms.Intents.SMS_RECEIVED_ACTION.equals(intent.getAction())) return;
        String numero = null;
        try {
            for (SmsMessage m : Telephony.Sms.Intents.getMessagesFromIntent(intent)) {
                if (m != null && m.getOriginatingAddress() != null) { numero = m.getOriginatingAddress(); break; }
            }
        } catch (Exception e) {
            Log.w(TAG, "SMS reçu illisible", e);
        }
        if (numero == null) return;
        Context c = context.getApplicationContext();
        JSONObject proche = Telephone.proche(c, numero);
        if (proche == null) {
            Journal.log(c, "SMS reçu d'un numéro hors famille " + Telephone.masquer(numero) + " : pas de réponse");
            return;
        }
        SharedPreferences prefs = c.getSharedPreferences("papote", Context.MODE_PRIVATE);
        String cle = "smsReponse_" + Telephone.normaliser(numero);
        long maintenant = System.currentTimeMillis();
        if (maintenant - prefs.getLong(cle, 0) < UNE_SEMAINE_MS) {
            Journal.log(c, "SMS reçu de " + proche.optString("name") + " : déjà prévenu cette semaine");
            return;
        }
        String texte = texte(prefs.getString("nomFamille", ""));
        try {
            SmsManager sms = c.getSystemService(SmsManager.class);
            if (sms == null) sms = SmsManager.getDefault();
            sms.sendMultipartTextMessage(numero, null, sms.divideMessage(texte), null, null);
            prefs.edit().putLong(cle, maintenant).apply();
            Journal.log(c, "SMS reçu de " + proche.optString("name") + " : réponse « la tablette ne lit pas les SMS » envoyée");
        } catch (Exception e) {
            Journal.log(c, "SMS reçu de " + proche.optString("name") + " : réponse impossible (" + e + ")");
        }
    }

    /** « Ici la tablette Papote de Mamie Emma : … » (sans nom : « Ici la tablette Papote : … »). */
    static String texte(String nomFamille) {
        String nom = nomFamille == null ? "" : nomFamille.trim();
        return "Ici la tablette Papote" + (nom.isEmpty() ? "" : " de " + nom)
                + " : elle ne lit pas les SMS. Pour lui écrire ou envoyer une photo, passez par l'appli Papote.";
    }
}
