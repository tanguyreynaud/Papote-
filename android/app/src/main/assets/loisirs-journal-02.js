/*
 * « Journal du jour » : les histoires de février, par date (mois-jour). Écrites avec nos mots, faits vérifiés sur deux sites
 * (liens dans android/journal-sources-02.md, règles dans android/journal-mode-d-emploi.md).
 */
(window.PapoteJournalMois = window.PapoteJournalMois || {})['02'] = {
  // Dessins propres à ce mois (100 × 100), en plus de ceux de loisirs-journal.js.
  dessins: {
    noisetier: '<path d="M4 16Q50 6 96 22" stroke="#7a4a26" stroke-width="6" fill="none" stroke-linecap="round"/><g stroke="#b98a1f" stroke-width="2" fill="#f2c94c"><path d="M20 14q-9 22-3 50 9 2 11-3Q32 34 26 14z"/><path d="M44 12q-8 28 0 62 9 2 12-3 5-34-5-59z"/><path d="M70 15q-4 22 6 46 8 0 10-5 0-24-9-40z"/></g><g stroke="#d99a1c" stroke-width="2" fill="none"><path d="M17 28q6 4 12 0M16 40q6 4 13 0M16 52q6 4 13 0M42 28q7 4 13 0M41 42q7 4 15 0M42 58q7 4 14 0M71 28q6 4 11 0M73 42q6 4 12 0"/></g><ellipse cx="90" cy="14" rx="7" ry="9" fill="#5f8a3a" stroke="#3b5f22" stroke-width="2"/><path d="M88 6l-4-6M91 5V-2M94 7l4-6" stroke="#d6294f" stroke-width="3" stroke-linecap="round"/>',
    portion: '<path d="M8 66L62 34q26 8 30 30L8 74z" fill="#fff3c4" stroke="#c9a14a" stroke-width="3" stroke-linejoin="round"/><path d="M8 66l84-4v18L8 84z" fill="#e8edf3" stroke="#8fa0b5" stroke-width="3" stroke-linejoin="round"/><path d="M20 65l42-24q16 6 20 21z" fill="#4a8fd0"/><path d="M62 34l-4 10" stroke="#e2542f" stroke-width="4" stroke-linecap="round"/><path d="M40 63q8-12 24-12" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M14 78h72" stroke="#c4cedb" stroke-width="2"/>',
    bergamote: '<g stroke="#b9801a" stroke-width="3" stroke-linejoin="round"><rect x="10" y="44" width="38" height="38" rx="6" fill="#f7b733"/><rect x="52" y="48" width="38" height="38" rx="6" fill="#f2a51f" transform="rotate(10 70 66)"/><rect x="34" y="12" width="38" height="38" rx="6" fill="#fbd35c" transform="rotate(-12 52 30)"/></g><path d="M18 52h12M60 58l10 2M42 24l10-3" stroke="#fff" stroke-width="5" stroke-linecap="round"/>',
    saxo: '<path d="M26 8l14 6q4 26 6 48 2 16 12 14 9-2 8-18l-2-14 22-6q4 14 2 26-4 28-30 30-24 0-28-32L24 18l-10-2" fill="#f2bf45" stroke="#9a6a14" stroke-width="3.4" stroke-linejoin="round"/><path d="M14 16l-8 2 2-9 18-1z" fill="#22201d"/><ellipse cx="75" cy="41" rx="12" ry="5" fill="#9a6a14" transform="rotate(-15 75 41)"/><g fill="#fff7dc" stroke="#9a6a14" stroke-width="2"><circle cx="34" cy="30" r="4"/><circle cx="36" cy="43" r="4"/><circle cx="38" cy="56" r="4"/><circle cx="43" cy="70" r="4"/></g>',
    crepe: '<path d="M50 74h46" stroke="#3b3b45" stroke-width="8" stroke-linecap="round"/><ellipse cx="38" cy="74" rx="36" ry="11" fill="#3b3b45"/><ellipse cx="38" cy="71" rx="30" ry="7" fill="#5a5a68"/><path d="M8 34q10-18 34-16 26 0 30 14-6 6-14 2-8 8-18 2-10 8-18 0-8 4-14-2z" fill="#f7cf7a" stroke="#c98a2b" stroke-width="3" stroke-linejoin="round"/><path d="M24 26q6-3 10 0M46 26q5-2 9 1" stroke="#d99a3c" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M22 48v8M40 46v10M58 48v8" stroke="#fbbf24" stroke-width="3" stroke-linecap="round"/><circle cx="86" cy="26" r="9" fill="#fbbf24" stroke="#b9801a" stroke-width="3"/>',
    marmotte: '<path d="M0 78q50-14 100 0v22H0z" fill="#7fb24e"/><path d="M34 88q-10-36 6-54 0-22 18-22 16 0 17 15 5 5 1 10-4 3-8 3 14 20 6 48z" fill="#a9713f" stroke="#6b4423" stroke-width="3" stroke-linejoin="round"/><path d="M44 84q-4-24 8-38 14 12 12 38z" fill="#e0b27c"/><circle cx="45" cy="16" r="5" fill="#8a5a34"/><circle cx="62" cy="24" r="3" fill="#22201d"/><ellipse cx="76" cy="28" rx="4" ry="3" fill="#22201d"/><path d="M69 36v6h5v-6z" fill="#fff" stroke="#6b4423"/><path d="M50 52q8 2 12 8M70 50q-4 4-8 10" stroke="#6b4423" stroke-width="5" fill="none" stroke-linecap="round"/><ellipse cx="42" cy="90" rx="11" ry="5" fill="#6b4423"/><ellipse cx="66" cy="90" rx="11" ry="5" fill="#6b4423"/>',
    ruisseau: '<rect x="2" y="4" width="96" height="92" rx="14" fill="#cfe6f7"/><path d="M2 52l24-32 20 22 18-28 34 42v12H2z" fill="#8fb0cf"/><path d="M26 20l-9 12 8-2 6 5 5-3zM64 14l-10 16 9-3 7 6 6-5z" fill="#fff"/><path d="M2 52h96v30a14 14 0 0 1-14 14H16A14 14 0 0 1 2 82z" fill="#7fb24e"/><path d="M52 50q-20 10-2 20 22 10-14 26h38q18-16-4-28-16-8-6-18z" fill="#4a8fd0"/><path d="M54 60q-4 4 4 8M60 78q8 6-2 12" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="20" cy="68" r="4" fill="#fbd35c"/><circle cx="84" cy="66" r="4" fill="#d9487d"/><circle cx="30" cy="84" r="4" fill="#d9487d"/>',
    drakkar: '<rect x="2" y="8" width="96" height="84" fill="#f3e6c8" stroke="#c9a870" stroke-width="3" stroke-dasharray="6 3"/><path d="M50 18v44" stroke="#6b4423" stroke-width="4"/><path d="M30 24h40q6 14 0 28H30q-6-14 0-28z" fill="#be3455" stroke="#7b1f35" stroke-width="2.4"/><path d="M42 24v28M58 24v28" stroke="#f3e6c8" stroke-width="5"/><path d="M12 40q-2-10 8-8-2 16 8 26h44q10-10 8-26 10-2 8 8-2 34-20 38H32Q14 74 12 40z" fill="#a9713f" stroke="#6b4423" stroke-width="3" stroke-linejoin="round"/><g fill="#4a8fd0" stroke="#22365c" stroke-width="2"><circle cx="36" cy="64" r="5"/><circle cx="50" cy="64" r="5"/><circle cx="64" cy="64" r="5"/></g><path d="M6 84q8-6 16 0t16 0 16 0 16 0 16 0 8-2 8-2" stroke="#3b9160" stroke-width="4" fill="none"/><circle cx="84" cy="20" r="4" fill="#d9a22e"/><path d="M84 20l-14-6M84 20l-14 0" stroke="#d9a22e" stroke-width="2.4"/>',
    stethoscope: '<path d="M24 10h-8v22q0 20 18 20t18-20V10h-8" fill="none" stroke="#22365c" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M34 52v16q0 22 22 22 20 0 20-22V58" fill="none" stroke="#22365c" stroke-width="6" stroke-linecap="round"/><circle cx="76" cy="46" r="13" fill="#e8edf3" stroke="#8fa0b5" stroke-width="5"/><circle cx="76" cy="46" r="5" fill="#4a8fd0"/><path d="M72 22c-4-8-14-2-8 5l8 7 8-7c6-7-4-13-8-5z" fill="#d6294f"/>',
    chevalet: '<path d="M50 4v14M26 96l18-78M74 96L56 18M50 74v22" stroke="#8a5a34" stroke-width="5" stroke-linecap="round"/><rect x="16" y="16" width="68" height="52" rx="3" fill="#fff" stroke="#6b4423" stroke-width="4"/><path d="M20 64V46l16-10 16 10v18z" fill="#e2542f"/><path d="M32 64V52h8v12z" fill="#fff"/><path d="M52 64q8-14 28-10v10z" fill="#7fb24e"/><circle cx="68" cy="30" r="6" fill="#fbbf24"/><path d="M12 72h76" stroke="#8a5a34" stroke-width="6" stroke-linecap="round"/>',
    sonde: '<rect x="2" y="2" width="96" height="96" rx="14" fill="#22365c"/><path d="M2 74q26-12 50-6t46-2v18a14 14 0 0 1-14 14H16A14 14 0 0 1 2 84z" fill="#c4cedb"/><g fill="#93a4b8"><ellipse cx="18" cy="86" rx="8" ry="3"/><ellipse cx="78" cy="88" rx="10" ry="3"/></g><circle cx="80" cy="20" r="9" fill="#4a8fd0"/><path d="M75 17q5-3 9 1-4 6-8 4z" fill="#7fb24e"/><g fill="#fff"><circle cx="18" cy="18" r="2"/><circle cx="42" cy="10" r="2"/><circle cx="14" cy="44" r="2"/></g><path d="M50 70L22 58l-6 12 28 10zM50 70l28-12 6 12-28 10z" fill="#f2bf45" stroke="#b9801a" stroke-width="2.4" stroke-linejoin="round"/><circle cx="50" cy="62" r="15" fill="#e8edf3" stroke="#6b7a90" stroke-width="3"/><path d="M50 47V28M42 48L30 32M58 48l12-16" stroke="#e8edf3" stroke-width="3" stroke-linecap="round"/><circle cx="50" cy="60" r="5" fill="#22201d"/>',
    crocus: '<path d="M0 80q24-14 50-6t50 0v26H0z" fill="#fff" stroke="#c9dcf0" stroke-width="2"/><path d="M34 80q-14-18-22-36 18 10 26 36zM66 80q12-20 24-30-4 20-18 32z" fill="#3b9160"/><path d="M40 82V54h8v28zM62 82V62h6v20z" fill="#e6dcf7"/><g stroke="#5b2da0" stroke-width="2.4" stroke-linejoin="round"><path d="M44 58Q24 42 28 14q14 6 16 22z" fill="#8b5cf6"/><path d="M44 58q20-16 16-44-14 6-16 22z" fill="#8b5cf6"/><path d="M44 58Q32 34 44 8q12 26 0 50z" fill="#a78bfa"/><path d="M65 64q-12-10-8-28 9 6 8 28zM65 64q14-8 12-28-10 6-12 28z" fill="#fbbf24" stroke="#b9801a"/></g><path d="M44 34v-10" stroke="#f7931e" stroke-width="4" stroke-linecap="round"/>',
    guignol: '<path d="M10 100q2-34 40-34t40 34z" fill="#8a5a34"/><path d="M50 68l-9 32h18z" fill="#f2bf45"/><path d="M34 66q16 12 32 0l-6 14H40z" fill="#d6294f"/><circle cx="50" cy="44" r="24" fill="#f6cfa8" stroke="#c98a5e" stroke-width="2.4"/><path d="M24 34q2-24 26-24t26 24q-26-10-52 0z" fill="#22201d"/><path d="M20 34q30-12 60 0l-2 6Q50 30 22 40z" fill="#3b3b45"/><path d="M74 38q10 6 8 22" stroke="#22201d" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M80 58l8 6-10 4z" fill="#d6294f"/><circle cx="42" cy="44" r="3.4" fill="#22201d"/><circle cx="59" cy="44" r="3.4" fill="#22201d"/><path d="M36 36q5-4 10-1M54 35q5-3 10 1" stroke="#22201d" stroke-width="2.6" fill="none"/><path d="M38 54q12 12 24 0" stroke="#a3322a" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="35" cy="51" r="4" fill="#f2a08c"/><circle cx="66" cy="51" r="4" fill="#f2a08c"/><path d="M8 92L22 52" stroke="#d99a3c" stroke-width="6" stroke-linecap="round"/>',
    oiseaucage: '<path d="M30 88V40q0-26 26-26t26 26v48z" fill="#fff7dc"/><g fill="none" stroke="#b9801a" stroke-width="3.4"><path d="M30 88V40q0-26 26-26t26 26v48zM43 88V20M56 88V14M69 88V20"/><path d="M24 90h64" stroke-width="6" stroke-linecap="round"/><circle cx="56" cy="8" r="5"/></g><path d="M30 46h-16v36h16" fill="none" stroke="#b9801a" stroke-width="3.4"/><path d="M4 32q8-14 22-10 8-6 12 2l8 4-9 2q-4 14-18 12Q8 44 0 48q0-10 4-16z" fill="#4a8fd0" stroke="#22365c" stroke-width="2.4" stroke-linejoin="round"/><circle cx="31" cy="25" r="2.4" fill="#22201d"/><path d="M12 32q8 0 12 6" stroke="#22365c" stroke-width="2.4" fill="none"/>',
    moineau: '<path d="M4 88h92" stroke="#7a4a26" stroke-width="6" stroke-linecap="round"/><path d="M30 60L4 72l4-10 20-14z" fill="#6b4423"/><path d="M22 58q4-26 32-30 2-16 18-16 16 0 18 16 0 8-6 12 2 34-28 38-28 0-34-20z" fill="#d9c4a6" stroke="#6b4423" stroke-width="2.6" stroke-linejoin="round"/><path d="M22 58q6-24 34-28 10 10 4 24-14 14-38 4z" fill="#9a5f33"/><path d="M28 54q12 2 24-10M34 60q12 0 22-10" stroke="#5a3410" stroke-width="3" fill="none"/><path d="M56 28q0-16 16-16 14 0 17 12-12-6-16 4z" fill="#8f8f97"/><path d="M58 32q2-12 14-10-2 8-8 14z" fill="#8a4a22"/><path d="M78 36q8 2 8 10-6 8-14 4 0-8 6-14z" fill="#22201d"/><path d="M89 25l10 5-10 5z" fill="#3b3b45"/><circle cx="80" cy="26" r="3" fill="#22201d"/><path d="M46 77v10M58 77v10" stroke="#c98a2b" stroke-width="3.4"/>',
    houlahop: '<circle cx="50" cy="15" r="10" fill="#f6cfa8" stroke="#c98a5e" stroke-width="2"/><path d="M40 14q0-12 11-12 10 0 10 11-8-5-21 1zM60 10q9 2 8 12-6-2-9-8z" fill="#7a4a26"/><path d="M42 30L24 14M58 30l18-16" stroke="#f6cfa8" stroke-width="6" stroke-linecap="round"/><path d="M40 28h20l2 22q8 12 10 22H28q2-10 10-22z" fill="#d9487d" stroke="#8f1f4c" stroke-width="2.4" stroke-linejoin="round"/><path d="M42 72v20M58 72v20" stroke="#f6cfa8" stroke-width="6"/><path d="M36 94h8M56 94h8" stroke="#22365c" stroke-width="6" stroke-linecap="round"/><path d="M38 45Q8 48 8 56q0 10 42 10t42-10q0-8-30-11" fill="none" stroke="#fbbf24" stroke-width="6" stroke-linecap="round"/><path d="M14 62q12 4 24 4M66 65q12-1 20-4" stroke="#e2542f" stroke-width="6" stroke-linecap="round" fill="none"/>',
    comte: '<ellipse cx="50" cy="44" rx="45" ry="20" fill="#e3b45c" stroke="#9a6a24" stroke-width="3"/><path d="M5 44v22q0 20 45 20t45-20V44q0 20-45 20T5 44z" fill="#c98a3a" stroke="#9a6a24" stroke-width="3" stroke-linejoin="round"/><path d="M50 44l6 42q22 0 34-10l5-10V44q0 12-18 17z" fill="#fbe08a" stroke="#9a6a24" stroke-width="3" stroke-linejoin="round"/><path d="M50 44l27 17M50 44l5 20" stroke="#9a6a24" stroke-width="3"/><path d="M14 62q10 8 28 10" stroke="#3b9160" stroke-width="7" fill="none"/><path d="M20 36q14-8 30-8" stroke="#f7d48a" stroke-width="4" fill="none" stroke-linecap="round"/>',
    rouage: '<rect x="8" y="10" width="38" height="80" rx="6" fill="#c4cedb" stroke="#4b5a70" stroke-width="3"/><rect x="54" y="10" width="38" height="80" rx="6" fill="#dfe6ee" stroke="#4b5a70" stroke-width="3"/><g fill="none" stroke="#4b5a70" stroke-width="5" stroke-linejoin="round"><path d="M10 34l17-12 17 12M10 50l17-12 17 12M10 66l17-12 17 12M10 82l17-12 17 12"/><path d="M56 34l17-12 17 12M56 50l17-12 17 12M56 66l17-12 17 12M56 82l17-12 17 12"/></g><path d="M27 2v8M27 90v8M73 2v8M73 90v8" stroke="#6b7a90" stroke-width="8"/>',
    pignons: '<g fill="#93a4b8" stroke="#4b5a70" stroke-width="3" stroke-linejoin="round"><path d="M32 6h12l2 9 9 4 8-5 8 8-5 8 4 9 9 2v12l-9 2-4 9 5 8-8 8-8-5-9 4-2 9H32l-2-9-9-4-8 5-8-8 5-8-4-9-6-2V41l6-2 4-9-5-8 8-8 8 5 9-4z" transform="translate(0 -4)"/><circle cx="38" cy="43" r="14" fill="#fff"/></g><g fill="#f2bf45" stroke="#9a6a14" stroke-width="3" stroke-linejoin="round" transform="translate(52 52) scale(.55)"><path d="M32 6h12l2 9 9 4 8-5 8 8-5 8 4 9 9 2v12l-9 2-4 9 5 8-8 8-8-5-9 4-2 9H32l-2-9-9-4-8 5-8-8 5-8-4-9-6-2V41l6-2 4-9-5-8 8-8 8 5 9-4z"/><circle cx="38" cy="47" r="13" fill="#fff"/></g><path d="M66 8l22 22" stroke="#4b5a70" stroke-width="7" stroke-linecap="round"/><path d="M58 4q2-6 10-4l-3 6 4 4 6-3q3 8-4 11-10 2-13-14z" fill="#6b7a90"/>',
    cerf: '<g fill="none" stroke="#8a5a34" stroke-width="5" stroke-linecap="round"><path d="M40 40Q22 34 18 8M24 26L8 22M20 16l12-8M30 36l-16 2"/><path d="M60 40q18-6 22-32M76 26l16-4M80 16L68 8M70 36l16 2"/></g><path d="M34 46l-18-2q4 12 18 12zM66 46l18-2q-4 12-18 12z" fill="#a9713f" stroke="#6b4423" stroke-width="2.4" stroke-linejoin="round"/><path d="M34 44q16-10 32 0 2 22-6 40-10 10-20 0-8-18-6-40z" fill="#b97a45" stroke="#6b4423" stroke-width="3"/><path d="M42 74q8-6 16 0-2 14-8 14t-8-14z" fill="#e8cfae"/><ellipse cx="50" cy="78" rx="6" ry="4" fill="#22201d"/><circle cx="41" cy="58" r="3.4" fill="#22201d"/><circle cx="59" cy="58" r="3.4" fill="#22201d"/>',
    bic: '<g transform="rotate(38 50 50)"><path d="M43 20h14v52H43z" fill="#dff0fb" stroke="#7a93ad" stroke-width="2.4"/><path d="M48 22h4v52h-4z" fill="#2f5fc0"/><path d="M43 72h14l-4 14h-6z" fill="#e8edf3" stroke="#7a93ad" stroke-width="2.4" stroke-linejoin="round"/><path d="M47 86h6l-3 9z" fill="#d9a22e"/><path d="M42 2h16v24H42z" fill="#2f5fc0" stroke="#1f3f86" stroke-width="2.4"/><path d="M58 6h6v30h-5" fill="#2f5fc0" stroke="#1f3f86" stroke-width="2.4" stroke-linejoin="round"/></g><path d="M22 90q10-10 16 0t16 0 16 0 16-2" stroke="#2f5fc0" stroke-width="4" fill="none" stroke-linecap="round"/>',
    empreintes: '<rect x="2" y="2" width="96" height="96" rx="14" fill="#d9c4a6"/><g fill="#8a6a48"><path d="M22 84q-6-10 0-18 0-10 8-9 8 2 6 13-1 14-5 18-6 2-9-4z"/><circle cx="24" cy="52" r="3.600"/><circle cx="31" cy="50" r="3"/><circle cx="37" cy="53" r="2.600"/><path d="M40 46q-6-10 0-18 0-10 8-9 8 2 6 13-1 14-5 18-6 2-9-4z"/><circle cx="42" cy="14" r="3.600"/><circle cx="49" cy="12" r="3"/><circle cx="55" cy="15" r="2.600"/><g transform="translate(34 14) scale(.85)"><path d="M40 90q-6-10 0-18 0-10 8-9 8 2 6 13-1 14-5 18-6 2-9-4z"/><circle cx="42" cy="58" r="3.600"/><circle cx="49" cy="56" r="3"/><circle cx="55" cy="59" r="2.600"/><path d="M56 48q-6-10 0-18 0-10 8-9 8 2 6 13-1 14-5 18-6 2-9-4z"/><circle cx="58" cy="16" r="3.600"/><circle cx="65" cy="14" r="3"/><circle cx="71" cy="17" r="2.600"/></g></g>',
    golf: '<rect x="2" y="2" width="96" height="96" rx="14" fill="#22365c"/><g fill="#fff"><circle cx="16" cy="20" r="2"/><circle cx="50" cy="12" r="2"/><circle cx="88" cy="46" r="2"/></g><circle cx="78" cy="22" r="11" fill="#4a8fd0"/><path d="M71 18q6-6 13-1-3 8-10 7z" fill="#7fb24e"/><path d="M2 76q48-14 96 0v8a14 14 0 0 1-14 14H16A14 14 0 0 1 2 84z" fill="#c4cedb"/><ellipse cx="76" cy="86" rx="10" ry="3" fill="#93a4b8"/><path d="M34 72V28" stroke="#e8edf3" stroke-width="4"/><path d="M36 28l24 8-24 9z" fill="#d6294f"/><ellipse cx="34" cy="76" rx="8" ry="3" fill="#4b5a70"/><circle cx="62" cy="70" r="7" fill="#fff" stroke="#8fa0b5" stroke-width="2"/><g fill="#c4cedb"><circle cx="60" cy="68" r="1.200"/><circle cx="64" cy="70" r="1.200"/><circle cx="61" cy="73" r="1.200"/></g>',
    manchot: '<path d="M0 88q50-10 100 0v12H0z" fill="#e8f1fa"/><path d="M24 90q-8-44 8-60Q36 8 52 8t20 22q16 16 8 60z" fill="#2b3444"/><path d="M34 88q-6-34 8-48 10-6 20 0 14 14 8 48z" fill="#fff"/><path d="M38 38q-8-10-3-20 6 4 8 14zM66 38q8-10 3-20-6 4-8 14z" fill="#fbbf24"/><path d="M42 40q10 8 20 0-4 12-10 12t-10-12z" fill="#fde9a8"/><path d="M52 22l14 4-14 5z" fill="#f28c28"/><circle cx="50" cy="19" r="2.400" fill="#fff"/><path d="M24 44q-12 14-8 30 8-6 10-16zM80 44q12 14 8 30-8-6-10-16z" fill="#2b3444"/><ellipse cx="52" cy="80" rx="11" ry="9" fill="#f3e6c8" stroke="#b9a27a" stroke-width="2.4"/><path d="M34 92h14M56 92h14" stroke="#3b3b45" stroke-width="6" stroke-linecap="round"/>',
    cartable: '<path d="M34 26V16q0-6 6-6h20q6 0 6 6v10" fill="none" stroke="#6b3a1c" stroke-width="6"/><rect x="10" y="26" width="80" height="60" rx="8" fill="#b5652f" stroke="#6b3a1c" stroke-width="4"/><path d="M10 34q0-8 8-8h64q8 0 8 8v14q-40 18-80 0z" fill="#c97a3e" stroke="#6b3a1c" stroke-width="4" stroke-linejoin="round"/><path d="M28 34v30M72 34v30" stroke="#6b3a1c" stroke-width="7"/><rect x="22" y="54" width="12" height="12" rx="2" fill="#f2bf45" stroke="#9a6a14" stroke-width="2.4"/><rect x="66" y="54" width="12" height="12" rx="2" fill="#f2bf45" stroke="#9a6a14" stroke-width="2.4"/><path d="M42 74h16" stroke="#6b3a1c" stroke-width="4" stroke-linecap="round"/>',
    hareng: '<path d="M50 40v44q0 8 7 8t7-8" fill="none" stroke="#7a4a26" stroke-width="4.600" stroke-linecap="round"/><path d="M8 42Q12 8 50 6q38 2 42 36-7-8-14 0-7-8-14 0-7-8-14 0-7-8-14 0-7-8-14 0-7-8-14 0z" fill="#fbbf24" stroke="#9a6a14" stroke-width="2.600" stroke-linejoin="round"/><path d="M36 40Q34 16 50 6q16 10 14 34" fill="#d6294f" stroke="#9a6a14" stroke-width="2.600"/><g stroke="#3f5a78" stroke-width="2.400" stroke-linejoin="round" fill="#9fb7cf"><path d="M6 66q16-14 32 0l8-7v15l-8-7q-16 13-32-1z"/><path d="M62 82q14-12 26 0l8-6v13l-8-6q-13 11-26-1z"/></g><circle cx="13" cy="65" r="2" fill="#22201d"/><circle cx="69" cy="81" r="2" fill="#22201d"/>',
    cabane: '<path d="M0 82q50-10 100 0v18H0z" fill="#7fb24e"/><path d="M66 18h11v22H66z" fill="#8f8f97" stroke="#5a5a68" stroke-width="2"/><path d="M71 12q-6-6 2-10" stroke="#c4cedb" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M18 46h64v42H18z" fill="#b97a45" stroke="#6b4423" stroke-width="3"/><path d="M18 56h64M18 66h64M18 77h64" stroke="#6b4423" stroke-width="2.600"/><path d="M8 50L50 16l42 34z" fill="#7a4a26" stroke="#4a2c12" stroke-width="3" stroke-linejoin="round"/><path d="M42 88V62h16v26z" fill="#5a3410"/><circle cx="54" cy="76" r="2" fill="#f2bf45"/><rect x="24" y="58" width="12" height="12" fill="#fde9a8" stroke="#4a2c12" stroke-width="2.400"/><rect x="64" y="58" width="12" height="12" fill="#fde9a8" stroke="#4a2c12" stroke-width="2.400"/><path d="M4 92l3-10 3 10M88 94l3-10 3 10" stroke="#d99a1c" stroke-width="2.600" fill="none"/>',
    bougie: '<path d="M6 78l40-10 46 10v12l-46 8-40-8z" fill="#8f3b2a"/><path d="M6 76l40-12v26L6 84z" fill="#fff7dc" stroke="#b9a27a" stroke-width="2.400" stroke-linejoin="round"/><path d="M46 64l46 12v8L46 90z" fill="#fffdf2" stroke="#b9a27a" stroke-width="2.400" stroke-linejoin="round"/><path d="M14 78l24-7M14 82l24-4M54 71l30 7M54 77l30 5" stroke="#93a4b8" stroke-width="2"/><ellipse cx="68" cy="58" rx="20" ry="6" fill="#d9a22e" stroke="#9a6a14" stroke-width="2.600"/><path d="M86 56q10-2 8 6-4 4-10-1" fill="none" stroke="#9a6a14" stroke-width="3.400"/><path d="M61 28h14v28H61z" fill="#fff" stroke="#c4cedb" stroke-width="2.400"/><path d="M68 28v-6" stroke="#3b3b45" stroke-width="2.600"/><path d="M68 4q9 12 0 20-9-8 0-20z" fill="#fbbf24" stroke="#f28c28" stroke-width="2.400"/>',
    baleine: '<path d="M6 60q0-28 34-28 26 0 38 20 4-8 2-16-10 0-12-12 10-2 16 6 4-8 14-8 0 14-12 16 4 24-8 38-10 8-34 8Q6 84 6 60z" fill="#3f6fb5" stroke="#22365c" stroke-width="3" stroke-linejoin="round"/><path d="M7 64q18 10 42 8 10 0 20-4-6 16-26 16Q12 84 7 64z" fill="#dfe9f5"/><path d="M16 70l2 8M26 73l1 9M37 74v10M48 73l-1 10" stroke="#8fa8c8" stroke-width="2.400"/><circle cx="24" cy="54" r="3.600" fill="#22201d"/><path d="M36 30V18M36 18q-2-10-12-8M36 18q2-10 12-8" stroke="#6fb3e8" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M2 92q8-6 16 0t16 0 16 0 16 0 16 0 16 0" stroke="#6fb3e8" stroke-width="4" fill="none"/>',
    jonquille: '<path d="M50 48q4 26 0 50" stroke="#3b9160" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M48 98Q22 82 20 50q22 16 28 48zM52 98q26-14 30-44-24 12-30 44z" fill="#4d9b5d" stroke="#2f6b3d" stroke-width="2"/><g fill="#fde047" stroke="#d9a22e" stroke-width="2.400"><ellipse cx="50" cy="14" rx="9" ry="14"/><ellipse cx="50" cy="14" rx="9" ry="14" transform="rotate(60 50 34)"/><ellipse cx="50" cy="14" rx="9" ry="14" transform="rotate(120 50 34)"/><ellipse cx="50" cy="14" rx="9" ry="14" transform="rotate(180 50 34)"/><ellipse cx="50" cy="14" rx="9" ry="14" transform="rotate(240 50 34)"/><ellipse cx="50" cy="14" rx="9" ry="14" transform="rotate(300 50 34)"/></g><circle cx="50" cy="34" r="14" fill="#f7931e" stroke="#c96a10" stroke-width="3" stroke-dasharray="6 2"/><circle cx="50" cy="34" r="8" fill="#d97a12"/><path d="M47 34h6M50 31v6" stroke="#fde047" stroke-width="2.600"/>',
    fronde: '<g fill="none" stroke="#8a5a34" stroke-width="5" stroke-linecap="round"><path d="M22 90Q20 40 40 24M54 90Q84 50 62 26"/></g><path d="M34 26q16-16 34 0-2 18-17 18T34 26z" fill="#a9713f" stroke="#6b4423" stroke-width="3" stroke-linejoin="round"/><circle cx="51" cy="22" r="11" fill="#93a4b8" stroke="#4b5a70" stroke-width="3"/><path d="M46 17q4-3 8-1" stroke="#e8edf3" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="20" cy="92" r="5" fill="none" stroke="#6b4423" stroke-width="4"/><circle cx="53" cy="92" r="4" fill="#6b4423"/><path d="M74 14l14-8M80 26l16-2M72 4l6-4" stroke="#fbbf24" stroke-width="4" stroke-linecap="round"/>',
    etretat: '<rect x="2" y="6" width="96" height="88" rx="14" fill="#bfe0f5"/><circle cx="82" cy="22" r="8" fill="#fbd35c"/><path d="M2 66h96v14a14 14 0 0 1-14 14H16A14 14 0 0 1 2 80z" fill="#3f8fc0"/><path d="M2 24q22-6 40 2 14 6 18 18 4 14 2 28H50q2-20-10-24-14 0-14 24H2z" fill="#f7f1e3" stroke="#b9a27a" stroke-width="2.600" stroke-linejoin="round"/><path d="M2 20q22-6 40 4 12 6 17 16-6-6-18-9Q20 22 2 30z" fill="#7fb24e"/><path d="M4 42q16-4 32 0M4 54q10-2 20 0" stroke="#d9cbb0" stroke-width="2.400" fill="none"/><path d="M72 74l6-34q3-6 6 0l6 34z" fill="#f7f1e3" stroke="#b9a27a" stroke-width="2.600" stroke-linejoin="round"/><path d="M10 82q6-4 12 0t12 0M56 84q6-4 12 0t12 0" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/>'
  },
  jours: {
    '02-01': {
      femme: { dessin: 'micro', pages: [
        ['La voix d’un ange', 'Renata Tebaldi est née un 1er février, en 1922, à Pesaro, en Italie. Elle apprend d’abord le piano, puis le chant. En 1946, le grand chef Toscanini l’écoute, et s’écrie : c’est la voix d’un ange !'],
        ['De Milan à New York', 'Toscanini l’invite pour la réouverture de la Scala de Milan. Le public est conquis. Pendant des années, elle y chante les grands opéras italiens. Et en 1955, New York l’applaudit à son tour, au Metropolitan.']
      ] },
      homme: { dessin: 'cinema', pages: [
        ['Le roi d’Hollywood', 'Clark Gable est né un 1er février, en 1901, en Amérique. Il travaille dans une usine de pneus, puis dans le pétrole, comme son père. Mais il rêve de théâtre. Hollywood va en faire son roi !'],
        ['Rhett Butler, c’est lui', 'En 1934, on le prête à un autre studio pour New York-Miami. Bonne surprise : il gagne l’Oscar ! Et en 1939, il est Rhett Butler, dans Autant en emporte le vent. Pour tout le monde, il n’y avait que lui.']
      ] },
      jour: { dessin: 'radio', pages: [
        ['1954 : l’abbé Pierre appelle', 'Le 1er février 1954, il fait très froid. À la radio, l’abbé Pierre demande de l’aide pour ceux qui dorment dehors : « Mes amis, au secours ! » Il faut des couvertures, des tentes et des poêles.'],
        ['La France ouvre son cœur', 'Les dons arrivent aussitôt à l’hôtel Rochester, à Paris. Il y en a tellement qu’on les range dans la gare d’Orsay ! Même Charlie Chaplin a donné. On a appelé cela « l’insurrection de la bonté ».']
      ] },
      nature: { dessin: 'noisetier', pages: [
        ['Le noisetier fleurit déjà', 'En plein hiver, de petites guirlandes jaunes pendent aux branches du noisetier : les chatons. Ce sont ses fleurs mâles. Un coup de vent, et leur pollen s’envole comme une poudre d’or.'],
        ['Une fleur minuscule', 'La fleur femelle, elle, se cache. Cherchez au bout d’un bourgeon : un petit plumet rouge, de quelques millimètres. C’est tout ! Il attend le pollen d’un autre noisetier. À la fin de l’été, il y aura des noisettes.']
      ] },
      culture: { dessin: 'portion', pages: [
        ['La Vache qui rit', 'En avril 1921, Léon Bel, fromager dans le Jura, donne à son fromage un drôle de nom : La Vache qui rit. Le dessin est de Benjamin Rabier. Il avait déjà fait rire les soldats, peint sur leurs camions !'],
        ['Pourquoi ces boucles ?', 'Les soldats l’appelaient « la Wachkyrie », pour se moquer des Walkyries. On raconte que les boucles d’oreilles sont une idée de Madame Bel. Regardez-les bien : ce sont des boîtes de Vache qui rit !']
      ] },
      region: { dessin: 'bergamote', pages: [
        ['La bergamote de Nancy', 'C’est un petit carré doré, transparent comme du verre. La bergamote de Nancy a le goût d’un agrume, cousin du citron. Un confiseur de la ville en a fixé la recette vers 1850.'],
        ['Une goutte de parfum', 'Du sucre cuit à 150 degrés, quelques gouttes d’essence de bergamote, et on coupe en carrés. Le duc Stanislas aimait déjà ce parfum, un siècle plus tôt. On la vend souvent dans une jolie boîte en métal.']
      ] }
    },
    '02-02': {
      femme: { dessin: 'tele', pages: [
        ['Farrah et ses drôles de dames', 'Farrah Fawcett est née un 2 février, en 1947, au Texas. En 1976, elle devient l’une des Drôles de dames, à la télévision. Une seule saison a suffi : le monde entier voulait ses cheveux !'],
        ['Douze millions d’affiches', 'Sa photo en maillot rouge s’est vendue à plus de 12 millions d’affiches. Le maillot était à elle. Et la couverture, derrière ? Celle des sièges de voiture du photographe ! Elle aimait aussi peindre et sculpter.']
      ] },
      homme: { dessin: 'saxo', pages: [
        ['Stan Getz et son saxophone', 'Stan Getz est né un 2 février, en 1927, à Philadelphie. À 13 ans, son père lui offre un saxophone. Il en joue huit heures par jour ! À 16 ans, il est déjà dans un grand orchestre de jazz.'],
        ['La fille d’Ipanema', 'Dans les années soixante, il enregistre avec des Brésiliens. Astrud, la femme du guitariste, n’est pas chanteuse de métier. Elle chante pourtant La Fille d’Ipanema. En 1965, c’est le disque de l’année !']
      ] },
      jour: { dessin: 'crepe', pages: [
        ['La Chandeleur et ses crêpes', 'Le 2 février, c’est la Chandeleur, quarante jours après Noël. Son nom vient des chandelles, que l’on portait en procession. Et les crêpes ? Rondes et dorées, elles rappellent le soleil qui revient.'],
        ['Une pièce d’or dans la main', 'La tradition dit de faire sauter la première crêpe de la main droite, avec une pièce d’or dans la main gauche. Si elle retombe bien dans la poêle, l’année sera bonne ! Vous les aimez au sucre, ou à la confiture ?']
      ] },
      nature: { dessin: 'marmotte', pages: [
        ['La marmotte dort encore', 'Pendant six mois, la marmotte ne mange rien. Au fond du terrier, son cœur bat presque dix fois moins vite, et son corps devient tout froid. Elle vit au ralenti, sur ses réserves de l’été.'],
        ['Toute la famille au lit', 'Elles dorment en famille, parfois à quinze ! Avant l’hiver, elles bouchent l’entrée avec de la terre et de la paille. Au printemps, tout le monde sort. Et si un promeneur approche, l’une d’elles siffle.']
      ] },
      culture: { dessin: 'ruisseau', pages: [
        ['L’Eau vive, de Guy Béart', '« Ma petite est comme l’eau… » En 1958, Guy Béart écrit cette chanson pour un film, L’Eau vive, imaginé par Jean Giono. Le film a été un peu oublié. La chanson, jamais !'],
        ['Une berceuse pour tous', 'L’histoire se passe en Provence, au temps du grand barrage de Serre-Ponçon. Une jeune fille, Hortense, y est aussi libre que la rivière. La chanson est si douce qu’elle est devenue une berceuse.']
      ] },
      region: { dessin: 'drakkar', pages: [
        ['La tapisserie de Bayeux', 'Presque mille ans, et 70 mètres de long ! La tapisserie de Bayeux raconte comment Guillaume, duc de Normandie, est devenu roi d’Angleterre, en 1066. Une vraie bande dessinée !'],
        ['Ce n’est pas une tapisserie', 'Surprise : c’est une broderie, faite avec des laines de couleur sur une toile de lin. On y voit des bateaux qui traversent la Manche. Et dans le ciel, une étoile avec une queue : la comète de Halley !']
      ] }
    },
    '02-03': {
      femme: { dessin: 'stethoscope', pages: [
        ['Elle voulait être médecin', 'Elizabeth Blackwell est née un 3 février, en 1821, en Angleterre. Installée en Amérique, elle veut devenir médecin. Les écoles refusent, l’une après l’autre. Une seule va lui dire oui.'],
        ['Élue par les étudiants', 'Là, on fait voter les étudiants, qui croient à une blague. Ils disent tous oui ! En 1849, elle est la première femme diplômée de médecine en Amérique. Plus tard, elle ouvre un hôpital, tenu par des femmes.']
      ] },
      homme: { dessin: 'chevalet', pages: [
        ['Norman Rockwell', 'Norman Rockwell est né un 3 février, en 1894, à New York. Ce peintre a raconté l’Amérique de tous les jours : une visite chez le docteur, une dinde sur la table, des enfants qui courent.'],
        ['322 couvertures', 'À 22 ans, il dessine sa première couverture pour un grand magazine, le Saturday Evening Post. Il en fera 322 ! Les Américains attendaient chaque nouvelle image, comme on attend une histoire.']
      ] },
      jour: { dessin: 'sonde', pages: [
        ['1966 : la Lune en photo', 'Le 3 février 1966, une machine russe, Luna 9, se pose en douceur sur la Lune. C’est la première fois ! Elle rebondit, enveloppée dans de gros ballons, puis s’ouvre comme une fleur, avec quatre pétales.'],
        ['Une photo reçue par fax', 'En Angleterre, des savants captent ses signaux. Tiens, on dirait les photos des journaux ! Un quotidien leur apporte vite son appareil. Et l’image sort : le sol de la Lune, avec ses cailloux.']
      ] },
      nature: { dessin: 'crocus', pages: [
        ['Le crocus perce la neige', 'Il mesure quelques centimètres, et pourtant il n’a peur de rien. Dès février, le crocus sort de terre, parfois au milieu de la neige. Violet, blanc ou jaune, il annonce le printemps.'],
        ['Une fleur baromètre', 'Au soleil, il s’ouvre en grand, et les premières abeilles accourent. Le soir, ou quand le ciel est gris, il se referme. Un de ses cousins fleurit en automne, et donne une épice précieuse : le safran.']
      ] },
      culture: { dessin: 'cowboy', pages: [
        ['Lucky Luke', 'Il tire plus vite que son ombre ! Lucky Luke est né en 1946, dans le journal Spirou, sous le crayon du Belge Morris. En 1955, René Goscinny vient écrire les histoires. C’est l’âge d’or.'],
        ['Un brin d’herbe aux lèvres', 'Son cheval, Jolly Jumper, est le plus malin du monde : il joue même aux échecs. En 1983, Lucky Luke troque sa cigarette contre un brin d’herbe. L’Organisation mondiale de la santé l’a félicité !']
      ] },
      region: { dessin: 'guignol', pages: [
        ['Guignol est lyonnais', 'À Lyon, Laurent Mourguet, ouvrier de la soie sans travail, se fait arracheur de dents. Pour attirer les clients, il montre des marionnettes. Elles ont plus de succès que lui ! Alors, il change de métier.'],
        ['Et Gnafron, et Madelon', 'Vers 1808, il crée Guignol, le Lyonnais malin qui se bat contre les injustices. Autour de lui, sa femme Madelon, son ami Gnafron au nez rouge, et le gendarme. Gare au bâton !']
      ] }
    },
    '02-04': {
      femme: { dessin: 'bus', pages: [
        ['Rosa Parks reste assise', 'Rosa Parks est née un 4 février, en 1913, en Alabama, en Amérique. Elle est couturière. Le 1er décembre 1955, dans le bus, on lui ordonne de laisser sa place à un Blanc. Elle dit non.'],
        ['Un an sans prendre le bus', 'Autour d’elle, les Noirs de la ville ne montent plus dans les bus. Ils marchent, pendant plus d’un an. Et ils gagnent : chacun peut enfin s’asseoir où il veut ! Aujourd’hui, sa statue est au Capitole, à Washington.']
      ] },
      homme: { dessin: 'oiseaucage', pages: [
        ['Jacques Prévert', 'Jacques Prévert est né un 4 février, en 1900, à Neuilly. Il quitte l’école après le certificat d’études, et travaille au Bon Marché. Plus tard, tous les écoliers de France apprendront ses poèmes !'],
        ['« T’as d’beaux yeux, tu sais »', 'C’est lui qui a écrit Quai des brumes, et Les Enfants du paradis. Son livre Paroles, en 1946, se lit partout. Et ses mots sont devenus des chansons, comme Les Feuilles mortes, d’Yves Montand.']
      ] },
      jour: { dessin: 'smartphone', pages: [
        ['2004 : Facebook est né', 'Le 4 février 2004, Mark Zuckerberg, un étudiant américain, lance un site avec ses camarades de chambre. C’est un annuaire avec des photos, pour se retrouver. En un jour, plus de 1 000 s’inscrivent.'],
        ['Un million, puis un milliard', 'À la fin de l’année, ils sont déjà un million. Huit ans plus tard, un milliard ! Des amis perdus de vue s’y sont retrouvés, et bien des cousins aussi. Avez-vous déjà retrouvé quelqu’un, après des années ?']
      ] },
      nature: { dessin: 'moineau', pages: [
        ['Le moineau, notre voisin', 'Il vit là où nous vivons : à la ville, à la ferme, sur les terrasses des cafés. Le moineau fait son nid dans un trou de mur, ou sous une tuile, avec de la paille, de la ficelle ou du papier.'],
        ['Monsieur porte une bavette', 'Le mâle se reconnaît à sa bavette noire. Madame est toute brune. Ils aiment vivre en bande, et bavardent sans arrêt. Pour les petits, les parents attrapent des insectes. Les grands, eux, adorent les miettes !']
      ] },
      culture: { dessin: 'houlahop', pages: [
        ['Le hula hoop', 'En Australie, des enfants font tourner un cerceau de bois autour de leur taille. Deux Américains trouvent l’idée très bonne. En 1958, ils en font un en plastique, léger et coloré : le hula hoop !'],
        ['25 millions de cerceaux', 'En quelques mois, il s’en vend 25 millions ! Les parents s’y mettent aussi. Le nom vient du hula, la danse d’Hawaï, où l’on balance les hanches. Et vous, vous saviez le faire tourner ?']
      ] },
      region: { dessin: 'comte', pages: [
        ['Jura : le comté', 'Il faut le lait d’une vingtaine de vaches pour une seule meule de comté : plus de 400 litres ! Elle pèse 40 kilos. On la fabrique dans une petite fromagerie de village, la fruitière.'],
        ['Il vieillit très bien', 'Le comté reste au moins quatre mois en cave, et parfois deux ans. Aucun n’a tout à fait le même goût : tout dépend de l’herbe, de la saison et du fromager. Certains rappellent la noisette, d’autres les fruits.']
      ] }
    },
    '02-05': {
      femme: { dessin: 'cinema', pages: [
        ['Charlotte Rampling', 'Charlotte Rampling est née un 5 février, en 1946, en Angleterre. Son père, coureur, avait gagné une médaille d’or aux Jeux olympiques. Elle, elle va courir les plateaux de cinéma !'],
        ['Trois pays, trois langues', 'Elle tourne en anglais, en français et en italien, avec Luchino Visconti ou Woody Allen. La France l’a adoptée : elle a reçu un César d’honneur, et la Légion d’honneur. On connaît son regard entre mille.']
      ] },
      homme: { dessin: 'rouage', pages: [
        ['André Citroën', 'André Citroën est né un 5 février, en 1878, à Paris. En 1900, en voyage en Pologne, il découvre des engrenages taillés en V. Il achète l’idée. Ces deux V sont toujours le signe de ses voitures !'],
        ['Son nom sur la tour Eiffel', 'Sa première voiture sort en 1919, quai de Javel. Et en 1925, il écrit son nom sur la tour Eiffel, avec plus de 200 000 ampoules ! Chaque lettre faisait trente mètres. On n’avait jamais vu cela.']
      ] },
      jour: { dessin: 'pignons', pages: [
        ['1936 : Les Temps modernes', 'Le 5 février 1936, New York découvre Les Temps modernes, de Charlie Chaplin. Charlot travaille à l’usine. Il serre des boulons, de plus en plus vite, et finit avalé par la machine. La salle éclate de rire !'],
        ['Charlot se met à chanter', 'Jusque-là, on n’avait jamais entendu Charlot. Dans ce film, il chante ! Mais il a perdu les paroles. Alors il invente : un peu d’italien, un peu de français, et beaucoup de gestes. On comprend tout.']
      ] },
      nature: { dessin: 'cerf', pages: [
        ['Le cerf perd ses bois', 'À la fin de l’hiver, le cerf perd ses deux grands bois. Rien de grave ! D’autres repoussent aussitôt. Les promeneurs ont parfois la chance d’en trouver un, au pied d’un arbre.'],
        ['Du velours sur la tête', 'En poussant, les bois sont couverts d’une peau très douce : le velours. L’été, il sèche, et le cerf le gratte contre les arbres. Il est prêt pour l’automne, quand son brame résonne dans la forêt.']
      ] },
      culture: { dessin: 'bic', pages: [
        ['Le stylo Bic', 'En décembre 1950, Marcel Bich lance un petit stylo à bille transparent : le Bic. Fini, l’encrier et les taches ! Son nom, il l’a trouvé facilement : c’est le sien, sans le « h ».'],
        ['Cent milliards de stylos', 'Il a six côtés, comme un crayon, pour bien tenir dans la main et ne pas rouler. En 2006, on a vendu le cent milliardième ! Il est même exposé au musée d’Art moderne de New York.']
      ] },
      region: { dessin: 'chateau', pages: [
        ['Aude : Carcassonne', 'Trois kilomètres de remparts et 52 tours : la cité de Carcassonne a l’air sortie d’un conte. L’architecte Viollet-le-Duc l’a sauvée, et lui a rendu ses toits pointus.'],
        ['La ruse de Dame Carcas', 'On raconte que Charlemagne l’assiégeait depuis cinq ans. Dame Carcas fit manger le dernier sac de blé au dernier cochon, et le lança par-dessus le mur. « Ils ont encore tout cela ? » Et l’empereur s’en alla !']
      ] }
    },
    '02-06': {
      femme: { dessin: 'empreintes', pages: [
        ['Mary et les premiers pas', 'Mary Leakey est née un 6 février, en 1913, à Londres. Enfant, elle visite des grottes en France, et se passionne pour la préhistoire. Très douée en dessin, elle est engagée sur les fouilles.'],
        ['Des pas dans la cendre', 'En Tanzanie, son équipe trouve des traces de pas dans la cendre d’un volcan. Elles ont plus de trois millions d’années ! Nos lointains ancêtres marchaient déjà debout, côte à côte, comme nous.']
      ] },
      homme: { dessin: 'cinema', pages: [
        ['François Truffaut', 'François Truffaut est né un 6 février, en 1932, à Paris. Enfant, il se glisse dans les cinémas sans payer, et voit des centaines de films. Il en a fait son métier, et l’un des plus beaux.'],
        ['De Cannes à Hollywood', 'En 1959, Les Quatre Cents Coups, qui ressemble à son enfance, est primé à Cannes. La Nuit américaine gagne un Oscar, et Le Dernier Métro dix César. Spielberg, qui l’admirait, l’a même fait jouer dans un film !']
      ] },
      jour: { dessin: 'golf', pages: [
        ['1971 : du golf sur la Lune', 'Le 6 février 1971, l’astronaute Alan Shepard sort deux balles de golf. Il a apporté la tête d’un vrai club, qu’il fixe sur un outil à ramasser les cailloux. Et il joue… sur la Lune !'],
        ['« Des kilomètres ! »', 'Sa combinaison est si raide qu’il frappe d’une seule main. À la deuxième balle, il s’écrie qu’elle part à des kilomètres ! On a mesuré depuis, sur les photos : une quarantaine de mètres. Joli coup quand même.']
      ] },
      nature: { dessin: 'manchot', pages: [
        ['Le papa manchot', 'En Antarctique, le manchot empereur pond en plein hiver. C’est le père qui couve. Il garde l’œuf posé sur ses pattes, bien au chaud sous un pli de peau, pendant deux mois, sans rien manger.'],
        ['Chacun son tour au milieu', 'Pour se tenir chaud, ils se serrent par centaines. Ceux du bord rentrent peu à peu au milieu, et chacun a sa part de chaleur. En mer, ce champion peut plonger à plus de 500 mètres !']
      ] },
      culture: { dessin: 'cartable', pages: [
        ['Le Petit Nicolas', 'En 1955, Sempé dessine un petit garçon pour un journal belge. Il demande de l’aide à son ami René Goscinny. Leur Petit Nicolas devient célèbre en 1959, dans le journal Sud Ouest Dimanche.'],
        ['Les copains d’abord', 'Il y a Alceste, qui mange tout le temps, Agnan, le premier de la classe, et Clotaire, au fond avec le bonnet d’âne. Goscinny écrit, Sempé dessine. Les parents rient autant que les enfants !']
      ] },
      region: { dessin: 'hareng', pages: [
        ['Le carnaval de Dunkerque', 'Autrefois, avant de partir pêcher en Islande, les marins de Dunkerque faisaient une grande fête. C’est devenu un carnaval ! On se déguise, on chante, et on suit les musiciens dans les rues.'],
        ['Des harengs par la fenêtre', 'Du balcon de la mairie, on lance des harengs fumés à la foule, ravie. Chacun a son grand chapeau et son parapluie, tout décoré. Bien utile pour retrouver ses amis dans la foule !']
      ] }
    },
    '02-07': {
      femme: { dessin: 'cabane', pages: [
        ['La petite maison, la vraie', 'Laura Ingalls Wilder est née un 7 février, en 1867, en Amérique, près de grands bois. Sa famille vit dans une cabane en rondins. Plus tard, elle devient institutrice, puis fermière.'],
        ['Écrivain à 65 ans', 'À 65 ans, elle publie son premier livre, avec ses souvenirs d’enfance. Sa fille Rose l’aide. C’est un triomphe ! La télévision en a tiré La Petite Maison dans la prairie. Il n’est jamais trop tard.']
      ] },
      homme: { dessin: 'bougie', pages: [
        ['Charles Dickens', 'Charles Dickens est né un 7 février, en 1812, à Portsmouth, en Angleterre. Enfant, il doit travailler dans une fabrique de cirage. Il n’a rien oublié : on lui doit Oliver Twist et David Copperfield.'],
        ['La suite au prochain numéro', 'Ses romans paraissaient en morceaux, dans les journaux. Il coupait toujours au bon moment ! Il les lisait aussi sur scène, devant un public ravi. Et à la maison, il avait un corbeau, nommé Grip.']
      ] },
      jour: { dessin: 'baleine', pages: [
        ['1940 : Pinocchio au cinéma', 'Le 7 février 1940, à New York, on découvre Pinocchio, le nouveau dessin animé de Walt Disney. Un pantin de bois, un nez qui s’allonge, une baleine immense : les enfants sont émerveillés.'],
        ['Le grillon et la chanson', 'Au début, Pinocchio était trop naïf. Disney lui a donc trouvé un ami plein de bon sens : Jiminy Cricket. C’est lui qui chante « Quand on prie la bonne étoile ». La chanson a gagné l’Oscar !']
      ] },
      nature: { dessin: 'jonquille', pages: [
        ['La jonquille, petit soleil', 'Une petite trompette jaune au milieu de six pétales : voilà la jonquille. Elle pousse toute seule dans les prés et les bois, à la fin de l’hiver. On l’appelle aussi le narcisse jaune.'],
        ['Tout a commencé à moto', 'En 1934, des motards de Gérardmer, dans les Vosges, rentrent de promenade, leurs motos couvertes de jonquilles. L’idée plaît ! Depuis, la ville fait défiler des chars géants, décorés de millions de fleurs.']
      ] },
      culture: { dessin: 'fronde', pages: [
        ['Thierry la Fronde', 'En novembre 1963, un jeune seigneur arrive à la télévision. Trahi par son intendant, il perd son château, se cache dans la forêt et défend les pauvres gens. Son arme ? Une simple fronde !'],
        ['Le héros de toute la France', 'Jean-Claude Drouot joue Thierry. À ses côtés, la jolie Isabelle et ses fidèles compagnons de la forêt. L’aventure a duré trois ans et 52 épisodes, jusqu’au Canada ! Dans les cours d’école, chacun voulait être Thierry !']
      ] },
      region: { dessin: 'etretat', pages: [
        ['Normandie : Étretat', 'À Étretat, la mer a sculpté la falaise : trois grandes arches de craie blanche, et une aiguille, toute droite dans l’eau. Claude Monet l’a peinte encore et encore, à toutes les heures du jour.'],
        ['Le secret d’Arsène Lupin', 'Et si l’aiguille était creuse ? L’écrivain Maurice Leblanc y a caché le trésor des rois de France, dans une aventure d’Arsène Lupin. Sa maison, à Étretat, se visite. Le trésor, lui, est toujours bien caché !']
      ] }
    }
  }
};
