/*
 * « Journal du jour » : les histoires de mai, par date (mois-jour). Écrites avec nos mots, faits vérifiés sur deux sites
 * (liens dans android/journal-sources-05.md, règles dans android/journal-mode-d-emploi.md).
 */
(window.PapoteJournalMois = window.PapoteJournalMois || {})['05'] = {
  // Dessins propres à ce mois (100 × 100), en plus de ceux de loisirs-journal.js.
  dessins: {
    gratteciel: '<rect x="4" y="4" width="92" height="92" rx="12" fill="#bfe0f5"/><circle cx="78" cy="22" r="9" fill="#fbbf24"/><path d="M4 70h14V54h12v16h4v26H16A12 12 0 0 1 4 84zM68 96V60h14v12h14v12a12 12 0 0 1-12 12z" fill="#7f97b5"/><path d="M50 6v16" stroke="#4b5563" stroke-width="3" stroke-linecap="round"/><path d="M45 20h10v8h5v12h5v56H35V40h5V28h5z" fill="#e9dcc3" stroke="#7d6a4a" stroke-width="2.5" stroke-linejoin="round"/><path d="M43 44v46M50 32v58M57 44v46" stroke="#7d6a4a" stroke-width="2.5" stroke-dasharray="4 3"/>',
    elephantbois: '<path d="M6 92h88" stroke="#86c79b" stroke-width="6" stroke-linecap="round"/><path d="M36 40c10-8 38-8 46 4 5 8 5 20 4 30v16H72V70H54v20H40V66z" fill="#b57a45" stroke="#5f3a18" stroke-width="3" stroke-linejoin="round"/><path d="M42 36c-12-8-28-2-28 14 0 14-4 22-8 28 6 4 12-2 16-14 8 4 18 0 22-8z" fill="#c98d55" stroke="#5f3a18" stroke-width="3" stroke-linejoin="round"/><path d="M36 32c12-2 18 8 14 22-8 4-16-2-18-10z" fill="#d9a56e" stroke="#5f3a18" stroke-width="3"/><circle cx="24" cy="46" r="3" fill="#22201d"/><path d="M22 58q0 8-8 8" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path d="M48 34h34M50 34V20h30v14M46 20h38L74 9H56z" fill="#d94f3a" stroke="#5f3a18" stroke-width="3" stroke-linejoin="round"/><path d="M58 20v14M72 20v14" stroke="#fbe3b5" stroke-width="4"/><path d="M58 52h22M58 60h26" stroke="#5f3a18" stroke-width="2"/><circle cx="47" cy="78" r="3" fill="#5f3a18"/><circle cx="79" cy="78" r="3" fill="#5f3a18"/>',
    cadre: '<rect x="8" y="14" width="84" height="70" rx="4" fill="#d9a22b" stroke="#8a5f0c" stroke-width="4"/><rect x="19" y="25" width="62" height="48" fill="#bfe0f5" stroke="#8a5f0c" stroke-width="3"/><circle cx="66" cy="37" r="6" fill="#fbbf24"/><path d="M20 72V58l16-14 14 12 10-8 20 14v10z" fill="#4d9b6a"/><path d="M20 72c14-10 40-10 60-2v2z" fill="#86c79b"/>',
    berceau: '<path d="M22 34C22 14 48 8 56 34z" fill="#f28ba8" stroke="#a63a5e" stroke-width="3" stroke-linejoin="round"/><circle cx="42" cy="42" r="11" fill="#f6cba8"/><path d="M38 42q1.500 2 3 0M45 42q1.500 2 3 0" stroke="#7a4a26" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M39 47q3.500 3 7 0" stroke="#7a4a26" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M14 46h72l-8 28H22z" fill="#fff" stroke="#a63a5e" stroke-width="4" stroke-linejoin="round"/><path d="M52 46h34l-3 11H56z" fill="#f7cf46"/><path d="M10 80q40 18 80 0" fill="none" stroke="#a63a5e" stroke-width="6" stroke-linecap="round"/><path d="M50 68c-9-6-6-12 0-8 6-4 9 2 0 8z" fill="#e6457a"/>',
    nessie: '<rect x="4" y="4" width="92" height="92" rx="12" fill="#cfe5ee"/><path d="M4 52 26 28l18 18 18-22 34 30v10H4z" fill="#7fa58a"/><path d="M4 62h92v22a12 12 0 0 1-12 12H16A12 12 0 0 1 4 84z" fill="#3f78a8"/><path d="M22 72c4-12-2-24 2-34 3-8 16-9 20-2 2 4-1 7-6 7-6 0-6 6-5 14 0 6 1 10 1 15z" fill="#4d9b6a" stroke="#24583a" stroke-width="3" stroke-linejoin="round"/><circle cx="33" cy="37" r="2.500" fill="#22201d"/><path d="M46 72c2-14 18-14 20 0zM70 72c2-10 12-10 14 0z" fill="#4d9b6a" stroke="#24583a" stroke-width="3"/><path d="M12 76q6-5 12 0t12 0 12 0 12 0 12 0 12 0M20 86q6-5 12 0t12 0 12 0 12 0" fill="none" stroke="#bfe0f5" stroke-width="3" stroke-linecap="round"/>',
    trefle: '<path d="M52 52c2 16 0 28-10 42" fill="none" stroke="#2f7d4b" stroke-width="6" stroke-linecap="round"/><g fill="#4caf68" stroke="#24683c" stroke-width="3" stroke-linejoin="round"><path d="M50 48C34 42 28 26 36 18c6-6 12-3 14 3 2-6 8-9 14-3 8 8 2 24-14 30z"/><path d="M50 48C34 42 28 26 36 18c6-6 12-3 14 3 2-6 8-9 14-3 8 8 2 24-14 30z" transform="rotate(90 50 48)"/><path d="M50 48C34 42 28 26 36 18c6-6 12-3 14 3 2-6 8-9 14-3 8 8 2 24-14 30z" transform="rotate(180 50 48)"/><path d="M50 48C34 42 28 26 36 18c6-6 12-3 14 3 2-6 8-9 14-3 8 8 2 24-14 30z" transform="rotate(270 50 48)"/></g><path d="M50 26v44M28 48h44" stroke="#a9e0b6" stroke-width="3" stroke-linecap="round"/>',
    dalmatien: '<path d="M24 30C10 28 6 48 14 62c8 4 14-4 16-14zM76 30c14-2 18 18 10 32-8 4-14-4-16-14z" fill="#33302c"/><path d="M50 14c20 0 28 14 27 32-1 20-10 42-27 42S24 66 23 46c-1-18 7-32 27-32z" fill="#fff" stroke="#33302c" stroke-width="3"/><g fill="#33302c"><circle cx="38" cy="26" r="5"/><circle cx="60" cy="22" r="4"/><circle cx="66" cy="34" r="3"/><circle cx="50" cy="35" r="3"/><circle cx="32" cy="60" r="4"/><circle cx="67" cy="62" r="4"/><circle cx="60" cy="80" r="3"/><circle cx="39" cy="46" r="4"/><circle cx="61" cy="46" r="4"/><ellipse cx="50" cy="60" rx="8" ry="6"/></g><circle cx="40" cy="45" r="1.400" fill="#fff"/><circle cx="62" cy="45" r="1.400" fill="#fff"/><path d="M50 66v5q-7 7-13 1M50 71q7 7 13 1" fill="none" stroke="#33302c" stroke-width="3" stroke-linecap="round"/><path d="M30 86q20 12 40 0" fill="none" stroke="#e2542f" stroke-width="7" stroke-linecap="round"/>',
    eclipse: '<rect x="4" y="4" width="92" height="92" rx="12" fill="#1f2a55"/><g fill="#fff"><circle cx="18" cy="22" r="2"/><circle cx="82" cy="18" r="2"/><circle cx="86" cy="64" r="2"/><circle cx="14" cy="60" r="2"/></g><path d="M50 8v14M50 72v10M12 45h14M74 45h14M23 18l10 10M77 18 67 28M23 72l10-10M77 72 67 62" stroke="#fbd35c" stroke-width="4" stroke-linecap="round"/><circle cx="50" cy="45" r="24" fill="#fff3c4"/><circle cx="50" cy="45" r="20" fill="#0f1530"/><path d="M4 86c20-8 34-6 46-2s30 2 46-4v4a12 12 0 0 1-12 12H16A12 12 0 0 1 4 86z" fill="#0f1530"/>',
    myosotis: '<path d="M50 94C50 74 40 66 30 52M50 90c0-22 8-30 20-42M50 84V44" fill="none" stroke="#4d9b6a" stroke-width="4" stroke-linecap="round"/><path d="M48 90c-16 2-26-6-30-16 14-2 26 4 30 16zM54 88c4-14 16-20 30-18-4 12-16 20-30 18z" fill="#6fb884"/><g><g fill="#6aa5ea" stroke="#3a6fb8" stroke-width="1.500"><circle cx="28" cy="33" r="7"/><circle cx="37" cy="40" r="7"/><circle cx="33" cy="50" r="7"/><circle cx="22" cy="50" r="7"/><circle cx="19" cy="40" r="7"/></g><circle cx="28" cy="43" r="5" fill="#fbbf24"/></g><g fill="#6aa5ea" stroke="#3a6fb8" stroke-width="1.500"><circle cx="72" cy="28" r="7"/><circle cx="81" cy="35" r="7"/><circle cx="77" cy="45" r="7"/><circle cx="66" cy="45" r="7"/><circle cx="63" cy="35" r="7"/></g><circle cx="72" cy="38" r="5" fill="#fbbf24"/><g fill="#8dbcf2" stroke="#3a6fb8" stroke-width="1.500"><circle cx="50" cy="12" r="6.500"/><circle cx="58" cy="18" r="6.500"/><circle cx="55" cy="27" r="6.500"/><circle cx="45" cy="27" r="6.500"/><circle cx="42" cy="18" r="6.500"/></g><circle cx="50" cy="20" r="4.500" fill="#fbbf24"/>',
    labyrinthe: '<circle cx="50" cy="50" r="45" fill="#f1e4c8" stroke="#7d6a4a" stroke-width="4"/><g fill="none" stroke="#7d6a4a" stroke-width="4" stroke-linecap="round"><path d="M46 92V74A25 25 0 0 1 25 50M54 92V74a25 25 0 0 0 21-24"/><path d="M36 87A39 39 0 1 1 64 87"/><path d="M34 78A32 32 0 0 1 50 18M58 19a32 32 0 0 1 10 57"/><path d="M25 50a25 25 0 0 1 19-24M54 25a25 25 0 0 1 21 25"/><path d="M42 66a18 18 0 1 1 16 0"/></g><g fill="#d98b2b"><circle cx="50" cy="43" r="4.500"/><circle cx="57" cy="48" r="4.500"/><circle cx="54" cy="56" r="4.500"/><circle cx="46" cy="56" r="4.500"/><circle cx="43" cy="48" r="4.500"/></g>',
    torpedo: '<path d="M4 84h92" stroke="#c9b48a" stroke-width="5" stroke-linecap="round"/><path d="M8 62h12l4-12h32V34h6v16h12c14 0 18 6 18 14v8H8z" fill="#5d7fb0" stroke="#22365c" stroke-width="3" stroke-linejoin="round"/><path d="M58 50 66 28" stroke="#22365c" stroke-width="3"/><path d="M26 50c0-12 16-14 20 0z" fill="#8a4b2a" stroke="#22365c" stroke-width="3"/><rect x="84" y="46" width="8" height="20" rx="2" fill="#dfe6ee" stroke="#22365c" stroke-width="2.500"/><circle cx="80" cy="44" r="5" fill="#fbbf24" stroke="#22365c" stroke-width="2.500"/><g fill="#fff" stroke="#22365c" stroke-width="4"><circle cx="24" cy="74" r="12"/><circle cx="76" cy="74" r="12"/></g><path d="M24 62v24M12 74h24M76 62v24M64 74h24" stroke="#22365c" stroke-width="2"/><circle cx="24" cy="74" r="3" fill="#22365c"/><circle cx="76" cy="74" r="3" fill="#22365c"/>',
    asperge: '<g stroke="#2f6b3c" stroke-width="2.500" stroke-linejoin="round"><path d="M24 92V36c0-10 3-18 7-22 4 4 7 12 7 22v56z" fill="#7dbb6a"/><path d="M43 92V28c0-10 3-18 7-22 4 4 7 12 7 22v64z" fill="#94cc7e"/><path d="M62 92V36c0-10 3-18 7-22 4 4 7 12 7 22v56z" fill="#efe6d2"/></g><path d="M26 32l5-10 5 10M45 24l5-10 5 10M45 36l5-9 5 9" fill="none" stroke="#6d4a9a" stroke-width="3" stroke-linejoin="round"/><path d="M64 32l5-10 5 10" fill="none" stroke="#a77fc4" stroke-width="3" stroke-linejoin="round"/><path d="M28 50l3-5 3 5M47 52l3-5 3 5M66 50l3-5 3 5" fill="none" stroke="#2f6b3c" stroke-width="2"/><path d="M16 66h68v13H16z" fill="#e2542f"/><path d="M50 66c-12-14-22-4-14 2M50 66c12-14 22-4 14 2" fill="none" stroke="#b83a1a" stroke-width="4" stroke-linecap="round"/>',
    chewing: '<circle cx="38" cy="46" r="32" fill="#f7c9a4"/><path d="M8 38C8 14 24 8 40 10c18 2 26 12 28 22-14 0-26-4-34-12-4 10-14 16-26 18z" fill="#7a4a26"/><circle cx="32" cy="42" r="3.500" fill="#22201d"/><circle cx="52" cy="42" r="3.500" fill="#22201d"/><circle cx="24" cy="54" r="5" fill="#f2a58c"/><circle cx="64" cy="64" r="26" fill="#f58fb4" stroke="#c9507f" stroke-width="3"/><path d="M52 52q5-7 13-6" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/><path d="M42 58q3-4 7-3" stroke="#a8552b" stroke-width="3" fill="none" stroke-linecap="round"/>',
    mouchoir: '<path d="M14 20 82 12l6 66-68 10z" fill="#c8323c" stroke="#7d1620" stroke-width="3" stroke-linejoin="round"/><path d="M20 26l57-7 5 54-57 8zM26 32l46-6 4 42-46 6z" fill="none" stroke="#fff" stroke-width="3"/><path d="M42 30l4 42M57 28l4 42M28 46l46-6M30 60l46-6" stroke="#fff" stroke-width="2" opacity=".85"/><path d="M82 12 64 14l20 18z" fill="#e8636b" stroke="#7d1620" stroke-width="3" stroke-linejoin="round"/>',
    plage: '<rect x="4" y="4" width="92" height="92" rx="12" fill="#bfe0f5"/><path d="M4 50h92v20H4z" fill="#3f8fc4"/><path d="M4 58q8-6 16 0t16 0 16 0 16 0 16 0 12 0" fill="none" stroke="#fff" stroke-width="3"/><path d="M4 70c30-8 60-4 92-2v16a12 12 0 0 1-12 12H16A12 12 0 0 1 4 84z" fill="#f0d59a"/><path d="M48 88 62 30" stroke="#8a5a34" stroke-width="4" stroke-linecap="round"/><path d="M34 40C38 18 78 14 90 50 70 40 52 36 34 40z" fill="#e2542f" stroke="#9c2f14" stroke-width="2.500" stroke-linejoin="round"/><path d="M47 37c4-10 10-14 18-15-2 6-3 11-3 17zM74 43c0-8-3-15-9-21 12 3 20 12 25 28z" fill="#fff"/><circle cx="18" cy="20" r="8" fill="#fbbf24"/>',
    bergeronnette: '<path d="M6 88h88" stroke="#86c79b" stroke-width="5" stroke-linecap="round"/><path d="M34 56 4 34l3-5 34 18z" fill="#22201d"/><path d="M30 52c6-16 24-22 38-20 6-10 22-8 22 4-2 24-20 38-38 36-12-1-20-8-22-20z" fill="#fff" stroke="#22201d" stroke-width="2.500"/><path d="M32 50c10-14 22-18 34-16-2 14-16 24-32 22z" fill="#9aa5b1" stroke="#22201d" stroke-width="2"/><path d="M68 32c2-10 18-10 21 0-8-3-14-2-21 0zM72 50c-2-6 4-8 12-6-2 8-8 14-14 16-2-4 0-7 2-10z" fill="#22201d"/><circle cx="82" cy="35" r="2.600" fill="#22201d"/><path d="M89 36l9 2-9 3z" fill="#22201d"/><path d="M50 72v14M60 70v16" stroke="#22201d" stroke-width="3" stroke-linecap="round"/>',
    macaron: '<ellipse cx="50" cy="80" rx="44" ry="10" fill="#dfe6ee" stroke="#7b8794" stroke-width="2.500"/><g fill="#e3ab5c" stroke="#935a1c" stroke-width="3"><path d="M10 72c0-16 40-16 40 0 0 8-40 8-40 0zM50 72c0-16 40-16 40 0 0 8-40 8-40 0zM28 50c0-20 44-20 44 0 0 10-44 10-44 0z"/></g><path d="M36 44l8 5 5-7 6 7 8-4M44 49l-3 6M55 49l4 5M18 69l7 3 5-5 6 5M58 70l7 2 5-5 8 4" fill="none" stroke="#fbe3b5" stroke-width="2.500" stroke-linecap="round" stroke-linejoin="round"/><path d="M72 28c8-8 18-6 18-6s-2 12-12 12c-4 0-6-3-6-6z" fill="#c98d55" stroke="#7a4a26" stroke-width="2"/><path d="M10 30c4-10 14-12 14-12s4 10-4 15c-5 2-9 0-10-3z" fill="#c98d55" stroke="#7a4a26" stroke-width="2"/>',
    timbre: '<rect x="18" y="8" width="64" height="80" fill="#22201d" stroke="#6b7280" stroke-width="2"/><rect x="24" y="19" width="52" height="58" fill="#4b4845"/><path d="M38 77c-2-10 4-12 8-15-8-2-12-10-11-18 1-12 10-18 20-17 10 0 15 8 14 17l3 8-4 2c0 7-3 9-9 9 0 5 4 9 9 14z" fill="#f1ede4"/><path d="M36 40c-4-10 6-18 18-16 8 1 14 6 15 12-8-2-14 0-18 6-4 0-6 2-6 6-4 0-8-3-9-8z" fill="#c9c2b4"/><path d="M42 26l3-6 4 5 5-6 3 6 6-3-1 7" fill="none" stroke="#f1ede4" stroke-width="3" stroke-linejoin="round"/><text x="50" y="86" text-anchor="middle" font-family="Bricolage Grotesque" font-weight="800" font-size="8" fill="#fff">ONE PENNY</text><circle cx="78" cy="80" r="15" fill="none" stroke="#c8323c" stroke-width="3"/><path d="M66 80h24M78 68v24" stroke="#c8323c" stroke-width="2.500"/>',
    hanneton: '<path d="M8 92C30 84 66 84 92 90" fill="none" stroke="#4d9b6a" stroke-width="5" stroke-linecap="round"/><path d="M30 46 14 38M28 58 10 60M32 72 18 82M70 46l16-8M72 58l18 2M68 72l14 10" stroke="#5a2a0c" stroke-width="4" stroke-linecap="round"/><path d="M50 34c16 0 22 14 22 28S62 88 50 88 28 76 28 62s6-28 22-28z" fill="#b5652b" stroke="#5a2a0c" stroke-width="3"/><path d="M50 36v52M39 40c-4 14-3 32 2 44M61 40c4 14 3 32-2 44" fill="none" stroke="#5a2a0c" stroke-width="2.500"/><path d="M34 36c2-10 30-10 32 0-6 5-26 5-32 0z" fill="#33302c"/><circle cx="50" cy="26" r="9" fill="#5a2a0c"/><path d="M43 20 32 12M57 20l11-8" stroke="#5a2a0c" stroke-width="3" stroke-linecap="round"/><path d="M32 12 20 14M32 12 22 8M32 12l-6-8M68 12l12 2M68 12l10-4M68 12l6-8" stroke="#e08a2e" stroke-width="4" stroke-linecap="round"/>',
    dauphine: '<path d="M4 82h92" stroke="#94a3b8" stroke-width="5" stroke-linecap="round"/><path d="M6 66c0-10 8-14 18-15 6-12 16-18 28-18 14 0 22 8 28 18 10 1 15 6 15 14v8H6z" fill="#f2c84b" stroke="#7a5a0c" stroke-width="3" stroke-linejoin="round"/><path d="M31 51c4-8 10-12 18-12v12zM54 39c9 0 14 5 18 12H54z" fill="#dff1fb" stroke="#7a5a0c" stroke-width="2.500" stroke-linejoin="round"/><path d="M51 51v22M10 60h6M40 57h6M57 57h6" stroke="#7a5a0c" stroke-width="2.500" stroke-linecap="round"/><circle cx="11" cy="64" r="4" fill="#fff" stroke="#7a5a0c" stroke-width="2"/><path d="M80 56l8 2" stroke="#7a5a0c" stroke-width="2.500"/><g fill="#22201d"><circle cx="26" cy="74" r="10"/><circle cx="76" cy="74" r="10"/></g><circle cx="26" cy="74" r="4.500" fill="#e5e7eb"/><circle cx="76" cy="74" r="4.500" fill="#e5e7eb"/>',
    ange: '<path d="M28 54C10 40 6 20 14 8c10 8 20 20 24 38zM72 54C90 40 94 20 86 8 76 16 66 28 62 46z" fill="#e9dcc3" stroke="#8a7450" stroke-width="3" stroke-linejoin="round"/><path d="M20 22q8 12 14 22M80 22q-8 12-14 22" fill="none" stroke="#8a7450" stroke-width="2"/><path d="M24 94c0-20 10-30 26-30s26 10 26 30z" fill="#d8c7a4" stroke="#8a7450" stroke-width="3"/><path d="M42 66l8 14 8-14" fill="none" stroke="#8a7450" stroke-width="3"/><path d="M50 78l5 5-5 5-5-5z" fill="#d98b2b"/><g transform="rotate(6 50 44)"><ellipse cx="50" cy="44" rx="17" ry="21" fill="#f4ead4" stroke="#8a7450" stroke-width="3"/><path d="M32 44c-5-20 8-30 18-30s23 10 18 30c-3-3-4-8-4-12-4-1-8-3-10-7-4 5-12 7-18 7 0 5-1 9-4 12z" fill="#cbb285" stroke="#8a7450" stroke-width="2.500" stroke-linejoin="round"/><path d="M40 43q3-3 6 0M54 43q3-3 6 0" fill="none" stroke="#5f4b28" stroke-width="2.500" stroke-linecap="round"/><path d="M41 53q9 9 18 0" fill="none" stroke="#5f4b28" stroke-width="3" stroke-linecap="round"/></g>',
    pyramide: '<rect x="4" y="4" width="92" height="92" rx="12" fill="#fbe3b5"/><circle cx="76" cy="24" r="10" fill="#f59e0b"/><path d="M8 74 38 24l30 50z" fill="#d9a22b"/><path d="M38 24l30 50H46z" fill="#b87908"/><path d="M52 74 72 44l20 30z" fill="#d9a22b"/><path d="M72 44l20 30H78z" fill="#b87908"/><path d="M4 74h92v10a12 12 0 0 1-12 12H16A12 12 0 0 1 4 84z" fill="#f0d59a"/><path d="M22 92C22 80 20 70 20 60" stroke="#7a4a26" stroke-width="4" fill="none"/><path d="M20 60c-8-6-12-2-14 4M20 60c-4-10-10-10-14-6M20 60c4-10 10-10 14-6M20 60c8-6 12-2 14 4" fill="none" stroke="#2f7d4b" stroke-width="4" stroke-linecap="round"/>',
    baguette: '<path d="M8 20h60M8 32h60M8 44h60M8 56h60" stroke="#c4b5fd" stroke-width="3"/><path d="M18 56V26l18-5v28" fill="none" stroke="#6d28d9" stroke-width="4"/><ellipse cx="13" cy="57" rx="7" ry="5" fill="#6d28d9"/><ellipse cx="31" cy="50" rx="7" ry="5" fill="#6d28d9"/><path d="M50 48V20q8 2 10 10" fill="none" stroke="#6d28d9" stroke-width="4" stroke-linecap="round"/><ellipse cx="45" cy="49" rx="7" ry="5" fill="#6d28d9"/><path d="M92 8 60 66" stroke="#fff" stroke-width="7" stroke-linecap="round"/><path d="M92 8 60 66" stroke="#b9a98a" stroke-width="4" stroke-linecap="round"/><path d="M50 94c0-16 2-24 8-30 6-5 16-2 18 4 3 8-2 14-4 26z" fill="#f1c39d" stroke="#a8552b" stroke-width="2.500"/><path d="M60 66q8-2 14 4M58 73q8-2 14 3" fill="none" stroke="#a8552b" stroke-width="2.500" stroke-linecap="round"/><path d="M46 86h32v10H46z" fill="#22365c"/>',
    koala: '<path d="M76 4v92" stroke="#a87b52" stroke-width="13"/><path d="M76 20c10-10 18-8 20-4-6 8-14 8-20 4z" fill="#4d9b6a"/><ellipse cx="44" cy="74" rx="24" ry="22" fill="#9aa5b1" stroke="#4b5563" stroke-width="3"/><circle cx="16" cy="28" r="13" fill="#9aa5b1" stroke="#4b5563" stroke-width="3"/><circle cx="66" cy="28" r="13" fill="#9aa5b1" stroke="#4b5563" stroke-width="3"/><circle cx="16" cy="29" r="6" fill="#f0c7cf"/><circle cx="66" cy="29" r="6" fill="#f0c7cf"/><ellipse cx="41" cy="42" rx="25" ry="23" fill="#b3bdc8" stroke="#4b5563" stroke-width="3"/><path d="M27 40q4 4 8 0M47 40q4 4 8 0" fill="none" stroke="#22201d" stroke-width="3" stroke-linecap="round"/><ellipse cx="41" cy="48" rx="6" ry="9" fill="#33302c"/><path d="M62 66q14-4 20 2M60 84q14 2 22-4" fill="none" stroke="#4b5563" stroke-width="9" stroke-linecap="round"/><path d="M36 80q8 6 16 0" fill="none" stroke="#dfe6ee" stroke-width="9" stroke-linecap="round"/>',
    yoyo: '<path d="M34 8c-6 0-9 8-4 11s11-3 9-8" fill="none" stroke="#4b5563" stroke-width="3" stroke-linecap="round"/><path d="M36 19c4 14 14 20 14 36" fill="none" stroke="#4b5563" stroke-width="3"/><circle cx="50" cy="64" r="29" fill="#c8323c" stroke="#7d1620" stroke-width="4"/><circle cx="50" cy="64" r="19" fill="#fbbf24"/><circle cx="50" cy="64" r="9" fill="#2f5fa8"/><path d="M29 54q5-10 14-13" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path d="M86 40v18M80 46l6-7 6 7M14 76v14M8 84l6 7 6-7" fill="none" stroke="#94a3b8" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>',
    rocher: '<rect x="4" y="4" width="92" height="92" rx="12" fill="#cfe8d3"/><path d="M14 4v60M30 4v50M82 4v56M92 4v60" stroke="#7a5a3c" stroke-width="6"/><path d="M4 16A12 12 0 0 1 16 4h68a12 12 0 0 1 12 12v2c-10 8-20 0-30 6-12 6-22-4-34 2-10 4-20 0-28-4z" fill="#4d9b6a"/><path d="M4 78c24-10 66-12 92-2v8a12 12 0 0 1-12 12H16A12 12 0 0 1 4 84z" fill="#6fae5e"/><path d="M26 82c4-10 20-12 26-4 8-6 20-4 24 6z" fill="#8b929c" stroke="#4b5563" stroke-width="2.500"/><g transform="rotate(-7 52 54)"><path d="M16 62c-2-18 14-28 36-28s40 8 38 24c-2 12-20 18-38 18-20 0-34-4-36-14z" fill="#aab2bc" stroke="#4b5563" stroke-width="3"/><path d="M28 50q8-8 20-8" fill="none" stroke="#dfe6ee" stroke-width="5" stroke-linecap="round"/><path d="M60 66q10 0 18-6" fill="none" stroke="#7b8794" stroke-width="3" stroke-linecap="round"/><path d="M70 36c8-2 14 4 18 10" fill="none" stroke="#4d9b6a" stroke-width="5" stroke-linecap="round"/></g><path d="M6 46q-3 8 0 16M94 42q4 8 1 16" fill="none" stroke="#e2542f" stroke-width="4" stroke-linecap="round"/>'
  },
  jours: {
    '05-01': {
      femme: { dessin: 'cinema', pages: [
        ['Danielle, 110 films', 'Danielle Darrieux est née un 1er mai, en 1917, à Bordeaux. Elle étudie le violoncelle quand des producteurs cherchent une jeune fille pour un film. Elle se présente, et la voilà vedette à 14 ans !'],
        ['Sa vraie voix', 'Elle a tourné environ 110 films en près de 80 ans, de « Mayerling » à « Huit Femmes ». Dans « Les Demoiselles de Rochefort », elle joue la maman. De toutes les vedettes du film, c’est la seule qui chante avec sa propre voix.']
      ] },
      homme: { dessin: 'cowboy', pages: [
        ['Glenn Ford, de « Gilda »', 'Glenn Ford est né un 1er mai, en 1916, au Québec. Enfant, il part vivre en Californie. Devenir acteur ? D’accord, dit son père, mais apprends d’abord un vrai métier. Il saura réparer sa maison toute sa vie.'],
        ['La voisine d’à côté', 'En 1946, « Gilda » fait de lui une star, avec Rita Hayworth. Ils sont restés amis, et même voisins ! On l’a vu dans beaucoup de westerns. En 1978, il devient le père adoptif de Superman au cinéma.']
      ] },
      jour: { dessin: 'gratteciel', pages: [
        ['1931 : un géant à New York', 'Le 1er mai 1931, New York inaugure l’Empire State Building : 102 étages et 381 mètres de haut. Il est resté l’immeuble le plus haut du monde pendant près de 40 ans.'],
        ['Quatre étages par semaine', 'Jusqu’à 3 400 ouvriers y ont travaillé le même jour. La tour montait de quatre étages et demi par semaine ! Son mât devait servir à amarrer des ballons dirigeables. On a essayé, une ou deux fois, et l’idée s’est envolée.']
      ] },
      nature: { dessin: 'muguet', pages: [
        ['Le muguet, roi de mai', 'On raconte qu’au printemps 1561, le roi Charles IX offre un brin de muguet à chaque dame de la cour. La coutume est restée. Un brin qui porte treize clochettes serait un vrai porte-bonheur.'],
        ['Il voyage sous la terre', 'Dans les bois, le muguet avance grâce à ses tiges cachées sous le sol. Une seule plante peut former tout un tapis. Son parfum est si doux qu’on l’imite en parfumerie. La Finlande en a fait sa fleur nationale.']
      ] },
      culture: { dessin: 'disque', pages: [
        ['Le Temps du muguet', '« Il est revenu le temps du muguet... » En 1959, Francis Lemarque pose ces mots français sur un air venu de Russie, « Les Nuits de Moscou ». Depuis, on le fredonne chaque printemps.'],
        ['Un air qui a voyagé', 'La mélodie date de 1955. Elle devait s’appeler « Les Nuits de Leningrad », la ville du compositeur. On lui a demandé de choisir Moscou ! Des musiciens de jazz anglais en ont fait aussi un succès, en 1961.']
      ] },
      region: { dessin: 'elephantbois', pages: [
        ['Nantes : l’éléphant de bois', 'Sur l’île de Nantes, un éléphant de 12 mètres de haut se promène au milieu des passants. Il est en bois et en acier, et pèse 48 tonnes. Une cinquantaine de personnes peuvent monter à bord.'],
        ['Un rêve à la Jules Verne', 'Il marche là depuis 2007, près des anciens chantiers de bateaux. Ses créateurs ont pensé à Jules Verne, l’enfant de Nantes, et aux machines de Léonard de Vinci. La balade sur son dos dure environ une demi-heure.']
      ] }
    },
    '05-02': {
      femme: { dessin: 'cadre', pages: [
        ['Catherine aimait les tableaux', 'Catherine II est née un 2 mai, en 1729, dans une petite cour allemande. Mariée en Russie, elle apprend le russe avec ardeur : elle se lève la nuit pour réviser ses mots ! Elle devient impératrice, la Grande Catherine.'],
        ['Le musée de l’impératrice', 'Elle achète des milliers de tableaux : ainsi est né le musée de l’Ermitage, à Saint-Pétersbourg. Elle achète aussi la bibliothèque de l’écrivain Diderot... et la lui laisse, en le payant pour s’en occuper !']
      ] },
      homme: { dessin: 'berceau', pages: [
        ['L’ami des jeunes mamans', 'Benjamin Spock est né un 2 mai, en 1903, aux États-Unis. Aîné de six enfants, il devient médecin des petits. En 1946, son livre de conseils aux parents fait le tour du monde : 50 millions d’exemplaires, en 39 langues !'],
        ['« Faites-vous confiance »', 'Son livre commence ainsi : « Faites-vous confiance. Vous en savez plus que vous ne croyez. » Il conseillait de câliner les bébés, sans horaires stricts. En 1924, à Paris, il avait aussi gagné l’or olympique, en aviron !']
      ] },
      jour: { dessin: 'nessie', pages: [
        ['1933 : qui nage au Loch Ness ?', 'Le 2 mai 1933, un journal d’Écosse raconte une drôle d’histoire. Un couple a vu, dans le lac Ness, une énorme bête rouler dans l’eau. Le journal ose un mot : « monstre ». Le monde entier accourt !'],
        ['On cherche toujours', 'Un cirque offre une fortune à qui l’attrapera. Une photo célèbre montre un long cou : c’était un jouet, un petit sous-marin ! En 2018, des savants ont analysé l’eau du lac. Ils ont trouvé beaucoup... d’anguilles.']
      ] },
      nature: { dessin: 'trefle', pages: [
        ['Le trèfle porte-bonheur', 'Un trèfle a trois feuilles. Mais parfois, il en pousse quatre ! Des chercheurs ont compté des millions de trèfles en Europe : il y en a environ un sur 5 000. En trouver un demande de bons yeux, et de la patience.'],
        ['Et avec 63 feuilles ?', 'La tradition donne un sens à chaque feuille : l’espoir, la foi, l’amour, et la quatrième, la chance. Le record est japonais : un trèfle à 63 feuilles, trouvé en 2023 ! En avez-vous déjà cueilli un ?']
      ] },
      culture: { dessin: 'cinema', pages: [
        ['Cannes déroule le tapis', 'Le Festival de Cannes devait naître en septembre 1939. Il a attendu 1946, et s’est tenu au casino. Biarritz avait failli l’accueillir ! Il a lieu au printemps depuis les années 1950.'],
        ['La Palme et le prince', 'La première Palme d’or date de 1955. Elle récompense « Marty », l’histoire toute simple d’un boucher timide. Et c’est pendant le festival de 1955 que Grace Kelly a rencontré le prince Rainier de Monaco.']
      ] },
      region: { dessin: 'couteau', pages: [
        ['Thiers : la ville des couteaux', 'À Thiers, dans le Puy-de-Dôme, on fabrique des couteaux depuis le Moyen Âge. La plupart des couteaux français viennent encore de là ! La rivière Durolle faisait tourner les meules des ateliers.'],
        ['Un métier à plat ventre', 'Pour aiguiser les lames, les ouvriers travaillaient allongés sur une planche, au-dessus de la meule. On raconte que leur chien se couchait sur leurs jambes, pour leur tenir chaud ! Un musée de la coutellerie raconte tout cela.']
      ] }
    },
    '05-03': {
      femme: { dessin: 'dalmatien', pages: [
        ['La dame aux dalmatiens', 'Dodie Smith est née un 3 mai, en 1896, en Angleterre. Elle a vendu des jouets dans un grand magasin de Londres, puis écrit des pièces de théâtre. C’est à elle qu’on doit « Les 101 Dalmatiens ».'],
        ['Pongo a existé', 'Elle adorait ces chiens tachetés : elle en a eu jusqu’à neuf. Le premier s’appelait Pongo, comme le héros ! Un jour, une amie a plaisanté sur leur belle fourrure. L’idée du livre était née. Walt Disney en a fait un film en 1961.']
      ] },
      homme: { dessin: 'micro', pages: [
        ['Bing Crosby et Noël blanc', 'Bing Crosby est né un 3 mai, en 1903, aux États-Unis. Son surnom, Bing, lui vient de l’enfance, d’une page comique du journal. Avec sa voix chaude, il chante tout près du micro, comme à l’oreille.'],
        ['Le disque le plus vendu', 'Sa chanson « White Christmas » est souvent citée comme le disque le plus vendu au monde. Il a aussi joué au cinéma et gagné un Oscar. Sa passion ? Le golf. Il a même créé son propre tournoi.']
      ] },
      jour: { dessin: 'eclipse', pages: [
        ['1715 : la nuit en plein jour', 'Le 3 mai 1715, il fait nuit à Londres pendant plus de trois minutes. C’est une éclipse. Personne n’est surpris : l’astronome Edmond Halley l’avait annoncée, avec une carte !'],
        ['À quatre minutes près', 'Sa carte montrait où passerait l’ombre de la Lune. Il ne s’est trompé que de quatre minutes. Halley est aussi celui de la fameuse comète : il avait compris qu’elle revient nous voir tous les 76 ans environ.']
      ] },
      nature: { dessin: 'myosotis', pages: [
        ['Le myosotis : pensez à moi', 'Cette petite fleur bleue au cœur jaune porte un nom savant : myosotis veut dire « oreille de souris », en grec. C’est à cause de ses feuilles douces et arrondies. Son autre nom est plus tendre : « ne m’oubliez pas ».'],
        ['La fleur qui parle', 'Une légende grecque raconte que Zeus donnait un nom à chaque plante. Une petite fleur bleue lui cria : ne m’oublie pas ! Il lui a donné ce nom-là. On l’offre pour dire à quelqu’un que l’on pense à lui.']
      ] },
      culture: { dessin: 'ski', pages: [
        ['Étoile des neiges', '« Étoile des neiges, mon cœur amoureux... » Cette valse des montagnes n’est pas née en Savoie. Un musicien autrichien, Franz Winkler, l’a composée vers 1930, loin de chez lui, avec le mal du pays.'],
        ['Du bal au télésiège', 'Le chef d’orchestre Jacques Hélian la fait mettre en français. Line Renaud la chante aussi. Dans les années 1980, un cheminot de Modane, Bernard Simon, la relance avec son groupe, Simon et les Modanais.']
      ] },
      region: { dessin: 'labyrinthe', pages: [
        ['Chartres : le grand labyrinthe', 'Dans la cathédrale de Chartres, un immense cercle est dessiné sur le sol. Il a 800 ans. Impossible de s’y perdre : il n’y a qu’un seul chemin, qui tourne et retourne jusqu’au centre.'],
        ['261 mètres sans se perdre', 'Le cercle mesure 13 mètres de large, mais il faut marcher 261 mètres pour arriver au milieu ! D’habitude, des chaises le cachent. Du printemps à la Toussaint, on les enlève le vendredi, et chacun peut le suivre.']
      ] }
    },
    '05-04': {
      femme: { dessin: 'cinema', pages: [
        ['Audrey Hepburn, princesse', 'Audrey Hepburn est née un 4 mai, en 1929, à Bruxelles. Elle rêvait d’être danseuse étoile. À Monte-Carlo, la romancière Colette la remarque et la choisit pour jouer « Gigi » au théâtre, à New York.'],
        ['« Vacances romaines »', 'En 1953, elle joue une princesse en scooter dans Rome, avec Gregory Peck, et gagne l’Oscar. Enfant, elle avait reçu l’aide envoyée aux petits après la guerre. Devenue star, elle a parcouru le monde pour l’Unicef.']
      ] },
      homme: { dessin: 'piano', pages: [
        ['Il a inventé le piano', 'Bartolomeo Cristofori est né un 4 mai, en 1655, à Padoue, en Italie. À Florence, il s’occupe des clavecins d’un prince Médicis. Mais le clavecin a un défaut : il joue toujours aussi fort.'],
        ['Doux et fort à la fois', 'Vers 1700, il remplace les plumes par de petits marteaux : on joue doux, « piano », ou fort, « forte ». Voilà le piano-forte, notre piano ! Trois de ceux qu’il a construits existent encore, à New York, Rome et Leipzig.']
      ] },
      jour: { dessin: 'torpedo', pages: [
        ['1904 : Rolls rencontre Royce', 'On raconte que le 4 mai 1904, deux Anglais déjeunent dans un hôtel de Manchester. Henry Royce fabrique des voitures. Charles Rolls en vend. Le repas change leur vie : les Rolls-Royce sont nées !'],
        ['Le mécanicien et le lord', 'Royce travaillait depuis l’âge de neuf ans et avait appris la mécanique tout seul. Rolls sortait d’une grande université. La voiture de Royce lui plaît tout de suite. La première Rolls-Royce roule avant la fin de l’année.']
      ] },
      nature: { dessin: 'asperge', pages: [
        ['L’asperge pousse à vue d’œil', 'C’est l’une des plantes les plus pressées du potager : au printemps, une asperge peut grandir de 10 centimètres en un jour ! On la cueille à la main, chaque matin, pendant deux mois environ.'],
        ['Blanche, violette ou verte ?', 'C’est la même plante. Sous la terre, sans lumière, elle reste blanche. Si la pointe voit le soleil, elle devient violette, puis verte. Louis XIV en voulait dès décembre : son jardinier les faisait pousser bien au chaud.']
      ] },
      culture: { dessin: 'chewing', pages: [
        ['Le Malabar et ses bulles', 'En 1958, un gros chewing-gum rose arrive dans les boulangeries : le Malabar. On le mâche longtemps, puis on souffle. Qui fera la plus grosse bulle sans la faire éclater sur son nez ?'],
        ['Un tatouage dans le papier', 'À partir de 1966, on trouve dans chaque paquet une petite décalcomanie. On la mouille, on appuie, et l’image reste sur le bras ! Dans la cour de l’école, on se montrait ses tatouages. En avez-vous vu passer ?']
      ] },
      region: { dessin: 'mouchoir', pages: [
        ['Cholet : le mouchoir rouge', 'À Cholet, dans le Maine-et-Loire, on tisse depuis des siècles. La ville est connue pour son mouchoir rouge et blanc. Une chanson l’a rendu célèbre : « Le Mouchoir rouge de Cholet ».'],
        ['Merci la chanson !', 'Elle est de Théodore Botrel, le chanteur de « La Paimpolaise », à la fin du 19e siècle. Un industriel de Cholet a eu l’idée de fabriquer ce mouchoir rouge. Il s’est arraché ! Un musée du textile raconte cette histoire.']
      ] }
    },
    '05-05': {
      femme: { dessin: 'plage', pages: [
        ['Eugénie lance Biarritz', 'Eugénie de Montijo est née un 5 mai, en 1826, à Grenade, en Espagne. Enfant, elle passe ses vacances sur la côte basque. Devenue impératrice des Français, épouse de Napoléon III, elle y emmène toute la cour !'],
        ['Un palais en forme de E', 'En 1854, on lui construit à Biarritz une villa en forme de E, comme Eugénie. C’est aujourd’hui l’Hôtel du Palais. Elle a aussi aidé Julie Daubié, la première bachelière de France, à recevoir son diplôme.']
      ] },
      homme: { dessin: 'epee', pages: [
        ['Tyrone Power, roi de l’épée', 'Tyrone Power est né un 5 mai, en 1914, aux États-Unis. Chez lui, on est acteur de père en fils : son arrière-grand-père jouait déjà au théâtre. Lui monte sur scène à 7 ans, avec sa mère.'],
        ['Le masque de Zorro', 'En 1940, il devient Zorro au cinéma, dans « Le Signe de Zorro ». Un de ses adversaires à l’écran disait n’avoir jamais vu un acteur aussi agile à l’épée. Malgré la gloire, il est souvent retourné au théâtre, son premier amour.']
      ] },
      jour: { dessin: 'violon', pages: [
        ['1891 : Carnegie Hall ouvre', 'Le 5 mai 1891, New York inaugure une immense salle de concert, payée par le riche Andrew Carnegie. Les voitures à cheval font la queue sur des centaines de mètres. L’invité d’honneur est russe : c’est Tchaïkovski !'],
        ['Sauvée par un violoniste', 'Vers 1960, on veut démolir la salle. Le violoniste Isaac Stern mobilise les New-Yorkais et la sauve. Une blague y est célèbre. Un passant demande : « Pour aller à Carnegie Hall ? » Réponse : « Travaillez, travaillez ! »']
      ] },
      nature: { dessin: 'bergeronnette', pages: [
        ['L’oiseau qui hoche la queue', 'Noire, blanche et grise, la bergeronnette trottine au bord de l’eau ou sur les places. Sa longue queue monte et descend sans arrêt ! C’est pourquoi on l’appelle aussi hochequeue.'],
        ['La petite bergère', 'Bergeronnette veut dire petite bergère. Son autre joli nom est lavandière. Elle pèse 25 grammes à peine et attrape mouches et moustiques, au sol ou en plein vol. Elle cache son nid dans un vieux mur ou sous un toit.']
      ] },
      culture: { dessin: 'tele', pages: [
        ['La Séquence du spectateur', 'Le dimanche, à la télévision, on regardait des morceaux de films : c’était « La Séquence du spectateur ». L’émission est née en 1953. Pour beaucoup de familles, c’était un petit bout de cinéma à la maison.'],
        ['Une voix pendant 35 ans', 'On n’y voyait pas de présentatrice, mais on reconnaissait sa voix douce : celle de Catherine Langeais. Elle a commenté les films pendant 35 ans ! Vous souvenez-vous du générique, un air de cha-cha-cha ?']
      ] },
      region: { dessin: 'macaron', pages: [
        ['Nancy : les sœurs Macarons', 'On raconte que deux religieuses, logées chez un médecin de la rue de la Hache, faisaient des macarons pour le remercier. Ils étaient si bons qu’elles en ont vendu à toute la ville.'],
        ['Une recette bien gardée', 'On les appelait les sœurs Macarons. La rue porte même leur nom depuis 1952 ! Doré et craquelé, ce macaron est fait d’amandes, de sucre et de blanc d’œuf. Pour le reste, chut : la recette exacte est un secret.']
      ] }
    },
    '05-06': {
      femme: { dessin: 'pomme', pages: [
        ['La voix de Blanche-Neige', 'Adriana Caselotti est née un 6 mai, en 1916, aux États-Unis. Son père est professeur de chant. À 18 ans, elle écoute en cachette sa conversation au téléphone : on cherche une voix pour Blanche-Neige !'],
        ['« Et ma voix à moi ? »', 'Voilà ce qu’elle demande dans l’appareil. Plus de 150 jeunes filles avaient déjà essayé : c’est elle que l’on choisit. Toute sa vie, elle a gardé un puits aux souhaits devant sa maison, et chanté Blanche-Neige avec joie.']
      ] },
      homme: { dessin: 'cinema', pages: [
        ['Valentino, l’idole', 'Rudolph Valentino est né un 6 mai, en 1895, dans le sud de l’Italie, d’une maman française. À 18 ans, il part pour New York. Il y est jardinier, laveur de voitures, puis danseur dans les cabarets.'],
        ['Un tango à l’écran', 'En 1921, il danse le tango dans un film muet, et l’Amérique tombe sous le charme. La même année, « Le Cheik » fait de lui la première grande idole du cinéma. Il n’a jamais eu besoin de dire un mot !']
      ] },
      jour: { dessin: 'timbre', pages: [
        ['1840 : le premier timbre', 'Le 6 mai 1840, les Anglais collent les premiers timbres-poste du monde. Avant, c’est souvent celui qui recevait la lettre qui la payait, et cher ! Un petit carré noir à un penny change tout.'],
        ['Le Penny Black', 'On y voit la jeune reine Victoria. Pas de dentelures : il fallait les découper aux ciseaux ! On en a imprimé 68 millions. Encore aujourd’hui, les timbres anglais sont les seuls à ne pas porter le nom de leur pays.']
      ] },
      nature: { dessin: 'hanneton', pages: [
        ['Le hanneton bourdonne', 'Les soirs de mai, on entendait un gros bruit d’ailes autour des lampes : le hanneton ! Ses antennes s’ouvrent comme de petits éventails. Le jour, il se régale de feuilles de chêne.'],
        ['Trois ans dans le noir', 'Avant de voler, il passe trois ans sous la terre, sous la forme d’un ver blanc. Puis il sort au printemps, pour quelques semaines seulement. Les enfants lui chantaient : « Hanneton, vole, vole, vole ! »']
      ] },
      culture: { dessin: 'dauphine', pages: [
        ['La Dauphine de Renault', 'En 1956, 20 000 invités découvrent à Paris une petite voiture toute en rondeurs : la Dauphine. Elle a quatre portes, le moteur à l’arrière et de jolies couleurs, choisies par une artiste, Paule Marrot.'],
        ['La fille de la reine', 'D’où vient son nom ? On raconte qu’un convive a dit : la 4 CV est la reine de la route, la nouvelle ne peut être que la Dauphine ! Renault en a vendu plus de deux millions, jusqu’en Amérique. Êtes-vous déjà monté dedans ?']
      ] },
      region: { dessin: 'ange', pages: [
        ['Reims : l’ange qui sourit', 'À l’entrée de la cathédrale de Reims, un ange penche la tête et sourit aux passants. Il a été sculpté vers 1240. Avec ses cheveux bouclés et ses yeux rieurs, il est le visage le plus connu de la ville.'],
        ['Un sourire recollé', 'En 1914, sa tête tombe et se brise en une vingtaine de morceaux. Un abbé les ramasse un par un et les met à l’abri. Des années plus tard, on les recolle, grâce à un vieux moulage. Et l’ange sourit de nouveau.']
      ] }
    },
    '05-07': {
      femme: { dessin: 'pyramide', pages: [
        ['Anne Baxter, star à Hollywood', 'Anne Baxter est née un 7 mai, en 1923, aux États-Unis. Son grand-père est le grand architecte Frank Lloyd Wright. Elle, c’est le théâtre qui l’attire : à 13 ans, elle joue déjà à Broadway, à New York.'],
        ['La reine d’Égypte', 'À 23 ans, elle joue dans « Le Fil du rasoir », et gagne l’Oscar. Puis elle est « Ève », face à Bette Davis, et la belle reine d’Égypte des « Dix Commandements ». Entre deux films, elle a vécu dans un ranch en Australie !']
      ] },
      homme: { dessin: 'sherif', pages: [
        ['Gary Cooper, vrai cow-boy', 'Gary Cooper est né un 7 mai, en 1901, dans le Montana, aux États-Unis. Son père avait un ranch : il a appris à monter à cheval pour de bon. Pourtant, il rêvait d’autre chose : devenir dessinateur !'],
        ['Un prénom de ville', 'Il s’appelait Frank. On lui a trouvé un nouveau prénom, Gary, comme une ville américaine. En 1952, il est le shérif du « Train sifflera trois fois », et gagne son deuxième Oscar du meilleur acteur.']
      ] },
      jour: { dessin: 'baguette', pages: [
        ['1824 : l’Ode à la joie', 'Le 7 mai 1824, à Vienne, on joue pour la première fois la Neuvième Symphonie de Beethoven. Lui n’entend presque plus. Debout sur la scène, il bat la mesure, dos au public.'],
        ['Des mouchoirs en l’air', 'La salle applaudit à tout rompre. On raconte qu’une chanteuse l’a pris par le bras et retourné, pour qu’il le voie. Le public agitait chapeaux et mouchoirs. L’Ode à la joie est devenue l’hymne de l’Europe.']
      ] },
      nature: { dessin: 'koala', pages: [
        ['Le koala, champion de sieste', 'En Australie, le koala dort presque 20 heures par jour, perché dans un arbre ! Il mange surtout des feuilles d’eucalyptus. On dit « ours koala », mais ce n’est pas un ours : il a une poche, comme le kangourou.'],
        ['Gros comme un haricot', 'À la naissance, le bébé est grand comme un haricot. Il grandit au chaud, dans la poche de sa maman. Le koala boit très peu : les feuilles lui suffisent. Et il a des empreintes digitales, comme nous !']
      ] },
      culture: { dessin: 'yoyo', pages: [
        ['Le yo-yo monte et descend', 'Le yo-yo est l’un des plus vieux jouets du monde : on le voit déjà sur un vase grec, il y a plus de 2 000 ans. À l’époque de la Révolution, toute la France y jouait. On l’appelait l’émigrette.'],
        ['Le retour des Philippines', 'Vers 1928, Pedro Flores, venu des Philippines, le relance en Californie. Bientôt, ses ateliers en fabriquent des milliers par jour ! Le yo-yo revient à la mode tous les vingt ou trente ans. Saviez-vous faire des figures ?']
      ] },
      region: { dessin: 'rocher', pages: [
        ['Huelgoat : la roche tremblante', 'Dans la forêt de Huelgoat, en Bretagne, un rocher de plus de 100 tonnes bouge quand on le pousse. Même un enfant y arrive ! Mais il faut s’appuyer juste au bon endroit.'],
        ['La colère de Gargantua', 'D’où viennent ces gros rochers ronds ? La légende dit que le géant Gargantua, mécontent de sa bouillie, les a jetés là. En vrai, la pluie a poli le granit pendant des millions d’années. On y voit même la grotte du Diable.']
      ] }
    }
  }
};
