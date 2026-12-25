/*
 * « Journal du jour » : les histoires de septembre, par date (mois-jour). Écrites avec nos mots, faits vérifiés sur deux sites
 * (liens dans android/journal-sources-09.md, règles dans android/journal-mode-d-emploi.md).
 */
(window.PapoteJournalMois = window.PapoteJournalMois || {})['09'] = {
  // Dessins propres à ce mois (100 × 100), en plus de ceux de loisirs-journal.js.
  dessins: {
    paquebot: '<rect x="2" y="4" width="96" height="92" rx="14" fill="#1d3a66"/><path d="M2 78q24-8 48-2t48-4v10a14 14 0 0 1-14 14H16A14 14 0 0 1 2 82z" fill="#6f7f96"/><path d="M10 56h80l-9 22H22z" fill="#3b3b45" stroke="#0f2140" stroke-width="3" stroke-linejoin="round"/><path d="M22 46h58v10H22z" fill="#e8edf3"/><g fill="#d99a3c" stroke="#7a4a00" stroke-width="2"><path d="M28 28h9v18h-9zM42 28h9v18h-9zM56 28h9v18h-9zM70 28h8v18h-8z"/></g><g fill="#fbd35c"><circle cx="26" cy="64" r="2.4"/><circle cx="38" cy="64" r="2.4"/><circle cx="50" cy="64" r="2.4"/><circle cx="62" cy="64" r="2.4"/><circle cx="74" cy="64" r="2.4"/></g><path d="M50 4L20 28M50 4l30 24" stroke="#fff3c4" stroke-width="3" opacity=".7"/><rect x="42" y="4" width="16" height="9" rx="3" fill="#fbbf24"/>',
    jungle: '<rect x="2" y="4" width="96" height="92" rx="14" fill="#cfeccb"/><path d="M8 96V30Q8 12 22 8M92 96V34Q94 14 78 8" stroke="#7a4a26" stroke-width="9" fill="none"/><path d="M2 6h96v14q-10 10-18 2-10 12-20 2-10 12-22 0-10 10-18 0-8 6-18-2z" fill="#3b9160"/><path d="M62 18Q52 40 46 62" stroke="#5f8a3a" stroke-width="5" fill="none"/><circle cx="42" cy="50" r="8" fill="#a9713f"/><path d="M42 58l-4 18M48 40l-6 18M38 76l-12 6M38 76l6 12" stroke="#a9713f" stroke-width="7" stroke-linecap="round"/><path d="M34 70h12l-2 9H33z" fill="#6b4423"/><path d="M34 46q4-10 14-4" stroke="#22201d" stroke-width="5" fill="none"/><path d="M2 96q20-16 40-6 22-14 56 6z" fill="#3b9160"/>',
    martinpecheur: '<path d="M2 84h96" stroke="#4a8fd0" stroke-width="6" stroke-linecap="round"/><path d="M4 66q40-8 88-2" stroke="#8a5a34" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M40 62q-18-6-14-30 6-18 26-14 16 6 12 26-6 20-24 18z" fill="#f28c38"/><path d="M26 20q12-14 30-6 8 6 6 14-14-6-24 2-2 22-10 34-14-20-2-44z" fill="#1f86c9"/><path d="M60 26L96 34 60 36z" fill="#22365c"/><circle cx="54" cy="26" r="4" fill="#22201d"/><path d="M38 32q8 0 6 9-8 1-8-3z" fill="#fff"/><path d="M28 62l-8 14 12-10z" fill="#1f86c9"/><path d="M42 62v6M50 60v6" stroke="#d6294f" stroke-width="4"/>',
    moules: '<path d="M8 46h84l-8 40q-2 8-10 8H26q-8 0-10-8z" fill="#22365c" stroke="#0f2140" stroke-width="3"/><path d="M4 52h12M84 52h12" stroke="#0f2140" stroke-width="7" stroke-linecap="round"/><g fill="#3b3b5c" stroke="#1b1b30" stroke-width="2"><path d="M14 46q0-22 20-24 4 16-6 24zM36 46q-2-26 14-32 14 12 8 32zM64 46q-6-18 8-26 18 8 14 26z"/></g><g fill="#f7a13d"><ellipse cx="29" cy="37" rx="6" ry="8" transform="rotate(25 29 37)"/><ellipse cx="48" cy="33" rx="6" ry="10"/><ellipse cx="75" cy="36" rx="6" ry="8" transform="rotate(-20 75 36)"/></g><path d="M22 62h56" stroke="#8fa8d6" stroke-width="4" stroke-linecap="round"/>',
    colombe: '<path d="M18 52q-6-22 14-40 10 14 14 26 10-14 28-12-2 6 0 10l12 4-12 6q-4 26-32 26-14 0-28 14 0-22 4-34z" fill="#fff" stroke="#6b8fb8" stroke-width="4" stroke-linejoin="round"/><circle cx="66" cy="34" r="3" fill="#22201d"/><path d="M84 40q6 8 2 20" stroke="#3b9160" stroke-width="4" fill="none" stroke-linecap="round"/><g fill="#4d9b6a"><ellipse cx="92" cy="50" rx="4" ry="8" transform="rotate(-30 92 50)"/><ellipse cx="80" cy="54" rx="4" ry="8" transform="rotate(30 80 54)"/><ellipse cx="86" cy="66" rx="4" ry="8"/></g>',
    mure: '<path d="M6 22q40-18 88 0" stroke="#7b3f5c" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M22 16l-3-9M50 12l2-9M76 16l5-8" stroke="#7b3f5c" stroke-width="4" stroke-linecap="round"/><path d="M34 14v18M70 14v14" stroke="#5f8a3a" stroke-width="4"/><path d="M20 34l14-6 14 6-7 6H27zM58 30l12-5 12 5-6 6H64z" fill="#4d9b6a"/><g fill="#3a1f4d" stroke="#1f0f2c" stroke-width="1.600"><circle cx="24" cy="46" r="8"/><circle cx="37" cy="43" r="8"/><circle cx="47" cy="50" r="8"/><circle cx="26" cy="60" r="8"/><circle cx="39" cy="58" r="8"/><circle cx="46" cy="66" r="8"/><circle cx="32" cy="72" r="8"/><circle cx="41" cy="80" r="7"/></g><g fill="#d6294f" stroke="#8c1230" stroke-width="1.600"><circle cx="64" cy="40" r="6"/><circle cx="75" cy="39" r="6"/><circle cx="66" cy="51" r="6"/><circle cx="77" cy="50" r="6"/><circle cx="71" cy="61" r="6"/></g><g fill="#fff" opacity=".7"><circle cx="35" cy="41" r="2"/><circle cx="24" cy="58" r="2"/><circle cx="37" cy="56" r="2"/></g>',
    porteplume: '<path d="M10 70h50v18q0 6-6 6H16q-6 0-6-6z" fill="#fff" stroke="#8fa0b5" stroke-width="4"/><ellipse cx="35" cy="70" rx="25" ry="7" fill="#6d28d9" stroke="#8fa0b5" stroke-width="4"/><path d="M92 6L60 46" stroke="#e2542f" stroke-width="9" stroke-linecap="round"/><path d="M64 38l8 7-22 24q-4-4 0-14z" fill="#c4cedb" stroke="#4b5563" stroke-width="2.600" stroke-linejoin="round"/><path d="M50 68l9-13" stroke="#4b5563" stroke-width="2"/><path d="M66 84q6-14 12 0t14-4" stroke="#6d28d9" stroke-width="4" fill="none" stroke-linecap="round"/>',
    sombrero: '<ellipse cx="50" cy="66" rx="46" ry="16" fill="#d99a3c" stroke="#7a4a00" stroke-width="3"/><path d="M4 66q10 12 46 12t46-12" stroke="#d6294f" stroke-width="5" fill="none"/><path d="M28 64q2-46 22-46t22 46q-22 10-44 0z" fill="#f2bf45" stroke="#7a4a00" stroke-width="3"/><path d="M28 56q22 10 44 0v8q-22 10-44 0z" fill="#3b9160"/><path d="M34 62l6-5 6 6 6-6 6 6 6-5" stroke="#fff" stroke-width="3" fill="none"/>',
    temple: '<path d="M6 30L50 6l44 24z" fill="#f6ead2" stroke="#a88a5a" stroke-width="3" stroke-linejoin="round"/><path d="M8 32h84v8H8zM6 84h88v10H6z" fill="#e8d5ad" stroke="#a88a5a" stroke-width="3"/><g fill="#fff7e2" stroke="#a88a5a" stroke-width="3"><path d="M16 40h12v44H16zM36 40h12v44H36zM56 40h12v44H56zM76 40h10v44H76z"/></g><circle cx="50" cy="21" r="5" fill="#4a8fd0"/>',
    panneaux: '<path d="M50 40v56" stroke="#6b7a90" stroke-width="7" stroke-linecap="round"/><circle cx="50" cy="32" r="28" fill="#2f5fa8" stroke="#fff" stroke-width="4"/><circle cx="50" cy="32" r="30" fill="none" stroke="#22365c" stroke-width="2"/><path d="M34 44q0-16 16-16h8V18l16 14-16 14V36h-6q-8 0-8 10z" fill="#fff"/><rect x="4" y="74" width="34" height="14" rx="5" fill="#fbbf24" stroke="#7a4a00" stroke-width="3"/><circle cx="13" cy="90" r="5" fill="#22201d"/><circle cx="30" cy="90" r="5" fill="#22201d"/><path d="M62 90h32" stroke="#6b7a90" stroke-width="5" stroke-dasharray="8 6"/>',
    monarque: '<path d="M48 50Q30 8 8 14q-4 26 26 38-22 4-16 26 18 6 30-22zM52 50q18-42 40-36 4 26-26 38 22 4 16 26-18 6-30-22z" fill="#f28c28" stroke="#22201d" stroke-width="5" stroke-linejoin="round"/><path d="M46 48L16 24M46 52L24 70M54 48l30-24M54 52l22 18M44 42L30 20M56 42l14-22" stroke="#22201d" stroke-width="3"/><g fill="#fff"><circle cx="12" cy="20" r="2"/><circle cx="14" cy="32" r="2"/><circle cx="22" cy="78" r="2"/><circle cx="88" cy="20" r="2"/><circle cx="86" cy="32" r="2"/><circle cx="78" cy="78" r="2"/></g><ellipse cx="50" cy="54" rx="4" ry="20" fill="#22201d"/><path d="M49 36L40 20M51 36l9-16" stroke="#22201d" stroke-width="3" stroke-linecap="round"/>',
    petiteauto: '<path d="M6 82h88l-6 12H12z" fill="#fbd35c" stroke="#b9801a" stroke-width="3"/><path d="M8 62q2-14 18-16l12-16q2-4 8-4h20q6 0 8 6l6 14q12 2 12 16v8H8z" fill="#d6294f" stroke="#7b1f35" stroke-width="3" stroke-linejoin="round"/><path d="M32 46l9-13h10v13zM56 33h11l6 13H56z" fill="#dff1fb" stroke="#7b1f35" stroke-width="2"/><circle cx="27" cy="70" r="10" fill="#22201d"/><circle cx="73" cy="70" r="10" fill="#22201d"/><circle cx="27" cy="70" r="4" fill="#e8edf3"/><circle cx="73" cy="70" r="4" fill="#e8edf3"/><circle cx="12" cy="58" r="3" fill="#fff3c4"/>',
    mirabelle: '<path d="M10 20q34-14 80 0" stroke="#8a5a34" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M30 16v20M54 14v26M76 16v18" stroke="#5f8a3a" stroke-width="3"/><path d="M58 16q14-14 30-4-10 14-30 4zM12 20q0 18 14 22 4-16-14-22z" fill="#4d9b6a"/><g stroke="#c98a1c" stroke-width="3"><circle cx="30" cy="52" r="17" fill="#f7c22e"/><circle cx="56" cy="62" r="18" fill="#fbd04a"/><circle cx="78" cy="48" r="15" fill="#f2b01e"/></g><path d="M30 36q-6 14 0 30M56 44q-6 16 0 34" stroke="#c98a1c" stroke-width="2" fill="none"/><g fill="#e2742f" opacity=".7"><circle cx="38" cy="58" r="2"/><circle cx="64" cy="66" r="2"/><circle cx="67" cy="58" r="2"/><circle cx="84" cy="52" r="2"/></g>',
    loupe: '<circle cx="42" cy="42" r="30" fill="#dff1fb" stroke="#2f5fa8" stroke-width="8"/><path d="M64 64l26 26" stroke="#22365c" stroke-width="12" stroke-linecap="round"/><path d="M28 34h28M28 44h20M28 54h24" stroke="#6b7a90" stroke-width="4" stroke-linecap="round"/><path d="M22 34q4-10 14-14" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/>',
    mante: '<path d="M4 92q40-10 92 0" stroke="#8a5a34" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M16 76Q30 70 52 40l8 6Q44 80 18 84z" fill="#6fae3d" stroke="#3f6f1f" stroke-width="3" stroke-linejoin="round"/><path d="M56 44L66 24" stroke="#6fae3d" stroke-width="9" stroke-linecap="round"/><path d="M56 20l12-8 12 8-10 12z" fill="#7fc24a" stroke="#3f6f1f" stroke-width="3" stroke-linejoin="round"/><circle cx="58" cy="18" r="4" fill="#22201d"/><circle cx="78" cy="18" r="4" fill="#22201d"/><path d="M66 12L58 2M72 12l8-10" stroke="#3f6f1f" stroke-width="2.400"/><path d="M62 38l18 8 4-20M62 34l22 6 8-18" stroke="#4d8a2a" stroke-width="5" fill="none" stroke-linejoin="round" stroke-linecap="round"/><path d="M44 62l12 28M36 70l-4 20M50 56l22 30" stroke="#4d8a2a" stroke-width="3.400"/>',
    bonpoint: '<rect x="10" y="12" width="58" height="40" rx="4" fill="#fff3c4" stroke="#b9801a" stroke-width="3" transform="rotate(-8 39 32)"/><rect x="28" y="44" width="62" height="42" rx="4" fill="#fff" stroke="#2f5fa8" stroke-width="3" transform="rotate(5 59 65)"/><text x="60" y="64" text-anchor="middle" font-family="Bricolage Grotesque" font-weight="800" font-size="13" fill="#d6294f" transform="rotate(5 59 65)">BON</text><text x="60" y="78" text-anchor="middle" font-family="Bricolage Grotesque" font-weight="800" font-size="13" fill="#d6294f" transform="rotate(5 59 65)">POINT</text><path d="M38 20l4 8 9 1-6 6 2 9-9-4-8 4 1-9-6-6 9-1z" fill="#fbbf24"/>',
    pontavignon: '<rect x="2" y="4" width="96" height="92" rx="14" fill="#d8ecfa"/><path d="M2 70h96v12a14 14 0 0 1-14 14H16A14 14 0 0 1 2 82z" fill="#4a8fd0"/><path d="M2 46h74v10l-3 16H64q-2-16-12-16T40 74H32q-2-18-12-18T8 74H2z" fill="#ecd9ae" stroke="#a88a5a" stroke-width="3" stroke-linejoin="round"/><path d="M28 46V26l9-9 9 9v20z" fill="#f6ead2" stroke="#a88a5a" stroke-width="3"/><path d="M34 46V34q3-5 6 0v12z" fill="#8a6a3c"/><path d="M12 84q8-5 16 0t16 0M56 88q8-5 16 0t16 0" stroke="#fff" stroke-width="3" fill="none"/><path d="M80 70q8-10 18-8v10H78z" fill="#7fb24e"/>',
    voyageur: '<rect x="2" y="2" width="96" height="96" rx="14" fill="#141d3a"/><g fill="#fff"><circle cx="14" cy="20" r="2"/><circle cx="84" cy="14" r="2"/><circle cx="90" cy="60" r="2"/><circle cx="20" cy="84" r="2"/><circle cx="66" cy="90" r="1.600"/></g><path d="M50 50L92 34M50 52L10 72" stroke="#c4cedb" stroke-width="4"/><path d="M28 24q22-14 44 0-8 16-22 16T28 24z" fill="#fff" stroke="#8fa0b5" stroke-width="3"/><path d="M50 26V12" stroke="#c4cedb" stroke-width="3"/><rect x="38" y="42" width="24" height="18" rx="4" fill="#6b7a90" stroke="#c4cedb" stroke-width="2"/><circle cx="50" cy="74" r="14" fill="#fbbf24" stroke="#b87908" stroke-width="3"/><circle cx="50" cy="74" r="8" fill="none" stroke="#b87908" stroke-width="1.600"/><circle cx="50" cy="74" r="3" fill="#b87908"/>',
    casseroleciel: '<rect x="2" y="2" width="96" height="96" rx="14" fill="#1b2650"/><path d="M8 30l16 8 14 8 14 12 4 20 26-2 4-22-34 4" stroke="#8fb0e0" stroke-width="2.600" fill="none"/><path d="M82 76l4-22 6-44" stroke="#fbd35c" stroke-width="2" stroke-dasharray="3 4" fill="none"/><g fill="#fff"><circle cx="8" cy="30" r="4"/><circle cx="24" cy="38" r="4"/><circle cx="38" cy="46" r="4"/><circle cx="52" cy="58" r="4"/><circle cx="56" cy="78" r="4"/><circle cx="82" cy="76" r="4"/><circle cx="86" cy="54" r="4"/></g><path d="M90 2l2.600 6 6 1-4.400 4 1 6-5.200-3-5.200 3 1-6-4.400-4 6-1z" fill="#fbbf24"/>',
    chicoree: '<g stroke="#4a78c8" stroke-width="2" fill="#7da6ec"><ellipse cx="26" cy="12" rx="5" ry="10"/><ellipse cx="26" cy="36" rx="5" ry="10"/><ellipse cx="14" cy="24" rx="10" ry="5"/><ellipse cx="38" cy="24" rx="10" ry="5"/><ellipse cx="17" cy="15" rx="5" ry="9" transform="rotate(-45 17 15)"/><ellipse cx="35" cy="33" rx="5" ry="9" transform="rotate(-45 35 33)"/><ellipse cx="35" cy="15" rx="5" ry="9" transform="rotate(45 35 15)"/><ellipse cx="17" cy="33" rx="5" ry="9" transform="rotate(45 17 33)"/></g><circle cx="26" cy="24" r="5" fill="#22365c"/><path d="M26 44v48" stroke="#5f8a3a" stroke-width="4"/><path d="M44 54h38v20q0 16-19 16T44 74z" fill="#fff" stroke="#2f5fa8" stroke-width="4"/><path d="M82 58q14-2 12 10-2 8-13 7" stroke="#2f5fa8" stroke-width="4" fill="none"/><ellipse cx="63" cy="55" rx="18" ry="5" fill="#7a4a26"/><path d="M56 44q-5-6 0-12M68 44q-5-6 0-12" stroke="#a8b4c4" stroke-width="3" fill="none" stroke-linecap="round"/>',
    sucettes: '<path d="M30 40v52M66 50v44" stroke="#f6ead2" stroke-width="6" stroke-linecap="round"/><path d="M30 40v52M66 50v44" stroke="#c9a870" stroke-width="2" stroke-linecap="round"/><rect x="18" y="6" width="24" height="46" rx="11" fill="#c9772b" stroke="#7a4310" stroke-width="3"/><rect x="54" y="18" width="24" height="46" rx="11" fill="#e6457a" stroke="#8c1f4a" stroke-width="3"/><path d="M25 14v26M61 26v26" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".6"/><path d="M44 92q26-10 52 0" stroke="#4a8fd0" stroke-width="4" fill="none"/>',
    balancoire: '<path d="M8 94L24 12M40 94L24 12M92 94L76 12M60 94L76 12M20 12h60" stroke="#e2542f" stroke-width="6" stroke-linecap="round" fill="none"/><path d="M44 14L36 64M58 14L52 66" stroke="#6b7a90" stroke-width="3"/><path d="M30 63l26 5" stroke="#8a5a34" stroke-width="6" stroke-linecap="round"/><circle cx="46" cy="34" r="7" fill="#f1c39d"/><path d="M39 33q2-10 12-7" stroke="#7a4a26" stroke-width="5" fill="none"/><path d="M45 42l-3 20" stroke="#d9487d" stroke-width="12" stroke-linecap="round"/><path d="M44 64l16 2 8 10" stroke="#2f5fa8" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M2 96h96" stroke="#7fb24e" stroke-width="6"/>',
    cocarde: '<path d="M40 56L28 96l16-8 6 8V60zM60 56l12 40-16-8-6 8V60z" fill="#2f5fa8"/><path d="M50 60l4 36 8-8-6-28z" fill="#d6294f"/><circle cx="50" cy="38" r="34" fill="#d6294f"/><circle cx="50" cy="38" r="24" fill="#fff"/><circle cx="50" cy="38" r="13" fill="#2f5fa8"/><g stroke="#00000022" stroke-width="2"><path d="M50 4v68M16 38h68M26 14l48 48M74 14L26 62"/></g>',
    caravelle: '<circle cx="80" cy="20" r="10" fill="#fbbf24"/><path d="M2 80q10-7 20 0t20 0 20 0 20 0 16-2v18H2z" fill="#4a8fd0"/><path d="M12 58h20l4 8h28l6-12h20q-2 26-22 28H32Q16 80 12 58z" fill="#8a5a34" stroke="#4a2c12" stroke-width="3" stroke-linejoin="round"/><path d="M50 10v54M28 22v36M72 24v30" stroke="#4a2c12" stroke-width="4"/><path d="M36 14h28q6 16 0 32H36q6-16 0-32zM18 26h20q4 12 0 24H18q4-12 0-24z" fill="#fff7e2" stroke="#a88a5a" stroke-width="2.600"/><path d="M50 20v20M42 30h17" stroke="#d6294f" stroke-width="5"/><path d="M72 26l18 24H72z" fill="#fff7e2" stroke="#a88a5a" stroke-width="2.600"/>',
    sterne: '<rect x="2" y="4" width="96" height="92" rx="14" fill="#bfe0f5"/><path d="M2 78l18-10 14 8 20-12 18 12 26-8v14a14 14 0 0 1-14 14H16A14 14 0 0 1 2 82z" fill="#fff" stroke="#8fb8d8" stroke-width="2"/><path d="M58 46Q40 20 6 16q16 24 40 38zM60 44q6-26 32-36-2 28-22 42z" fill="#e8edf3" stroke="#8fa0b5" stroke-width="3" stroke-linejoin="round"/><path d="M30 66l18-14q10-10 24-8 8 2 8 6-4 8-16 10-12 4-22 4l-20 8z" fill="#fff" stroke="#8fa0b5" stroke-width="3" stroke-linejoin="round"/><path d="M66 46q10-6 16 2l-14 1z" fill="#22201d"/><path d="M80 48l14 5-14 1z" fill="#d6294f"/>',
    boutons: '<g stroke-width="4"><circle cx="30" cy="30" r="20" fill="#e2542f" stroke="#8c2c12"/><circle cx="72" cy="38" r="17" fill="#4a8fd0" stroke="#22365c"/><circle cx="40" cy="72" r="18" fill="#fbbf24" stroke="#a87a06"/><circle cx="78" cy="78" r="14" fill="#4d9b6a" stroke="#235c38"/></g><g fill="#fff"><circle cx="25" cy="25" r="3"/><circle cx="35" cy="25" r="3"/><circle cx="25" cy="35" r="3"/><circle cx="35" cy="35" r="3"/><circle cx="68" cy="38" r="3"/><circle cx="77" cy="38" r="3"/><circle cx="35" cy="68" r="3"/><circle cx="45" cy="68" r="3"/><circle cx="35" cy="77" r="3"/><circle cx="45" cy="77" r="3"/><circle cx="74" cy="78" r="3"/><circle cx="82" cy="78" r="3"/></g>',
    lionpierre: '<path d="M2 14h96v82H2z" fill="#c9ccd2"/><path d="M2 14l20 10-8 20 14 14M70 14l8 16 18 6" stroke="#a5abb5" stroke-width="3" fill="none"/><path d="M4 86h92v10H4z" fill="#a8725c"/><path d="M10 84q-2-20 18-26 16-4 26 0 2-4 2-10l24 6 6 30-10 2-8-14-4 14z" fill="#e39a80" stroke="#a35a42" stroke-width="3" stroke-linejoin="round"/><path d="M50 50q-4-32 22-32 26 2 20 32-6 18-22 16-16-2-20-16z" fill="#c9745a" stroke="#a35a42" stroke-width="3"/><ellipse cx="74" cy="42" rx="14" ry="16" fill="#eeb09a"/><circle cx="69" cy="38" r="2.600" fill="#22201d"/><circle cx="80" cy="38" r="2.600" fill="#22201d"/><path d="M71 46h8l-4 5zM68 55q7 4 13 0" stroke="#7a3a28" stroke-width="2.600" fill="#7a3a28"/><path d="M12 82Q2 70 8 60" stroke="#a35a42" stroke-width="5" fill="none" stroke-linecap="round"/>',
    dahlia: '<path d="M50 60v36" stroke="#3f8f5e" stroke-width="6" stroke-linecap="round"/><path d="M50 88q6-16 28-14-4 16-28 14zM50 92q-8-14-26-10 4 14 26 10z" fill="#4d9b6a"/><g fill="#c2245a" stroke="#861040" stroke-width="1.600"><ellipse cx="50" cy="14" rx="7" ry="12" transform="rotate(0 50 40)"/><ellipse cx="50" cy="14" rx="7" ry="12" transform="rotate(30 50 40)"/><ellipse cx="50" cy="14" rx="7" ry="12" transform="rotate(60 50 40)"/><ellipse cx="50" cy="14" rx="7" ry="12" transform="rotate(90 50 40)"/><ellipse cx="50" cy="14" rx="7" ry="12" transform="rotate(120 50 40)"/><ellipse cx="50" cy="14" rx="7" ry="12" transform="rotate(150 50 40)"/><ellipse cx="50" cy="14" rx="7" ry="12" transform="rotate(180 50 40)"/><ellipse cx="50" cy="14" rx="7" ry="12" transform="rotate(210 50 40)"/><ellipse cx="50" cy="14" rx="7" ry="12" transform="rotate(240 50 40)"/><ellipse cx="50" cy="14" rx="7" ry="12" transform="rotate(270 50 40)"/><ellipse cx="50" cy="14" rx="7" ry="12" transform="rotate(300 50 40)"/><ellipse cx="50" cy="14" rx="7" ry="12" transform="rotate(330 50 40)"/></g><g fill="#e6457a" stroke="#a81f54" stroke-width="1.400"><ellipse cx="50" cy="24" rx="6" ry="10" transform="rotate(15 50 40)"/><ellipse cx="50" cy="24" rx="6" ry="10" transform="rotate(55 50 40)"/><ellipse cx="50" cy="24" rx="6" ry="10" transform="rotate(95 50 40)"/><ellipse cx="50" cy="24" rx="6" ry="10" transform="rotate(135 50 40)"/><ellipse cx="50" cy="24" rx="6" ry="10" transform="rotate(175 50 40)"/><ellipse cx="50" cy="24" rx="6" ry="10" transform="rotate(215 50 40)"/><ellipse cx="50" cy="24" rx="6" ry="10" transform="rotate(255 50 40)"/><ellipse cx="50" cy="24" rx="6" ry="10" transform="rotate(295 50 40)"/><ellipse cx="50" cy="24" rx="6" ry="10" transform="rotate(335 50 40)"/></g><g fill="#f48bab"><ellipse cx="50" cy="32" rx="4" ry="7" transform="rotate(0 50 40)"/><ellipse cx="50" cy="32" rx="4" ry="7" transform="rotate(60 50 40)"/><ellipse cx="50" cy="32" rx="4" ry="7" transform="rotate(120 50 40)"/><ellipse cx="50" cy="32" rx="4" ry="7" transform="rotate(180 50 40)"/><ellipse cx="50" cy="32" rx="4" ry="7" transform="rotate(240 50 40)"/><ellipse cx="50" cy="32" rx="4" ry="7" transform="rotate(300 50 40)"/></g><circle cx="50" cy="40" r="5" fill="#fbbf24"/>',
    osselets: '<g stroke-width="3" stroke-linejoin="round"><path d="M10 30q0-10 10-8 6 6 12 0 10-2 10 8-6 6 0 12 0 10-10 8-6-6-12 0-10 2-10-8 6-6 0-12z" fill="#e8edf3" stroke="#8fa0b5"/><path d="M56 16q0-10 10-8 6 6 12 0 10-2 10 8-6 6 0 12 0 10-10 8-6-6-12 0-10 2-10-8 6-6 0-12z" fill="#e2542f" stroke="#8c2c12"/><path d="M52 58q0-10 10-8 6 6 12 0 10-2 10 8-6 6 0 12 0 10-10 8-6-6-12 0-10 2-10-8 6-6 0-12z" fill="#e8edf3" stroke="#8fa0b5"/><path d="M14 68q0-10 10-8 6 6 12 0 10-2 10 8-6 6 0 12 0 10-10 8-6-6-12 0-10 2-10-8 6-6 0-12z" fill="#e8edf3" stroke="#8fa0b5"/></g><path d="M50 44q8-6 18-4" stroke="#8fa0b5" stroke-width="3" stroke-dasharray="3 4" fill="none"/>'
  },
  jours: {
    '09-01': {
      femme: { dessin: 'cinema', pages: [
        ['Yvonne De Carlo', 'Yvonne De Carlo est née un 1er septembre, en 1922, à Vancouver, au Canada. Petite, elle apprend la danse. Dans les années 1940, Hollywood lui confie le rôle d’une danseuse, Salomé. La voilà lancée !'],
        ['L’épouse de Moïse', 'En 1956, on la voit dans Les Dix Commandements : elle est la femme de Moïse, joué par Charlton Heston. Plus tard, à la télévision américaine, elle fait rire tout le monde, en maman d’une famille de gentils monstres.']
      ] },
      homme: { dessin: 'jungle', pages: [
        ['Le père de Tarzan', 'Edgar Rice Burroughs est né un 1er septembre, en 1875, à Chicago. Cow-boy, soldat, employé, marchand de taille-crayons : il essaie tous les métiers. À plus de 35 ans, il se met à écrire.'],
        ['Une ville nommée Tarzana', 'En 1912, un magazine publie son Tarzan. Le succès est immense ! Il achète un ranch près de Hollywood, et le baptise Tarzana. Les maisons ont poussé autour, et le nom est resté : c’est un quartier de Los Angeles.']
      ] },
      jour: { dessin: 'paquebot', pages: [
        ['1985 : le Titanic retrouvé', 'Le 1er septembre 1985, une équipe américaine et française cherche le Titanic, au fond de l’Atlantique. Soudain, une forme ronde apparaît à l’écran. C’est une chaudière du paquebot !'],
        ['Près de 4 000 mètres de fond', 'On le cherchait depuis des années. Le navire repose au large du Canada, là où il fait toujours nuit. Un engin sans équipage, tiré au bout d’un câble, l’a filmé. L’avant du bateau est encore bien reconnaissable.']
      ] },
      nature: { dessin: 'martinpecheur', pages: [
        ['Le martin-pêcheur', 'Un éclair bleu file au ras de la rivière : c’est lui ! Le martin-pêcheur est à peine plus grand qu’un moineau. Il attend sur une branche, plonge tête la première, et ressort avec un petit poisson.'],
        ['Un poisson en cadeau', 'Pour plaire à sa belle, le mâle lui offre un poisson. Si elle le prend, c’est oui ! Tous les deux creusent alors un tunnel dans la berge. Au fond, une petite chambre attend les œufs.']
      ] },
      culture: { dessin: 'disque', pages: [
        ['L’école est finie !', 'En 1963, une jeune fille de 17 ans chante la joie de sortir de classe : c’est Sheila. Ses parents vendent des bonbons. Son vrai nom est Annie Chancel. En quelques semaines, toute la France connaît le refrain.'],
        ['Plus d’un million de disques', 'Le disque dépasse le million d’exemplaires. Sheila avait enregistré très peu de choses avant lui. Elle est restée une vedette pendant des dizaines d’années. À la rentrée, on fredonne encore sa chanson.']
      ] },
      region: { dessin: 'moules', pages: [
        ['Nord : la braderie de Lille', 'Le premier week-end de septembre, toute la ville de Lille est dans la rue. Des milliers de vendeurs, des kilomètres de trottoirs : c’est la plus grande brocante d’Europe. Une foire y est signalée dès 1127 !'],
        ['Une montagne de moules', 'Autrefois, dit-on, les valets avaient le droit d’y vendre les vieux habits de leurs maîtres. Aujourd’hui, on y mange des moules-frites. Chaque restaurant empile ses coquilles dehors : à qui aura le plus gros tas !']
      ] }
    },
    '09-02': {
      femme: { dessin: 'palette', pages: [
        ['Salma Hayek', 'Salma Hayek est née un 2 septembre, en 1966, au Mexique, dans une ville au bord de la mer. En 1989, un feuilleton, Teresa, fait d’elle une vedette dans tout son pays. Elle part alors tenter sa chance à Hollywood.'],
        ['Dans la peau de Frida', 'Son grand rêve : raconter la vie de Frida Kahlo, la peintre mexicaine aux fleurs dans les cheveux. En 2002, elle produit le film et joue le rôle. Il lui vaut d’être en course pour l’Oscar de la meilleure actrice.']
      ] },
      homme: { dessin: 'tennis', pages: [
        ['Jimmy Connors', 'Jimmy Connors est né un 2 septembre, en 1952, aux États-Unis. Sa mère, professeur de tennis, lui met une raquette dans la main dès qu’il sait marcher. Il gagnera 109 tournois : un record !'],
        ['Le plus bel anniversaire', 'En 1991, on le croit trop vieux : il fête ses 39 ans pendant le tournoi de New York. Et il gagne, match après match, porté par la foule debout ! Il ne s’arrête qu’en demi-finale.']
      ] },
      jour: { dessin: 'colombe', pages: [
        ['1945 : la paix est signée', 'Le 2 septembre 1945, dans la baie de Tokyo, on signe la paix sur le pont d’un grand navire, le Missouri. La cérémonie dure 23 minutes. Cette fois, la guerre est finie dans le monde entier.'],
        ['Les stylos de la paix', 'Le général MacArthur signe avec plusieurs stylos, un petit bout de nom avec chacun. Il en offre à ses amis, comme souvenirs. À la fin, une nuée d’avions passe dans le ciel.']
      ] },
      nature: { dessin: 'mure', pages: [
        ['La mûre des chemins', 'Verte, puis rouge, puis noire : en septembre, la mûre est à point au bord des chemins. Elle se cueille avec précaution, car la ronce pique ! Il en reste toujours une tache violette sur les doigts.'],
        ['Le diable et les mûres', 'Les Anglais racontent que le diable, chassé du ciel, est tombé dans un buisson de ronces. Furieux, il gâche les mûres chaque année. Il faut donc les cueillir avant le 29 septembre, jour de la Saint-Michel !']
      ] },
      culture: { dessin: 'porteplume', pages: [
        ['La plume Sergent-Major', 'On la trempait dans l’encrier, au coin du pupitre. La plume Sergent-Major a appris à écrire à des générations d’écoliers. On appuyait pour les pleins, on effleurait pour les déliés.'],
        ['Attention au pâté !', 'Une goutte de trop, et c’était le pâté sur le cahier. Le stylo à bille a mis longtemps à entrer en classe : les maîtres craignaient pour la belle écriture. La plume est restée à l’école jusqu’aux années 1970.']
      ] },
      region: { dessin: 'sombrero', pages: [
        ['Alpes : un air de Mexique', 'À Barcelonnette, petite ville des Alpes, on voit de grandes villas dites mexicaines. En 1821, les frères Arnaud, partis d’un village voisin, ouvrent un magasin de tissus à Mexico. Le bruit court : là-bas, on réussit !'],
        ['Retour au pays', 'Des centaines de jeunes de la vallée les rejoignent. Certains font fortune dans les grands magasins. De retour, ils bâtissent ces belles maisons. Et l’été, la ville fait la fête en musique, à la mexicaine.']
      ] }
    },
    '09-03': {
      femme: { dessin: 'temple', pages: [
        ['Irène Papas, la Grecque', 'Irène Papas est née un 3 septembre, dans un village de Grèce, près de Corinthe. Ses parents étaient enseignants. Elle étudie le théâtre à Athènes, et joue les grandes héroïnes de l’Antiquité.'],
        ['Zorba et le sirtaki', 'Avec ses yeux noirs et son port de reine, elle conquiert le cinéma. On la voit dans Les Canons de Navarone, puis en 1964 dans Zorba le Grec, avec Anthony Quinn. Tout le monde s’est mis à danser le sirtaki !']
      ] },
      homme: { dessin: 'cowboy', pages: [
        ['Le cavalier Alan Ladd', 'Alan Ladd est né un 3 septembre, en 1913, dans l’Arkansas, aux États-Unis. Blond, calme, peu bavard, il devient dans les années 1940 l’un des acteurs les plus aimés d’Amérique.'],
        ['L’Homme des vallées perdues', 'En 1953, il est Shane, un cavalier mystérieux qui protège une famille de fermiers. Leur petit garçon l’admire tant ! À la fin, il s’éloigne à cheval, et l’enfant l’appelle : l’une des scènes les plus célèbres du western.']
      ] },
      jour: { dessin: 'panneaux', pages: [
        ['1967 : tout le monde à droite', 'Le 3 septembre 1967, à cinq heures du matin, la Suède change de côté. La veille encore, on y roulait à gauche. Désormais, ce sera à droite ! Pour cela, on a déplacé des centaines de milliers de panneaux.'],
        ['Une chanson pour s’en souvenir', 'Pour que personne n’oublie, on l’imprime jusque sur les cartons de lait. Et une chanson passe à la radio : Tiens ta droite, Svensson ! Tout se passe bien : chacun roule doucement.']
      ] },
      nature: { dessin: 'monarque', pages: [
        ['Le grand voyage du monarque', 'En septembre, des millions de papillons orange quittent le Canada et les États-Unis. Ce sont les monarques. Ils volent jusqu’au Mexique, à des milliers de kilomètres, pour passer l’hiver au doux.'],
        ['Des arbres habillés d’orange', 'Là-bas, ils se serrent sur les sapins, si nombreux qu’on ne voit plus les branches. Au printemps, ils repartent. Mais ce sont leurs enfants, puis leurs petits-enfants, qui finiront le chemin du retour !']
      ] },
      culture: { dessin: 'petiteauto', pages: [
        ['Les Dinky Toys', 'Une auto qui tient dans la main : c’est la Dinky Toys, née en 1934. Son inventeur, l’Anglais Frank Hornby, voulait d’abord égayer ses trains électriques. Très vite, les enfants n’ont plus vu que les voitures.'],
        ['Fabriquées à Bobigny', 'En France, elles sortaient d’une usine de Bobigny, près de Paris, au rythme de 24 par minute ! Citroën, Peugeot, Simca, Panhard : toutes les voitures de papa étaient là, en métal, avec de vrais petits pneus.']
      ] },
      region: { dessin: 'mirabelle', pages: [
        ['Lorraine : la mirabelle', 'Petite, ronde, dorée, avec des taches de rousseur : c’est la mirabelle. Presque toutes celles du monde viennent de Lorraine. On les cueille à la main, ou on secoue l’arbre au-dessus d’une toile.'],
        ['La reine de la mirabelle', 'À la fin du 19e siècle, un insecte ravage les vignes. Les paysans plantent alors des mirabelliers. À la fin de l’été, Metz lui fait une grande fête, avec un défilé de fleurs et une reine. Et partout, des tartes !']
      ] }
    },
    '09-04': {
      femme: { dessin: 'danseuse', pages: [
        ['Mitzi, reine des comédies', 'Mitzi Gaynor est née un 4 septembre, en 1931, à Chicago. Son vrai nom était bien plus long : Francesca Marlene de Czanyi von Gerber ! Toute petite, elle prend des leçons de danse et de claquettes.'],
        ['Une infirmière qui chante', 'En 1958, elle obtient le rôle que tout Hollywood voulait : la joyeuse infirmière de South Pacific, qui chante sur une île. Puis elle triomphe à Las Vegas. Un soir, elle a même partagé l’affiche avec les Beatles !']
      ] },
      homme: { dessin: 'chat', pages: [
        ['Chateaubriand et le chat', 'François-René de Chateaubriand est né un 4 septembre, en 1768, à Saint-Malo. Ce grand écrivain breton a raconté sa vie dans un livre magnifique, les Mémoires d’outre-tombe.'],
        ['Seul dans la tour', 'Enfant, il dormait seul tout en haut d’une tour du château de Combourg. On racontait que, la nuit, une jambe de bois s’y promenait, avec un chat noir ! Il eut bien peur, puis il s’y habitua.']
      ] },
      jour: { dessin: 'loupe', pages: [
        ['1998 : Google dans un garage', 'Le 4 septembre 1998, deux étudiants américains, Larry et Sergey, créent une société : Google. Leur bureau est un garage, prêté par une amie. Aujourd’hui, le monde entier leur pose des questions.'],
        ['Un un et cent zéros', 'Le nom vient du mot googol, qui désigne un nombre géant : un un, suivi de cent zéros ! Un homme d’affaires leur avait signé un chèque de 100 000 dollars, avant même que la société n’existe.']
      ] },
      nature: { dessin: 'mante', pages: [
        ['La mante religieuse', 'Les pattes repliées comme pour prier : voilà pourquoi on l’appelle religieuse. En Provence, on dit le prie-Dieu. Verte ou brune, elle reste immobile dans l’herbe. Il faut de bons yeux pour la voir !'],
        ['Elle vous suit du regard', 'La mante a un don rare chez les insectes : elle tourne la tête. Approchez-vous, elle vous regarde ! À l’automne, elle range ses œufs dans une petite boîte de mousse durcie, bien à l’abri jusqu’au printemps.']
      ] },
      culture: { dessin: 'bonpoint', pages: [
        ['Dix bons points, une image', 'Une dictée sans faute, un cahier bien tenu, et le maître tendait un petit carton : un bon point ! On le glissait dans une boîte. Au bout de dix, on avait droit à une image.'],
        ['Une idée très ancienne', 'Quelques images, et c’était le cadeau : un livre, parfois. L’idée est bien plus vieille que l’école de Jules Ferry. En 1715, à Lyon, on marquait déjà des bons points aux enfants qui savaient leur catéchisme.']
      ] },
      region: { dessin: 'pontavignon', pages: [
        ['Le pont d’Avignon', 'Tout le monde y a dansé, au moins en chanson ! Le pont d’Avignon avait 22 arches, et traversait tout le Rhône. Il n’en reste que quatre : les crues du fleuve ont emporté les autres.'],
        ['Le berger Bénézet', 'La légende dit qu’au 12e siècle, un jeune berger, Bénézet, entendit une voix du ciel lui demander de bâtir un pont. Il y est arrivé ! Sa petite chapelle est toujours là, posée au milieu des arches.']
      ] }
    },
    '09-05': {
      femme: { dessin: 'epee', pages: [
        ['Raquel Welch', 'Raquel Welch est née un 5 septembre, en 1940, à Chicago. Son père, ingénieur, venait de Bolivie. En 1966, un film sur la préhistoire la rend célèbre dans le monde entier. Elle n’y dit pourtant que trois phrases !'],
        ['La dame des mousquetaires', 'Son affiche, en peau de bête, fait le tour du monde. Mais elle aime aussi faire rire. En 1973, elle est Constance dans Les Trois Mousquetaires, et reçoit pour ce rôle un Golden Globe.']
      ] },
      homme: { dessin: 'piano', pages: [
        ['Freddie Mercury', 'Freddie Mercury est né un 5 septembre, en 1946, sur l’île de Zanzibar, au large de l’Afrique. Son vrai nom : Farrokh Bulsara. Installé à Londres, il fonde le groupe Queen. Quelle voix !'],
        ['Du rock, de l’opéra, des chats', 'Il a dessiné lui-même le blason du groupe. En 1975, il mêle le rock et l’opéra dans Bohemian Rhapsody. À la maison, il vivait entouré de chats, jusqu’à dix ! Pour sa préférée, Delilah, il a écrit une chanson.']
      ] },
      jour: { dessin: 'voyageur', pages: [
        ['1977 : bon voyage, Voyager !', 'Le 5 septembre 1977, une fusée emporte Voyager 1, une sonde sans équipage. Elle a photographié Jupiter et Saturne de près. Elle vole toujours : aucun objet fait par l’homme n’est allé aussi loin.'],
        ['Un disque pour les étoiles', 'À son bord, un disque en or raconte la Terre à ceux qui le trouveraient : des bruits de la nature, des voix dans beaucoup de langues, de la musique. En 2012, elle est sortie dans l’espace entre les étoiles.']
      ] },
      nature: { dessin: 'casseroleciel', pages: [
        ['La casserole du ciel', 'Sept étoiles brillantes, quatre pour la casserole, trois pour le manche : voici la Grande Ourse. Certains y voient plutôt un chariot. Elle est là toute l’année, dès que le ciel est clair.'],
        ['Où est le nord ?', 'Prenez les deux étoiles du bord de la casserole, loin du manche. Suivez leur ligne, cinq fois plus loin : vous tombez sur l’étoile Polaire. Elle montre toujours le nord. Les marins s’en servaient pour rentrer !']
      ] },
      culture: { dessin: 'chicoree', pages: [
        ['La chicorée du matin', 'Elle a parfumé bien des bols de lait. La chicorée est une racine, que l’on sèche, que l’on grille et que l’on moud. La plante porte de jolies fleurs bleues, qu’on voit au bord des routes.'],
        ['La maison Leroux', 'En 1858, la famille Leroux achète une fabrique à Orchies, dans le Nord. Elle y est toujours ! Beaucoup la mélangeaient au café, pour l’adoucir. La maison des Leroux est devenue un musée de la chicorée.']
      ] },
      region: { dessin: 'sucettes', pages: [
        ['Quiberon : la niniche', 'C’est une sucette toute fine, au caramel ou aux fruits, née sur la presqu’île de Quiberon, en Bretagne. En 1946, Raymond et Yvonne Audebert la vendent sur la grande plage. Les baigneurs en raffolent.'],
        ['Cinquante parfums', 'La niniche a été élue meilleur bonbon de France. Son caramel cuit encore dans des chaudrons de cuivre. Il en existe une cinquantaine de parfums : le plus dur, c’est de choisir !']
      ] }
    },
    '09-06': {
      femme: { dessin: 'balancoire', pages: [
        ['Jane Addams et ses voisins', 'Jane Addams est née un 6 septembre, en 1860, aux États-Unis. En 1889, avec une amie, elle ouvre à Chicago une grande maison, dans un quartier pauvre. La porte est ouverte à tous les voisins.'],
        ['Des jeux pour les enfants', 'On y trouve une crèche, des cours, des concerts, un atelier. Jane se bat aussi pour des rues propres et des terrains de jeux. En 1931, elle reçoit le prix Nobel de la paix.']
      ] },
      homme: { dessin: 'cocarde', pages: [
        ['La Fayette, nous voilà !', 'La Fayette est né un 6 septembre, en 1757, dans un château d’Auvergne. À 19 ans, il part en secret pour l’Amérique, malgré l’ordre du roi. Son bateau s’appelle La Victoire.'],
        ['Bleu, blanc, rouge', 'Là-bas, George Washington l’aime comme un fils. De retour, en 1789, il donne à la garde de Paris une cocarde bleue, blanche et rouge. En 1824, l’Amérique le réinvite, et le fête dans ses 24 États.']
      ] },
      jour: { dessin: 'caravelle', pages: [
        ['1522 : le tour du monde', 'Le 6 septembre 1522, un petit bateau usé arrive en Espagne. C’est la Victoria. Partie trois ans plus tôt avec quatre autres navires, elle vient de faire le premier tour du monde !'],
        ['Une cale pleine d’épices', 'À bord, 18 marins, menés par le Basque Elcano. Ils rapportent des clous de girofle, qui valaient une fortune. Le roi offre à Elcano un blason, avec un globe et ces mots : Tu as été le premier à faire mon tour.']
      ] },
      nature: { dessin: 'sterne', pages: [
        ['La championne du voyage', 'La sterne arctique pèse à peine cent grammes. Chaque année, elle vole de l’Arctique à l’Antarctique, puis revient. Aucun animal ne voyage autant : jusqu’à 70 000 kilomètres par an !'],
        ['Toujours en été', 'Elle passe l’été au nord, puis file au sud, où l’été commence. On dit que nul ne voit autant le soleil. Au bout de sa vie, elle a parcouru le chemin de la Terre à la Lune, et retour, trois fois !']
      ] },
      culture: { dessin: 'boutons', pages: [
        ['La Guerre des boutons', 'Deux villages, deux bandes de gamins, et un trésor : les boutons arrachés aux vestes d’en face ! En 1962, le film d’Yves Robert fait rire la France. Près de dix millions de spectateurs sont allés le voir.'],
        ['Si j’aurais su…', 'Le plus petit, Petit Gibus, répète sa phrase : « Si j’aurais su, j’aurais pas venu ! » Elle n’était pas dans le roman. Le film a plu jusqu’au Japon, où l’on a vendu des chocolats à son nom.']
      ] },
      region: { dessin: 'lionpierre', pages: [
        ['Le lion de Belfort', 'Il est couché au pied de la citadelle, et il regarde la ville. Le lion de Belfort est en pierre rose des Vosges. Long d’une vingtaine de mètres, il est si grand qu’on l’a construit morceau par morceau.'],
        ['Le père de la Liberté', 'Son sculpteur, Auguste Bartholdi, est aussi celui de la statue de la Liberté. À Paris, sur une place, son petit frère en cuivre salue les passants : le même lion, trois fois moins grand.']
      ] }
    },
    '09-07': {
      femme: { dessin: 'tableau', pages: [
        ['Peintre à plus de 70 ans', 'Grand-mère Moses est née un 7 septembre, en 1860, aux États-Unis. Fermière, elle aimait broder. Quand ses doigts ne peuvent plus tenir l’aiguille, elle prend des pinceaux. Elle a plus de 70 ans !'],
        ['Entre les confitures', 'Ses tableaux attendent chez le pharmacien du village, à côté de ses confitures. Un amateur d’art, de passage, les achète tous ! Elle peindra jusqu’à 101 ans : environ 1 500 toiles, pleines de neige et de fêtes.']
      ] },
      homme: { dessin: 'lunettes', pages: [
        ['Buddy Holly et ses lunettes', 'Buddy Holly est né un 7 septembre, en 1936, au Texas. Ce garçon mince chante le rock avec de grosses lunettes noires. Une première ! Grâce à lui, dira John Lennon, on a osé porter des lunettes.'],
        ['Peggy Sue', 'Sa chanson la plus connue devait s’appeler Cindy Lou, comme sa nièce. Mais son batteur voulait plaire à sa fiancée, Peggy Sue. On changea le nom ! Les jeunes Beatles, eux, connaissaient tous ses disques.']
      ] },
      jour: { dessin: 'couronne', pages: [
        ['1533 : une future reine', 'Le 7 septembre 1533, près de Londres, naît la fille du roi Henri VIII : Élisabeth. Personne ne pense alors qu’elle régnera. Elle sera pourtant la grande reine d’Angleterre, pendant près de 45 ans.'],
        ['La reine de Shakespeare', 'Elle parlait plusieurs langues, montait à cheval et adorait danser. Elle aimait aussi le théâtre : la troupe de Shakespeare venait jouer à sa cour. On appelle toute cette époque par son nom.']
      ] },
      nature: { dessin: 'dahlia', pages: [
        ['Le dahlia, roi de septembre', 'Quand les autres fleurs se fatiguent, lui est en pleine forme. Le dahlia fleurit jusqu’aux gelées, en petites boules ou en grandes assiettes. Il vient de loin : des montagnes du Mexique.'],
        ['On le mangeait !', 'Avant d’orner les jardins, il a été cultivé pour ses racines, que l’on mangeait un peu comme des pommes de terre. Son nom salue un savant suédois, Anders Dahl. L’hiver, on le rentre : il craint le froid.']
      ] },
      culture: { dessin: 'osselets', pages: [
        ['Les osselets', 'Un osselet en l’air, et vite, on ramasse les autres avant de le rattraper ! Dans la cour, il fallait de l’adresse, et de bons genoux. On les trouvait en métal, avec parfois un rouge, le père.'],
        ['Déjà chez les Romains', 'Les Grecs et les Romains y jouaient déjà, il y a plus de deux mille ans. C’étaient alors de vrais petits os, pris dans la patte du mouton. Les plus riches en avaient en ivoire, en argent, et même en or !']
      ] },
      region: { dessin: 'dentelle', pages: [
        ['La dentelle d’Alençon', 'En Normandie, à Alençon, on fait à l’aiguille une dentelle fine comme du givre. On l’appelle la reine des dentelles. Il faut sept heures de travail pour en faire un petit carré d’un centimètre !'],
        ['Sept ans pour apprendre', 'Le ministre de Louis XIV, Colbert, la fit fabriquer ici, pour ne plus l’acheter à Venise. Il faut de sept à dix ans pour devenir dentellière. Aujourd’hui, leur savoir est classé au patrimoine de l’humanité.']
      ] }
    }
  }
};
