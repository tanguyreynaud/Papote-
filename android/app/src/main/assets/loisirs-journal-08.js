/*
 * « Journal du jour » : les histoires d’août, par date (mois-jour). Écrites avec nos mots, faits vérifiés sur deux sites
 * (liens dans android/journal-sources-08.md, règles dans android/journal-mode-d-emploi.md).
 */
(window.PapoteJournalMois = window.PapoteJournalMois || {})['08'] = {
  // Dessins propres à ce mois (100 × 100), en plus de ceux de loisirs-journal.js.
  dessins: {
    robe: '<path d="M36 10h9q5 7 10 0h9l6 18-9 4 9 56H30l9-56-9-4z" fill="#fff" stroke="#22201d" stroke-width="4" stroke-linejoin="round"/><path d="M39 32h22l2 14H37z" fill="#fbbf24"/><path d="M36 50h12v24H32z" fill="#e2542f"/><path d="M52 66h14l3 20H52z" fill="#3f78c4"/><path d="M36 48h29M50 32v55M32 74h18" stroke="#22201d" stroke-width="4"/>',
    lion: '<g fill="#a8552b"><circle cx="50" cy="50" r="40"/><circle cx="16" cy="38" r="11"/><circle cx="84" cy="38" r="11"/><circle cx="16" cy="62" r="11"/><circle cx="84" cy="62" r="11"/><circle cx="32" cy="16" r="11"/><circle cx="68" cy="16" r="11"/><circle cx="32" cy="85" r="11"/><circle cx="68" cy="85" r="11"/><circle cx="50" cy="10" r="9"/><circle cx="50" cy="91" r="8"/></g><circle cx="28" cy="28" r="8" fill="#e0a04c"/><circle cx="72" cy="28" r="8" fill="#e0a04c"/><ellipse cx="50" cy="52" rx="27" ry="29" fill="#f2bd62"/><circle cx="39" cy="45" r="4" fill="#22201d"/><circle cx="61" cy="45" r="4" fill="#22201d"/><ellipse cx="50" cy="67" rx="15" ry="11" fill="#fdf0d5"/><path d="M42 57h16l-8 9z" fill="#5a2a0c"/><path d="M50 65v5q-5 6-10 2M50 70q5 6 10 2" fill="none" stroke="#5a2a0c" stroke-width="3" stroke-linecap="round"/>',
    huile: '<circle cx="24" cy="24" r="15" fill="#fbbf24"/><path d="M24 2v4M6 8l4 4M2 26h4M44 10l-4 4" stroke="#f59e0b" stroke-width="4" stroke-linecap="round"/><path d="M4 84q46-14 92 0v10H4z" fill="#f0d9a2"/><rect x="50" y="14" width="18" height="12" rx="3" fill="#8a3f12"/><path d="M52 26h14v8q14 4 14 18v30q0 6-6 6H44q-6 0-6-6V52q0-14 14-18z" fill="#e08a2c" stroke="#8a3f12" stroke-width="4" stroke-linejoin="round"/><rect x="40" y="54" width="38" height="22" fill="#fdf3e4"/><circle cx="59" cy="65" r="7" fill="#e2542f"/>',
    fortmer: '<rect x="4" y="6" width="92" height="88" rx="12" fill="#cfe6f7"/><path d="M4 94V72l14-14 54-2 10 14 14 4v8a12 12 0 0 1-12 12z" fill="#8c7a63"/><path d="M14 62h66v-20H14z" fill="#c9b697" stroke="#6b5a44" stroke-width="3"/><path d="M14 42v-6h7v6h7v-6h7v6M62 42v-6h7v6h7v-6h4v6" fill="#c9b697" stroke="#6b5a44" stroke-width="3"/><path d="M36 62V20h24v42z" fill="#ddccae" stroke="#6b5a44" stroke-width="3"/><path d="M33 20v-8h7v5h5v-5h6v5h5v-5h7v8z" fill="#ddccae" stroke="#6b5a44" stroke-width="3" stroke-linejoin="round"/><path d="M45 62V52q3-5 6 0v10z" fill="#4a3a28"/><path d="M48 28v8" stroke="#4a3a28" stroke-width="4"/><path d="M4 80q12-7 23 0t23 0 23 0 23 0v2a12 12 0 0 1-12 12H16A12 12 0 0 1 4 82z" fill="#3f8fb8"/>',
    dromadaire: '<circle cx="80" cy="18" r="11" fill="#fbbf24"/><path d="M2 84q30-14 96-4v14H2z" fill="#eac982"/><path d="M26 84V58M34 84V60M60 84V60M68 84V56" stroke="#a86f32" stroke-width="6" stroke-linecap="round"/><path d="M20 58q0-14 14-16 10-22 22 0 8 2 14 4 8-2 8-18l-2-6 16 2 2 8-8 2q0 32-20 34H30q-10 0-10-10z" fill="#c98d47" stroke="#a86f32" stroke-width="2"/><circle cx="83" cy="27" r="2" fill="#22201d"/><path d="M20 56q-6 6-4 14" fill="none" stroke="#a86f32" stroke-width="4" stroke-linecap="round"/><path d="M34 40q11-10 22 0l2 14H32z" fill="#be3455"/>',
    nageur: '<rect x="4" y="6" width="92" height="88" rx="12" fill="#6cc3e6"/><path d="M4 26h92M4 78h92" stroke="#fff" stroke-width="5" stroke-dasharray="9 7"/><path d="M4 26h92M4 78h92" stroke="#e2542f" stroke-width="5" stroke-dasharray="9 23"/><path d="M8 60q18-12 36-8l22 2-2 10q-30 6-56 2z" fill="#eebd97"/><path d="M58 52 44 34l8-6 22 20z" fill="#eebd97"/><circle cx="74" cy="54" r="12" fill="#eebd97"/><path d="M63 50q2-10 12-10 10 1 11 11z" fill="#22365c"/><rect x="76" y="50" width="10" height="6" rx="3" fill="#22201d"/><path d="M6 68q10-6 20 0t20 0 20 0 26 0" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>',
    peche: '<path d="M52 22q-2-10 6-16" fill="none" stroke="#7a4a26" stroke-width="5" stroke-linecap="round"/><path d="M56 18q14-16 34-8-10 18-34 8z" fill="#4d9b6a"/><path d="M50 26q-14-10-28 2-16 14-10 36 6 24 30 28 10 2 18 0 24-4 29-30 4-22-10-34-14-10-29-2z" fill="#f6a65a"/><path d="M50 26q-14-10-28 2-16 14-10 36 6 24 30 28-14-28 8-66z" fill="#ee7a5c"/><path d="M50 26q-20 32-4 62" fill="none" stroke="#c4552f" stroke-width="3" stroke-linecap="round"/><ellipse cx="72" cy="44" rx="7" ry="11" fill="#fbd9a8" transform="rotate(-20 72 44)"/>',
    cascade: '<rect x="4" y="6" width="92" height="88" rx="12" fill="#cfe6f7"/><path d="M4 18a12 12 0 0 1 12-12h22v74H4zM62 6h22a12 12 0 0 1 12 12v62H62z" fill="#b9a98a"/><path d="M4 34h26M10 52h26M70 28h26M64 48h26" stroke="#9a8a6c" stroke-width="3"/><path d="M34 40q16-14 32 0l10 36H24z" fill="#6f9a56"/><path d="M42 36h16l6 14 6 8 4 22H26l4-22 6-8z" fill="#fff"/><path d="M44 40v36M52 38v40M60 52v24M36 56v22" stroke="#9fd0ea" stroke-width="3" stroke-linecap="round"/><path d="M4 78q46-10 92 0v4a12 12 0 0 1-12 12H16A12 12 0 0 1 4 82z" fill="#4aa0c4"/>',
    loupe: '<path d="M62 62 88 90" stroke="#7a4a26" stroke-width="12" stroke-linecap="round"/><circle cx="42" cy="40" r="32" fill="#e3f2fb" stroke="#4b5563" stroke-width="7"/><g fill="none" stroke="#7b8794" stroke-width="3" stroke-linecap="round"><path d="M34 54q-6-24 8-26 14 2 8 28M41 54q-4-18 1-19 6 1 2 20M27 48q-4-30 15-30 20 2 15 30"/></g>',
    sardine: '<rect x="6" y="28" width="88" height="54" rx="14" fill="#cfd6de" stroke="#5d6b7a" stroke-width="4"/><path d="M8 40q-2-26 22-28h40q20 2 22 26" fill="none" stroke="#9aa6b3" stroke-width="7" stroke-linecap="round"/><rect x="14" y="36" width="72" height="38" rx="8" fill="#e8b23e"/><g fill="#5f86ad" stroke="#33506f" stroke-width="2"><path d="M18 46q22-10 50 0l10-6v12l-10-6q-28 10-50 0z"/><path d="M18 57q22-10 50 0l10-6v12l-10-6q-28 10-50 0z"/><path d="M18 68q22-10 50 0l10-6v11l-10-5q-28 8-50 0z"/></g><g fill="#22201d"><circle cx="26" cy="45" r="2"/><circle cx="26" cy="56" r="2"/><circle cx="26" cy="67" r="2"/></g>',
    autotampon: '<path d="M4 10h92" stroke="#4b5563" stroke-width="4"/><path d="M80 60V10" stroke="#4b5563" stroke-width="4"/><path d="M76 10l4 6 4-6z" fill="#fbbf24"/><path d="M16 62q2-20 20-20h10l8 14h30q8 0 8 14v8H12z" fill="#e2542f" stroke="#8f2d12" stroke-width="3" stroke-linejoin="round"/><path d="M50 56 58 40" stroke="#22201d" stroke-width="4" stroke-linecap="round"/><ellipse cx="59" cy="40" rx="4" ry="9" fill="#22201d" transform="rotate(28 59 40)"/><circle cx="38" cy="26" r="9" fill="#f1c39d"/><path d="M29 25q1-10 10-10 8 1 8 8z" fill="#7a4a26"/><path d="M28 56V42q10-8 20 0v14z" fill="#2f5fa8"/><rect x="4" y="74" width="92" height="13" rx="6.500" fill="#22201d"/><circle cx="82" cy="65" r="5" fill="#fbe58a"/>',
    theatreromain: '<rect x="4" y="6" width="92" height="88" rx="12" fill="#cfe6f7"/><path d="M10 18h80v44H10z" fill="#dcae6b" stroke="#8a6a3c" stroke-width="3"/><path d="M16 26h68M16 36h68" stroke="#b98c4e" stroke-width="3"/><path d="M45 62V48q5-8 10 0v14z" fill="#5a4020"/><path d="M22 62V50h8v12M70 62V50h8v12" fill="#5a4020"/><path d="M46 30q4-6 8 0v10h-8z" fill="#fff6e2" stroke="#8a6a3c" stroke-width="2"/><g fill="none" stroke="#c9a26a" stroke-width="6"><path d="M28 66q22 14 44 0"/><path d="M18 68q32 24 64 0"/><path d="M8 72q42 30 84 0" stroke="#e2c79b"/></g>',
    carnet: '<rect x="16" y="10" width="58" height="80" rx="5" fill="#fff" stroke="#33506f" stroke-width="4"/><path d="M24 6v12M36 6v12M48 6v12M60 6v12" stroke="#4b5563" stroke-width="4" stroke-linecap="round"/><path d="M26 32h38M26 44h38M26 56h26M26 68h18" stroke="#8fb3d9" stroke-width="4" stroke-linecap="round"/><path d="M88 34 58 76l-6 14 13-8 30-42z" fill="#fbbf24" stroke="#8a6212" stroke-width="3" stroke-linejoin="round"/><path d="M58 76l7 6-13 8z" fill="#22201d"/>',
    trompette: '<path d="M4 46h58q18-2 28-20v48Q80 58 62 56H34" fill="none" stroke="#a87a06" stroke-width="3"/><path d="M62 45q18-2 30-21v53Q80 59 62 57z" fill="#fbbf24" stroke="#a87a06" stroke-width="3" stroke-linejoin="round"/><path d="M6 50h58" stroke="#d9a22e" stroke-width="9"/><path d="M64 54h-34q-10 0-10 10t10 10h26q10 0 10-10t-6-10" fill="none" stroke="#d9a22e" stroke-width="7"/><path d="M4 44v13" stroke="#a87a06" stroke-width="6" stroke-linecap="round"/><g fill="#fdf3d0" stroke="#a87a06" stroke-width="2.500"><rect x="30" y="38" width="8" height="38" rx="3"/><rect x="41" y="38" width="8" height="38" rx="3"/><rect x="52" y="38" width="8" height="38" rx="3"/></g><path d="M34 38v-9M45 38v-9M56 38v-9M29 28h10M40 28h10M51 28h10" stroke="#a87a06" stroke-width="4" stroke-linecap="round"/>',
    parchemin: '<path d="M22 14h56v66H22z" fill="#fbeccb" stroke="#a87a3c" stroke-width="3"/><path d="M16 8h68q6 6 0 12H16q-6-6 0-12zM16 78h50q6 6 0 12H16q-6-6 0-12z" fill="#e8cf97" stroke="#a87a3c" stroke-width="3"/><path d="M32 32h36M32 42h36M32 52h24" stroke="#7a5a34" stroke-width="4" stroke-linecap="round"/><circle cx="72" cy="70" r="13" fill="#fff"/><circle cx="72" cy="70" r="13" fill="#2f5fa8"/><circle cx="72" cy="70" r="9" fill="#fff"/><circle cx="72" cy="70" r="5" fill="#e2542f"/>',
    romarin: '<path d="M50 96V12M50 78 24 50M50 70l28-30M50 48 34 26M50 44l16-24" fill="none" stroke="#8a6a46" stroke-width="4" stroke-linecap="round"/><g stroke="#4d8a63" stroke-width="5" stroke-linecap="round"><path d="M50 86l-12-4M50 86l12-6M50 60l-12-3M50 58l12-5M50 34l-9-6M50 32l9-6M50 18l-7-6M50 18l7-6M40 67l-12 4M36 62l1-12M30 56l-12 2M26 52l0-12M60 60l13 3M66 53l-2-13M72 47l13 1M77 41l-1-13M41 36l-12-1M37 30l1-12M59 30l12 0M63 24l0-12"/></g><g fill="#8f9be0"><circle cx="44" cy="72" r="4.500"/><circle cx="57" cy="66" r="4.500"/><circle cx="33" cy="58" r="4"/><circle cx="70" cy="51" r="4"/><circle cx="45" cy="42" r="4"/><circle cx="56" cy="38" r="4"/></g>',
    linge: '<circle cx="80" cy="20" r="12" fill="#fbbf24"/><path d="M4 90h92" stroke="#86c79b" stroke-width="9" stroke-linecap="round"/><path d="M12 88V22M88 88V38" stroke="#7a4a26" stroke-width="6" stroke-linecap="round"/><path d="M12 28q38 18 76 14" fill="none" stroke="#5a3410" stroke-width="3"/><path d="M20 32l22 7-2 34-22-4z" fill="#fff" stroke="#b9c6d6" stroke-width="3" stroke-linejoin="round"/><path d="M48 41h22l6 12-7 3v20H49V56l-7-3z" fill="#3f9bd9" stroke="#22365c" stroke-width="2.500" stroke-linejoin="round"/>',
    rocherforet: '<rect x="4" y="6" width="92" height="88" rx="12" fill="#dcefdc"/><path d="M20 70V30M80 66V26" stroke="#7a4a26" stroke-width="7"/><circle cx="20" cy="26" r="17" fill="#4d9b6a"/><circle cx="80" cy="24" r="17" fill="#3f8f5e"/><path d="M4 78q46-10 92 0v4a12 12 0 0 1-12 12H16A12 12 0 0 1 4 82z" fill="#eedcae"/><path d="M26 82q-6-20 10-26-4-16 14-18 18-2 20 14 14 6 10 30z" fill="#b9b3a6" stroke="#7d776a" stroke-width="3"/><path d="M36 56q12 6 34-4M46 58l-4 22" fill="none" stroke="#7d776a" stroke-width="3" stroke-linecap="round"/><path d="M56 66h12" stroke="#2f6fd0" stroke-width="6" stroke-linecap="round"/>',
    papillon: '<path d="M50 34q4-18 26-24 20-2 18 16-2 22-42 24zM50 34Q46 16 24 10 4 8 6 26q2 22 42 24z" fill="#5b8fd6" stroke="#22365c" stroke-width="3"/><path d="M52 52q30-4 32 14 0 20-16 20-14-4-16-34zM48 52q-30-4-32 14 0 20 16 20 14-4 16-34z" fill="#8fb8ea" stroke="#22365c" stroke-width="3"/><g fill="#fbbf24"><circle cx="78" cy="26" r="5"/><circle cx="22" cy="26" r="5"/><circle cx="70" cy="69" r="4"/><circle cx="30" cy="69" r="4"/></g><path d="M50 30v46" stroke="#22201d" stroke-width="7" stroke-linecap="round"/><path d="M50 28Q46 14 38 12M50 28q4-14 12-16" fill="none" stroke="#22201d" stroke-width="2.500" stroke-linecap="round"/>',
    astronaute: '<rect x="4" y="4" width="92" height="92" rx="16" fill="#22365c"/><g fill="#fff"><circle cx="16" cy="20" r="2.500"/><circle cx="84" cy="16" r="2.500"/><circle cx="88" cy="48" r="2"/><circle cx="12" cy="52" r="2"/></g><path d="M16 96q0-28 34-28t34 28z" fill="#e6ebf1" stroke="#7b8794" stroke-width="3"/><rect x="38" y="78" width="24" height="12" rx="3" fill="#7b8794"/><circle cx="44" cy="84" r="2.500" fill="#e2542f"/><circle cx="55" cy="84" r="2.500" fill="#fbbf24"/><circle cx="50" cy="42" r="29" fill="#f4f6f9" stroke="#7b8794" stroke-width="3"/><rect x="28" y="27" width="44" height="31" rx="15" fill="#d9a22e" stroke="#8a6212" stroke-width="3"/><path d="M36 36q6-5 14-5" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none"/>',
    feurouge: '<path d="M50 74v22" stroke="#4b5563" stroke-width="9"/><path d="M34 95h32" stroke="#4b5563" stroke-width="6" stroke-linecap="round"/><rect x="30" y="4" width="40" height="72" rx="10" fill="#33404f" stroke="#1f2833" stroke-width="3"/><circle cx="50" cy="23" r="13" fill="#e8402a"/><circle cx="50" cy="57" r="13" fill="#3fae62"/><path d="M36 13q14-10 28 0M36 47q14-10 28 0" fill="none" stroke="#1f2833" stroke-width="5" stroke-linecap="round"/><circle cx="46" cy="19" r="3" fill="#fff" opacity=".7"/><circle cx="46" cy="53" r="3" fill="#fff" opacity=".7"/>',
    moule: '<path d="M10 80Q6 40 40 20q30-14 48 0 8 18-10 38-26 30-68 22z" fill="#2f3b5c" stroke="#1a2238" stroke-width="3"/><path d="M16 76Q40 78 66 54q18-18 18-30Q70 44 50 56 32 66 16 76z" fill="#ee9a3c"/><path d="M16 76Q32 40 84 24" fill="none" stroke="#8fa3d6" stroke-width="3" stroke-linecap="round"/><path d="M24 54Q36 34 62 24" fill="none" stroke="#5b6da3" stroke-width="3" stroke-linecap="round"/><path d="M12 82l-8 10M16 83l-2 11M22 83l4 10" stroke="#7a4a26" stroke-width="2.500" stroke-linecap="round"/>',
    voilier: '<circle cx="80" cy="20" r="13" fill="#fbbf24"/><path d="M48 8v62" stroke="#7a4a26" stroke-width="4"/><path d="M52 12q30 24 30 50H52z" fill="#fff" stroke="#9aa6b3" stroke-width="3" stroke-linejoin="round"/><path d="M44 20 18 62h26z" fill="#f4f1ea" stroke="#9aa6b3" stroke-width="3" stroke-linejoin="round"/><path d="M12 68h78q-6 16-16 16H26q-10 0-14-16z" fill="#8a4a24" stroke="#4a2c12" stroke-width="3" stroke-linejoin="round"/><path d="M2 84q12-7 24 0t24 0 24 0 24 0v10H2z" fill="#2f78a8"/>',
    meteorite: '<rect x="4" y="4" width="92" height="92" rx="14" fill="#2c3f6b"/><path d="M94 6 50 34l12 16z" fill="#fbbf24"/><path d="M84 6 46 40l12 8z" fill="#f08a3a"/><circle cx="46" cy="48" r="15" fill="#8a6a50" stroke="#4a3626" stroke-width="3"/><circle cx="42" cy="44" r="3.500" fill="#4a3626"/><circle cx="51" cy="53" r="3" fill="#4a3626"/><g fill="#fff"><circle cx="16" cy="18" r="2.500"/><circle cx="30" cy="12" r="2"/><circle cx="84" cy="52" r="2"/></g><path d="M4 80q46-22 92 0v2a14 14 0 0 1-14 14H18A14 14 0 0 1 4 82z" fill="#4d9b6a"/>',
    conserves: '<g stroke="#7b8794" stroke-width="2.500"><path d="M8 34h26v52q-13 7-26 0zM37 34h26v52q-13 7-26 0zM66 34h26v52q-13 7-26 0z" fill="#fff"/></g><path d="M8 36h26v24H8z" fill="#e2542f"/><path d="M37 36h26v24H37z" fill="#3f78c4"/><path d="M66 36h26v24H66z" fill="#d9487d"/><g fill="#fbbf24" stroke="#b87908" stroke-width="2"><circle cx="21" cy="61" r="7"/><circle cx="50" cy="61" r="7"/><circle cx="79" cy="61" r="7"/></g><g fill="#dfe5ec" stroke="#7b8794" stroke-width="2.500"><ellipse cx="21" cy="34" rx="13" ry="5"/><ellipse cx="50" cy="34" rx="13" ry="5"/><ellipse cx="79" cy="34" rx="13" ry="5"/></g>',
    rover: '<rect x="4" y="6" width="92" height="88" rx="12" fill="#f3c79c"/><path d="M4 74q30-10 92-2v10a12 12 0 0 1-12 12H16A12 12 0 0 1 4 82z" fill="#c4683a"/><rect x="22" y="46" width="52" height="16" rx="3" fill="#e6ebf1" stroke="#4b5563" stroke-width="3"/><path d="M34 46V24" stroke="#4b5563" stroke-width="5"/><rect x="25" y="14" width="22" height="12" rx="3" fill="#fff" stroke="#4b5563" stroke-width="3"/><circle cx="32" cy="20" r="3" fill="#22365c"/><circle cx="41" cy="20" r="3" fill="#22365c"/><path d="M74 50l12-14 6 10" fill="none" stroke="#4b5563" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/><path d="M28 62v8M48 62v8M68 62v8" stroke="#4b5563" stroke-width="4"/><g fill="#33404f" stroke="#9aa6b3" stroke-width="3"><circle cx="26" cy="76" r="8"/><circle cx="48" cy="76" r="8"/><circle cx="70" cy="76" r="8"/></g>',
    orque: '<rect x="4" y="6" width="92" height="88" rx="12" fill="#bfe3f5"/><path d="M12 72Q8 36 44 30l4-20q12 8 12 24 24 8 28 34-20-10-32-2-24 14-44 6z" fill="#22201d"/><path d="M20 73q4-14 22-12 16 4 26 0-14 14-28 13-12 1-20-1z" fill="#fff"/><ellipse cx="28" cy="50" rx="8" ry="4.500" fill="#fff" transform="rotate(-24 28 50)"/><circle cx="21" cy="57" r="2" fill="#fff"/><path d="M4 76q12-7 23 0t23 0 23 0 23 0v6a12 12 0 0 1-12 12H16A12 12 0 0 1 4 82z" fill="#2f78a8"/>',
    cinquecento: '<path d="M4 84h92" stroke="#9aa6b3" stroke-width="5" stroke-linecap="round"/><path d="M8 72q-2-18 16-20 6-24 28-24 20 0 26 24 14 2 14 16v6H8z" fill="#5fb3c9" stroke="#2a6476" stroke-width="3" stroke-linejoin="round"/><path d="M31 51q5-16 18-16v16zM54 35q13 1 17 16H54z" fill="#e8f5fc" stroke="#2a6476" stroke-width="2.500"/><path d="M36 28q14-6 28 1" stroke="#22365c" stroke-width="5" stroke-linecap="round" fill="none"/><path d="M52 54v18M57 58h6" stroke="#2a6476" stroke-width="2.500" stroke-linecap="round"/><circle cx="88" cy="60" r="4.500" fill="#fbe58a" stroke="#2a6476" stroke-width="2"/><g fill="#22201d" stroke="#cfd6de" stroke-width="4"><circle cx="27" cy="76" r="10"/><circle cx="74" cy="76" r="10"/></g>',
    homard: '<path d="M50 34q16 0 14 20l-6 28q-8 8-16 0l-6-28q-2-20 14-20z" fill="#d9482b" stroke="#8f2d12" stroke-width="3"/><path d="M38 58h24M40 68h20M42 77h16" stroke="#8f2d12" stroke-width="3"/><path d="M42 84 32 94h36L58 84z" fill="#d9482b" stroke="#8f2d12" stroke-width="3" stroke-linejoin="round"/><path d="M38 44 22 38M62 44l16-6M37 56 20 60M63 56l17 4M39 66l-15 8M61 66l15 8" stroke="#8f2d12" stroke-width="3.500" stroke-linecap="round"/><path d="M24 40Q6 32 10 12q8-6 10 8 8-10 12 0 2 16-8 20zM76 40q18-8 14-28-8-6-10 8-8-10-12 0-2 16 8 20z" fill="#e8593a" stroke="#8f2d12" stroke-width="3" stroke-linejoin="round"/><circle cx="45" cy="40" r="2.500" fill="#22201d"/><circle cx="55" cy="40" r="2.500" fill="#22201d"/>',
    funambule: '<rect x="4" y="6" width="92" height="88" rx="12" fill="#cfe6f7"/><path d="M4 58h16v36H16A12 12 0 0 1 4 82zM80 58h16v24a12 12 0 0 1-12 12h-4z" fill="#8b97a6"/><path d="M8 62v28M14 62v30M86 62v30M92 62v24" stroke="#6b7785" stroke-width="2"/><path d="M12 62h76" stroke="#22201d" stroke-width="3"/><path d="M50 40l-7 22M50 40l8 22" stroke="#22201d" stroke-width="5" stroke-linecap="round"/><path d="M50 24v18" stroke="#22201d" stroke-width="8" stroke-linecap="round"/><circle cx="50" cy="15" r="6.500" fill="#eebd97"/><path d="M12 40q38-14 76 0" fill="none" stroke="#8a5a34" stroke-width="3.500" stroke-linecap="round"/><path d="M48 27 32 34M52 27l16 7" stroke="#22201d" stroke-width="4" stroke-linecap="round"/>',
    portetambour: '<path d="M6 12h88v12H6z" fill="#8a6212"/><rect x="10" y="24" width="80" height="66" fill="#f3e2b8" stroke="#8a6212" stroke-width="4"/><path d="M22 24h56v66H22z" fill="#cfe6f7" stroke="#8a6212" stroke-width="3"/><path d="M50 24v66" stroke="#8a6212" stroke-width="5"/><path d="M50 30l20 6v52l-20 2zM50 30l-20 6v52l20 2z" fill="#e8f5fc" stroke="#a87a06" stroke-width="3" stroke-linejoin="round"/><path d="M36 60h9M55 60h9" stroke="#a87a06" stroke-width="4" stroke-linecap="round"/><path d="M38 14q12 8 24 0M62 14l-1 7M62 14l-7 0" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>',
    laurierrose: '<path d="M50 96V50M50 80 26 58M50 74l26-20" stroke="#8a6a46" stroke-width="5" stroke-linecap="round" fill="none"/><g fill="#4d9b6a"><path d="M26 60Q6 56 2 38q20 2 24 22zM76 56q20-2 22-22-20 2-22 22zM50 84q-18 8-30 2 10-12 30-2zM50 82q18 8 32 0-12-12-32 0z"/></g><g fill="#ec7ba2" stroke="#c4487a" stroke-width="1.500"><circle cx="50" cy="17" r="9"/><circle cx="64" cy="27" r="9"/><circle cx="59" cy="43" r="9"/><circle cx="41" cy="43" r="9"/><circle cx="36" cy="27" r="9"/><circle cx="24" cy="44" r="6"/><circle cx="15" cy="52" r="6"/><circle cx="19" cy="63" r="6"/><circle cx="30" cy="63" r="6"/><circle cx="34" cy="53" r="6"/><circle cx="76" cy="40" r="6"/><circle cx="86" cy="48" r="6"/><circle cx="82" cy="59" r="6"/><circle cx="71" cy="59" r="6"/><circle cx="67" cy="48" r="6"/></g><circle cx="50" cy="31" r="7" fill="#fbd35c"/><circle cx="24" cy="54" r="5" fill="#fbd35c"/><circle cx="76" cy="50" r="5" fill="#fbd35c"/>',
    carteroute: '<path d="M6 20l22-8 22 8 22-8 22 8v64l-22-8-22 8-22-8-22 8z" fill="#fdf6df" stroke="#a87a3c" stroke-width="3" stroke-linejoin="round"/><path d="M28 12v64M50 20v64M72 12v64" stroke="#d9c893" stroke-width="3"/><path d="M8 66q20-6 26-22t26-10 32-6" fill="none" stroke="#e2542f" stroke-width="5" stroke-linecap="round"/><path d="M36 44q10 16 26 14t30 10" fill="none" stroke="#fbbf24" stroke-width="5" stroke-linecap="round"/><path d="M12 34q20 4 30-14" fill="none" stroke="#6cb6de" stroke-width="4" stroke-linecap="round"/><circle cx="36" cy="43" r="6" fill="#22201d"/><circle cx="80" cy="28" r="4" fill="#22201d"/>',
    penitents: '<rect x="4" y="6" width="92" height="88" rx="12" fill="#cfe6f7"/><g fill="#c9b38c" stroke="#8f7a55" stroke-width="2.500"><path d="M8 80V44q6-20 14-2l3 38zM22 80l2-46q8-22 15 0l2 46zM39 80l2-54q8-22 15 0l3 54zM57 80l2-46q8-22 15 0l3 46zM75 80l2-38q7-18 14 2v36z"/></g><path d="M28 40h8M45 32h8M63 40h8" stroke="#8f7a55" stroke-width="3" stroke-linecap="round"/><path d="M4 78q46-8 92 0v4a12 12 0 0 1-12 12H16A12 12 0 0 1 4 82z" fill="#6f9a56"/><path d="M40 86h9v-7l-4.500-4-4.500 4zM52 87h9v-7l-4.500-4-4.500 4z" fill="#f4e8d2" stroke="#a8552b" stroke-width="2"/>'
  },
  jours: {
    '08-01': {
      femme: { dessin: 'telescope', pages: [
        ['Maria et sa comète', 'Maria Mitchell, première grande astronome d’Amérique, est née un 1er août, en 1818, sur l’île de Nantucket. Un soir d’octobre 1847, avec une petite lunette, elle repère une comète que personne n’avait encore signalée.'],
        ['La nuit au jardin', 'Le roi du Danemark lui remet une médaille d’or. Devenue professeure, elle sort ses étudiantes en pleine nuit, malgré le règlement, pour leur montrer le ciel. « Nous sommes des femmes qui étudions ensemble », disait-elle.']
      ] },
      homme: { dessin: 'robe', pages: [
        ['Yves Saint Laurent', 'Le grand couturier Yves Saint Laurent est né un 1er août, en 1936, à Oran. À 21 ans, il prend déjà la tête de la maison Dior. Quelques années plus tard, il ouvre la sienne à Paris, avec Pierre Bergé.'],
        ['Le smoking pour elle', 'En 1965, sa robe à carreaux de couleurs, inspirée du peintre Mondrian, fait le tour des magazines. L’année suivante, il ose le smoking pour dame. Grâce à lui, le pantalon est devenu une tenue chic à toute heure.']
      ] },
      jour: { dessin: 'fiole', pages: [
        ['L’air qui ravive la flamme', 'Le 1er août 1774, l’Anglais Joseph Priestley chauffe une poudre rouge avec une grosse loupe et le soleil. Il s’en échappe un gaz où la bougie brûle bien plus fort. Il vient de rencontrer l’oxygène.'],
        ['Une grande bouffée', 'Il finit par en respirer lui-même et se sent, dit-il, la poitrine légère. Le même savant avait déjà trouvé comment mettre des bulles dans l’eau : nous lui devons aussi l’eau gazeuse de l’apéritif.']
      ] },
      nature: { dessin: 'lion', pages: [
        ['Le lion et sa crinière', 'Seul le mâle porte une crinière. Elle pousse vers l’âge de trois ans, s’épaissit et fonce avec le temps. On l’imagine toujours à la chasse, mais ce sont surtout les lionnes qui rapportent le repas.'],
        ['La vie en famille', 'Le lion est le seul grand félin à vivre en groupe. Les petits sont élevés tous ensemble, et l’on chasse à plusieurs. Le reste du temps, tout ce petit monde se repose jusqu’à vingt heures par jour.']
      ] },
      culture: { dessin: 'huile', pages: [
        ['L’huile des vacances', 'Un parfum de fleurs, un flacon doré, et voilà la plage qui revient. L’Ambre Solaire est lancée au milieu des années 1930, juste au moment où les premiers congés payés emmènent les Français au bord de la mer.'],
        ['Le chimiste au soleil', 'Son créateur, Eugène Schueller, le fondateur de L’Oréal, était chimiste. Il voulait une huile qui filtre un peu le soleil. Après guerre, les affiches montrent une jolie baigneuse, et chaque sac de plage a son flacon.']
      ] },
      region: { dessin: 'fortmer', pages: [
        ['Le fort La Latte', 'En Bretagne, près du cap Fréhel, un château du Moyen Âge se dresse sur un rocher au-dessus de la mer. Pour entrer, il faut franchir deux ponts-levis. Du haut du donjon, la vue court sur toute la Côte d’Émeraude.'],
        ['Les Vikings de cinéma', 'En 1957, Kirk Douglas et Tony Curtis y tournent la grande bataille des Vikings. Leur duel se déroule tout en haut des murailles. De nombreux habitants du coin ont joué dans le film, casque sur la tête.']
      ] }
    },
    '08-02': {
      femme: { dessin: 'plume', pages: [
        ['Isabel Allende', 'La romancière chilienne Isabel Allende est née un 2 août, en 1942. Ses livres, pleins de familles, d’amours et de fantômes familiers, sont lus dans le monde entier. Le premier l’a rendue célèbre à 40 ans.'],
        ['Une lettre à grand-père', 'Tout a commencé par une lettre à son grand-père, âgé de 99 ans. Elle y racontait les souvenirs de la famille, et la lettre est devenue La Maison aux esprits. Depuis, elle commence chaque livre un 8 janvier.']
      ] },
      homme: { dessin: 'dromadaire', pages: [
        ['Peter O’Toole', 'L’acteur Peter O’Toole est né un 2 août, en 1932. Petit employé d’un journal à 14 ans, il préfère vite le théâtre. En 1962, il devient Lawrence d’Arabie, le héros aux yeux bleus qui traverse le désert.'],
        ['L’éponge du chameau', 'Il s’est exercé trois mois à monter à dos de chameau. La selle étant bien dure, il y glissa un morceau de caoutchouc mousse, et les Bédouins voulurent tous le même. Ils l’appelaient « le père du caoutchouc ».']
      ] },
      jour: { dessin: 'nageur', pages: [
        ['L’été de Léon Marchand', 'Le 2 août 2024, aux Jeux de Paris, le nageur toulousain Léon Marchand gagne le 200 mètres quatre nages. C’est sa quatrième médaille d’or en six jours. Il a 22 ans, et toute la salle chante son nom.'],
        ['Deux titres en un soir', 'Deux jours plus tôt, il avait gagné deux courses le même soir, à moins de deux heures d’écart. La natation est une affaire de famille : son père et sa mère ont tous deux nagé aux Jeux.']
      ] },
      nature: { dessin: 'peche', pages: [
        ['La pêche, venue de Chine', 'La pêche vient de Chine, où on la cultive depuis des milliers d’années. Elle a voyagé par la Perse, d’où son nom : les Romains l’appelaient la pomme de Perse. On en cultivait plus de trente sortes pour Louis XIV.'],
        ['Les murs à pêches', 'À Montreuil, près de Paris, on les cultivait contre des murs blanchis au plâtre. Le mur gardait la chaleur du jour et la rendait la nuit. Ces belles pêches partaient jusque chez la reine d’Angleterre et le tsar de Russie.']
      ] },
      culture: { dessin: 'cheval', pages: [
        ['Crin-Blanc', 'En 1953, un film court fait rêver toutes les écoles : Crin-Blanc, l’histoire d’un cheval sauvage et de Folco, un petit pêcheur de Camargue. Personne n’arrive à approcher le cheval, sauf l’enfant.'],
        ['Le galop dans l’eau', 'Albert Lamorisse l’a tourné en Camargue, parmi les vrais chevaux blancs et les gardians. Le film reçoit un grand prix à Cannes. Trois ans plus tard, le même réalisateur fera s’envoler Le Ballon rouge.']
      ] },
      region: { dessin: 'cascade', pages: [
        ['Baume-les-Messieurs', 'Dans le Jura, une vallée s’enfonce entre de hautes falaises toutes droites. Au fond se cachent un village et sa vieille abbaye. C’est l’un des plus beaux villages de France.'],
        ['La cascade des Tufs', 'Au bout de la vallée, l’eau sort de la montagne et glisse sur des rochers couverts de mousse. Tout près s’ouvre une grande grotte : elle mène à cent vingt mètres sous terre, jusqu’à un petit lac où l’eau ne bouge pas.']
      ] }
    },
    '08-03': {
      femme: { dessin: 'loupe', pages: [
        ['P. D. James', 'La romancière anglaise P. D. James est née un 3 août, en 1920, à Oxford. Elle élève ses deux filles et travaille dans l’administration des hôpitaux. Son premier roman policier paraît quand elle a 42 ans.'],
        ['Un policier poète', 'Son héros, Adam Dalgliesh, mène l’enquête et publie des poèmes. Il a occupé quatorze romans, et la télévision en a fait une série. La reine a nommé la romancière baronne, et elle écrivait encore à 90 ans.']
      ] },
      homme: { dessin: 'micro', pages: [
        ['Tony Bennett', 'Le chanteur américain Tony Bennett est né un 3 août, en 1926, à New York. Né dans une famille italienne, il s’appelle en vérité Anthony Benedetto. En 1962, sa chanson sur San Francisco fait le tour du monde.'],
        ['Un duo inattendu', 'À 88 ans, il enregistre un disque de jazz avec Lady Gaga, qui en a 28 : il arrive en tête des ventes. Entre deux concerts, il peignait, et signait ses tableaux de son vrai nom, Benedetto.']
      ] },
      jour: { dessin: 'opera', pages: [
        ['La Scala ouvre à Milan', 'Le 3 août 1778, le théâtre de la Scala ouvre ses portes à Milan avec un opéra de Salieri. Son nom lui vient de l’église qui se trouvait là avant lui, Santa Maria della Scala, Sainte-Marie de l’Escalier.'],
        ['La salle rouge et or', 'Verdi y a fait jouer ses opéras, la Callas y a chanté des soirs entiers. En 2004, après de longs travaux, la Scala a rouvert avec le même opéra de Salieri que le premier soir, plus de deux siècles plus tôt.']
      ] },
      nature: { dessin: 'sardine', pages: [
        ['La sardine', 'La sardine vit en bancs de milliers de poissons, qui tournent tous ensemble comme un seul. Son dos bleu-vert la cache vu d’en haut, son ventre d’argent la cache vu d’en bas. Son nom viendrait de la Sardaigne.'],
        ['La boîte nantaise', 'C’est à Nantes, dans les années 1820, que naissent les premières fabriques de sardines à l’huile. La Bretagne suivra, avec Douarnenez. Les amateurs gardent les bonnes boîtes plusieurs années, comme le vin.']
      ] },
      culture: { dessin: 'autotampon', pages: [
        ['Les autos tamponneuses', 'Une étincelle au plafond, une musique forte, et hop, le choc ! Les autos tamponneuses naissent aux États-Unis vers 1920, puis arrivent en France à la fin des années vingt. La perche va chercher le courant dans la grille.'],
        ['Éviter, disaient-ils', 'Au départ, le jeu consistait à éviter les autres : la marque la plus connue s’appelait Dodgem, du verbe éviter en anglais. Les clients ont vite trouvé plus drôle de foncer. À la fête, c’était le rendez-vous des amoureux.']
      ] },
      region: { dessin: 'theatreromain', pages: [
        ['Le théâtre d’Orange', 'À Orange, dans le Vaucluse, le théâtre romain a gardé son grand mur : 103 mètres de long, 37 mètres de haut. Louis XIV l’appelait, dit-on, la plus belle muraille de son royaume. Il a deux mille ans.'],
        ['Une voix sans micro', 'Ce mur renvoie si bien le son qu’un chanteur s’entend du dernier gradin, sans micro. Chaque été, des milliers de spectateurs viennent y écouter l’opéra sous les étoiles, aux Chorégies d’Orange.']
      ] }
    },
    '08-04': {
      femme: { dessin: 'carnet', pages: [
        ['La dame du premier rang', 'La journaliste américaine Helen Thomas est née un 4 août, en 1920, dans une famille de neuf enfants. Elle a posé ses questions à dix présidents, de Kennedy à Obama, pendant près de cinquante ans.'],
        ['Merci, Monsieur', 'Elle avait sa place réservée au premier rang, et c’est elle qui terminait par « Merci, Monsieur le Président ». En 2009, Barack Obama, né lui aussi un 4 août, lui apporta des petits gâteaux pour leur anniversaire.']
      ] },
      homme: { dessin: 'trompette', pages: [
        ['Louis Armstrong', 'Le roi du jazz Louis Armstrong est né un 4 août, en 1901, à La Nouvelle-Orléans. Enfant, il livre du charbon et chante au coin des rues. Une famille du quartier l’aide à acheter son premier cornet.'],
        ['Le chant sans paroles', 'On raconte que, sa feuille tombée pendant un enregistrement, il continua en chantant n’importe quelles syllabes : le « scat » était lancé. À 66 ans, sa voix rauque nous offre What a Wonderful World.']
      ] },
      jour: { dessin: 'parchemin', pages: [
        ['La nuit du 4 août', 'Dans la nuit du 4 août 1789, à Versailles, les députés votent la fin des privilèges. Un noble, le vicomte de Noailles, ouvre la séance. Les autres se lèvent l’un après l’autre pour offrir les leurs, jusqu’à deux heures du matin.'],
        ['La chasse pour tous', 'Cette nuit-là, on met fin à la chasse réservée aux seigneurs. On propose aussi l’impôt égal pour tous, et des emplois ouverts à chacun. En quelques heures, la France a changé d’époque.']
      ] },
      nature: { dessin: 'romarin', pages: [
        ['Le romarin', 'Il pousse tout seul dans les collines du Midi, face à la mer, et l’on a longtemps lu dans son nom latin la « rosée de la mer ». Ses petites fleurs bleues s’ouvrent dès l’hiver, au grand bonheur des abeilles.'],
        ['Dans la cuisine', 'Une branche sur la braise, et les grillades sentent la garrigue. Ses fleurs se mangent aussi, dans les salades et les desserts. Son miel, clair et doux, a fait la renommée de Narbonne.']
      ] },
      culture: { dessin: 'linge', pages: [
        ['Le Sud', '« C’est un endroit qui ressemble à la Louisiane, à l’Italie… » En 1975, Nino Ferrer chante Le Sud, avec son linge étendu sur la terrasse. C’est l’été sans fin, et toute la France connaît l’air.'],
        ['D’abord en anglais', 'La chanson fut d’abord enregistrée en anglais, sous le titre South. Sa maison de disques lui demanda une version française, qu’il refusa d’abord ! Sa maison lui rappelait aussi la Nouvelle-Calédonie de son enfance.']
      ] },
      region: { dessin: 'rocherforet', pages: [
        ['La forêt de Fontainebleau', 'Au sud de Paris, la forêt de Fontainebleau cache des rochers aux formes d’animaux, entre chênes et pins. Les peintres de Barbizon y plantaient leur chevalet. Napoléon III en fit protéger les plus beaux coins.'],
        ['Le père des sentiers', 'Dans les années 1840, un ancien soldat, Denecourt, dépense ses économies pour y tracer des chemins marqués de bleu entre les rochers. Ce sont les premiers sentiers balisés du monde. On les suit toujours.']
      ] }
    },
    '08-05': {
      femme: { dessin: 'papillon', pages: [
        ['La reine des puces', 'Miriam Rothschild, savante anglaise, est née un 5 août, en 1908. Sans diplôme, elle a étudié toute sa vie les papillons, les fleurs et surtout les puces. Elle a montré comment ces insectes font leurs sauts fabuleux.'],
        ['Les prairies fleuries', 'Voyant disparaître les fleurs des champs, elle en récolte les graines et vend un mélange qu’elle appelle « le cauchemar du fermier ». Le prince Charles lui en demande pour son jardin, tout en coquelicots et bleuets.']
      ] },
      homme: { dessin: 'astronaute', pages: [
        ['Neil Armstrong', 'Neil Armstrong, le premier homme à marcher sur la Lune, est né un 5 août, en 1930, dans une petite ville de l’Ohio. Adolescent, il fait des petits métiers pour se payer des leçons de pilotage.'],
        ['L’avion avant l’auto', 'Le jour de ses 16 ans, il obtient son brevet de pilote. Il n’a pas encore le permis de conduire ! Le 21 juillet 1969, il pose le pied sur la Lune, puis reprend une vie simple et devient professeur dans l’Ohio.']
      ] },
      jour: { dessin: 'feurouge', pages: [
        ['Le premier feu électrique', 'Le 5 août 1914, à Cleveland, aux États-Unis, un carrefour reçoit un feu électrique : rouge pour s’arrêter, vert pour passer. Il n’a rien d’automatique : un agent, installé dans une cabine, tourne le bouton.'],
        ['Et chez nous ?', 'À Paris, le premier feu arrive en 1923, au croisement des boulevards Saint-Denis et de Sébastopol. Il n’a qu’une couleur, le rouge, avec une sonnerie. Le vert et l’orange viendront lui tenir compagnie ensuite.']
      ] },
      nature: { dessin: 'moule', pages: [
        ['La moule', 'La moule fabrique ses propres fils pour s’accrocher au rocher : ils sèchent dans l’eau et tiennent même en pleine tempête. Les chercheurs les étudient pour inventer des colles qui prennent sous l’eau.'],
        ['Un naufragé plein d’idées', 'On raconte qu’en 1235, un Irlandais, Patrick Walton, fit naufrage au nord de La Rochelle. Il vit des pieux se couvrir de moules bien plus belles que les autres et en planta des rangées : la moule de bouchot était née.']
      ] },
      culture: { dessin: 'voilier', pages: [
        ['Plein Soleil', 'En 1960, un voilier, la mer d’Italie, et un inconnu aux yeux bleus : Alain Delon. René Clément l’avait d’abord choisi pour un second rôle. Le jeune homme réclama l’autre, et l’obtint. Une vedette était née.'],
        ['Le soleil d’Ischia', 'À ses côtés, Maurice Ronet et une débutante de 19 ans, Marie Laforêt. Le film est tourné en partie sur l’île d’Ischia, près de Naples. La musique est de Nino Rota, qui signera plus tard celle du Parrain.']
      ] },
      region: { dessin: 'meteorite', pages: [
        ['Une étoile en Limousin', 'Il y a plus de deux cents millions d’années, une énorme météorite tombait près de Rochechouart, en Haute-Vienne. Elle mesurait plus d’un kilomètre. Le cratère a disparu avec le temps, mais la roche s’en souvient.'],
        ['La pierre du ciel', 'Le choc a fondu et mélangé les roches, et leur a donné toutes sortes de couleurs. Les Romains en ont bâti les thermes de Chassenon, et les seigneurs de Rochechouart leur château. L’église du bourg en est faite aussi.']
      ] }
    },
    '08-06': {
      femme: { dessin: 'tele', pages: [
        ['Lucille Ball', 'L’actrice américaine Lucille Ball est née un 6 août, en 1911. Dans les années cinquante, toute l’Amérique rit devant sa série, I Love Lucy, où elle joue une épouse pleine d’idées folles.'],
        ['La patronne du studio', 'Elle devient la première femme à posséder un grand studio de télévision. C’est là que naissent deux séries que nous avons bien connues ici : Mission impossible et Star Trek.']
      ] },
      homme: { dessin: 'conserves', pages: [
        ['Andy Warhol', 'Le peintre américain Andy Warhol est né un 6 août, en 1928, à Pittsburgh. Il commence par dessiner des chaussures pour la publicité. Puis il décide que les objets de tous les jours méritent, eux aussi, un tableau.'],
        ['Trente-deux boîtes', 'En 1962, il expose trente-deux portraits de boîtes de soupe, une pour chaque parfum. On sourit, on discute, et tout le monde en parle. Il disait avoir pris le même déjeuner tous les jours pendant vingt ans.']
      ] },
      jour: { dessin: 'rover', pages: [
        ['Un robot sur Mars', 'Le 6 août 2012, le robot Curiosity se pose sur Mars. Gros comme une voiture, il est descendu au bout de câbles, sous une grue volante. Dans la salle de contrôle, les ingénieurs sautent de joie.'],
        ['Joyeux anniversaire', 'Un an plus tard, les ingénieurs lui font fredonner Joyeux anniversaire, tout seul sur sa planète. Il porte un laser en partie français, qui analyse les pierres de loin. Prévu pour deux ans, il a roulé bien plus longtemps.']
      ] },
      nature: { dessin: 'orque', pages: [
        ['L’orque', 'Noire et blanche, longue de cinq à huit mètres, l’orque est en fait le plus grand des dauphins. Chaque famille a ses propres cris, une sorte d’accent, que les petits apprennent auprès de leur mère.'],
        ['Suivre grand-mère', 'Chez les orques, c’est souvent la plus ancienne femelle qui mène le groupe. Elle montre aux jeunes comment chasser. Ses fils, même adultes, restent toute leur vie auprès d’elle.']
      ] },
      culture: { dessin: 'cinquecento', pages: [
        ['La Fiat 500', 'En 1957, l’Italie découvre une auto grande comme un pot de yaourt : la Fiat 500. Moins de trois mètres de long, un toit en toile qui s’ouvre, et de la place pour la famille, à condition de bien se serrer.'],
        ['Le génie du petit', 'Son créateur, Dante Giacosa, voulait une vraie voiture dans le moins de place possible. Des millions d’exemplaires sortiront des usines jusqu’en 1975. En 1959, elle reçoit même un grand prix de design.']
      ] },
      region: { dessin: 'phare', pages: [
        ['L’île d’Yeu', 'Au large de la Vendée, l’île d’Yeu a deux visages : des plages douces et des pins d’un côté, des falaises sauvages de l’autre. On en fait le tour à vélo dans la journée, en passant par Port-Joinville et ses thoniers.'],
        ['Le vieux château', 'Sur la côte sauvage, un château fort du Moyen Âge est bâti sur un rocher battu par les vagues. Au port de la Meule, minuscule, les petits bateaux viennent s’abriter les jours de grand vent. C’est le coin préféré des promeneurs.']
      ] }
    },
    '08-07': {
      femme: { dessin: 'homard', pages: [
        ['Elinor Ostrom', 'L’Américaine Elinor Ostrom est née un 7 août, en 1933. En 2009, elle est la première femme à recevoir le prix Nobel d’économie. Son sujet : comment des voisins s’y prennent pour partager une rivière, un pré ou une forêt.'],
        ['Les bonnes idées d’en bas', 'Elle est allée voir les gens chez eux : pêcheurs de homard, bergers des montagnes, paysans et leurs canaux. Sa découverte réjouit : quand on se connaît et qu’on se parle, on s’organise très bien entre soi.']
      ] },
      homme: { dessin: 'funambule', pages: [
        ['Un fil au-dessus du vide', 'Le 7 août 1974, au petit matin, le Français Philippe Petit marche sur un câble tendu entre les deux plus hautes tours de New York. Le funambule a 24 ans. Quatre cents mètres plus bas, la foule lève la tête.'],
        ['Huit traversées', 'Il reste près de trois quarts d’heure là-haut, traverse huit fois, salue et se couche même sur le fil. Pour toute peine, on lui demande un spectacle pour les enfants de Central Park.']
      ] },
      jour: { dessin: 'portetambour', pages: [
        ['La porte qui tourne', 'Le 7 août 1888, Theophilus Van Kannel, de Philadelphie, fait breveter la porte à tambour. Elle est toujours ouverte et toujours fermée : on entre, on sort, et le froid, le bruit et les fumées de la rue restent dehors.'],
        ['Le tour des grands hôtels', 'Le Waldorf Astoria à New York, le Regina à Paris : les grands hôtels l’adoptent. Et que d’enfants ont fait un tour de plus ! Son inventeur avait le goût des manèges : il en créa un pour le parc d’attractions de Coney Island.']
      ] },
      nature: { dessin: 'laurierrose', pages: [
        ['Le laurier-rose', 'Tout l’été, il fleurit en rose, en blanc ou en rouge au bord des routes du Midi. Il vient des rivières à sec de la Méditerranée. Le soleil, le vent et le manque d’eau ne lui font pas peur.'],
        ['On admire, on ne goûte pas', 'Toute la plante est toxique : on la regarde, et l’on se lave les mains après la taille. En pot, il passe l’hiver dans une pièce fraîche et claire, puis ressort au printemps. Dans la nature, il peut monter jusqu’à six mètres.']
      ] },
      culture: { dessin: 'carteroute', pages: [
        ['Les cartes Michelin', 'Une couverture jaune, une carte qui se replie en accordéon, et tout le monde a son avis sur la route. En 1910, Michelin commence à couvrir la France en grandes cartes au 200 000e : un centimètre pour deux kilomètres.'],
        ['Un petit trait vert', 'Les routes y sont rouges, jaunes ou blanches selon leur importance. Un trait vert le long du chemin signale un joli paysage : bien des familles ont fait un détour pour lui. Et plus on roule, plus on use de pneus !']
      ] },
      region: { dessin: 'penitents', pages: [
        ['Les Pénitents des Mées', 'En Haute-Provence, au-dessus de la Durance, une file de rochers géants domine le village des Mées. On dirait des moines en marche, capuchon sur la tête. Les plus hauts dépassent cent mètres.'],
        ['Les moines de pierre', 'La légende raconte que des moines, charmés par de belles baigneuses, furent changés en pierre par saint Donat. Pour les géologues, ce sont des galets de rivière soudés, que la pluie a sculptés peu à peu.']
      ] }
    }
  }
};
