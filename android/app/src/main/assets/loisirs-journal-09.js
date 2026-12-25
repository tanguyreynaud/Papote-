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
    osselets: '<g stroke-width="3" stroke-linejoin="round"><path d="M10 30q0-10 10-8 6 6 12 0 10-2 10 8-6 6 0 12 0 10-10 8-6-6-12 0-10 2-10-8 6-6 0-12z" fill="#e8edf3" stroke="#8fa0b5"/><path d="M56 16q0-10 10-8 6 6 12 0 10-2 10 8-6 6 0 12 0 10-10 8-6-6-12 0-10 2-10-8 6-6 0-12z" fill="#e2542f" stroke="#8c2c12"/><path d="M52 58q0-10 10-8 6 6 12 0 10-2 10 8-6 6 0 12 0 10-10 8-6-6-12 0-10 2-10-8 6-6 0-12z" fill="#e8edf3" stroke="#8fa0b5"/><path d="M14 68q0-10 10-8 6 6 12 0 10-2 10 8-6 6 0 12 0 10-10 8-6-6-12 0-10 2-10-8 6-6 0-12z" fill="#e8edf3" stroke="#8fa0b5"/></g><path d="M50 44q8-6 18-4" stroke="#8fa0b5" stroke-width="3" stroke-dasharray="3 4" fill="none"/>',
    ciseau: '<path d="M10 92V52l12-26 30-10 28 12 10 30v34z" fill="#eef1f5" stroke="#9aa8b8" stroke-width="3" stroke-linejoin="round"/><path d="M22 26l12 22 18-32M34 48l-6 44M34 48l34 8 12-28M68 56l4 36" stroke="#c3ccd8" stroke-width="3" fill="none"/><path d="M52 56L74 30" stroke="#6f7f96" stroke-width="7" stroke-linecap="round"/><path d="M72 34l12-14" stroke="#c98a4b" stroke-width="9" stroke-linecap="round"/><g transform="rotate(42 84 16)"><rect x="66" y="6" width="32" height="16" rx="4" fill="#8a5a34"/><path d="M82 22v28" stroke="#c98a4b" stroke-width="7" stroke-linecap="round"/></g><path d="M44 62l-8 4M50 66l-4 8" stroke="#9aa8b8" stroke-width="3" stroke-linecap="round"/>',
    muscardin: '<path d="M4 78q46-14 92-4" stroke="#8a5a34" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M70 66q22 2 22-20 0-14-10-18" stroke="#c97a2b" stroke-width="10" fill="none" stroke-linecap="round"/><path d="M28 70q-4-30 22-32 26 2 24 32z" fill="#e39a45"/><circle cx="30" cy="42" r="19" fill="#e39a45"/><circle cx="18" cy="25" r="7" fill="#d07f2c"/><circle cx="40" cy="25" r="7" fill="#d07f2c"/><circle cx="24" cy="40" r="4.5" fill="#22201d"/><circle cx="38" cy="40" r="4.5" fill="#22201d"/><circle cx="22.6" cy="38.6" r="1.5" fill="#fff"/><circle cx="36.6" cy="38.6" r="1.5" fill="#fff"/><path d="M28 50h6l-3 4z" fill="#d6657f"/><path d="M18 50L4 46M18 54L5 56M44 50l10-3" stroke="#7a4a26" stroke-width="1.8"/><circle cx="42" cy="64" r="9" fill="#a9713f"/><path d="M33 61q9-8 18 0z" fill="#8bbf6a"/><path d="M80 76q10 6 12 18-14 0-12-18z" fill="#4d9b6a"/>',
    eventail: '<path d="M50 88L6 46Q22 10 50 10t44 36z" fill="#d6294f" stroke="#8a1230" stroke-width="3" stroke-linejoin="round"/><path d="M50 88L18 30M50 88L34 16M50 88V10M50 88L66 16M50 88L82 30" stroke="#8a1230" stroke-width="2.4"/><path d="M50 88L24 63q8-22 26-22t26 22z" fill="#8a5a34"/><path d="M50 88L33 50M50 88V42M50 88l17-38" stroke="#5f3b1e" stroke-width="2.4"/><g fill="#fbbf24"><circle cx="20" cy="42" r="4"/><circle cx="35" cy="28" r="4"/><circle cx="50" cy="24" r="4"/><circle cx="65" cy="28" r="4"/><circle cx="80" cy="42" r="4"/></g><circle cx="50" cy="88" r="5" fill="#fbbf24"/>',
    cathedralebrique: '<path d="M2 92h96" stroke="#4d9b6a" stroke-width="8" stroke-linecap="round"/><rect x="30" y="40" width="64" height="50" fill="#c8583a"/><path d="M30 40h64v-6h-6v4h-6v-4h-6v4h-6v-4h-6v4h-6v-4h-6v4h-6v-4h-6v4h-6z" fill="#a9432a"/><g fill="#a9432a"><path d="M38 40h7v50h-7zM54 40h7v50h-7zM70 40h7v50h-7zM86 40h8v50h-8z"/></g><g fill="#22365c"><path d="M48 78V56q2-5 4 0v22zM64 78V56q2-5 4 0v22zM80 78V56q2-5 4 0v22z"/></g><path d="M8 90V26h6V14h14v12h6v64z" fill="#d96a48"/><path d="M8 26h26M8 46h26M8 66h26" stroke="#a9432a" stroke-width="3"/><path d="M14 14l7-10 7 10z" fill="#a9432a"/><path d="M18 40V32q3-5 6 0v8zM18 60V52q3-5 6 0v8z" fill="#22365c"/>',
    edelweiss: '<path d="M50 54Q46 78 52 96" stroke="#5f8a3a" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M50 82q-20 2-26-14 20-2 26 14zM51 88q18 0 24-14-18-2-24 14z" fill="#8bbf6a"/><g fill="#fff" stroke="#b9c6cf" stroke-width="2.4"><ellipse cx="50" cy="16" rx="7" ry="14"/><ellipse cx="50" cy="16" rx="7" ry="14" transform="rotate(60 50 38)"/><ellipse cx="50" cy="16" rx="7" ry="14" transform="rotate(120 50 38)"/><ellipse cx="50" cy="16" rx="7" ry="14" transform="rotate(180 50 38)"/><ellipse cx="50" cy="16" rx="7" ry="14" transform="rotate(240 50 38)"/><ellipse cx="50" cy="16" rx="7" ry="14" transform="rotate(300 50 38)"/></g><g fill="#fbd35c" stroke="#b07a12" stroke-width="1.6"><circle cx="50" cy="38" r="6"/><circle cx="41" cy="34" r="4.5"/><circle cx="59" cy="34" r="4.5"/><circle cx="42" cy="44" r="4.5"/><circle cx="58" cy="44" r="4.5"/><circle cx="50" cy="28" r="4.5"/><circle cx="50" cy="48" r="4.5"/></g>',
    pilon: '<ellipse cx="50" cy="80" rx="46" ry="13" fill="#e8edf3" stroke="#9aa8b8" stroke-width="3"/><path d="M62 58L84 74" stroke="#fff3df" stroke-width="9" stroke-linecap="round"/><circle cx="86" cy="71" r="6" fill="#fff3df" stroke="#d9c8a8" stroke-width="2"/><circle cx="83" cy="79" r="6" fill="#fff3df" stroke="#d9c8a8" stroke-width="2"/><path d="M68 62q-8 12-28 8Q14 62 16 38 22 14 44 18q20 6 24 24 4 12 0 20z" fill="#d98a35" stroke="#8a4a12" stroke-width="3"/><g fill="#f2b45c"><circle cx="32" cy="34" r="5"/><circle cx="48" cy="30" r="4"/><circle cx="42" cy="46" r="6"/><circle cx="28" cy="50" r="4"/><circle cx="58" cy="48" r="4"/><circle cx="48" cy="60" r="4"/></g>',
    papillonnuit: '<rect x="10" y="6" width="80" height="88" rx="6" fill="#fff9ea" stroke="#c9b48a" stroke-width="3"/><path d="M20 20h60M20 30h60M20 74h60M20 84h40" stroke="#9db4d6" stroke-width="2.6"/><path d="M48 46Q26 34 20 54q6 14 28 6zM52 46q22-12 28 8-6 14-28 6z" fill="#b08a5c" stroke="#6b4a26" stroke-width="2.4"/><circle cx="33" cy="50" r="4" fill="#6b4a26"/><circle cx="67" cy="50" r="4" fill="#6b4a26"/><ellipse cx="50" cy="52" rx="4.5" ry="12" fill="#6b4a26"/><path d="M48 41l-6-8M52 41l6-8" stroke="#6b4a26" stroke-width="2.4" stroke-linecap="round"/><path d="M40 60l22-14 6 8-22 14z" fill="#f5e08a" opacity=".7"/>',
    hippopotame: '<path d="M2 66h96v18q-48 14-96 0z" fill="#4a8fd0"/><path d="M12 68Q8 36 40 32h30q24 4 24 36z" fill="#9b8696"/><path d="M8 56q-6-22 14-26 18-2 22 14 2 20-14 24-18 0-22-12z" fill="#b39cab"/><ellipse cx="20" cy="56" rx="16" ry="13" fill="#c9afbd"/><circle cx="14" cy="50" r="2.6" fill="#5b4654"/><circle cx="25" cy="50" r="2.6" fill="#5b4654"/><path d="M10 62q10 6 22 0" stroke="#5b4654" stroke-width="2.6" fill="none" stroke-linecap="round"/><circle cx="30" cy="36" r="4" fill="#22201d"/><path d="M34 28q2-10 10-6 2 8-6 10z" fill="#d99aac"/><path d="M2 74q12-7 24 0t24 0 24 0 24 0" stroke="#cfe6fb" stroke-width="4" fill="none"/><g fill="#cfe6fb"><circle cx="66" cy="84" r="3"/><circle cx="76" cy="80" r="2"/></g>',
    poele: '<path d="M62 56L94 86" stroke="#2f3440" stroke-width="11" stroke-linecap="round"/><path d="M84 77l8 7" stroke="#9aa8b8" stroke-width="4" stroke-linecap="round"/><circle cx="40" cy="42" r="36" fill="#6f7f96"/><circle cx="40" cy="42" r="30" fill="#2f3440"/><path d="M20 44q-4-16 12-20 14-6 22 6 12 8 4 20-8 12-22 8-14 0-16-14z" fill="#fff"/><circle cx="40" cy="42" r="9" fill="#fbbf24"/><path d="M36 38q3-3 6-2" stroke="#fff3c4" stroke-width="2.4" fill="none" stroke-linecap="round"/>',
    jambon: '<path d="M50 4v12" stroke="#8a5a34" stroke-width="4"/><path d="M44 14h12l2 14q26 12 24 40-4 26-32 26T18 68q-2-28 24-40z" fill="#c98a4b" stroke="#7a4a1a" stroke-width="3" stroke-linejoin="round"/><path d="M50 40q24 6 22 30-4 16-22 16T28 70q-2-24 22-30z" fill="#c23b3f"/><path d="M50 44q18 6 17 26M38 54q-6 14 4 26M54 60q8 8 2 20" stroke="#f6d6cf" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="50" cy="66" r="5" fill="#fff3df"/><path d="M42 18h16" stroke="#7a4a1a" stroke-width="4"/>',
    piednu: '<rect x="2" y="4" width="96" height="92" rx="14" fill="#6f7687"/><g fill="#858ca0"><path d="M6 10h26v14H6zM36 10h28v14H36zM68 10h26v14H68zM6 76h26v14H6zM36 76h28v14H36zM68 76h26v14H68z"/></g><g fill="#c78a5c"><path d="M22 46q0-14 12-14t12 14q0 8-4 14 0 14-8 14-9 0-9-14-3-6-3-14z"/><circle cx="22" cy="28" r="4"/><circle cx="29" cy="24" r="4"/><circle cx="36" cy="23" r="4"/><circle cx="44" cy="27" r="5"/><path d="M56 60q0-14 12-14t12 14q0 8-4 14-1 14-8 14t-8-14q-4-6-4-14z"/><circle cx="58" cy="41" r="5"/><circle cx="66" cy="37" r="4"/><circle cx="73" cy="38" r="4"/><circle cx="80" cy="42" r="4"/></g>',
    rosee: '<rect x="2" y="4" width="96" height="92" rx="14" fill="#dff3ea"/><circle cx="78" cy="24" r="12" fill="#fbd35c"/><g fill="none" stroke-linecap="round" stroke-width="6"><path d="M22 96Q24 50 6 26" stroke="#3b9160"/><path d="M42 96Q42 40 60 14" stroke="#4d9b6a"/><path d="M62 96q2-34 28-46" stroke="#3b9160"/><path d="M34 96q-2-24-16-34" stroke="#8bbf6a"/></g><g fill="#7fc4f0" stroke="#2f7fc0" stroke-width="2"><path d="M14 38q8 10 0 15-8-5 0-15z"/><path d="M47 40q9 11 0 17-9-6 0-17z"/><path d="M76 52q8 10 0 15-8-5 0-15z"/><path d="M58 20q6 8 0 12-6-4 0-12z"/><path d="M27 72q6 8 0 12-6-4 0-12z"/></g>',
    traction: '<path d="M2 84h96" stroke="#9aa8b8" stroke-width="5" stroke-linecap="round"/><path d="M6 72q0-14 10-16l12-2q8-24 16-26h26q12 2 16 26 10 4 10 18z" fill="#2f3440"/><path d="M34 52q4-16 12-18h8v18zM58 34h10q8 2 10 18H58z" fill="#bfe0f5"/><path d="M2 74q2-20 20-20 16 2 18 20zM62 74q2-20 18-20 16 2 18 20z" fill="#1b1e27"/><path d="M38 74h26" stroke="#1b1e27" stroke-width="6"/><circle cx="21" cy="75" r="11" fill="#4a4a55"/><circle cx="21" cy="75" r="5" fill="#fbd35c"/><circle cx="80" cy="75" r="11" fill="#4a4a55"/><circle cx="80" cy="75" r="5" fill="#fbd35c"/><circle cx="8" cy="54" r="5" fill="#fff3c4" stroke="#9aa8b8" stroke-width="2"/><path d="M60 60h7" stroke="#c9d2de" stroke-width="3" stroke-linecap="round"/>',
    groshorloge: '<path d="M4 96V34h92v62H78q0-24-28-24T22 96z" fill="#d9c8a8" stroke="#a48a5c" stroke-width="3"/><path d="M4 34L20 12h60l16 22z" fill="#6f7f96"/><circle cx="50" cy="46" r="26" fill="#d99a2b"/><circle cx="50" cy="46" r="21" fill="#22365c"/><g stroke="#fbd35c" stroke-width="3" stroke-linecap="round"><path d="M50 30v32M34 46h32M39 35l22 22M61 35L39 57"/></g><circle cx="50" cy="46" r="7" fill="#fbbf24"/><path d="M50 46L64 32" stroke="#fff" stroke-width="4" stroke-linecap="round"/><circle cx="50" cy="13" r="7" fill="#fff"/><path d="M50 6a7 7 0 0 1 0 14z" fill="#22365c"/><path d="M12 50h6M82 50h6M12 66h6M82 66h6" stroke="#a48a5c" stroke-width="4"/>',
    diamantbleu: '<path d="M24 26h52l20 24-46 42L4 50z" fill="#3f6fd0" stroke="#1d3a86" stroke-width="3" stroke-linejoin="round"/><path d="M24 26l12 24 14-24 14 24 12-24zM4 50h92L50 92z" fill="#6f9bee" opacity=".7"/><path d="M4 50h92M24 26l12 24 14 42 14-42 12-24M36 50l14-24 14 24" stroke="#1d3a86" stroke-width="2.4" fill="none" stroke-linejoin="round"/><path d="M30 31h12l-6 12z" fill="#dbe8ff"/><g stroke="#fbbf24" stroke-width="4" stroke-linecap="round"><path d="M50 4v10M20 8l6 9M80 8l-6 9"/></g>',
    fromage: '<ellipse cx="50" cy="66" rx="46" ry="22" fill="#a98a63"/><path d="M4 48v18q0 22 46 22t46-22V48z" fill="#b79a73"/><ellipse cx="50" cy="46" rx="46" ry="22" fill="#cdb48e" stroke="#8a6f4a" stroke-width="2.6"/><path d="M50 46L88 58v20q-10 6-22 8z" fill="#f7e2a0" stroke="#8a6f4a" stroke-width="2.6" stroke-linejoin="round"/><g fill="#ecca74"><circle cx="66" cy="62" r="2.6"/><circle cx="76" cy="70" r="3"/><circle cx="70" cy="76" r="2.2"/></g><g fill="#fff" opacity=".6"><ellipse cx="28" cy="40" rx="9" ry="4"/><ellipse cx="54" cy="33" rx="7" ry="3"/><ellipse cx="34" cy="55" rx="6" ry="3"/></g><path d="M2 92h30M12 97h40M60 94h36" stroke="#e0b84c" stroke-width="3" stroke-linecap="round"/>',
    robemariee: '<path d="M40 14q10-10 20 0l4 26H36z" fill="#f5efe2" stroke="#c9bfa8" stroke-width="2.4"/><path d="M36 40h28q26 26 28 52-42 8-84 0 2-26 28-52z" fill="#fffaf0" stroke="#c9bfa8" stroke-width="2.6"/><g fill="none" stroke="#d9cdb4" stroke-width="3"><circle cx="50" cy="66" r="6"/><circle cx="50" cy="66" r="12"/><circle cx="24" cy="80" r="5"/><circle cx="24" cy="80" r="10"/><circle cx="76" cy="80" r="5"/><circle cx="76" cy="80" r="10"/></g><path d="M36 40h28" stroke="#c9bfa8" stroke-width="4"/><path d="M40 14q-12 2-14 12l10 4M60 14q12 2 14 12l-10 4" fill="#f5efe2" stroke="#c9bfa8" stroke-width="2.4"/><g><circle cx="44" cy="44" r="5" fill="#f3a9c0"/><circle cx="54" cy="43" r="5" fill="#fff" stroke="#f3a9c0" stroke-width="2"/><circle cx="49" cy="50" r="5" fill="#d95c86"/><path d="M40 52l-5 8M58 50l5 8" stroke="#4d9b6a" stroke-width="3"/></g>',
    amanite: '<path d="M2 92q48-14 96 0z" fill="#4d9b6a"/><path d="M42 50h18l4 40q-13 6-26 0z" fill="#fff8ea" stroke="#d9c8a8" stroke-width="2.4"/><path d="M36 60q15 8 30 0l3 9q-18 7-36 0z" fill="#fff" stroke="#d9c8a8" stroke-width="2.4"/><path d="M6 50Q12 8 51 8t45 42q-45 12-90 0z" fill="#d6294f" stroke="#8a1230" stroke-width="3" stroke-linejoin="round"/><g fill="#fff"><circle cx="50" cy="18" r="5"/><circle cx="32" cy="26" r="6"/><circle cx="68" cy="28" r="6"/><circle cx="50" cy="38" r="7"/><circle cx="22" cy="42" r="5"/><circle cx="80" cy="44" r="5"/></g><path d="M12 92l3-14M20 92l-2-10M84 92l2-12" stroke="#2f7a4a" stroke-width="3" stroke-linecap="round"/>',
    gants: '<g fill="#fff" stroke="#8fa0b4" stroke-width="3" stroke-linejoin="round"><path d="M14 88V58l-8-18q4-8 9 0l5 10V20q4-7 8 0v22V12q4-7 8 0v30V18q4-7 8 0v26-14q4-6 7 0v32q0 14-9 26z"/><path d="M86 88V58l8-18q-4-8-9 0l-3 8V28q-3-6-7 0v20"/></g><path d="M58 88V52V30q4-7 7 0v14V20q4-7 8 0v24V16q4-7 8 0v28l4 6q4-14 10-10 2 4-9 22v26z" fill="#fff" stroke="#8fa0b4" stroke-width="3" stroke-linejoin="round"/><path d="M14 80h28M58 80h28" stroke="#d6294f" stroke-width="5"/>',
    tenture: '<path d="M4 10h92" stroke="#8a5a34" stroke-width="7" stroke-linecap="round"/><path d="M10 14h80v74H10z" fill="#1f4f8f" stroke="#d99a2b" stroke-width="4"/><path d="M10 74h80v14H10z" fill="#3b9160"/><path d="M40 74V44q10-14 20 0v30z" fill="#d6294f"/><circle cx="50" cy="32" r="8" fill="#f6cfa6" stroke="#fbbf24" stroke-width="3"/><path d="M40 46Q20 30 18 52q10 0 22 8zM60 46q20-16 22 6-10 0-22 8z" fill="#fff3df"/><g fill="#fbbf24"><path d="M20 26l2 5 5 1-4 3 1 6-4-3-5 3 1-6-3-3 5-1zM80 22l2 5 5 1-4 3 1 6-4-3-5 3 1-6-3-3 5-1z"/></g><g fill="#fbd35c"><circle cx="20" cy="80" r="2.6"/><circle cx="34" cy="82" r="2.6"/><circle cx="66" cy="80" r="2.6"/><circle cx="80" cy="82" r="2.6"/></g><path d="M12 88v7M24 88v7M36 88v7M48 88v7M60 88v7M72 88v7M86 88v7" stroke="#d99a2b" stroke-width="3"/>',
    chocolat: '<g transform="rotate(-12 50 50)"><rect x="16" y="8" width="66" height="84" rx="5" fill="#7a4526"/><g fill="#9a5c36" stroke="#5f3218" stroke-width="2"><rect x="21" y="13" width="17" height="17" rx="3"/><rect x="41" y="13" width="17" height="17" rx="3"/><rect x="61" y="13" width="17" height="17" rx="3"/><rect x="21" y="33" width="17" height="17" rx="3"/><rect x="41" y="33" width="17" height="17" rx="3"/><rect x="61" y="33" width="17" height="17" rx="3"/></g><path d="M12 58l8-5 9 5 9-5 9 5 9-5 9 5 9-5 11 5v34a5 5 0 0 1-5 5H17a5 5 0 0 1-5-5z" fill="#fbbf24"/><path d="M12 66h73v22H12z" fill="#7b3f9c"/><path d="M24 77h48" stroke="#fff3c4" stroke-width="5" stroke-linecap="round"/></g>',
    manette: '<path d="M50 32V14q0-8 10-8h12" stroke="#4a4a55" stroke-width="4" fill="none" stroke-linecap="round"/><rect x="4" y="32" width="92" height="46" rx="9" fill="#d9dee6" stroke="#8fa0b4" stroke-width="3"/><rect x="10" y="40" width="80" height="30" rx="5" fill="#2f3440"/><path d="M22 44h8v7h7v8h-7v7h-8v-7h-7v-8h7z" fill="#e8edf3"/><g fill="#9aa8b8"><rect x="43" y="56" width="7" height="4" rx="2"/><rect x="53" y="56" width="7" height="4" rx="2"/></g><circle cx="70" cy="57" r="6" fill="#d6294f"/><circle cx="83" cy="53" r="6" fill="#d6294f"/>',
    poissonclown: '<g stroke-linecap="round" fill="none" stroke-width="8"><path d="M14 96Q8 74 18 60" stroke="#c98ad0"/><path d="M32 96q-2-16 4-24" stroke="#e0a9e4"/><path d="M52 96q4-14 0-22" stroke="#c98ad0"/><path d="M70 96q0-16 8-24" stroke="#e0a9e4"/><path d="M86 96q8-14 4-32" stroke="#c98ad0"/></g><path d="M70 40l24-18q4 18-2 38z" fill="#f28c38" stroke="#22201d" stroke-width="3" stroke-linejoin="round"/><path d="M34 22q14-16 28 2zM38 60q8 12 20-2z" fill="#f28c38" stroke="#22201d" stroke-width="3"/><path d="M6 42q14-24 38-24 24 2 32 24-10 22-32 22Q18 64 6 42z" fill="#f28c38"/><path d="M28 21q-6 20 0 40l9 2q-6-22 0-44zM54 19q8 22 0 44l9-4q5-18 0-36z" fill="#fff" stroke="#22201d" stroke-width="2.6"/><circle cx="18" cy="38" r="5" fill="#fff"/><circle cx="18" cy="38" r="3" fill="#22201d"/><path d="M10 48q6 2 9-1" stroke="#22201d" stroke-width="2.4" fill="none"/>',
    gentleman: '<path d="M24 8h40v36H24z" fill="#2f3440"/><path d="M24 34h40v10H24z" fill="#d6294f"/><ellipse cx="44" cy="46" rx="36" ry="8" fill="#22252f"/><circle cx="72" cy="66" r="13" fill="#dff0fb" stroke="#d99a2b" stroke-width="4"/><path d="M76 78q4 12-6 18" stroke="#d99a2b" stroke-width="3" fill="none"/><g transform="rotate(-10 32 76)"><rect x="8" y="62" width="46" height="28" rx="3" fill="#fffaf0" stroke="#c9b48a" stroke-width="2.6"/><path d="M16 72h30M20 80h22" stroke="#22365c" stroke-width="3" stroke-linecap="round"/></g>',
    socca: '<circle cx="50" cy="52" r="46" fill="#b5652f"/><circle cx="50" cy="52" r="40" fill="#f2c14e"/><path d="M50 52L82 28A40 40 0 0 1 90 56z" fill="#b5652f"/><path d="M50 52L82 28M50 52l40 4M50 52L20 26M50 52L16 72M50 52l10 39" stroke="#c98a2a" stroke-width="3"/><g fill="#a9612a" opacity=".85"><ellipse cx="34" cy="36" rx="7" ry="4"/><ellipse cx="50" cy="24" rx="6" ry="4"/><ellipse cx="26" cy="56" rx="5" ry="7"/><ellipse cx="42" cy="74" rx="8" ry="5"/><ellipse cx="70" cy="74" rx="6" ry="4"/></g><g fill="#22201d"><circle cx="42" cy="46" r="1.6"/><circle cx="30" cy="66" r="1.6"/><circle cx="56" cy="38" r="1.6"/><circle cx="56" cy="80" r="1.6"/><circle cx="66" cy="62" r="1.6"/></g>',
    ombrelle: '<path d="M50 14v70q0 10 9 10t9-8" stroke="#8a5a34" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M4 48Q10 8 50 8t46 40q-8-8-15 0-8-8-16 0-7-8-15 0-8-8-15 0-8-8-16 0-7-8-15 0z" fill="#fff6e0" stroke="#d9a4b4" stroke-width="3" stroke-linejoin="round"/><path d="M50 8Q28 20 35 48M50 8q22 12 15 40" stroke="#d9a4b4" stroke-width="3" fill="none"/><path d="M50 3v6" stroke="#8a5a34" stroke-width="5" stroke-linecap="round"/><g fill="#d95c86"><circle cx="24" cy="32" r="3.4"/><circle cx="50" cy="30" r="3.4"/><circle cx="76" cy="32" r="3.4"/></g><path d="M10 92q8-22 16-24M18 94q6-16 18-18" stroke="#8a78c0" stroke-width="5" stroke-linecap="round" fill="none"/>',
    sonde: '<rect x="2" y="4" width="96" height="92" rx="14" fill="#141d3a"/><g fill="#fff"><circle cx="16" cy="20" r="2"/><circle cx="84" cy="16" r="2"/><circle cx="70" cy="34" r="1.6"/><circle cx="12" cy="50" r="1.6"/></g><path d="M10 96q16-34 88-30v16a14 14 0 0 1-14 14z" fill="#d9d3bf"/><g fill="#b7b09a"><ellipse cx="56" cy="80" rx="9" ry="4"/><ellipse cx="80" cy="74" rx="6" ry="3"/><ellipse cx="38" cy="90" rx="6" ry="3"/></g><g stroke="#c9d2de" stroke-width="3" stroke-linecap="round"><path d="M34 28L14 34M38 20L28 6M50 22L64 8M34 38L20 52"/></g><circle cx="44" cy="32" r="15" fill="#c9d2de"/><path d="M31 27q13 8 27 0M31 38q13 8 26 0" stroke="#7f8ca0" stroke-width="2.6" fill="none"/><circle cx="39" cy="26" r="4" fill="#fff"/><path d="M60 46l10 12" stroke="#fbbf24" stroke-width="3" stroke-dasharray="4 4"/>',
    platane: '<path d="M2 94h96" stroke="#d9b36b" stroke-width="7" stroke-linecap="round"/><circle cx="30" cy="32" r="24" fill="#4d9b6a"/><circle cx="70" cy="30" r="24" fill="#4d9b6a"/><circle cx="50" cy="22" r="20" fill="#6fb583"/><path d="M40 94q4-20 0-46h20q-4 26 0 46z" fill="#d9cda6"/><g fill="#8f9a78"><path d="M42 56q6-2 7 5-5 4-7-5zM52 66q6 0 5 8-6 0-5-8zM43 76q7 0 6 8-6 0-6-8zM52 50q6 0 5 6-5 0-5-6z"/></g><path d="M22 48v12M78 46v14M34 52v8" stroke="#5f8a3a" stroke-width="2.4"/><g fill="#b08a3c"><circle cx="22" cy="63" r="5"/><circle cx="78" cy="63" r="5"/><circle cx="34" cy="62" r="4"/></g>',
    elixir: '<rect x="42" y="4" width="16" height="12" rx="3" fill="#8a5a34"/><path d="M43 14h14v18q26 6 26 34v20q0 8-8 8H25q-8 0-8-8V66q0-28 26-34z" fill="#c98a1e" stroke="#7a4a00" stroke-width="3" stroke-linejoin="round"/><rect x="28" y="54" width="44" height="26" rx="4" fill="#fff6e0" stroke="#d6294f" stroke-width="3"/><path d="M50 78V60M50 68q-10 0-11-8 10 0 11 8zM50 72q10 0 11-8-10 0-11 8z" fill="#4d9b6a" stroke="#4d9b6a" stroke-width="3"/><path d="M26 66q0-14 12-20" stroke="#fbe0a0" stroke-width="4" fill="none" stroke-linecap="round"/>'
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
        ['Une chanson pour tous', 'Pour que personne n’oublie, le signe du grand jour est imprimé jusque sur les cartons de lait. Une chanson passe à la radio : Tiens ta droite, Svensson ! Et tout se passe bien : chacun roule doucement.']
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
    },
    '09-08': {
      femme: { dessin: 'micro', pages: [
        ['Patsy Cline, voix du Sud', 'Patsy Cline est née un 8 septembre, en 1932, en Virginie, aux États-Unis. Fille d’une couturière, elle sert des glaces et des sodas dans un drugstore. Le soir, elle chante, et tout le monde s’arrête pour l’écouter.'],
        ['Crazy', 'En 1961, un jeune auteur, Willie Nelson, lui propose Crazy. Au début, elle n’aime pas du tout cette chanson ! Elle finit par l’enregistrer. C’est un triomphe, et l’une des plus belles chansons d’amour d’Amérique.']
      ] },
      homme: { dessin: 'loupe', pages: [
        ['Peter Sellers le farceur', 'Peter Sellers est né un 8 septembre, en 1925, en Angleterre, dans une famille d’artistes. À deux semaines, il est déjà sur scène ! Plus tard, il fera rire toute l’Angleterre à la radio.'],
        ['L’inspecteur Clouseau', 'En 1963, La Panthère rose fait de lui l’inspecteur Clouseau, le policier le plus maladroit du cinéma. Il casse tout, tombe partout, et garde toujours l’air digne. Son drôle d’accent français, il l’avait inventé !']
      ] },
      jour: { dessin: 'ciseau', pages: [
        ['1504 : le David', 'Le 8 septembre 1504, Florence découvre une statue géante : le David de Michel-Ange. Plus de cinq mètres de haut ! Le sculpteur n’avait que 26 ans quand on lui a confié ce travail.'],
        ['Un marbre oublié', 'Le bloc de marbre attendait depuis une quarantaine d’années. D’autres sculpteurs avaient renoncé. Une fois finie, la statue traverse la ville en quatre jours, tirée doucement. Elle est toujours à Florence.']
      ] },
      nature: { dessin: 'muscardin', pages: [
        ['Le muscardin', 'Petit comme un pouce, le poil doré, de grands yeux noirs : c’est le muscardin. Il vit la nuit dans les haies. En septembre, il se régale de noisettes et de mûres, pour bien se préparer à l’hiver.'],
        ['Un grand dormeur', 'Il tisse un nid tout rond, avec de l’herbe et des feuilles, bien caché dans les ronces. Puis, tout l’hiver, il dort roulé en boule, sa queue touffue sur le nez. Il ne se réveille qu’aux beaux jours.']
      ] },
      culture: { dessin: 'eventail', pages: [
        ['Luis Mariano', 'Noël 1945, à Paris : un jeune Basque au sourire éclatant chante La Belle de Cadix. On manquait de tout, et voilà le soleil d’Espagne ! Le spectacle devait durer quelques semaines. Il a duré des années.'],
        ['Le prince de l’opérette', 'Il s’appelait Mariano Gonzalez, et il était né à Irun. Ancien élève des Beaux-Arts, il dessinait lui-même des costumes. Le Chanteur de Mexico, Mexico, Maman la plus belle du monde : toute la France chantait avec lui.']
      ] },
      region: { dessin: 'cathedralebrique', pages: [
        ['Albi la rouge', 'Au bord du Tarn, Albi est toute en briques. Sa cathédrale est l’une des plus grandes du monde bâties ainsi. Dehors, on dirait un château fort. Dedans, surprise : le plafond est entièrement peint, bleu et or.'],
        ['La ville de Toulouse-Lautrec', 'Le peintre des danseuses de Montmartre est né ici. Le palais des évêques lui sert de musée, avec un millier d’œuvres. Le bleu du pastel, une petite plante, avait fait la richesse du pays.']
      ] }
    },
    '09-09': {
      femme: { dessin: 'edelweiss', pages: [
        ['Une enfant de la Mélodie', 'Angela Cartwright est née un 9 septembre, en 1952, en Angleterre. Partie toute petite en Californie, elle joue dans un film à trois ans ! Plus tard, elle sera photographe.'],
        ['Elle était Brigitta', 'Vous l’avez vue dans La Mélodie du bonheur, en 1965. Des sept enfants qui chantent Do, ré, mi, elle est Brigitta, la brune aux longs cheveux. Puis elle part dans les étoiles avec la série Perdus dans l’espace.']
      ] },
      homme: { dessin: 'pilon', pages: [
        ['Le colonel et son poulet', 'Harland Sanders est né un 9 septembre, en 1890, aux États-Unis. Il a tout fait : fermier, cheminot, vendeur de pneus. Puis, dans sa station-service, il se met à servir à manger aux automobilistes.'],
        ['Une recette secrète', 'Son poulet frit, avec onze herbes et épices, attire les foules. On le nomme colonel, pour l’honneur ! À plus de 60 ans, il part vendre sa recette sur les routes. Toujours en costume blanc : la farine s’y voit moins.']
      ] },
      jour: { dessin: 'papillonnuit', pages: [
        ['1947 : un papillon en panne', 'Le 9 septembre 1947, à l’université Harvard, un ordinateur grand comme une pièce tombe en panne. Les techniciens cherchent partout. Et que trouvent-ils, coincé dans la machine ? Un papillon de nuit !'],
        ['Collé dans le cahier', 'Ils l’ont collé avec du ruban adhésif dans leur cahier, avec ce mot pour rire : premier vrai cas de bug trouvé. Car bug, en anglais, veut dire petite bête. Le papillon est encore dans un musée de Washington !']
      ] },
      nature: { dessin: 'hippopotame', pages: [
        ['L’hippopotame', 'Il vit dans l’eau, mais il ne nage presque pas ! Trop lourd, avec ses pattes courtes, l’hippopotame marche au fond de la rivière, en rebondissant. Il remonte respirer toutes les cinq minutes environ.'],
        ['Il a sa crème solaire', 'Sa peau craint le soleil. Alors elle fabrique toute seule un liquide un peu rouge, qui la protège. Le jour, il se baigne. La nuit, il sort brouter : une quarantaine de kilos d’herbe !']
      ] },
      culture: { dessin: 'poele', pages: [
        ['La poêle qui n’attache pas', 'Marc Grégoire était ingénieur, et pêcheur. Vers 1954, il met une matière très glissante sur ses cannes à pêche. Sa femme lui dit : et si tu en mettais sur mes casseroles ? La poêle Tefal était née !'],
        ['Elle conquiert l’Amérique', 'Fini, les œufs collés ! L’entreprise s’installe en 1956. En décembre 1960, un grand magasin de New York en met 200 en vente. Malgré la neige, tout est parti en deux jours. Même Jackie Kennedy avait la sienne.']
      ] },
      region: { dessin: 'jambon', pages: [
        ['Le jambon de Bayonne', 'Du jambon, du sel des sources du pays, et du temps : il faut au moins sept mois pour faire un jambon de Bayonne. Il sèche tout doucement, entre l’océan et les Pyrénées.'],
        ['Le sanglier du comte', 'On raconte que le comte Gaston Fébus blessa un jour un sanglier à la chasse. On le retrouva des mois plus tard dans une source salée, parfaitement conservé ! Chaque année, à Pâques, Bayonne fête son jambon.']
      ] }
    },
    '09-10': {
      femme: { dessin: 'chapeau', pages: [
        ['Schiaparelli l’audacieuse', 'Elsa Schiaparelli est née un 10 septembre, en 1890, à Rome. Installée à Paris, elle tricote un pull avec un grand nœud dessiné dedans, en trompe-l’œil. Une Américaine lui en commande aussitôt tout un lot !'],
        ['Un soulier sur la tête', 'Avec son ami le peintre Dalí, elle ose tout : un chapeau en forme de soulier, une robe blanche ornée d’un homard. Elle invente aussi un rose si vif qu’elle l’appelle shocking. Il fait encore de l’effet !']
      ] },
      homme: { dessin: 'guitare', pages: [
        ['José Feliciano', 'José Feliciano est né un 10 septembre, en 1945, sur l’île de Porto Rico. Il ne voit pas, mais il entend tout ! À neuf ans, il reçoit sa première guitare, et apprend seul, en écoutant la radio.'],
        ['Que sera ? Che sarà !', 'Sa guitare et sa voix douce font le tour du monde, avec Light My Fire, puis Che sarà. Et chaque mois de décembre, sa chanson Feliz Navidad résonne partout : il souhaite Joyeux Noël en deux langues.']
      ] },
      jour: { dessin: 'piednu', pages: [
        ['1960 : pieds nus à Rome', 'Le 10 septembre 1960, aux Jeux de Rome, on court le marathon le soir. Parmi les coureurs, un Éthiopien inconnu, Abebe Bikila. Ses chaussures lui font mal. Alors il court pieds nus, sur les pavés !'],
        ['À la lueur des torches', 'Des soldats éclairent la route avec des torches. Bikila file sans bruit, et passe seul sous l’arc de Constantin : 42 kilomètres en 2 heures et 15 minutes, un record ! Quatre ans plus tard, il gagnera encore.']
      ] },
      nature: { dessin: 'rosee', pages: [
        ['Les perles de la rosée', 'Un matin de septembre, l’herbe brille, et il n’a pourtant pas plu. C’est la rosée ! La nuit, l’herbe se refroidit. L’eau invisible de l’air se pose alors dessus, goutte après goutte.'],
        ['Elle aime le ciel clair', 'La rosée aime les nuits claires et sans vent. Le ciel couvert, lui, garde la chaleur comme une couverture. Et au petit matin, les toiles d’araignée deviennent des colliers de perles !']
      ] },
      culture: { dessin: 'traction', pages: [
        ['La Traction avant', 'Basse, élégante, souvent noire : la Traction de Citroën sort en 1934. Ses roues avant tirent la voiture, alors que d’habitude, l’arrière poussait. Elle tient la route comme aucune autre !'],
        ['400 000 kilomètres', 'Un hôtelier, François Lecot, a voulu prouver qu’elle était solide. En 1935 et 1936, il fait 400 000 kilomètres au volant de la sienne ! On en a construit près de 760 000, jusqu’en 1957. Et on la voit dans tant de films !']
      ] },
      region: { dessin: 'groshorloge', pages: [
        ['Rouen : le Gros-Horloge', 'À Rouen, on passe sous l’heure ! Le Gros-Horloge enjambe une rue piétonne depuis des siècles. Son mécanisme date de 1389 : c’est l’un des plus vieux d’Europe. Il est rond, doré, brillant comme un soleil.'],
        ['Une seule aiguille', 'Il n’a qu’une aiguille, celle des heures. Au bout, un petit agneau : celui de la ville. En bas, une image change chaque jour de la semaine. Et au-dessus, une boule montre si la lune est pleine.']
      ] }
    },
    '09-11': {
      femme: { dessin: 'cinema', pages: [
        ['La première étoile d’Europe', 'Asta Nielsen est née un 11 septembre, en 1881, à Copenhague, au Danemark. Avant Greta Garbo, avant Marlene Dietrich, c’est elle, la première grande vedette du cinéma en Europe.'],
        ['Elle joue Hamlet', 'Les films étaient muets : elle parlait avec ses grands yeux noirs. En quelques années, elle tourne des dizaines de films, applaudis dans le monde entier. En 1920, elle joue même Hamlet, le prince de Danemark !']
      ] },
      homme: { dessin: 'rose', pages: [
        ['Ronsard, prince des poètes', 'Pierre de Ronsard est né un 11 septembre, dit-on, en 1524, dans un manoir près de Vendôme. Jeune page à la cour, il devient presque sourd. Il renonce aux armes, ouvre les livres, et choisit la poésie.'],
        ['Mignonne, allons voir', 'Mignonne, allons voir si la rose… On l’a tous appris à l’école ! Il l’a écrit pour Cassandre. Il y eut ensuite Marie, puis Hélène. Une rose ancienne porte aujourd’hui le nom de Pierre de Ronsard.']
      ] },
      jour: { dessin: 'diamantbleu', pages: [
        ['1792 : le diamant bleu', 'Le 11 septembre 1792, à Paris, des voleurs entrent la nuit dans le Garde-Meuble, place de la Concorde. Ils emportent les bijoux des rois, et le grand diamant bleu de Louis XIV. Il disparaît !'],
        ['L’énigme résolue', 'En 2007, à Paris, un chercheur découvre, dans les réserves du Muséum, un modèle en plomb. C’est lui, le diamant bleu ! On comprend alors qu’il avait été retaillé. Il est aujourd’hui à Washington, sous le nom de Hope.']
      ] },
      nature: { dessin: 'nuage', pages: [
        ['Combien pèse un nuage ?', 'Un beau nuage blanc et rond a l’air léger comme du coton. Pourtant, toutes ses gouttes d’eau pèsent ensemble environ 500 tonnes : autant qu’une centaine d’éléphants !'],
        ['Pourquoi il ne tombe pas', 'C’est que ses gouttes sont minuscules. L’air chaud qui monte du sol les porte, comme il porte un planeur. Quand elles se rassemblent et grossissent, l’air ne peut plus les retenir : il pleut !']
      ] },
      culture: { dessin: 'chien', pages: [
        ['Boule et Bill', 'Un petit garçon en salopette bleue et son cocker : Boule et Bill naissent en 1959 dans le journal de Spirou. Leur père, le dessinateur belge Jean Roba, s’est inspiré de son fils et de son propre chien.'],
        ['Des oreilles qui parlent', 'Bill ne parle pas, mais ses oreilles disent tout. Il déteste le bain, adore dormir sur le canapé, et a pour meilleure amie Caroline, la tortue du jardin. À Jette, près de Bruxelles, les deux amis ont même leur statue.']
      ] },
      region: { dessin: 'fromage', pages: [
        ['Auvergne : le saint-nectaire', 'Dans les monts d’Auvergne, les vaches montent brouter l’herbe des volcans. De leur lait, on fait le saint-nectaire. Il mûrissait autrefois sur de la paille de seigle, dans des caves fraîches.'],
        ['À la table du Roi-Soleil', 'Un maréchal de France le fit goûter à Louis XIV, qui l’adora. Sous sa croûte grise, la pâte est souple, avec un goût de noisette. À la ferme, on le fait deux fois par jour, juste après la traite.']
      ] }
    },
    '09-12': {
      femme: { dessin: 'fiole', pages: [
        ['Irène, la fille de Marie', 'Irène Joliot-Curie est née un 12 septembre, en 1897, à Paris. Sa mère, c’est Marie Curie ! Petite, elle n’allait pas à l’école comme les autres : des savants, amis de la famille, lui faisaient la classe.'],
        ['Un Nobel à deux', 'Au laboratoire, elle rencontre Frédéric Joliot. Ils se marient et cherchent ensemble. En 1935, ils reçoivent le prix Nobel de chimie. Dans la famille Curie, on n’en est plus à un près !']
      ] },
      homme: { dessin: 'chateau', pages: [
        ['François Ier, le roi géant', 'François Ier est né un 12 septembre, en 1494, à Cognac. Ce roi de France était un géant pour son temps : il mesurait près de deux mètres ! Il aimait la chasse, la danse, les livres et les beaux châteaux.'],
        ['L’ami de Léonard', 'Il fait venir Léonard de Vinci près de lui, à Amboise. Le vieux peintre arrive avec La Joconde dans ses bagages : voilà pourquoi elle est en France ! On doit aussi à ce roi le château de Chambord.']
      ] },
      jour: { dessin: 'robemariee', pages: [
        ['1953 : le mariage de Jackie', 'Le 12 septembre 1953, à Newport, au bord de la mer, Jacqueline Bouvier épouse John Kennedy, un jeune sénateur. Dehors, la foule se presse. Sept ans plus tard, ils entreront à la Maison-Blanche.'],
        ['La robe sauvée des eaux', 'Dix jours avant, un tuyau éclate dans l’atelier de la couturière, Ann Lowe. La robe est perdue ! Elle avait demandé des semaines de travail. Ann Lowe et ses ouvrières la refont à temps !']
      ] },
      nature: { dessin: 'amanite', pages: [
        ['Rouge à pois blancs', 'C’est le champignon des contes de fées : l’amanite tue-mouches. On la voit en automne, sous les bouleaux et les sapins. On la regarde, mais on ne la mange surtout pas : elle est toxique !'],
        ['Des pois qui s’en vont', 'Jeune, elle est enfermée dans un voile blanc. Elle grandit, le voile craque : ses petits morceaux font les pois ! Une grosse pluie peut les laver. Autrefois, on la mettait dans du lait pour attraper les mouches.']
      ] },
      culture: { dessin: 'gants', pages: [
        ['Les Frères Jacques', 'Quatre messieurs en collants, gants blancs et chapeau : ce sont les Frères Jacques. Ils ne chantaient pas seulement : ils mimaient tout, avec les mains, les yeux, le chapeau. Chaque chanson devenait un petit film.'],
        ['La confiture, ça dégouline', 'Deux étaient vraiment frères, mais personne ne s’appelait Jacques ! Pendant plus de 35 ans, ils ont chanté Prévert et Queneau, La Queue du chat, et cette fameuse Confiture qui coule par les trous de la tartine.']
      ] },
      region: { dessin: 'tenture', pages: [
        ['Angers et sa tapisserie', 'Au château d’Angers, on marche le long d’une tapisserie de cent mètres ! C’est la tenture de l’Apocalypse, tissée il y a plus de 600 ans pour un duc d’Anjou. La plus grande du Moyen Âge encore debout.'],
        ['Sauvée de l’oubli', 'Après la Révolution, on en faisait des paillassons et on bouchait des trous avec ! Un chanoine d’Angers en a rassemblé les morceaux. On y voit des anges, des bêtes à sept têtes, et de jolis papillons.']
      ] }
    },
    '09-13': {
      femme: { dessin: 'bus', pages: [
        ['Claudette, de Saint-Mandé', 'Claudette Colbert est née un 13 septembre, en 1903, à Saint-Mandé, près de Paris. Ses parents tenaient une pâtisserie. La famille part pour New York, et la petite Française devient une étoile de Hollywood.'],
        ['New York-Miami', 'En 1934, elle joue une riche héritière en fuite dans un autocar, avec Clark Gable. Le film gagne cinq Oscars, dont le sien ! Coquette, elle voulait toujours être filmée du même côté : son profil gauche.']
      ] },
      homme: { dessin: 'chocolat', pages: [
        ['Roald Dahl et le chocolat', 'Roald Dahl est né un 13 septembre, en 1916, au pays de Galles. À son école, un grand chocolatier envoyait des boîtes à goûter aux élèves. Le petit Roald rêvait d’inventer la meilleure tablette du monde !'],
        ['La cabane au fond du jardin', 'Il a inventé mieux : Charlie et la chocolaterie. Il écrivait dans une cabane de son jardin, assis dans un vieux fauteuil, avec six crayons bien taillés. Deux heures le matin, deux heures l’après-midi, jamais plus.']
      ] },
      jour: { dessin: 'manette', pages: [
        ['1985 : le plombier du Japon', 'Le 13 septembre 1985, au Japon, sort un jeu vidéo : Super Mario Bros. Un petit plombier moustachu court, saute et cherche une princesse. Vos enfants, vos petits-enfants ont sûrement joué avec lui !'],
        ['Pourquoi une moustache ?', 'Le dessin était si petit qu’on n’avait pas la place de lui faire une bouche. Une moustache, et le tour était joué ! Quant aux champignons du jeu, ils viennent des vieux contes, où l’on croise des plantes magiques.']
      ] },
      nature: { dessin: 'poissonclown', pages: [
        ['Le poisson-clown', 'Orange, avec des bandes blanches, il a l’air maquillé pour le cirque. Le poisson-clown vit dans une anémone de mer, un animal qui pique. Lui ne craint rien : une couche spéciale le protège.'],
        ['Papa s’occupe de tout', 'Chacun rend service à l’autre : l’anémone le cache, et lui prend soin d’elle. Quand la femelle a pondu, c’est le père qui garde les œufs. Il les nettoie, et agite ses nageoires pour leur donner de l’air frais.']
      ] },
      culture: { dessin: 'gentleman', pages: [
        ['Arsène Lupin', 'Il entre par la fenêtre, vole les riches et laisse sa carte de visite. Arsène Lupin, gentleman cambrioleur, naît en juillet 1905 sous la plume du Normand Maurice Leblanc, dans la revue Je sais tout.'],
        ['L’homme aux mille visages', 'Chauffeur, vieillard, grand seigneur : il change si souvent de tête qu’il ne sait plus lui-même qui il est ! Il cache son trésor dans l’Aiguille d’Étretat. Et à la télévision, il avait le sourire de Georges Descrières.']
      ] },
      region: { dessin: 'socca', pages: [
        ['Nice : la socca', 'De la farine de pois chiche, de l’eau, de l’huile d’olive : c’est tout ! La socca cuit sur une grande plaque ronde en cuivre, au feu de bois. Elle sort dorée, un peu brûlée sur les bords.'],
        ['Avec les doigts !', 'On la mange brûlante, bien poivrée, dans un cornet de papier. Sur le marché du cours Saleya, on fait la queue pour elle. Au 19e siècle, des marchands la vendaient dans la rue, aux pêcheurs et aux travailleurs.']
      ] }
    },
    '09-14': {
      femme: { dessin: 'ombrelle', pages: [
        ['La maman de Marcel Pagnol', 'Nathalie Roussel est née un 14 septembre, en 1956. À 16 ans, elle gagne le concours d’un magazine et monte à Paris. Elle devient mannequin, chanteuse, puis comédienne.'],
        ['La douce Augustine', 'En 1990, elle est Augustine dans La Gloire de mon père et Le Château de ma mère. Robe claire, sourire timide, collines de Provence : tout le monde aurait voulu une maman comme celle du petit Marcel !']
      ] },
      homme: { dessin: 'phare', pages: [
        ['Théodore Botrel', 'Théodore Botrel est né un 14 septembre, en 1868, à Dinan, en Bretagne. Fils de forgeron, il est employé aux chemins de fer. Le soir, il écrit des chansons, et rêve de les chanter à Paris.'],
        ['J’aime Paimpol et sa falaise', 'En 1895, il chante La Paimpolaise dans un cabaret. Quel succès ! Seulement voilà : à Paimpol, il n’y a pas de falaise. Il n’y était jamais allé ! On raconte qu’il avait choisi ce mot parce que falaise rimait avec Paimpolaise !']
      ] },
      jour: { dessin: 'sonde', pages: [
        ['1959 : bonjour, la Lune !', 'Le 14 septembre 1959, juste après minuit à Moscou, un objet venu de la Terre touche la Lune. C’est la première fois ! Luna 2 est une boule de métal avec des antennes. Elle a volé plus de 33 heures.'],
        ['Un souvenir du voyage', 'À bord, des petites boules couvertes d’emblèmes, pour laisser une trace. Quelques jours plus tard, le Soviétique Khrouchtchev en offre une copie au président Eisenhower. Dix ans après, on y marchera !']
      ] },
      nature: { dessin: 'platane', pages: [
        ['Le platane', 'Sur la place du village, il fait de l’ombre aux joueurs de boules. Au bord des routes, il protégeait les voyageurs du soleil. Le platane peut vivre des siècles, même en ville, malgré la fumée des autos.'],
        ['Il change de peau', 'Son tronc grandit, mais pas son écorce : alors elle craque et tombe par plaques. Dessous, la peau neuve est claire, jaune ou verte. L’automne, il porte de petites boules qui pendent, comme à un sapin.']
      ] },
      culture: { dessin: 'ampoule', pages: [
        ['Le concours Lépine', 'En 1901, le préfet de police Louis Lépine veut aider les petits fabricants de jouets de Paris. Il organise un concours. Depuis, chaque année, des centaines d’inventeurs viennent y montrer leurs trouvailles.'],
        ['Du génie dans la cuisine', 'On y a vu passer un stylo à bille, le fer à repasser à vapeur, et en 1931 le moulin à légumes de Jean Mantelet. Il a sauvé bien des purées des grumeaux, et fait naître la marque Moulinex !']
      ] },
      region: { dessin: 'elixir', pages: [
        ['La liqueur de Fécamp', 'En 1863, en Normandie, Alexandre Le Grand retrouve une vieille recette. Des moines de Fécamp l’auraient inventée. Il en tire une liqueur dorée, la Bénédictine, avec 27 plantes et épices. La recette est secrète !'],
        ['Un palais pour une bouteille', 'Il fait bâtir pour elle un vrai palais, avec des tours et des vitraux. On y fabrique toujours la liqueur. On y montre aussi des centaines de fausses bouteilles : le monde entier avait voulu la copier !']
      ] }
    }
  }
};
