#!/bin/bash
D=${FAKE_DIR:?}
mkdir -p $D/s
echo "$*" >> $D/journal
get(){ cat "$D/s/$1" 2>/dev/null || echo "$2"; }
set_(){ echo "$2" > "$D/s/$1"; }
# FAKE_TELEPHONE : un Pixel branché aussi (« avec »), ou d'abord seul, la tablette arrivant au 4e regard (« seul »).
if [ "$1" = -s ]; then
  if [ "$2" = PIX9 ]; then
    case "$*" in
      *ro.build.characteristics*) echo nosdcard;;
      *"wm size"*) echo "Physical size: 1080x2424";;
      *"wm density"*) echo "Physical density: 420";;
      *ro.product.model*) echo "Pixel 9a";;
      *"pm list packages"*) ;;
      *) echo "TELEPHONE TOUCHE" >> $D/journal;;
    esac
    exit 0
  fi
  shift 2
fi
if [ "$1" = devices ] && [ -n "$FAKE_TELEPHONE" ]; then
  n=$(get regards 0); set_ regards $((n+1))
  echo "List of devices attached"; echo -e "PIX9\tdevice"
  if [ "$FAKE_TELEPHONE" = avec ] || [ $n -ge 3 ]; then echo -e "SER123\tdevice"; fi
  exit 0
fi
# Tablette effacée (remettre-a-zero.ps1) : elle a quitté le câble.
if [ -f $D/s/effacee ] && [ "$1" != start-server ]; then echo "error: device 'SER123' not found" >&2; exit 1; fi
case "$1" in
  start-server|logcat) exit 0;;
  get-state) echo device; exit 0;;
  devices) echo "List of devices attached"; [ -f $D/debranche ] || echo -e "SER123\tdevice"; exit 0;;
  wait-for-device) rm -f $D/debranche; exit 0;;
  # Redémarrage : FAKE_PERD = un réglage qu'Android oublierait au redémarrage (fichier d'état effacé).
  reboot) set_ booted 0; [ -n "$FAKE_PERD" ] && rm -f "$D/s/$FAKE_PERD"; exit 0;;
esac
# Extinction de fin d'installation : elle quitte le câble (sauf FAKE_RESTE_ALLUMEE).
if [ "$*" = "shell reboot -p" ]; then [ -n "$FAKE_RESTE_ALLUMEE" ] || touch $D/debranche; exit 0; fi
# Câble débranché juste avant la commande qui contient FAKE_DEBRANCHE (une seule fois) : rebranché par wait-for-device.
if [ -n "$FAKE_DEBRANCHE" ] && [[ "$*" == *"$FAKE_DEBRANCHE"* ]] && [ ! -f $D/deja ]; then touch $D/deja $D/debranche; fi
if [ -f $D/debranche ]; then echo "error: device 'SER123' not found" >&2; exit 1; fi
# Moteur des pages copié depuis la tablette d'atelier (maj-moteur-pages.ps1) : la version installée devient celle de la copie.
if [[ "$1" == install* ]] && [[ "$*" == *moteur-pages* ]]; then set_ webview "${FAKE_WEBVIEW_COPIE:-151.0.1}"; echo Success; exit 0; fi
# Copie de fichiers vers le PC (moteur-pages-atelier.ps1).
if [ "$1" = pull ]; then echo apk > "$3"; exit 0; fi
if [ "$1" = install ]; then
  [[ "$*" == *charge* ]] || set_ vc ${FAKE_INSTALL_VC:-255}
  echo Success; exit 0
fi
shift
case "$*" in
  "getprop ro.product.model") echo "Tab 60 Pro";;
  "getprop ro.build.characteristics") echo "${FAKE_CARACTERE-tablet}";;
  "wm size") echo "Physical size: 1200x1920";;
  "wm density") echo "Physical density: 240";;
  "getprop ro.build.version.release") echo 15;;
  "getprop ro.build.version.sdk") echo ${FAKE_SDK:-35};;
  "getprop ro.board.platform") echo ums9230;;
  "getprop ro.product.brand"|"getprop ro.product.manufacturer") echo Blackview;;
  "getprop ro.serialno") echo SER123;;
  "getprop gsm.sim.state") echo "${FAKE_SIM:-ABSENT},ABSENT";;
  "getprop sys.boot_completed") if [ "$(get booted 1)" = 0 ]; then set_ booted 1; echo 0; else echo 1; fi;;
  "cmd wifi status") if [ "${FAKE_WIFI:-1}" = 1 ]; then echo 'Wifi is connected to "Maison"'; else echo "Wifi is disconnected"; fi;;
  "dumpsys package com.papote.tablette") vc=$(get vc ${FAKE_VC:-0}); [ "$vc" != 0 ] && echo "userId=10123 versionCode=$vc";;
  "dumpsys package com.papote.charge") [ -n "$FAKE_CHARGE" ] && echo "    User 0: ceDataInode=1 installed=true hidden=false stopped=false notLaunched=false enabled=0";;
  # Voix de Google : FAKE_VOIX = nombre d'autorisations avant que la voix française soit sur la tablette ; avant, elle échoue.
  "dumpsys package com.google.android.tts") echo "userId=10205";;
  "settings get secure tts_default_synth") echo null;;
  "cmd netpolicy add restrict-background-whitelist 10205") set_ voixok 1; set_ voixn $(( $(get voixn 0) + 1 ));;
  "cmd netpolicy remove restrict-background-whitelist 10205") set_ voixok 0;;
  am\ start*ControleActivity*) e=$(echo "$*" | sed 's/.*--es etape \([a-z]*\).*/\1/'); c=$D/s/controle
    case "$e" in
      son|ecran) echo "$e=ok" >> $c;;
      micro) echo "micro=niveau ${FAKE_MICRO:-5000}" >> $c;;
      camera) echo "camera=avant" >> $c;;
      medias) printf 'photo=ok\nvoix-mp3=ok\nvideo-page=ok\nreseau=ok\nmedias=fini\n' >> $c;;
      video) echo "video=ok" >> $c;;
      voix) if [ "$(get voixok 0)" = 1 ] || [ "$(get voixn 0)" -ge "${FAKE_VOIX:-0}" ]; then echo "voix=ok" >> $c; else echo "voix=erreur lecture" >> $c; fi;;
    esac;;
  cat*controle.txt) get controle;;
  rm*controle.txt) rm -f $D/s/controle;;
  sed*controle.txt) m=$(echo "$*" | sed "s/.*'\/^\([a-z]*\)=.*/\1/"); [ -f $D/s/controle ] && sed -i "/^$m=/d" $D/s/controle;;
  "dumpsys audio") [ -n "$FAKE_CASQUE" ] && { n=$(get casque 0); set_ casque $((n+1)); [ $(( (n%4+1)/2 )) = 1 ] && echo "Devices: headset(4)"; };;
  "dumpsys connectivity") echo "ni{WIFI CONNECTED extra IS_VALIDATED";;
  "dumpsys package com.google.android.webview") echo "versionName=$(get webview ${FAKE_WEBVIEW:-151.0.1})"
    echo "usesStaticLibraries:"; echo "  com.google.android.trichromelibrary version:799900100"
    echo "usesLibraryFiles:"; echo "  /data/app/~~Ab==/com.google.android.trichromelibrary_799900100-Cd==/base.apk";;
  "pm path com.google.android.webview") echo "package:/data/app/~~Ef==/com.google.android.webview-Gh==/base.apk";;
  "getprop ro.product.cpu.abi") echo arm64-v8a;;
  "dumpsys package com.google.android.gms"|"dumpsys package com.google.android.gsf") echo "userId=10050";;
  "dpm list-owners") [ "$(get owner ${FAKE_KIOSQUE:-0})" = 1 ] && echo "User 0: admin=com.papote.tablette/.AdminReceiver,DeviceOwner" || echo "no owners";;
  dpm\ set-device-owner*) set_ owner 1; echo "Success: Device owner set";;
  "settings get global auto_time") get auto_time 0;;
  "settings put global auto_time 1") set_ auto_time 1;;
  "settings get global stay_on_while_plugged_in") get stayon 0;;
  "settings put global stay_on_while_plugged_in 7") set_ stayon 7;;
  "settings get system bv_custom_charging_max") get bvmax null;;
  "settings get system bv_charging_protection_mode") get bvmode null;;
  "settings put system bv_custom_charging_max 70") set_ bvmax 70;;
  "settings put system bv_charging_protection_mode 2") set_ bvmode 2;;
  "settings get system bv_task_clean_auto") get bvclean 1;;
  "settings put system bv_task_clean_auto 0") set_ bvclean 0;;
  "cmd role get-role-holders android.app.role.DIALER") get dialer com.android.dialer;;
  "cmd role add-role-holder android.app.role.DIALER com.papote.tablette") set_ dialer com.papote.tablette;;
  "dumpsys activity activities") echo "topResumedActivity=ActivityRecord{1 u0 com.papote.tablette/.MainActivity t5}"; echo "mLockTaskModeState=LOCKED";;
  "dumpsys window") if [ "$(get dlg 1)" = 1 ]; then set_ dlg 0; echo "mCurrentFocus=Window{1 u0 DeprecatedTargetSdkVersionDialog}"; else echo "mCurrentFocus=Window{1 u0 com.papote.tablette/.MainActivity}"; fi;;
  "cmd netpolicy get restrict-background") get restr "Restrict background status: disabled";;
  "cmd netpolicy set restrict-background true") set_ restr "Restrict background status: enabled";;
  "cmd netpolicy list restrict-background-whitelist") echo "Restrict background whitelisted UIDs: 10123";;
  "pm list packages com.papote.tablette") echo "package:com.papote.tablette";;
  "dumpsys device_policy") [ "$(get owner ${FAKE_KIOSQUE:-0})" = 1 ] && echo "Device Owner: admin=ComponentInfo{com.papote.tablette/.AdminReceiver}";;
  "settings put global papote_usine "*) set_ usine "${@: -1}";;
  # FAKE_USINE_RATE : Android ne s'efface pas. Sinon il faut le même code dans les réglages et dans la demande.
  am\ start*--es\ usine*) [ -z "$FAKE_USINE_RATE" ] && [ "$(get usine)" = "${@: -1}" ] && set_ effacee 1;;
  "pm list packages") echo "package:com.android.vending";;
  pm\ disable-user*) echo "new state: disabled-user";;
  # La carte dedans (sim_id = emplacement) et une carte d'avant qu'Android garde (sim_id=-1). FAKE_SIM_DEDANS=non : aucune.
  content\ query*) [ "$FAKE_SIM_DEDANS" = non ] || echo "Row: 0 icc_id=8933010000000000001, sim_id=0"; echo "Row: 1 icc_id=8933010000000004821, sim_id=-1";;
esac
exit 0
