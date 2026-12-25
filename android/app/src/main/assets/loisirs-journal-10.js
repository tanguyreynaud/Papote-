/*
 * « Journal du jour » : les histoires d’octobre, par date (mois-jour). Écrites avec nos mots, faits vérifiés sur deux sites
 * (liens dans android/journal-sources-10.md, règles dans android/journal-mode-d-emploi.md).
 */
(window.PapoteJournalMois = window.PapoteJournalMois || {})['10'] = {
  // Dessins propres à ce mois (100 × 100), en plus de ceux de loisirs-journal.js.
  dessins: {
    fordt: '<path d="M20 26h44v24H20z" fill="none" stroke="#22201d" stroke-width="5"/><path d="M14 20h56v8H14z" fill="#22201d"/><path d="M10 48h62l18 6v18H10z" fill="#33363c"/><path d="M70 50h20v20H70z" fill="#d9a22e" stroke="#7a4a00" stroke-width="2"/><path d="M76 52v16M81 52v16M86 52v16" stroke="#7a4a00" stroke-width="2"/><circle cx="92" cy="50" r="4" fill="#fde68a" stroke="#7a4a00" stroke-width="2"/><g fill="#f3ead8" stroke="#22201d" stroke-width="4"><circle cx="26" cy="76" r="15"/><circle cx="76" cy="76" r="15"/></g><path d="M26 62v28M12 76h28M76 62v28M62 76h28M16 66l20 20M36 66 16 86M66 66l20 20M86 66 66 86" stroke="#8a5a34" stroke-width="2.4"/>',
    chataigne: '<path d="M50 8l4 14 10-11-1 15 14-7-7 13 16-1-13 9 15 6-16 3 12 11-15-3 6 14-13-8-1 15-11-12-6 14-6-14-11 12-1-15-13 8 6-14-15 3 12-11-16-3 15-6-13-9 16 1-7-13 14 7-1-15 10 11z" fill="#8fae3c" stroke="#5f7a1f" stroke-width="2" stroke-linejoin="round"/><ellipse cx="50" cy="48" rx="25" ry="21" fill="#f6ead2"/><path d="M50 32c14 3 20 12 18 21-4 9-32 9-36 0-2-9 4-18 18-21z" fill="#7a3b1a"/><path d="M50 32l-2-6h4z" fill="#5a2a0c"/><path d="M34 54q16 8 32 0-3 6-16 6t-16-6z" fill="#d9ab6c"/><path d="M42 41q-4 4-4 8" stroke="#c98a5c" stroke-width="3" fill="none" stroke-linecap="round"/>',
    encrier: '<path d="M8 70h84v22H8z" fill="#b9793e" stroke="#7a4a26" stroke-width="3"/><path d="M26 44h34v26q0 8-8 8H34q-8 0-8-8z" fill="#fff" stroke="#9fb1c4" stroke-width="3"/><ellipse cx="43" cy="44" rx="21" ry="8" fill="#fff" stroke="#9fb1c4" stroke-width="3"/><ellipse cx="43" cy="44" rx="13" ry="4.500" fill="#6d28d9"/><path d="M48 44 80 8l6 5-34 34z" fill="#e2542f" stroke="#8f2d12" stroke-width="2"/><path d="M52 47l-4-3-5 9z" fill="#7b8794"/><path d="M66 84q6-6 10 0t10 0" fill="none" stroke="#6d28d9" stroke-width="3.500" stroke-linecap="round"/>',
    marrons: '<ellipse cx="50" cy="80" rx="32" ry="11" fill="#6b3e1d"/><path d="M18 30h64v50H18z" fill="#c98a3c"/><path d="M18 40h64v30H18z" fill="#f6ead2"/><ellipse cx="50" cy="30" rx="32" ry="11" fill="#e6e9ee" stroke="#9fb1c4" stroke-width="3"/><path d="M50 42c10 2 15 8 13 15-3 7-23 7-26 0-2-7 3-13 13-15z" fill="#7a3b1a"/><path d="M39 58q11 6 22 0-2 5-11 5t-11-5z" fill="#d9ab6c"/><path d="M18 30v50M82 30v50" stroke="#8a5a26" stroke-width="3"/><path d="M66 24 90 6" stroke="#9fb1c4" stroke-width="5" stroke-linecap="round"/><ellipse cx="64" cy="27" rx="9" ry="5" fill="#6b3e1d" transform="rotate(-35 64 27)"/>',
    photo: '<path d="M34 26l6-10h20l6 10z" fill="#4b5563"/><rect x="8" y="26" width="84" height="54" rx="8" fill="#22201d"/><path d="M8 38h84v26H8z" fill="#8a4b2a"/><circle cx="50" cy="52" r="22" fill="#cfd6de" stroke="#4b5563" stroke-width="3"/><circle cx="50" cy="52" r="15" fill="#22365c"/><circle cx="50" cy="52" r="8" fill="#4a8fd0"/><circle cx="46" cy="48" r="3" fill="#fff"/><rect x="74" y="30" width="12" height="7" rx="2" fill="#fde68a"/><rect x="14" y="20" width="12" height="7" rx="2" fill="#cfd6de"/>',
    rouet: '<circle cx="62" cy="42" r="30" fill="none" stroke="#8a5a34" stroke-width="6"/><circle cx="62" cy="42" r="5" fill="#4a2c12"/><path d="M62 12v60M32 42h60M41 21l42 42M83 21 41 63" stroke="#b9793e" stroke-width="3"/><path d="M8 84h84" stroke="#4a2c12" stroke-width="7" stroke-linecap="round"/><path d="M62 42v40M20 82V56" stroke="#4a2c12" stroke-width="6"/><path d="M12 56h18" stroke="#8a5a34" stroke-width="5" stroke-linecap="round"/><ellipse cx="20" cy="50" rx="9" ry="6" fill="#fff" stroke="#c9b48a" stroke-width="2"/><path d="M28 50 60 13" stroke="#f3ead8" stroke-width="2.500"/>',
    revue: '<path d="M4 4h92v92H4z" fill="#7d1f36"/><path d="M50 96 14 4h72z" fill="#f7d98a" opacity=".55"/><ellipse cx="50" cy="88" rx="32" ry="6" fill="#4b1020"/><path d="M50 26V8M42 28 32 12M58 28l10-16M37 33 22 24M63 33l15-9" stroke="#f28ba8" stroke-width="7" stroke-linecap="round"/><circle cx="50" cy="36" r="10" fill="#a8643a"/><path d="M41 33q9-10 18 0z" fill="#22201d"/><path d="M44 47h12l3 16H41z" fill="#fbbf24"/><path d="M43 49 26 40M57 49l17-9" stroke="#a8643a" stroke-width="5" stroke-linecap="round"/><path d="M38 62h24l6 10H32z" fill="#fff"/><path d="M45 72 36 88M55 72l10 14" stroke="#a8643a" stroke-width="6" stroke-linecap="round"/>',
    guepard: '<circle cx="26" cy="22" r="10" fill="#d99a3c"/><circle cx="74" cy="22" r="10" fill="#d99a3c"/><circle cx="26" cy="23" r="5" fill="#5a3410"/><circle cx="74" cy="23" r="5" fill="#5a3410"/><path d="M50 12c24 0 34 16 32 36-2 22-16 40-32 40S20 70 18 48c-2-20 8-36 32-36z" fill="#f0b858"/><path d="M50 56c12 0 19 8 17 16-3 9-10 14-17 14s-14-5-17-14c-2-8 5-16 17-16z" fill="#fff6e0"/><path d="M36 46q-4 14 0 30M64 46q4 14 0 30" fill="none" stroke="#22201d" stroke-width="4" stroke-linecap="round"/><circle cx="36" cy="44" r="6" fill="#fbe08a"/><circle cx="64" cy="44" r="6" fill="#fbe08a"/><circle cx="36" cy="44" r="3.400" fill="#22201d"/><circle cx="64" cy="44" r="3.400" fill="#22201d"/><path d="M44 60h12l-6 7z" fill="#22201d"/><path d="M50 67v5q-6 5-10 1M50 72q6 5 10 1" fill="none" stroke="#22201d" stroke-width="2.500" stroke-linecap="round"/><g fill="#5a3410"><circle cx="42" cy="22" r="2.600"/><circle cx="50" cy="28" r="2.600"/><circle cx="58" cy="22" r="2.600"/><circle cx="34" cy="31" r="2.600"/><circle cx="66" cy="31" r="2.600"/><circle cx="26" cy="54" r="2.600"/><circle cx="74" cy="54" r="2.600"/><circle cx="28" cy="64" r="2.600"/><circle cx="72" cy="64" r="2.600"/></g>',
    filtre: '<path d="M20 12h60L62 42H38z" fill="#fff8e8" stroke="#b9793e" stroke-width="3" stroke-linejoin="round"/><path d="M27 20h46l-8 14H35z" fill="#6b3e1d"/><path d="M34 40h32v8H34z" fill="#e2542f"/><path d="M50 49v8" stroke="#6b3e1d" stroke-width="4" stroke-linecap="round"/><path d="M28 56h44v24q0 10-10 10H38q-10 0-10-10z" fill="#dff1fb" stroke="#7fa8c4" stroke-width="3"/><path d="M29 68h42v12q0 9-9 9H38q-9 0-9-9z" fill="#6b3e1d"/><path d="M72 62h8q8 0 8 8t-8 8h-8" fill="none" stroke="#7fa8c4" stroke-width="5"/>',
    cepe: '<path d="M36 50q-10 40 14 42t14-42z" fill="#f3e4c4" stroke="#c9b48a" stroke-width="3"/><path d="M8 50c0-28 20-38 42-38s42 10 42 38c0 8-84 8-84 0z" fill="#a8652d" stroke="#6b3e1d" stroke-width="3"/><path d="M12 52q38 10 76 0-6 9-38 9t-38-9z" fill="#ecd9a4"/><path d="M24 34q6-12 18-14" fill="none" stroke="#d39a62" stroke-width="5" stroke-linecap="round"/><path d="M6 92q14-8 26-2 18 6 36 0 14-6 26 2z" fill="#6f9a45"/><path d="M80 78c8-6 14-4 16 0-4 6-12 6-16 0z" fill="#d9702d"/>',
    fete: '<rect x="4" y="4" width="92" height="92" rx="12" fill="#22365c"/><g stroke-width="4" stroke-linecap="round"><path d="M30 30v-12M30 30l10-7M30 30l10 7M30 30v12M30 30l-10 7M30 30l-10-7" stroke="#fbbf24"/><path d="M70 24v-9M70 24l8-5M70 24l8 5M70 24v9M70 24l-8 5M70 24l-8-5" stroke="#f28ba8"/></g><path d="M12 54h76v7H12z" fill="#e9dcc0"/><path d="M18 46h64v8H18z" fill="#d3c199"/><path d="M14 61h8v26h-8zM27 61h8v26h-8zM40 61h7v26h-7zM53 61h7v26h-7zM65 61h8v26h-8zM78 61h8v26h-8z" fill="#e9dcc0"/><path d="M8 86h84v5H8z" fill="#d3c199"/><path d="M42 46q8-10 16 0z" fill="#4d9b7d"/>',
    horloge: '<path d="M26 96V22L50 4l24 18v74z" fill="#8a5a34" stroke="#4a2c12" stroke-width="3" stroke-linejoin="round"/><circle cx="50" cy="38" r="18" fill="#fff8e8" stroke="#d9a22e" stroke-width="5"/><path d="M50 38V26M50 38l9 5" stroke="#22201d" stroke-width="4" stroke-linecap="round"/><path d="M32 62h36v14H32z" fill="#22365c"/><g fill="#fbbf24"><circle cx="39" cy="66" r="3"/><path d="M36 70h6v6h-6z"/><circle cx="50" cy="66" r="3"/><path d="M47 70h6v6h-6z"/><circle cx="61" cy="66" r="3"/><path d="M58 70h6v6h-6z"/></g><circle cx="50" cy="86" r="6" fill="#4a8fd0" stroke="#d9a22e" stroke-width="2"/><path d="M8 40q-6-12 4-16l2-6 3 5q8 1 8 12l-4 12H12z" fill="#e2542f"/><path d="M16 26l8 2-7 3z" fill="#fbbf24"/>',
    voiture: '<rect x="4" y="6" width="92" height="88" rx="12" fill="#f7c98a"/><path d="M4 62 30 40l18 16 20-24 28 30z" fill="#c4683a"/><path d="M4 60h92v22a12 12 0 0 1-12 12H16A12 12 0 0 1 4 82z" fill="#e0a45c"/><path d="M10 64l18-3 12-9h18l4 11 26 3q6 1 6 7v5H8v-8q0-5 2-6z" fill="#3fa8a8" stroke="#1f5f66" stroke-width="3" stroke-linejoin="round"/><path d="M42 55l-8 8h24l-4-8z" fill="#dff1fb"/><circle cx="26" cy="79" r="9" fill="#22201d"/><circle cx="76" cy="79" r="9" fill="#22201d"/><circle cx="26" cy="79" r="4" fill="#fff"/><circle cx="76" cy="79" r="4" fill="#fff"/><circle cx="78" cy="22" r="8" fill="#fbe08a"/>',
    canotier: '<path d="M14 100q2-20 26-24h20q24 4 26 24z" fill="#4b5563"/><path d="M42 66h16v14l-8 7-8-7z" fill="#e9c3a0"/><ellipse cx="50" cy="52" rx="19" ry="23" fill="#f6dcc2"/><path d="M31 46q-1-10 3-12h32q4 2 3 12l-4-4H35z" fill="#22201d"/><ellipse cx="42" cy="52" rx="3" ry="4" fill="#22201d"/><ellipse cx="58" cy="52" rx="3" ry="4" fill="#22201d"/><path d="M36 46h10M54 46h10" stroke="#22201d" stroke-width="2.500" stroke-linecap="round"/><path d="M43 66h14" stroke="#a8552b" stroke-width="3" stroke-linecap="round"/><path d="M28 20h44v14H28z" fill="#d9c39a"/><path d="M28 27h44v7H28z" fill="#22365c"/><path d="M12 34h76v7H12z" fill="#e8d5ae" stroke="#a8906a" stroke-width="2"/>',
    spoutnik: '<rect x="4" y="4" width="92" height="92" rx="16" fill="#22365c"/><path d="M4 78q46-26 92 0v2a16 16 0 0 1-16 16H20A16 16 0 0 1 4 80z" fill="#4a8fd0"/><path d="M24 80q12-8 26-6l-4 8-14 4z" fill="#6fae6a"/><g stroke="#cfd6de" stroke-width="3" stroke-linecap="round"><path d="M50 34 12 18M52 40 14 46M56 44 34 66M46 30 24 8"/></g><circle cx="58" cy="34" r="16" fill="#cfd6de" stroke="#7b8794" stroke-width="2"/><path d="M47 30q4-9 14-9" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/><g fill="#fff"><circle cx="86" cy="20" r="2"/><circle cx="80" cy="58" r="2"/><circle cx="14" cy="32" r="1.600"/></g>',
    loup: '<circle cx="74" cy="22" r="14" fill="#f3e7c1"/><path d="M4 92q30-14 92 0v4H4z" fill="#5f7a6b"/><path d="M36 90V60q-2-14 8-22L62 12l4 12 10-6-6 14q2 12-8 18l2 40z" fill="#7b8794"/><path d="M62 12l4 12-8 4z" fill="#4b5563"/><path d="M52 90q-2-22 8-36l2 36z" fill="#e6e9ee"/><path d="M36 62q-20 4-22 28h24z" fill="#5f6b7a"/><path d="M14 90q-8-2-8-14 6 6 14 4z" fill="#4b5563"/><circle cx="65" cy="30" r="2.400" fill="#22201d"/><path d="M62 90V66" stroke="#4b5563" stroke-width="3"/>',
    feuilles: '<path d="M34 10c4 10 12 8 14 4 2 10 10 10 16 8-2 8 4 14 12 14-6 6-6 12 0 18-10 0-14 4-14 12-8-4-14-2-20 6-4-8-10-10-20-8 2-8-2-12-10-14 6-6 6-12 2-18 10 0 14-4 12-12 4 2 8-2 8-10z" fill="#e2542f" stroke="#a8320f" stroke-width="2.500" stroke-linejoin="round"/><path d="M42 72 46 40M46 48 32 36M45 54l16-14M44 62l-14-6" stroke="#a8320f" stroke-width="3" stroke-linecap="round"/><path d="M58 92c-4-16 10-28 34-26-2 18-16 30-34 26z" fill="#fbbf24" stroke="#c8842d" stroke-width="2.500"/><path d="M52 96q14-16 32-24" stroke="#c8842d" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M12 92c-6-8-2-18 10-22 8 8 4 20-10 22z" fill="#8fae3c" stroke="#5f7a1f" stroke-width="2"/>',
    scopitone: '<rect x="24" y="42" width="52" height="50" rx="5" fill="#be3455" stroke="#7d1f36" stroke-width="3"/><rect x="16" y="6" width="68" height="40" rx="7" fill="#22201d"/><rect x="21" y="11" width="58" height="30" rx="3" fill="#dff1fb"/><circle cx="50" cy="21" r="6" fill="#f1c39d"/><path d="M44 19q6-9 12 0z" fill="#4b3425"/><path d="M39 41q0-13 11-13t11 13z" fill="#2f5fa8"/><path d="M60 24l-6 8" stroke="#22201d" stroke-width="3" stroke-linecap="round"/><path d="M27 18v11M27 18l6-2v10" stroke="#6d28d9" stroke-width="2.500" fill="none"/><path d="M32 54h36v12H32z" fill="#fff8e8"/><path d="M36 58h8M48 58h8M60 58h5M36 62h8M48 62h8M60 62h5" stroke="#be3455" stroke-width="2.400"/><g fill="#fbbf24"><circle cx="38" cy="76" r="4"/><circle cx="50" cy="76" r="4"/><circle cx="62" cy="76" r="4"/></g>',
    remparts: '<rect x="4" y="6" width="92" height="88" rx="12" fill="#cfe6f7"/><path d="M4 70q40-10 92 0v12a12 12 0 0 1-12 12H16A12 12 0 0 1 4 82z" fill="#86c79b"/><path d="M8 48h84v28H8z" fill="#d9c39a" stroke="#8a6a3c" stroke-width="2.500"/><path d="M8 48v-6h8v6h6v-6h8v6M70 48v-6h8v6h6v-6h8v6" fill="#d9c39a" stroke="#8a6a3c" stroke-width="2.500"/><path d="M32 34h36v44H32z" fill="#e8d5ae" stroke="#8a6a3c" stroke-width="2.500"/><path d="M27 34 50 14l23 20z" fill="#5b6b8c"/><path d="M42 78V62q8-12 16 0v16z" fill="#6b4c26"/><path d="M40 42h5v8h-5zM55 42h5v8h-5z" fill="#6b4c26"/>',
    encyclopedie: '<path d="M14 78h72v12H14z" fill="#2f5fa8"/><path d="M18 81h64v6H18z" fill="#fff8e8"/><path d="M20 64h66v13H20z" fill="#be3455"/><path d="M24 67h58v7H24z" fill="#fff8e8"/><path d="M12 50h66v13H12z" fill="#2f7d5b"/><path d="M16 53h58v7H16z" fill="#fff8e8"/><path d="M24 36h60v13H24z" fill="#8a5a34"/><path d="M28 39h52v7H28z" fill="#fff8e8"/><path d="M44 36C42 20 58 6 84 6c-4 16-16 28-36 30z" fill="#fff" stroke="#7b8794" stroke-width="2.500"/><path d="M42 37Q56 18 78 10" stroke="#7b8794" stroke-width="2.500" fill="none"/>',
    rossignol: '<path d="M6 82q40-10 88-4" fill="none" stroke="#7a4a26" stroke-width="6" stroke-linecap="round"/><path d="M26 58 4 48l4 16 18 8z" fill="#9a5a30"/><path d="M42 76v8M54 76v8" stroke="#5a3410" stroke-width="3.500"/><ellipse cx="46" cy="56" rx="28" ry="22" fill="#a8764c"/><path d="M34 74q28 10 36-22L58 44q-24 8-24 30z" fill="#f3e4c8"/><circle cx="62" cy="36" r="16" fill="#a8764c"/><circle cx="66" cy="33" r="3.200" fill="#22201d"/><path d="M76 30l14-6-10 12zM77 38l12 6-13 1z" fill="#d9a22e"/><path d="M24 50q16-6 24 12-12 10-24 2z" fill="#7a4a26"/><path d="M84 10v-0M80 18V6l8-2v11" fill="none" stroke="#6d28d9" stroke-width="3"/><circle cx="77" cy="18" r="3.400" fill="#6d28d9"/><circle cx="85" cy="16" r="3.400" fill="#6d28d9"/>',
    radeau: '<rect x="4" y="4" width="92" height="92" rx="14" fill="#cfe6f7"/><path d="M4 70q12-7 23 0t23 0 23 0 23 0v12a14 14 0 0 1-14 14H18A14 14 0 0 1 4 82z" fill="#2f78a8"/><path d="M46 66V14" stroke="#6b3e1d" stroke-width="5"/><path d="M24 18h46q5 16 0 32H24q6-16 0-32z" fill="#fff8e8" stroke="#c9b48a" stroke-width="2.500"/><circle cx="48" cy="34" r="9" fill="#e2542f"/><path d="M43 32h3M50 32h3M44 37q4 3 8 0" stroke="#fff" stroke-width="2.200" stroke-linecap="round" fill="none"/><path d="M58 66V56l10-6 12 6v10z" fill="#d9b36c" stroke="#8a6212" stroke-width="2"/><path d="M12 66h76" stroke="#b9793e" stroke-width="8" stroke-linecap="round"/><path d="M12 73h76" stroke="#8a5a34" stroke-width="6" stroke-linecap="round"/><path d="M28 62v14M50 62v14M72 62v14" stroke="#f3e4c8" stroke-width="2.500"/>',
    moulinrouge: '<rect x="4" y="4" width="92" height="92" rx="12" fill="#22365c"/><path d="M32 96l6-56h24l6 56z" fill="#d6304a"/><path d="M36 42q14-20 28 0z" fill="#a81e36"/><g stroke="#fbbf24" stroke-width="3" stroke-linecap="round"><path d="M50 40 22 12M50 40 78 12M50 40 22 68M50 40l28 28"/></g><g fill="#f7a1b0" stroke="#d6304a" stroke-width="1.500"><path d="M46 32 28 14l-6 6 18 18zM58 36l18-18-6-6-18 18zM54 48l18 18 6-6-18-18zM42 44 24 62l6 6 18-18z"/></g><circle cx="50" cy="40" r="5" fill="#fbbf24"/><path d="M45 96V82q5-7 10 0v14z" fill="#fbe08a"/><path d="M42 66h6v8h-6zM54 66h6v8h-6z" fill="#fbe08a"/><g fill="#fff"><circle cx="14" cy="34" r="1.800"/><circle cx="86" cy="40" r="1.800"/><circle cx="16" cy="82" r="1.600"/></g>',
    poissonvolant: '<rect x="4" y="4" width="92" height="92" rx="14" fill="#cfe6f7"/><circle cx="78" cy="20" r="8" fill="#fbbf24"/><path d="M4 74q12-7 23 0t23 0 23 0 23 0v8a14 14 0 0 1-14 14H18A14 14 0 0 1 4 82z" fill="#2f78a8"/><path d="M14 66l14-2-6-12z" fill="#33506f"/><path d="M20 60Q46 34 84 34q4 4 0 8-34 28-62 22z" fill="#5f88b0"/><path d="M26 62q34 0 56-20-26 30-56 20z" fill="#e6eef6"/><path d="M62 42Q44 14 22 14q8 20 32 32z" fill="#8fc3e3" stroke="#33506f" stroke-width="2.500"/><path d="M58 40Q44 24 30 18M54 44Q40 32 28 22" stroke="#33506f" stroke-width="1.800" fill="none"/><circle cx="78" cy="38" r="2.600" fill="#22201d"/><path d="M14 72q3-6 0-10M24 74q4-4 3-9" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none"/>',
    mariniere: '<path d="M34 14 8 30l10 22 12-6v44h40V46l12 6 10-22-26-16q-16 10-32 0z" fill="#fff" stroke="#22365c" stroke-width="3.500" stroke-linejoin="round"/><path d="M34 14q16 10 32 0l-3 6q-13 8-26 0z" fill="#22365c"/><g stroke="#22365c" stroke-width="4"><path d="M31 34h38M31 45h38M31 56h38M31 67h38M31 78h38"/><path d="M13 30l10 21M22 25l8 18M87 30 77 51M78 25l-8 18"/></g>',
    chapelle: '<rect x="4" y="6" width="92" height="88" rx="12" fill="#cfe6f7"/><path d="M4 74q44-12 92 0v8a12 12 0 0 1-12 12H16A12 12 0 0 1 4 82z" fill="#6fae6a"/><path d="M14 78V34q0-16 9-16t9 16v44z" fill="#fff" stroke="#c9c1ae" stroke-width="2"/><path d="M20 78l4-38h58l4 38z" fill="#fff" stroke="#c9c1ae" stroke-width="2"/><path d="M18 40Q40 48 62 38q20-10 32-22-2 18-10 26-34 10-66 2z" fill="#6b5a4a"/><g><path d="M34 54h7v6h-7z" fill="#e2542f"/><path d="M48 58h10v8H48z" fill="#4a8fd0"/><path d="M66 52h5v9h-5z" fill="#fbbf24"/><path d="M36 67h9v5h-9z" fill="#4d9b6a"/><path d="M64 67h6v6h-6z" fill="#22365c"/></g>',
    colombe: '<path d="M6 60Q50-6 94 60" fill="none" stroke="#e2542f" stroke-width="6"/><path d="M13 62Q50 6 87 62" fill="none" stroke="#fbbf24" stroke-width="6"/><path d="M20 64Q50 18 80 64" fill="none" stroke="#4d9b6a" stroke-width="6"/><path d="M27 66Q50 30 73 66" fill="none" stroke="#4a8fd0" stroke-width="6"/><path d="M18 82q16 4 26-6L30 52q22 2 28 18 6-10 16-8l8 5-8 3q-4 20-28 20-16 0-28-8z" fill="#fff" stroke="#7b8794" stroke-width="3" stroke-linejoin="round"/><circle cx="72" cy="67" r="1.900" fill="#22201d"/>',
    noix: '<path d="M50 14c22 0 34 16 34 36S70 88 50 88 16 70 16 50s12-36 34-36z" fill="#c98a4c" stroke="#7a4a26" stroke-width="3"/><path d="M50 22c16 0 26 12 26 28S66 80 50 80 24 66 24 50s10-28 26-28z" fill="#f3dfbd"/><path d="M47 28c-6-4-14 0-13 7-7 1-8 10-3 13-5 5-2 13 4 14 0 8 8 11 12 7zM53 28c6-4 14 0 13 7 7 1 8 10 3 13 5 5 2 13-4 14 0 8-8 11-12 7z" fill="#d9a562" stroke="#9a6a34" stroke-width="2.500" stroke-linejoin="round"/><path d="M40 38q4 4 0 9M38 56q5 0 6 5M60 38q-4 4 0 9M62 56q-5 0-6 5" fill="none" stroke="#9a6a34" stroke-width="2.200" stroke-linecap="round"/><path d="M72 18c8-12 20-12 24-8-4 10-14 14-24 8z" fill="#4d9b6a"/>',
    manegeenchante: '<path d="M8 40 50 10l42 30z" fill="#e2542f"/><path d="M50 10 30 40h13zM50 10l20 30H57z" fill="#fff8e8"/><path d="M8 40h84v6H8z" fill="#fbbf24"/><path d="M50 4v8" stroke="#8a5a34" stroke-width="3"/><path d="M50 2l10 4-10 4z" fill="#4a8fd0"/><path d="M16 46v38M84 46v38M50 46v38" stroke="#d9a22e" stroke-width="4"/><path d="M8 84h84v8H8z" fill="#4a8fd0"/><path d="M22 74q-2-12 8-14h8q8 2 7 14z" fill="#d99a3c"/><path d="M24 60q0-8 7-8t7 8z" fill="#d99a3c"/><path d="M26 74l-2 8M42 74l2 8" stroke="#8a5a34" stroke-width="3"/><path d="M62 82q-4-3 0-6t0-6 0-6" fill="none" stroke="#7b8794" stroke-width="3" /><circle cx="68" cy="58" r="7" fill="#f6cba8"/><path d="M61 56q7-12 14 0z" fill="#be3455"/><path d="M62 65h12l-2 9H64z" fill="#4d9b6a"/>',
    flacon: '<path d="M42 6h16v16H42z" fill="#8a5a34"/><path d="M40 20h20v12l12 12v44q0 6-6 6H34q-6 0-6-6V44l12-12z" fill="#7fb24e" stroke="#4d7a2c" stroke-width="3" stroke-linejoin="round"/><path d="M33 52h34v28H33z" fill="#fff8e8"/><path d="M50 56v20M50 64c-8-2-10-8-9-10 6 0 9 4 9 10zM50 70c8-2 10-8 9-10-6 0-9 4-9 10z" fill="#4d9b6a" stroke="#2f7d5b" stroke-width="2"/><path d="M6 94c0-16 8-22 16-24-2 12-6 20-16 24zM94 94c0-16-8-22-16-24 2 12 6 20 16 24z" fill="#4d9b6a"/>',
    jo: '<path d="M22 96q2-26 28-28 26 2 28 28z" fill="#be3455"/><path d="M42 58h16v13q-8 8-16 0z" fill="#e9b48f"/><path d="M28 46c-2-22 8-32 22-32s24 10 22 32c0 8 2 12-4 16H32c-6-4-4-8-4-16z" fill="#c98a3c"/><ellipse cx="50" cy="43" rx="15" ry="18" fill="#f6cba8"/><path d="M34 40q2-14 16-14t16 14q-10-2-16-8-6 6-16 8z" fill="#c98a3c"/><circle cx="44" cy="43" r="2.200" fill="#22201d"/><circle cx="56" cy="43" r="2.200" fill="#22201d"/><path d="M43 51q7 7 14 0" fill="none" stroke="#be3455" stroke-width="3" stroke-linecap="round"/><path d="M58 72h30v20H58z" fill="#fff" stroke="#6d28d9" stroke-width="3"/><path d="M73 72v20" stroke="#6d28d9" stroke-width="2.500"/>',
    facecachee: '<rect x="4" y="4" width="92" height="92" rx="16" fill="#22365c"/><circle cx="58" cy="52" r="30" fill="#cfd0d4"/><path d="M58 22a30 30 0 0 0 0 60 44 44 0 0 1 0-60z" fill="#8a8f9c"/><g fill="#a9adb8"><circle cx="70" cy="38" r="6"/><circle cx="64" cy="58" r="4.500"/><circle cx="76" cy="60" r="5"/><circle cx="66" cy="72" r="3.500"/></g><path d="M12 20h14v24H12z" fill="#e6e9ee" stroke="#7b8794" stroke-width="2"/><path d="M4 26h8v12H4zM26 26h8v12h-8z" fill="#4a8fd0"/><circle cx="19" cy="44" r="4" fill="#22201d"/><path d="M22 50 38 62" stroke="#fbbf24" stroke-width="2.500" stroke-dasharray="4 4"/><g fill="#fff"><circle cx="88" cy="16" r="1.800"/><circle cx="14" cy="78" r="1.800"/><circle cx="44" cy="12" r="1.600"/></g>'
  },
  jours: {
    '10-01': {
      femme: { dessin: 'parapluie', pages: [
        ['Et Mary Poppins s’envola', 'Julie Andrews est née un 1er octobre, en 1935, en Angleterre. À 13 ans, elle chante devant le roi. Et son tout premier film est « Mary Poppins », en 1964 : elle y gagne l’Oscar de la meilleure actrice.'],
        ['Une gouvernante très attendue', 'On raconte que Walt Disney a attendu la naissance de sa fille pour tourner. Un an après, elle chante sur les montagnes de « La Mélodie du bonheur ». Elle a aussi écrit des livres pour les enfants.']
      ] },
      homme: { dessin: 'piano', pages: [
        ['Le piano prend l’avion', 'Vladimir Horowitz est né un 1er octobre, en 1903, à Kiev. Ce pianiste, l’un des plus grands du siècle, quitte son pays en 1925. Il n’y revient jouer que 61 ans plus tard, à Moscou, en avril 1986.'],
        ['La sole du maestro', 'Il a 82 ans et ne joue que sur son piano à lui. On le sort de son salon de New York avec une grue, et il voyage en avion. On fait même venir sa sole toute fraîche ! Des étudiants se faufilent dans la salle comble.']
      ] },
      jour: { dessin: 'fordt', pages: [
        ['1908 : voici la Ford T', 'Le 1er octobre 1908, l’Américain Henry Ford présente la Ford T, une voiture simple et solide. Il veut que tout le monde puisse en avoir une. Les Américains lui donnent vite un petit nom : « Tin Lizzie ».'],
        ['Noire, et seulement noire', 'Chaque client peut choisir sa couleur, plaisante Ford, « pourvu que ce soit le noir ». Grâce au travail à la chaîne, on en fabrique de plus en plus vite. En tout, il s’en est vendu plus de 15 millions !']
      ] },
      nature: { dessin: 'chataigne', pages: [
        ['L’arbre à pain', 'En octobre, les châtaignes tombent dans leurs bogues pleines de piquants. Dans bien des campagnes, on appelait le châtaignier « l’arbre à pain » : on séchait ses fruits, puis on en faisait de la farine.'],
        ['Châtaigne ou marron ?', 'Au magasin, c’est le même fruit : il devient « marron » quand il est glacé ou en crème. Celui des cours d’école, le marron d’Inde, ne se mange pas. Le châtaignier, lui, peut vivre plusieurs centaines d’années.']
      ] },
      culture: { dessin: 'encrier', pages: [
        ['L’encre violette', 'Vous souvenez-vous des encriers de porcelaine, dans le trou du pupitre ? L’élève de service les remplissait. On trempait sa plume Sergent-Major. Trop d’encre, et c’était le pâté sur le cahier ! Vite, le buvard.'],
        ['Puis vint le stylo à bille', 'Violette sur la page, cette encre fonçait en séchant. Le stylo à bille arrive en France au début des années 1950, mais bien des maîtres s’en méfient. Il n’entre pour de bon dans les classes que dans les années 1960.']
      ] },
      region: { dessin: 'marrons', pages: [
        ['Ardèche : la crème de marrons', 'À Privas, Clément Faugier fait des marrons glacés depuis 1882. Que faire des morceaux brisés ? En 1885, il a une idée : les écraser avec du sucre et de la vanille. La crème de marrons est née.'],
        ['En boîte ou en tube', 'La recette n’a pas changé depuis. En 1958, la crème se glisse dans un petit tube, pour les écoliers et les promeneurs. Mais la boîte en métal reste la plus vendue. Avec du fromage blanc, quel régal !']
      ] }
    },
    '10-02': {
      femme: { dessin: 'photo', pages: [
        ['L’œil d’Annie Leibovitz', 'Annie Leibovitz est née un 2 octobre, en 1949, en Amérique. C’est l’une des photographes les plus célèbres du monde. À 21 ans, sa photo de John Lennon, le chanteur des Beatles, fait la une du magazine « Rolling Stone ».'],
        ['De Mick Jagger à la reine', 'En 1975, elle suit la tournée des Rolling Stones, appareil au cou. Plus tard, c’est la reine Élisabeth II qui pose pour elle. Son premier appareil photo était un cadeau de ses parents, quand elle était étudiante.']
      ] },
      homme: { dessin: 'rouet', pages: [
        ['La marche de Gandhi', 'Gandhi est né un 2 octobre, en 1869, en Inde. Il a mené son pays vers la liberté sans jamais lever la main sur personne. En 1930, il part à pied vers la mer, pour protester contre l’impôt sur le sel.'],
        ['Une poignée de sel', 'Au bout de 24 jours et de plus de 350 kilomètres, il ramasse un peu de sel sur la plage. Toute l’Inde l’imite. On l’appelait Mahatma, « la grande âme ». Le 2 octobre est devenu la journée de la non-violence.']
      ] },
      jour: { dessin: 'revue', pages: [
        ['1925 : Joséphine Baker à Paris', 'Le 2 octobre 1925, une Américaine de 19 ans entre en scène au théâtre des Champs-Élysées, dans « La Revue nègre ». Elle danse le charleston comme personne. Le lendemain, tout Paris parle de Joséphine Baker.'],
        ['J’ai deux amours', 'En 1930, elle chante « J’ai deux amours, mon pays et Paris ». Paris l’adore, et elle devient française. Pendant la guerre, elle aide la Résistance. En 2021, elle entre au Panthéon.']
      ] },
      nature: { dessin: 'guepard', pages: [
        ['Le champion du sprint', 'Le guépard est l’animal le plus rapide sur la terre ferme : 110 kilomètres à l’heure ! En trois secondes à peine, il est lancé, mieux qu’une voiture de sport. Mais il s’essouffle au bout de quelques centaines de mètres.'],
        ['Un grand félin qui miaule', 'Le guépard ne rugit pas : il miaule et il ronronne, comme un gros chat. Ses griffes ne se rentrent pas : elles l’aident à courir, comme des pointes. Joséphine Baker avait le sien : il s’appelait Chiquita.']
      ] },
      culture: { dessin: 'filtre', pages: [
        ['Le café de Melitta', 'En 1908, à Dresde, en Allemagne, Melitta Bentz en a assez du marc dans sa tasse. Elle perce un petit pot de laiton, prend le buvard du cahier d’écolier de son fils et verse le café dessus. Il coule tout clair !'],
        ['Du buvard à l’usine', 'Elle dépose son idée et fonde sa maison chez elle, avec moins d’un mark en poche. Son mari et ses fils sont les premiers employés. Aujourd’hui, l’entreprise fabrique 50 millions de filtres par jour. Il porte son prénom.']
      ] },
      region: { dessin: 'chateau', pages: [
        ['Dordogne : les Milandes', 'Ce château domine la Dordogne depuis 1489. Un seigneur l’a fait bâtir pour plaire à sa femme. Plus de 400 ans après, Joséphine Baker en tombe amoureuse à son tour. Elle l’achète en 1947 et s’y marie.'],
        ['La tribu arc-en-ciel', 'Elle y élève douze enfants, adoptés aux quatre coins du monde : elle les appelle sa « tribu arc-en-ciel ». Aujourd’hui, on visite les pièces où elle a vécu. Dans le jardin, des aigles et des faucons volent devant le public.']
      ] }
    },
    '10-03': {
      femme: { dessin: 'theatre', pages: [
        ['La Duse, reine du théâtre', 'Eleonora Duse est née un 3 octobre, en 1858, en Italie, dans une famille de comédiens ambulants. À 4 ans, elle est déjà sur scène, en petite Cosette ! Plus tard, le monde entier l’appelle simplement « la Duse ».'],
        ['Presque sans maquillage', 'Elle joue tout en douceur, presque sans maquillage : on la voit rougir. Sa grande rivale est Sarah Bernhardt. En 1923, elle est la première femme en couverture du magazine « Time ».']
      ] },
      homme: { dessin: 'palette', pages: [
        ['Bonnard quitte le droit', 'Pierre Bonnard est né un 3 octobre, en 1867, près de Paris. Il fait d’abord du droit. Mais une affiche joyeuse qu’il dessine pour un champagne le fait connaître. Adieu les tribunaux : il sera peintre.'],
        ['Des tableaux pleins de soleil', 'Il peint la table du petit déjeuner, le jardin, le chat, et surtout sa femme Marthe. Il prend des notes, puis peint chez lui, à l’atelier. Au Cannet, près de Cannes, où il a longtemps vécu, un musée porte son nom.']
      ] },
      jour: { dessin: 'fete', pages: [
        ['1990 : une seule Allemagne', 'Le 3 octobre 1990, l’Allemagne de l’Ouest et l’Allemagne de l’Est ne font plus qu’un seul pays. Onze mois plus tôt, le mur de Berlin s’est ouvert. À Berlin, tout le monde est dans la rue.'],
        ['Un pays en fête', 'Sur la grande avenue, on installe des stands de boissons et de bonnes choses à manger. On goûte, on trinque, on agite des drapeaux noir, rouge et or. Depuis, chaque 3 octobre est la fête nationale des Allemands.']
      ] },
      nature: { dessin: 'cepe', pages: [
        ['Le cèpe et ses secrets', 'De la chaleur, une bonne averse, puis dix à quinze jours de patience : voilà le cèpe ! Il aime les bois de chênes et de châtaigniers. Son chapeau brun peut atteindre 25 centimètres, la taille d’une assiette.'],
        ['Chut, c’est mon coin', 'Dans le Périgord, on ne dit jamais où sont ses « coins à cèpes ». On coupe le pied au ras du sol, et on pose le cèpe dans un panier garni de fougères. On l’essuie sans le laver. Puis à la poêle, avec de l’ail et du persil !']
      ] },
      culture: { dessin: 'livre', pages: [
        ['La Bibliothèque rose', 'Au temps des premiers trains, l’éditeur Louis Hachette a une idée : vendre des livres dans les gares. Pour occuper les enfants en voyage, il crée une collection toute rose. La comtesse de Ségur en devient la vedette.'],
        ['Une grand-mère écrivain', 'Avant d’être imprimées, ses histoires étaient pour ses petites-filles. Un siècle plus tard, « Le Club des Cinq » et « Fantômette » ont pris le relais. Et vous, quel livre lisiez-vous le soir, en cachette, sous le drap ?']
      ] },
      region: { dessin: 'horloge', pages: [
        ['Alsace : l’horloge aux apôtres', 'Dans la cathédrale de Strasbourg, une horloge géante fait lever toutes les têtes. Chaque jour, à 12 h 30, les douze apôtres défilent devant le Christ. Un grand coq bat des ailes et chante trois fois.'],
        ['Le rêve d’un enfant', 'L’ancienne horloge était en panne. Enfant, Jean-Baptiste Schwilgué rêve de la refaire marcher. Il apprend l’horlogerie tout seul et attend 50 ans. En 1842, enfin, son horloge sonne. Elle indique même le ciel et les planètes.']
      ] }
    },
    '10-04': {
      femme: { dessin: 'voiture', pages: [
        ['L’amie de Thelma', 'Susan Sarandon est née un 4 octobre, en 1946, à New York. Cette actrice américaine est Louise, la conductrice de « Thelma et Louise ». Dans ce film de 1991, deux amies partent en voiture, cheveux au vent.'],
        ['Un Français l’a révélée', 'C’est un Français, Louis Malle, qui lui offre ses premiers beaux rôles, vers 1980. Quelques années plus tard, elle reçoit l’Oscar de la meilleure actrice. Elle jouait une religieuse au grand cœur, dans « La Dernière Marche ».']
      ] },
      homme: { dessin: 'canotier', pages: [
        ['Celui qui ne riait jamais', 'Buster Keaton est né un 4 octobre, en 1895, en Amérique. Au temps du cinéma muet, il faisait hurler de rire toute la salle, sans jamais sourire lui-même. Son surnom, « Buster », lui vient d’une chute dans l’escalier, tout bébé !'],
        ['Debout dans la fenêtre', 'Il fait ses cascades lui-même. Dans un film de 1928, la façade d’une maison, près de deux tonnes, s’abat sur lui. Il est debout, juste à l’endroit de la fenêtre ouverte. Il ne bouge pas d’un cil !']
      ] },
      jour: { dessin: 'spoutnik', pages: [
        ['1957 : bip-bip dans le ciel', 'Le 4 octobre 1957, les Soviétiques lancent Spoutnik, le premier satellite du monde. C’est une boule de métal de 58 centimètres, avec quatre longues antennes. Elle pèse 83 kilos, le poids d’un homme.'],
        ['Autour de la Terre', 'Il fait le tour de la Terre en une heure et demie. Avec une bonne radio, on peut l’entendre passer : bip, bip, bip ! Douze ans plus tard, un homme marchait sur la Lune. Vous souvenez-vous d’avoir levé les yeux au ciel ?']
      ] },
      nature: { dessin: 'loup', pages: [
        ['La famille loup', 'Une meute de loups, c’est tout simplement une famille : le père, la mère, les petits de l’année et les grands frères et sœurs. Les louveteaux naissent au printemps, dans une tanière, les yeux fermés.'],
        ['Pourquoi le loup hurle', 'Le loup ne hurle pas pour la Lune, mais pour dire aux siens où il est. On l’entend à des kilomètres ! Il peut trotter 50 kilomètres dans la journée. Venu d’Italie à pied, il est de retour en France depuis 1992.']
      ] },
      culture: { dessin: 'vachette', pages: [
        ['Fernandel et Marguerite', 'En décembre 1959 sort « La Vache et le Prisonnier ». Fernandel traverse l’Allemagne avec un seau, et sa vache Marguerite au bout d’une corde. Plus de 8 millions de Français vont le voir : c’est le succès de l’année !'],
        ['Une vraie vedette', 'On raconte que Marguerite a été choisie parmi 600 vaches, et qu’elle avait même une doublure pour se reposer. Après le film, le réalisateur Henri Verneuil lui a trouvé un pré en Normandie, où elle a vécu tranquille.']
      ] },
      region: { dessin: 'region', pages: [
        ['Lozère : chez les loups', 'Au pays de la célèbre Bête du Gévaudan, les loups ont leur parc depuis 1985. À Sainte-Lucie, dans les collines de la Margeride, ils vivent presque en liberté, au milieu des arbres et des rochers.'],
        ['Venus de très loin', 'Il y a des loups de Pologne, du Canada, de l’Arctique et de Mongolie. En 1991, la fondation de Brigitte Bardot y a mis à l’abri 80 loups de Mongolie. On les regarde de près, le long d’un sentier de promenade.']
      ] }
    },
    '10-05': {
      femme: { dessin: 'parapluie', pages: [
        ['La maman de Mary Poppins', 'Glynis Johns est née un 5 octobre, en 1923. Dans « Mary Poppins », cette actrice britannique est madame Banks, la maman toujours pressée. Écharpe en travers, elle chante pour que les femmes puissent voter.'],
        ['Une chanson rien que pour elle', 'En 1973, le compositeur Stephen Sondheim lui écrit une chanson sur mesure : « Send in the Clowns ». Elle fait le tour du monde. Glynis Johns a fêté ses 100 ans en 2023.']
      ] },
      homme: { dessin: 'encyclopedie', pages: [
        ['Diderot raconte le monde', 'Denis Diderot est né un 5 octobre, en 1713, à Langres, d’un père coutelier. Son grand projet : réunir dans des livres tout ce que les hommes savent, des sciences aux métiers. C’est l’« Encyclopédie ».'],
        ['28 gros volumes', 'Il y passe plus de vingt ans : 17 volumes de textes et 11 de dessins. L’impératrice de Russie, Catherine II, lui achète sa bibliothèque... et la lui laisse ! Il ira la remercier jusqu’à Saint-Pétersbourg.']
      ] },
      jour: { dessin: 'disque', pages: [
        ['1962 : le premier disque', 'Le 5 octobre 1962, un petit 45 tours sort en Angleterre : « Love Me Do ». C’est le tout premier disque des Beatles. John Lennon y joue de l’harmonica. Personne ne connaît encore ces quatre garçons de Liverpool.'],
        ['De la 17e place à la première', 'Le disque monte à la 17e place. Le suivant arrive tout en haut ! En janvier 1964, ils chantent à Paris, à l’Olympia. Bientôt, leurs cheveux longs et leurs refrains font le tour de la Terre. Vous en fredonnez bien un ?']
      ] },
      nature: { dessin: 'feuilles', pages: [
        ['Le secret des feuilles d’or', 'Pourquoi les feuilles jaunissent-elles ? Le jaune était là tout l’été, caché sous le vert ! Quand les jours raccourcissent, l’arbre cesse de fabriquer du vert. Alors, les belles couleurs cachées apparaissent.'],
        ['Et le rouge ?', 'Le rouge, lui, est fabriqué en automne. Il est plus vif quand les journées sont belles et les nuits fraîches. Avant de lâcher ses feuilles, l’arbre met à l’abri ce qu’elles ont de bon, dans son tronc et ses racines.']
      ] },
      culture: { dessin: 'scopitone', pages: [
        ['Le Scopitone, au café', 'En 1960, une drôle de machine arrive dans les cafés : le Scopitone. C’est un juke-box avec un écran. On glisse sa pièce, on choisit, et la vedette apparaît en couleurs, le temps d’une chanson.'],
        ['La télé des copains', 'Johnny Hallyday, Sylvie Vartan, Dalida, Claude François : ils ont tous tourné leurs petits films. Un jeune inconnu en a réalisé une cinquantaine : Claude Lelouch ! C’était l’ancêtre des clips d’aujourd’hui.']
      ] },
      region: { dessin: 'remparts', pages: [
        ['Haute-Marne : Langres', 'Perchée sur son plateau, Langres est toujours entourée de ses remparts. On en fait le tour à pied, sur trois kilomètres et demi : douze tours, sept portes. Par temps clair, on voit jusqu’aux Vosges.'],
        ['La ville de Diderot', 'L’écrivain Denis Diderot y est né, au pays des couteliers. Une maison raconte sa vie et montre un exemplaire de son « Encyclopédie ». Et à table, on goûte le langres, un fromage à la croûte orangée.']
      ] }
    },
    '10-06': {
      femme: { dessin: 'rossignol', pages: [
        ['Le rossignol suédois', 'Jenny Lind est née un 6 octobre, en 1820, à Stockholm. Vers 9 ans, elle chante à sa fenêtre. Une domestique l’entend et parle d’elle à une danseuse de l’Opéra. L’enfant devient la plus grande chanteuse de Suède.'],
        ['Une fièvre en Amérique', 'En 1850, le directeur de cirque Barnum l’invite en Amérique : 93 concerts, et la foule partout ! Elle donne presque tout ce qu’elle gagne, pour ouvrir des écoles. Le conteur Andersen, lui, était amoureux d’elle.']
      ] },
      homme: { dessin: 'radeau', pages: [
        ['Le Pacifique en radeau', 'Thor Heyerdahl est né un 6 octobre, en 1914, en Norvège. Ce savant veut prouver qu’on pouvait autrefois traverser le Pacifique sur un simple radeau. En 1947, il essaie, avec cinq amis et un perroquet.'],
        ['101 jours en mer', 'Leur radeau, le « Kon-Tiki », est fait de troncs de balsa et de cordes, sans un seul clou. Au bout de 8 000 kilomètres, ils touchent une île de Polynésie. Son livre a été traduit en 70 langues, et son film a eu un Oscar.']
      ] },
      jour: { dessin: 'moulinrouge', pages: [
        ['1889 : le Moulin Rouge', 'Le 6 octobre 1889, au pied de Montmartre, un grand moulin rouge s’illumine. Le Moulin Rouge ouvre ses portes. Dans le jardin trône un éléphant géant. À l’intérieur, on danse le cancan.'],
        ['La Goulue et le peintre', 'La vedette s’appelle La Goulue : elle lève la jambe plus haut que tout le monde. Le peintre Toulouse-Lautrec vient dessiner chaque soir. Son affiche de 1891 est devenue aussi célèbre que le moulin, qui tourne toujours.']
      ] },
      nature: { dessin: 'poissonvolant', pages: [
        ['Le poisson qui vole', 'Dans les mers chaudes, un poisson sort de l’eau et s’envole ! Pour échapper aux thons, il prend de l’élan, jaillit et ouvre ses grandes nageoires comme des ailes. Il ne bat pas des ailes : il plane.'],
        ['45 secondes dans les airs', 'Il peut parcourir 200 mètres au-dessus des vagues. En 2008, au Japon, on en a filmé un pendant 45 secondes. À bord du « Kon-Tiki », ils tombaient tout seuls sur le pont : le cuisinier les ramassait le matin !']
      ] },
      culture: { dessin: 'mariniere', pages: [
        ['La marinière et ses rayures', 'En 1858, la Marine française fixe la tenue de ses matelots. Le tricot rayé doit avoir exactement 21 rayures blanches. On raconte que c’est pour mieux voir un marin tombé à l’eau.'],
        ['Du pont à la plage', 'À Deauville, vers 1917, Coco Chanel en fait un vêtement pour les dames. Le peintre Picasso la porte dans son atelier, Brigitte Bardot au cinéma. Depuis, on n’a plus besoin d’un bateau pour la mettre !']
      ] },
      region: { dessin: 'chapelle', pages: [
        ['Haute-Saône : Ronchamp', 'Sur la colline de Ronchamp se dresse une chapelle qui ne ressemble à aucune autre. Murs blancs et courbes, toit gonflé comme une voile : l’architecte Le Corbusier l’a imaginée. Elle ouvre en 1955.'],
        ['La lumière en couleurs', 'Ses murs sont très épais, percés de petites fenêtres de toutes les tailles. Le soleil y passe en rouge, en jaune, en vert. Depuis 2016, elle est inscrite au patrimoine mondial. On vient la voir de partout.']
      ] }
    },
    '10-07': {
      femme: { dessin: 'jo', pages: [
        ['Jo aux cheveux courts', 'June Allyson est née un 7 octobre, en 1917, à New York. Cette actrice à la voix un peu cassée est Jo dans « Les Quatre Filles du docteur March », en 1949. De tous ses rôles, c’était son préféré.'],
        ['Elle a appris au cinéma', 'Petite, elle porte un corset plusieurs années après un accident. Alors, elle regarde danser Ginger Rogers au cinéma, et apprend tous les pas par cœur. Elle devient danseuse, puis la partenaire de James Stewart.']
      ] },
      homme: { dessin: 'colombe', pages: [
        ['L’archevêque arc-en-ciel', 'Desmond Tutu est né un 7 octobre, en 1931, en Afrique du Sud. D’abord maître d’école, il devient archevêque. Toute sa vie, il demande que Noirs et Blancs vivent ensemble, avec les mêmes droits. Toujours sans violence.'],
        ['Un pays de toutes les couleurs', 'En 1984, il reçoit le prix Nobel de la paix. Dix ans plus tard, son ami Nelson Mandela devient président. C’est Tutu qui a trouvé le beau nom de leur pays réconcilié : « la nation arc-en-ciel ».']
      ] },
      jour: { dessin: 'facecachee', pages: [
        ['1959 : derrière la Lune', 'Le 7 octobre 1959, une sonde soviétique passe derrière la Lune et prend 29 photos. C’est une première ! Car depuis toujours, la Lune nous montre le même côté. Personne n’avait jamais vu l’autre.'],
        ['Un labo dans l’espace', 'Luna 3 développe sa pellicule toute seule, dans l’espace, puis envoie les images par radio. Surprise : là-derrière, presque pas de grandes taches sombres, mais des cratères partout. L’un d’eux s’appelle Jules Verne.']
      ] },
      nature: { dessin: 'noix', pages: [
        ['La noix, trésor d’automne', 'Quand son enveloppe verte se fend, la noix est mûre. Cette enveloppe, c’est le brou : elle tache les doigts, et sert depuis longtemps à teinter le bois. On ramasse les noix, on les lave et on les fait sécher.'],
        ['Le fruit décoré le premier', 'Avec deux kilos de cerneaux, on presse un litre d’huile, parfaite sur la salade. En 1938, la noix de Grenoble a été le premier fruit à recevoir une appellation d’origine, comme un grand vin.']
      ] },
      culture: { dessin: 'manegeenchante', pages: [
        ['Le Manège enchanté', 'En octobre 1964, un manège se met à tourner à la télévision française, en noir et blanc. Margote y retrouve ses amis : Pollux le chien, Ambroise l’escargot, Azalée la vache, et Zébulon sur son ressort.'],
        ['L’accent de Pollux', 'Vous souvenez-vous de Pollux et de son drôle d’accent anglais ? L’émission de Serge Danot a compté environ 500 épisodes. Les Anglais l’ont adoptée aussi, en inventant de tout autres histoires sur les images !']
      ] },
      region: { dessin: 'flacon', pages: [
        ['Isère : le secret des moines', 'En 1605, des moines chartreux reçoivent un mystérieux manuscrit : la recette d’un élixir de longue vie, avec 130 plantes. Il leur faut plus de 150 ans pour la mettre au point, dans leurs montagnes, près de Grenoble.'],
        ['Deux moines, un secret', 'C’est la Chartreuse, la verte et la jaune. Sa couleur verte vient seulement des plantes. Aujourd’hui encore, deux moines veillent sur la recette, et eux seuls la connaissent. À Voiron, on visite les anciennes caves.']
      ] }
    }
  }
};
