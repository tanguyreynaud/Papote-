/*
 * « Journal du jour » : les histoires d’avril, par date (mois-jour). Écrites avec nos mots, faits vérifiés sur deux sites
 * (liens dans android/journal-sources-04.md, règles dans android/journal-mode-d-emploi.md).
 */
(window.PapoteJournalMois = window.PapoteJournalMois || {})['04'] = {
  // Dessins propres à ce mois (100 × 100), en plus de ceux de loisirs-journal.js.
  dessins: {
    hirondelle: '<path d="M4 88h92" stroke="#8a5a34" stroke-width="6"/><path d="M50 46C36 20 18 14 4 16c12 8 18 20 26 32-6 12-10 24-22 36 16-6 26-12 34-20 10 6 20 12 34 14-10-8-16-16-20-24 10-6 24-14 40-18-18-2-34 2-46 10z" fill="#22365c"/><path d="M42 62c10 0 18-4 22-12-6-6-12-6-16-4-6 4-8 10-6 16z" fill="#f6ead2"/><circle cx="58" cy="44" r="7" fill="#c2532d"/><path d="M63 41l9-1-7 6z" fill="#22201d"/><circle cx="57" cy="42" r="2" fill="#fff"/>',
    poissonavril: '<path d="M50 4v18" stroke="#7b8794" stroke-width="3"/><path d="M44 22q6-6 12 0" fill="none" stroke="#7b8794" stroke-width="3"/><path d="M14 52q26-34 56-6l22-16-4 24 4 22-22-14q-30 28-56-10z" fill="#5bb0dc" stroke="#22365c" stroke-width="4" stroke-linejoin="round"/><circle cx="30" cy="48" r="5" fill="#fff"/><circle cx="30" cy="48" r="2.500" fill="#22201d"/><path d="M24 60q6 6 12 2" fill="none" stroke="#22365c" stroke-width="3" stroke-linecap="round"/><path d="M46 40q8 10 0 24M58 42q7 9 0 18" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>',
    ordinateur: '<rect x="16" y="12" width="68" height="52" rx="7" fill="#e8dfca" stroke="#8a7650" stroke-width="4"/><rect x="25" y="21" width="50" height="34" rx="3" fill="#1f3a2e"/><path d="M31 30h16M31 38h26M31 46h10" stroke="#6ee7a0" stroke-width="4" stroke-linecap="round"/><path d="M8 72h84l4 18H4z" fill="#d8cbb0" stroke="#8a7650" stroke-width="4" stroke-linejoin="round"/><path d="M18 79h64M16 85h68" stroke="#8a7650" stroke-width="3" stroke-dasharray="6 4"/>',
    papillonfleur: '<path d="M50 96V62" stroke="#3f8f5e" stroke-width="5"/><path d="M50 84c4-10 14-12 22-10-2 10-12 13-22 10z" fill="#4d9b6a"/><path d="M48 44C36 12 8 8 8 28c0 16 18 22 40 18zM52 44c12-32 40-36 40-16 0 16-18 22-40 18z" fill="#f59e0b" stroke="#7a3410" stroke-width="3"/><path d="M48 48C30 46 16 56 22 66c6 9 22 0 26-14zM52 48c18-2 32 8 26 18-6 9-22 0-26-14z" fill="#fbd35c" stroke="#7a3410" stroke-width="3"/><circle cx="24" cy="28" r="5" fill="#2f5fa8"/><circle cx="76" cy="28" r="5" fill="#2f5fa8"/><path d="M50 32v34" stroke="#4a2c12" stroke-width="6" stroke-linecap="round"/><path d="M50 32q-4-12-10-14M50 32q4-12 10-14" fill="none" stroke="#4a2c12" stroke-width="2.500"/>',
    caneton: '<path d="M4 76q24-8 46 0t46 0v18H4z" fill="#8fc3e3"/><path d="M20 62q-10-4-12-16 10 6 18 4 8-4 18-2 2-22 20-22 16 0 18 16 0 10-6 16 4 18-20 22-28 2-36-18z" fill="#b8b3a8" stroke="#5b554c" stroke-width="3"/><path d="M30 60q12-8 24 2-10 10-24-2z" fill="#8f8a80"/><circle cx="66" cy="38" r="3.500" fill="#22201d"/><path d="M80 38l14 5-14 6z" fill="#f59e0b"/>',
    station: '<rect x="4" y="4" width="92" height="92" rx="16" fill="#16213d"/><g transform="rotate(-20 50 50)"><ellipse cx="50" cy="50" rx="36" ry="28" fill="none" stroke="#e5e9f0" stroke-width="9"/><path d="M14 50h72M50 22v56" stroke="#aab4c4" stroke-width="5"/><circle cx="50" cy="50" r="9" fill="#e5e9f0" stroke="#7b8794" stroke-width="3"/></g><g fill="#fff"><circle cx="16" cy="18" r="1.800"/><circle cx="84" cy="22" r="1.800"/><circle cx="20" cy="84" r="1.800"/><circle cx="82" cy="82" r="2.200"/></g>',
    tulipe: '<path d="M50 50v44" stroke="#3f8f5e" stroke-width="6" stroke-linecap="round"/><path d="M50 92C30 86 22 68 24 50c14 8 24 22 26 42zM50 92c20-6 26-20 26-34-14 6-24 18-26 34z" fill="#4d9b6a"/><path d="M28 12c10 4 14 8 22-6 8 14 12 10 22 6 4 24-2 42-22 44-20-2-26-20-22-44z" fill="#e2422f"/><path d="M50 6c-10 14-12 34 0 50 12-16 10-36 0-50z" fill="#f7785f"/>',
    quatrechevaux: '<path d="M6 70q0-16 14-20l12-4q8-20 24-20 18 0 24 22 14 4 14 22z" fill="#ecd06f" stroke="#8a6a12" stroke-width="3"/><path d="M38 46q4-12 14-13v14zM57 33q12 1 16 15H57z" fill="#dff1fb" stroke="#8a6a12" stroke-width="2"/><path d="M55 50v20M6 62h10" stroke="#8a6a12" stroke-width="2.500"/><circle cx="15" cy="56" r="4" fill="#fff" stroke="#8a6a12" stroke-width="2"/><path d="M4 71h92" stroke="#7b8794" stroke-width="5" stroke-linecap="round"/><circle cx="26" cy="73" r="10" fill="#22201d"/><circle cx="76" cy="73" r="10" fill="#22201d"/><circle cx="26" cy="73" r="4" fill="#ecd06f"/><circle cx="76" cy="73" r="4" fill="#ecd06f"/>',
    rocamadour: '<rect x="4" y="6" width="92" height="88" rx="12" fill="#cfe6f7"/><path d="M4 94V34L30 18l66 4v72z" fill="#d9c9a4"/><path d="M12 94V48M34 94V30M88 94V34" stroke="#b7a377" stroke-width="3"/><path d="M42 22v-8h18v8z" fill="#f1e3c4" stroke="#8a6a3c" stroke-width="2"/><path d="M28 62V46h16v16zM46 62V36l7-10 7 10v26zM62 62V48h20v14z" fill="#f6ead2" stroke="#8a6a3c" stroke-width="2"/><path d="M26 46l10-8 10 8zM60 48l12-8 12 8z" fill="#a8552b"/><path d="M50 62V52q3-5 6 0v10z" fill="#6b4c26"/><path d="M20 90l10-7-6-5 14-6-4-6 18-3" fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round"/><path d="M4 86q20-8 40 2t52-4v10H4z" fill="#86c79b"/>',
    motard: '<circle cx="20" cy="72" r="16" fill="none" stroke="#22201d" stroke-width="6"/><circle cx="80" cy="72" r="16" fill="none" stroke="#22201d" stroke-width="6"/><circle cx="20" cy="72" r="4" fill="#7b8794"/><circle cx="80" cy="72" r="4" fill="#7b8794"/><path d="M20 72 38 52h26l16 20" fill="none" stroke="#7b8794" stroke-width="6"/><path d="M34 46q14-14 32-4l-4 12H40z" fill="#be3455" stroke="#5a1528" stroke-width="2"/><path d="M8 44q14-6 28 2l-2 8q-12-6-24-2z" fill="#22201d"/><path d="M66 42 60 26h-9M80 72 66 42" fill="none" stroke="#4b5563" stroke-width="5" stroke-linecap="round"/><circle cx="72" cy="40" r="6" fill="#fbbf24"/><rect x="42" y="56" width="18" height="18" rx="4" fill="#cfd6de" stroke="#4b5563" stroke-width="3"/><path d="M42 74H14" stroke="#7b8794" stroke-width="5" stroke-linecap="round"/>',
    poney: '<path d="M4 84q46-10 92 0v10H4z" fill="#dcb878"/><path d="M22 82 30 60q-10-4-10-16-8 4-14 14 0-20 18-22h34l16-20 6 2 2 8 10 10-4 8-14-4-6 14 14 14-10 2-14-10-22 2-8 20z" fill="#a8622d" stroke="#5a3410" stroke-width="2.500" stroke-linejoin="round"/><path d="M58 36 72 14l4 6-8 20z" fill="#5a3410"/><rect x="36" y="34" width="20" height="18" rx="3" fill="#f1d9a8" stroke="#7a4a26" stroke-width="3"/><path d="M36 36l10 8 10-8" fill="none" stroke="#7a4a26" stroke-width="3"/><circle cx="82" cy="24" r="2" fill="#22201d"/>',
    coucou: '<path d="M4 80q40-10 92-4" fill="none" stroke="#7a4a26" stroke-width="7" stroke-linecap="round"/><path d="M38 60 6 88l24-4 20-14z" fill="#5b6b8c"/><path d="M34 66q-2-26 24-34 12-4 20 4-2 32-26 40-14 2-18-10z" fill="#e8edf3" stroke="#5b6b8c" stroke-width="2"/><path d="M34 62q0-24 24-32l-2 24-16 16z" fill="#8293b3"/><path d="M48 60h20M46 67h16M54 53h18" stroke="#5b6b8c" stroke-width="2.500"/><circle cx="70" cy="28" r="14" fill="#8293b3"/><circle cx="74" cy="25" r="4" fill="#fbbf24"/><circle cx="74" cy="25" r="2" fill="#22201d"/><path d="M83 26l11 5-12 3z" fill="#4b3a22"/><path d="M12 16q6-8 6 2M26 10q6-8 6 2" fill="none" stroke="#2f5fa8" stroke-width="3" stroke-linecap="round"/>',
    cubecouleurs: '<path d="M50 6 90 26 50 46 10 26z" fill="#fff"/><path d="M10 26 50 46v48L10 74z" fill="#e2422f"/><path d="M90 26 50 46v48l40-20z" fill="#2f5fa8"/><path d="M10 26l13.300 6.700v16L10 42zM36.700 55.300 50 62v16l-13.300-6.700z" fill="#3f9b5e"/><path d="M50 62l13.300-6.700v16L50 78zM76.700 32.700 90 26v16l-13.300 6.700z" fill="#fbbf24"/><path d="M36.700 12.700 50 19.300 36.700 26 23.300 19.300z" fill="#ee7f2d"/><path d="M50 6 90 26 50 46 10 26zM10 26v48l40 20 40-20V26M50 46v48M23.300 32.700v48M36.700 39.300v48M63.300 39.300v48M76.700 32.700v48M10 42l40 20 40-20M10 58l40 20 40-20M23.300 19.300l40 20M36.700 12.700l40 20M76.700 19.300l-40 20M63.300 12.700l-40 20" fill="none" stroke="#22201d" stroke-width="3" stroke-linejoin="round"/>',
    biscuit: '<path d="M12 20q-4-10 6-8l6 4 6-4 7 4 6-4 7 4 7-4 6 4 7-4 6 4 6-4q10-2 6 8l-3 6 4 7-4 6 4 7-4 7 4 6-4 7 3 6q4 10-6 8l-6-4-6 4-7-4-6 4-7-4-7 4-6-4-7 4-6-4-6 4q-10 2-6-8l3-6-4-7 4-6-4-7 4-7-4-6 4-7z" fill="#e9b765" stroke="#a8722b" stroke-width="3" stroke-linejoin="round"/><rect x="22" y="26" width="56" height="42" rx="3" fill="#f3cf8b"/><g fill="#a8722b"><circle cx="30" cy="34" r="2.200"/><circle cx="43" cy="34" r="2.200"/><circle cx="57" cy="34" r="2.200"/><circle cx="70" cy="34" r="2.200"/><circle cx="30" cy="47" r="2.200"/><circle cx="43" cy="47" r="2.200"/><circle cx="57" cy="47" r="2.200"/><circle cx="70" cy="47" r="2.200"/><circle cx="30" cy="60" r="2.200"/><circle cx="43" cy="60" r="2.200"/><circle cx="57" cy="60" r="2.200"/><circle cx="70" cy="60" r="2.200"/></g>',
    pissenlit: '<path d="M34 50q-4 24 4 46M70 40q4 30-14 56" fill="none" stroke="#6fa34a" stroke-width="5" stroke-linecap="round"/><path d="M46 96Q20 92 6 74l14 2-4-10 16 10 0-8q12 12 14 28z" fill="#4d9b6a"/><circle cx="34" cy="36" r="22" fill="#f8c21c"/><g stroke="#e09a06" stroke-width="3" stroke-linecap="round"><path d="M34 16v12M34 44v12M14 36h12M42 36h12M20 22l8 8M40 42l8 8M20 50l8-8M40 30l8-8"/></g><circle cx="70" cy="28" r="17" fill="#eef3f8" stroke="#c3cfdc" stroke-width="2"/><g stroke="#a9b7c6" stroke-width="1.800"><path d="M70 28V12M70 28l12-11M70 28h16M70 28l11 12M70 28v16M70 28 59 40M70 28H54M70 28 59 17"/></g><circle cx="70" cy="28" r="3" fill="#8a7650"/><path d="M90 58l4-6M92 58l-6-5" stroke="#a9b7c6" stroke-width="2"/>',
    carrousel: '<path d="M6 40 50 8l44 32z" fill="#e2422f" stroke="#8f2d12" stroke-width="3" stroke-linejoin="round"/><path d="M28 40 50 8l22 32z" fill="#fff3d6"/><path d="M6 40q7 9 14.600 0 7.400 9 14.700 0 7.300 9 14.700 0 7.300 9 14.600 0 7.400 9 14.700 0 7.300 9 14.700 0z" fill="#fbbf24"/><circle cx="50" cy="8" r="4" fill="#fbbf24"/><path d="M50 44v42M22 44v42M78 44v42" stroke="#d9a22e" stroke-width="4"/><path d="M10 72q2-10 12-10h6l6-8 5 4-3 8-4 8H14zM66 72q2-10 12-10h6l6-8 5 4-3 8-4 8H70z" fill="#5b94dc" stroke="#22365c" stroke-width="2"/><path d="M6 86h88v8H6z" fill="#8b5cf6"/>',
    oeil: '<path d="M4 54Q50 8 96 54 50 92 4 54z" fill="#fff" stroke="#22201d" stroke-width="5" stroke-linejoin="round"/><circle cx="50" cy="52" r="20" fill="#5b94dc"/><circle cx="50" cy="52" r="9" fill="#22201d"/><circle cx="56" cy="45" r="4" fill="#fff"/><path d="M14 40 6 28M30 27l-6-13M50 22V8M70 27l6-13M86 40l8-12" stroke="#22201d" stroke-width="5" stroke-linecap="round"/>',
    couplescooter: '<circle cx="24" cy="80" r="12" fill="#22201d"/><circle cx="80" cy="80" r="12" fill="#22201d"/><circle cx="24" cy="80" r="4" fill="#cfd6de"/><circle cx="80" cy="80" r="4" fill="#cfd6de"/><path d="M8 72q2-22 24-20h18l4 18h12l4-34h8l6 40-10-4-10 10H40q-4-14-16-14-10 0-16 4z" fill="#8fc7a8" stroke="#2f6b4c" stroke-width="3" stroke-linejoin="round"/><path d="M12 48h34v6H12z" fill="#7a4a26"/><path d="M70 36 62 28" stroke="#4b5563" stroke-width="5" stroke-linecap="round"/><circle cx="80" cy="42" r="5" fill="#fbbf24"/><path d="M34 34C22 24 26 14 33 17q3 1 3 4 1-3 4-4c7-2 10 8-6 17z" fill="#d9487d"/>',
    moai: '<rect x="4" y="8" width="92" height="84" rx="12" fill="#cfe6f7"/><path d="M4 58h92v10H4z" fill="#3f8fb8"/><path d="M4 66q46-10 92 0v14a12 12 0 0 1-12 12H16A12 12 0 0 1 4 80z" fill="#86c79b"/><path d="M34 88 32 56l-4-4V34l5-4V16q18-8 36 0v14l4 4v18l-5 6-2 30z" fill="#8d8578" stroke="#564f45" stroke-width="3" stroke-linejoin="round"/><path d="M34 32h32v6H34z" fill="#564f45"/><path d="M47 36h7l5 20H43z" fill="#a69d8f" stroke="#564f45" stroke-width="2"/><path d="M42 66h18" stroke="#564f45" stroke-width="4" stroke-linecap="round"/>',
    cigogne: '<path d="M22 92 34 78h40l12 14z" fill="#8a5a34"/><path d="M26 84h56M30 90h50" stroke="#5a3410" stroke-width="2.500"/><path d="M50 80V60M58 80V60" stroke="#e2422f" stroke-width="4"/><path d="M28 52q20-20 40-8-2 20-22 20-12 0-18-12z" fill="#fff" stroke="#9aa3ad" stroke-width="2"/><path d="M14 54q18-10 36 0-8 14-24 10z" fill="#22201d"/><path d="M60 50q-4-16 4-28" fill="none" stroke="#9aa3ad" stroke-width="13" stroke-linecap="round"/><path d="M60 50q-4-16 4-28" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round"/><circle cx="66" cy="20" r="8" fill="#fff" stroke="#9aa3ad" stroke-width="2"/><circle cx="68" cy="18" r="2" fill="#22201d"/><path d="M73 17l23 10-24-2z" fill="#e2422f"/>',
    kouglof: '<path d="M6 82h88" stroke="#7b8794" stroke-width="6" stroke-linecap="round"/><path d="M12 80q0-40 24-50h28q24 10 24 50z" fill="#c8843a" stroke="#7a4a1c" stroke-width="3"/><path d="M30 80q-2-34 10-50M50 80V32M70 80q2-34-10-50" fill="none" stroke="#8f5a22" stroke-width="4"/><ellipse cx="50" cy="31" rx="17" ry="7" fill="#7a4a1c"/><path d="M20 50q14-26 30-22 18-4 30 22-8-6-14 0-8-8-16 0-8-8-16 0-6-6-14 0z" fill="#fff" opacity=".9"/><g fill="#f3dfbd" stroke="#a8722b" stroke-width="1.500"><ellipse cx="34" cy="30" rx="4" ry="6"/><ellipse cx="50" cy="25" rx="4" ry="6"/><ellipse cx="66" cy="30" rx="4" ry="6"/></g>',
    bottes: '<path d="M14 10h22v44l22 14v18H40l-6-8v8H14z" fill="#d5dde6" stroke="#7b8794" stroke-width="4" stroke-linejoin="round"/><path d="M52 10h22v44l20 14v18H78l-6-8v8H60" fill="#eef3f8" stroke="#7b8794" stroke-width="4" stroke-linejoin="round"/><path d="M20 18v28M58 18v28" stroke="#fff" stroke-width="4" stroke-linecap="round"/><g fill="#fbbf24"><path d="M44 14l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM88 24l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/></g>',
    broche: '<ellipse cx="28" cy="34" rx="25" ry="8" transform="rotate(18 28 34)" fill="#8fd3c8" stroke="#b8862b" stroke-width="3"/><ellipse cx="72" cy="34" rx="25" ry="8" transform="rotate(-18 72 34)" fill="#8fd3c8" stroke="#b8862b" stroke-width="3"/><ellipse cx="29" cy="54" rx="22" ry="7" transform="rotate(-14 29 54)" fill="#bfe6df" stroke="#b8862b" stroke-width="3"/><ellipse cx="71" cy="54" rx="22" ry="7" transform="rotate(14 71 54)" fill="#bfe6df" stroke="#b8862b" stroke-width="3"/><path d="M50 26v66" stroke="#2f7d74" stroke-width="8" stroke-linecap="round"/><path d="M46 60h8M46 70h8M46 80h8" stroke="#fbbf24" stroke-width="3"/><circle cx="50" cy="20" r="10" fill="#3aa394" stroke="#b8862b" stroke-width="3"/><circle cx="45" cy="17" r="3.500" fill="#e2422f"/><circle cx="55" cy="17" r="3.500" fill="#e2422f"/>',
    jacinthe: '<path d="M50 96Q56 50 44 18q-4-8-14-6" fill="none" stroke="#4d9b6a" stroke-width="5" stroke-linecap="round"/><path d="M50 96Q30 76 26 50M52 96q18-18 24-44" fill="none" stroke="#6fb584" stroke-width="7" stroke-linecap="round"/><g fill="#5b6fd6" stroke="#36459c" stroke-width="2" stroke-linejoin="round"><path d="M24 12q8-2 10 6l-2 14-5-3-4 4-4-5-5 1q4-14 10-17z"/><path d="M44 24q8 0 8 8l-4 14-4-4-5 3-2-5-5 0q4-14 12-16z"/><path d="M52 34q10 0 12 8l0 14-5-3-5 4-3-5-5 1q1-14 6-19z"/><path d="M52 54q10-2 13 7l2 13-6-2-4 4-4-5-5 2q0-13 4-19z"/></g>',
    caramel: '<path d="M22 38 6 26l2 18-6 8 8 8-2 16 16-12zM78 38l16-12-2 18 6 8-8 8 2 16-16-12z" fill="#fbbf24" stroke="#b8860b" stroke-width="3" stroke-linejoin="round"/><rect x="20" y="34" width="60" height="32" rx="6" fill="#f8d34c" stroke="#b8860b" stroke-width="3"/><path d="M30 34v32M42 34v32M54 34v32M66 34v32" stroke="#d6452b" stroke-width="5"/>',
    cornet: '<path d="M0 60h100v40H0z" fill="#7fc3dd"/><path d="M0 60h100V46q-20-10-50-4T0 48z" fill="#7dbb7a"/><path d="M4 56q46 10 92-6-8 28-20 30H28Q12 78 4 56z" fill="#5a4632" stroke="#33271b" stroke-width="3" stroke-linejoin="round"/><circle cx="34" cy="50" r="9" fill="#6fb544"/><circle cx="50" cy="48" r="9" fill="#f3f0e0"/><circle cx="65" cy="49" r="8" fill="#e2422f"/><path d="M76 50l8-14M80 50l10-10" stroke="#f08a24" stroke-width="5" stroke-linecap="round"/><path d="M8 90h24M60 92h30" stroke="#fff" stroke-width="3" stroke-linecap="round"/>',
    sitar: '<path d="M84 6 46 58" stroke="#7a4a22" stroke-width="10" stroke-linecap="round"/><circle cx="33" cy="70" r="23" fill="#c9782e" stroke="#7a4a22" stroke-width="4"/><circle cx="33" cy="70" r="13" fill="#e3a75c"/><path d="M86 8 28 76M82 5 25 72" stroke="#fff3d6" stroke-width="1.800"/><path d="M24 72l10 8" stroke="#3a2413" stroke-width="4" stroke-linecap="round"/><g stroke="#fbbf24" stroke-width="3" stroke-linecap="round"><path d="M56 38l8 6M62 30l8 6M68 22l8 6"/></g><path d="M80 2l10 8M90 14l7 4M74 4l-6-4" stroke="#3a2413" stroke-width="4" stroke-linecap="round"/>',
    metre: '<g transform="rotate(-20 50 50)"><rect x="2" y="36" width="96" height="28" rx="4" fill="#f8d34c" stroke="#a87808" stroke-width="4"/><path d="M12 38v14M21 38v8M30 38v8M39 38v14M48 38v8M57 38v8M66 38v14M75 38v8M84 38v8" stroke="#4a3608" stroke-width="3"/></g>',
    verterre: '<path d="M0 34h100v66H0z" fill="#8a5a34"/><path d="M0 34h100v8H0z" fill="#6fb544"/><path d="M12 34l4-14 5 14M70 34l6-18 5 18" fill="#6fb544"/><path d="M16 60q14-16 28 0t28 2q8-8 14 4" fill="none" stroke="#5a3820" stroke-width="18" stroke-linecap="round"/><path d="M16 60q14-16 28 0t28 2q8-8 14 4" fill="none" stroke="#ee9a94" stroke-width="10" stroke-linecap="round"/><path d="M56 62l3 10M62 64l2 9" stroke="#d2726c" stroke-width="3"/><circle cx="30" cy="88" r="3" fill="#c79a6c"/><circle cx="78" cy="90" r="4" fill="#c79a6c"/>',
    cuisine: '<path d="M4 62h92v8H4zM12 70h8v26h-8zM80 70h8v26h-8z" fill="#9a6232"/><path d="M34 62V34q0-6 5-10V10h10v14q5 4 5 10v28z" fill="#3f7d57" stroke="#23482f" stroke-width="3"/><path d="M36 40h16v14H36z" fill="#fff3d6"/><path d="M60 44h12l-2 18h-8zM16 44h12l-2 18h-8z" fill="#d9ecf5" stroke="#7b8794" stroke-width="3"/><path d="M77 54q4-8 12-6v14H76z" fill="#e6b76a"/><path d="M20 4h60" stroke="none"/>',
    ocre: '<rect width="100" height="100" rx="14" fill="#cfe6f7"/><path d="M0 100V52l14-24 12 14L40 16l14 22 12-14 14 20 20-14v70z" fill="#d9632b"/><path d="M0 100V72l18-14 16 12 20-18 18 16 28-12v44z" fill="#e88b34"/><path d="M0 100V88q30-14 50-4t50-4v20z" fill="#f4c04e"/><path d="M88 34V18" stroke="#6b4a2a" stroke-width="3"/><path d="M80 22l8-18 8 18z" fill="#3f8f5b"/>',
    chanson: '<rect width="100" height="100" rx="14" fill="#1b2447"/><path d="M62 12a22 22 0 1 0 18 34 24 24 0 0 1-18-34z" fill="#fbe08a"/><path d="M8 72q6-14 10 0t10 0q4-26 9 0t8 2q5-20 9 0t9-2q4-16 8 0t9 0q5-10 11 0" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path d="M8 90h84" stroke="#7f93c9" stroke-width="3" stroke-dasharray="4 5"/><circle cx="20" cy="20" r="2" fill="#fff"/><circle cx="32" cy="40" r="2" fill="#fff"/><circle cx="88" cy="16" r="2" fill="#fff"/>',
    rossignol: '<path d="M6 84q46-12 88 0" fill="none" stroke="#6b4a2a" stroke-width="6" stroke-linecap="round"/><path d="M30 80 8 62l16-2q6-24 28-26 6-14 20-12 12 2 12 14l-6 6q0 32-28 36-14 2-20 2z" fill="#a8764a"/><path d="M50 42q14 0 22 8-2 24-26 28-6-22 4-36z" fill="#ecdcc2"/><path d="M28 60q14-18 28-8-4 20-26 20z" fill="#8a5a34"/><path d="M83 30l12-4-8 10zM82 38l10 6-12-2z" fill="#e8a13c"/><circle cx="74" cy="32" r="3" fill="#22201d"/><path d="M46 80v6M54 78v7" stroke="#6b4a2a" stroke-width="3"/><circle cx="18" cy="20" r="10" fill="#fbe08a"/><circle cx="23" cy="17" r="8" fill="#e4f4f2"/>',
    milo: '<g transform="translate(-12 0) scale(1.250 1)"><path d="M40 94h30l-4-26q6-10 0-22l-4-12-10-4-14 6-2 12q4 8 2 16-6 14 2 30z" fill="#eee8dc" stroke="#a39a86" stroke-width="3" stroke-linejoin="round"/><path d="M36 62q16 8 31 2l3 30H40q-8-18-4-32z" fill="#d9d1bf" stroke="#a39a86" stroke-width="3" stroke-linejoin="round"/><path d="M46 66l4 26M56 68l4 24" stroke="#a39a86" stroke-width="2"/><path d="M46 32l-1-8h10l1 8z" fill="#eee8dc"/><ellipse cx="50" cy="17" rx="9" ry="11" fill="#eee8dc" stroke="#a39a86" stroke-width="3"/><path d="M41 14q8-12 19 0l4-2-2 8q-8-8-21-6z" fill="#c9c0ab"/></g>',
    cinemuet: '<rect x="4" y="14" width="92" height="72" rx="8" fill="#2b2622"/><rect x="18" y="22" width="64" height="56" fill="#f6ead2"/><g fill="#f6ead2"><path d="M8 22h6v8H8zM8 38h6v8H8zM8 54h6v8H8zM8 70h6v8H8zM86 22h6v8h-6zM86 38h6v8h-6zM86 54h6v8h-6zM86 70h6v8h-6z"/></g><path d="M34 78q0-18 16-18t16 18z" fill="#d9779b"/><path d="M33 58q-8-24 17-26 25 2 17 26-6 4-6-6-11 4-22-4-1 12-6 10z" fill="#d9a22e"/><circle cx="50" cy="50" r="12" fill="#f3c9a5"/><path d="M36 42q4-14 14-14t14 14q-14-6-28 0z" fill="#e8b93a"/><circle cx="46" cy="50" r="1.800" fill="#22201d"/><circle cx="54" cy="50" r="1.800" fill="#22201d"/><path d="M46 56q4 3 8 0" fill="none" stroke="#b83a2e" stroke-width="2" stroke-linecap="round"/>',
    plateaujeu: '<rect x="8" y="14" width="84" height="76" rx="5" fill="#d7ecd9" stroke="#2f5d43" stroke-width="4"/><path d="M24 14v76M76 14v76M8 30h84M8 74h84M37 14v16M50 14v16M63 14v16M37 74v16M50 74v16M63 74v16M8 45h16M8 60h16M76 45h16M76 60h16" stroke="#2f5d43" stroke-width="2.500"/><path d="M25 16h11v5H25zM51 16h11v5H51z" fill="#8a5a34"/><path d="M78 31h5v13h-5zM78 61h5v12h-5z" fill="#e2422f"/><path d="M38 75h11v5H38zM64 75h11v5H64z" fill="#3d7bd0"/><path d="M34 62V50l8-7 8 7v12z" fill="#3f8f5b"/><rect x="54" y="46" width="14" height="14" rx="3" fill="#fff" stroke="#22201d" stroke-width="2" transform="rotate(14 61 53)"/><circle cx="59" cy="50" r="1.800"/><circle cx="64" cy="56" r="1.800"/><circle cx="61.500" cy="53" r="1.800"/>',
    gouffre: '<rect width="100" height="100" rx="14" fill="#5a4a3c"/><path d="M0 0h100v24H0z" fill="#6fb544"/><path d="M22 14h56l-8 50H30z" fill="#cfe6f7"/><path d="M22 14l8 50h10l-6-50zM78 14l-8 50H60l6-50z" fill="#8a7460"/><path d="M8 76h84v12q-42 14-84 0z" fill="#2f8fa3"/><path d="M34 74h32q-4 12-16 12t-16-12z" fill="#7a4a22"/><circle cx="50" cy="65" r="5" fill="#f3c9a5"/><path d="M44 74q0-6 6-6t6 6z" fill="#d6452b"/><path d="M14 40l4 18 4-18zM80 44l4 16 4-16z" fill="#c9b79c"/>',
    famille: '<path d="M6 94V52l28-22 28 22v42z" fill="#f3f0e6" stroke="#7a6a55" stroke-width="4" stroke-linejoin="round"/><path d="M2 54 34 26l32 28" fill="none" stroke="#a4532f" stroke-width="7" stroke-linejoin="round"/><path d="M28 94V72h13v22z" fill="#8a5a34"/><path d="M14 58h11v10H14zM44 58h11v10H44z" fill="#fbbf24"/><path d="M60 94q4-34 20-34t18 34z" fill="#4d9b6a"/><circle cx="80" cy="42" r="15" fill="#3f8f5b"/><path d="M80 94V48" stroke="#6b4a2a" stroke-width="5"/>',
    cascade: '<path d="M50 24v16" stroke="#22201d" stroke-width="4"/><path d="M4 14 96 10" stroke="#6b7785" stroke-width="5" stroke-linecap="round"/><path d="M50 12v14" stroke="#6b7785" stroke-width="3"/><path d="M30 20q20-10 44 0 6 10-6 14H40q-12-4-10-14z" fill="#3d7bd0" stroke="#22365c" stroke-width="3"/><path d="M34 24h14v8H38z" fill="#d9ecf5"/><path d="M74 24l20 4" stroke="#22365c" stroke-width="5" stroke-linecap="round"/><path d="M52 36v16" stroke="#8a7650" stroke-width="3" stroke-dasharray="5 3"/><circle cx="52" cy="62" r="7" fill="#f3c9a5"/><path d="M45 60q2-8 14-5l-2 3z" fill="#3a2413"/><path d="M52 70v13" stroke="#f3f0e6" stroke-width="12" stroke-linecap="round"/><path d="M52 71V51M54 76l12-6" stroke="#f3c9a5" stroke-width="4" stroke-linecap="round"/><path d="M50 88l-10 8M55 88l12 4" stroke="#22365c" stroke-width="5" stroke-linecap="round"/>',
    lezard: '<rect y="48" width="100" height="52" fill="#d8c5a0"/><path d="M0 66h100M0 84h100M30 48v18M70 48v18M50 66v18M16 84v16M80 84v16" stroke="#b39d74" stroke-width="3"/><circle cx="84" cy="18" r="11" fill="#fbbf24"/><path d="M14 46q-10-18 6-26 12-4 10 8" fill="none" stroke="#6b8f3a" stroke-width="6" stroke-linecap="round"/><path d="M14 46q20-10 42-6 8-10 22-4 10 4 12 8-10 6-20 4-26 8-56-2z" fill="#7fa845" stroke="#4d6a24" stroke-width="3" stroke-linejoin="round"/><path d="M32 46l-6 10M42 46l6 10M56 46l-2 11M64 46l8 9" stroke="#6b8f3a" stroke-width="4" stroke-linecap="round"/><circle cx="78" cy="40" r="2.500" fill="#22201d"/><path d="M28 43q14-4 28 0" stroke="#4d6a24" stroke-width="3" stroke-dasharray="4 4" fill="none"/>',
    canele: '<path d="M18 78h64l4 10H14z" fill="#d5dde6"/><path d="M26 80q-4-30 4-50 20-10 40 0 8 20 4 50z" fill="#7a3f1a" stroke="#4e2610" stroke-width="4" stroke-linejoin="round"/><path d="M38 34q-4 22-2 44M50 32v46M62 34q4 22 2 44" fill="none" stroke="#4e2610" stroke-width="4"/><ellipse cx="50" cy="30" rx="20" ry="7" fill="#a35a28"/><ellipse cx="50" cy="30" rx="10" ry="3" fill="#5f3014"/><path d="M31 44q-2 14 0 28" stroke="#c98a4a" stroke-width="4" fill="none" stroke-linecap="round"/>',
    baguettefee: '<path d="M18 90 60 40" stroke="#8b5cf6" stroke-width="7" stroke-linecap="round"/><path d="M66 6l7 17 18 1-14 12 5 18-16-10-16 10 5-18-14-12 18-1z" fill="#fbbf24" stroke="#c98a0c" stroke-width="3" stroke-linejoin="round"/><g fill="#c4a7f5"><circle cx="22" cy="28" r="4"/><circle cx="34" cy="14" r="3"/><circle cx="82" cy="72" r="4"/><circle cx="62" cy="80" r="3"/><circle cx="14" cy="54" r="3"/></g>',
    dromadaire: '<path d="M0 82q50-14 100 0v18H0z" fill="#e8bd6c"/><circle cx="18" cy="18" r="10" fill="#fbbf24"/><path d="M28 86V58q0-8 8-10 8-22 18-20 8 2 12 20 8 4 10-6l2-20q2-8 12-6l8 4-2 6h-8l-4 24q-2 12-12 12v24h-6V66H38v20z" fill="#c98f4e" stroke="#7a5226" stroke-width="3" stroke-linejoin="round"/><path d="M42 40q10-10 24 6l-2 8H42z" fill="#d6452b" stroke="#8f2d12" stroke-width="2"/><circle cx="87" cy="21" r="1.800" fill="#22201d"/><path d="M28 60q-6 4-4 12" fill="none" stroke="#7a5226" stroke-width="3" stroke-linecap="round"/>',
    epingle: '<path d="M22 30q-10 0-10 10t10 10h58M22 30h50" fill="none" stroke="#7b8794" stroke-width="6" stroke-linecap="round"/><path d="M70 24h14q10 0 10 14v6q0 12-10 12h-6V38h-8z" fill="#5bb0dc" stroke="#22365c" stroke-width="3" stroke-linejoin="round"/><circle cx="21" cy="40" r="5" fill="none" stroke="#7b8794" stroke-width="4"/><path d="M20 64h60l-4 24q-26 8-52 0z" fill="#fff" stroke="#b9c6d3" stroke-width="3" stroke-linejoin="round"/><path d="M32 70q18 8 36 0" fill="none" stroke="#dbe4ec" stroke-width="3"/>',
    taupe: '<path d="M0 62h100v38H0z" fill="#6fb544"/><path d="M8 76q14-34 42-34t42 34q-42 16-84 0z" fill="#7a4f2c"/><path d="M28 66q-2-36 22-36t22 36q-22 10-44 0z" fill="#3a3440"/><path d="M50 40q10 4 8 12l-8 5-8-5q-2-8 8-12z" fill="#5a5262"/><ellipse cx="50" cy="55" rx="6" ry="5" fill="#ee9a94"/><circle cx="40" cy="44" r="2" fill="#fff"/><circle cx="60" cy="44" r="2" fill="#fff"/><path d="M22 66q-4-8 4-10 8 0 10 8M78 66q4-8-4-10-8 0-10 8" fill="#ee9a94" stroke="#c0706a" stroke-width="2"/><path d="M42 58l-14 2M58 58l14 2" stroke="#9a92a2" stroke-width="1.800"/>',
    mariniere: '<path d="M34 12 8 26 2 72l14 3 6-28v43h56V47l6 28 14-3-6-46-26-14q-16 12-32 0z" fill="#fff" stroke="#22365c" stroke-width="4" stroke-linejoin="round"/><path d="M24 36h52M24 48h52M24 60h52M24 72h52M24 83h52M8 40l12 3M6 52l12 3M4 63l12 3M92 40l-12 3M94 52l-12 3M96 63l-12 3" stroke="#2b4a8f" stroke-width="5"/>',
    colmar: '<rect width="100" height="100" rx="14" fill="#cfe6f7"/><path d="M4 72V36l16-16 16 16v36zM36 72V30l14-16 14 16v42zM64 72V38l16-16 16 16v34z" fill="#f6d9a0"/><path d="M4 72V36h32v36z" fill="#e88f7a"/><path d="M36 72V30h28v42z" fill="#8fc4a4"/><path d="M4 36l16-16 16 16zM36 30l14-16 14 16zM64 38l16-16 16 16z" fill="#a4532f"/><g stroke="#6b4a2a" stroke-width="2.500" fill="none"><path d="M4 53h32M20 36v36M36 50h28M50 30v42M64 54h32M80 38v34M4 53l16 19M36 50l14 22M80 54l16 18"/></g><path d="M0 72h100v14q0 14-14 14H14Q0 100 0 86z" fill="#5fa8c9"/><path d="M28 80h44q-4 10-12 10H40q-8 0-12-10z" fill="#7a4a22"/><g fill="#e2422f"><circle cx="10" cy="70" r="3"/><circle cx="18" cy="70" r="3"/><circle cx="26" cy="70" r="3"/><circle cx="72" cy="70" r="3"/><circle cx="82" cy="70" r="3"/></g>',
    robes: '<path d="M36 12h8l6 8 6-8h8l2 26 18 52q-34 10-68 0l18-52z" fill="#f29ab4" stroke="#b5476c" stroke-width="4" stroke-linejoin="round"/><path d="M34 38h32v8H34z" fill="#fff"/><path d="M50 38l-6-5v18zM50 38l6-5v18z" fill="#fff" stroke="#b5476c" stroke-width="2"/><path d="M38 54l-8 34M62 54l8 34M50 54v38" stroke="#d9779b" stroke-width="3"/>',
    capsule: '<rect width="100" height="100" rx="14" fill="#16213e"/><circle cx="82" cy="20" r="11" fill="#e8e4d2"/><path d="M0 84q50-24 100 0v2q0 14-14 14H14Q0 100 0 86z" fill="#3d8fd0"/><path d="M10 86q20-10 34-4l-8 10z" fill="#5fae6a"/><path d="M36 28h26l12 28H24z" fill="#d5dde6" stroke="#7b8794" stroke-width="3" stroke-linejoin="round"/><path d="M22 56h54v8H22z" fill="#8a5a34"/><path d="M42 36h14v11H40z" fill="#5bb0dc" stroke="#22365c" stroke-width="2"/><path d="M32 68l-6 12M49 68v14M66 68l6 12" stroke="#fbbf24" stroke-width="4" stroke-linecap="round"/><g fill="#fff"><circle cx="14" cy="18" r="2"/><circle cx="52" cy="14" r="2"/><circle cx="16" cy="44" r="1.500"/><circle cx="88" cy="48" r="2"/></g>',
    ortie: '<path d="M50 96V12" stroke="#3f7d3a" stroke-width="5" stroke-linecap="round"/><g fill="#5a9f45" stroke="#2f6b2c" stroke-width="2.500" stroke-linejoin="round"><path d="M50 32Q40 14 22 14l3 5-7 1 5 4-6 3 7 2-4 5q18 4 30-2z"/><path d="M50 32Q60 14 78 14l-3 5 7 1-5 4 6 3-7 2 4 5q-18 4-30-2z"/><path d="M50 66Q38 42 12 42l4 6-8 2 6 5-6 5 8 2-3 7q22 4 37-3z"/><path d="M50 66Q62 42 88 42l-4 6 8 2-6 5 6 5-8 2 3 7q-22 4-37-3z"/></g><path d="M50 32 28 23M50 32l22-9M50 66 20 55M50 66l30-11" stroke="#bfe0a8" stroke-width="2"/>',
    pave: '<path d="M10 78h80v16H10z" fill="#7a4a22" stroke="#4e2e12" stroke-width="3"/><path d="M34 82h32v7H34z" fill="#fbbf24"/><path d="M20 36 48 22l34 8v34L52 78 20 68z" fill="#8c95a1" stroke="#4b5360" stroke-width="4" stroke-linejoin="round"/><path d="M20 36l32 8 30-14M52 44v34" fill="none" stroke="#4b5360" stroke-width="3"/><path d="M20 36 48 22l34 8-30 14z" fill="#b3bbc6"/><path d="M30 50l8 3M62 54l10-5M60 66l8-3M30 62l6 2" stroke="#6a7380" stroke-width="3" stroke-linecap="round"/>',
    pastille: '<g transform="translate(36 40)"><path d="M-12-29h24l17 17v24l-17 17h-24l-17-17v-24z" fill="#fff" stroke="#8fa3b8" stroke-width="4" stroke-linejoin="round"/><path d="M-9-20H9L20-9V9L9 20H-9L-20 9V-9z" fill="none" stroke="#c9d5e0" stroke-width="3"/></g><g transform="translate(66 68) scale(.8)"><path d="M-12-29h24l17 17v24l-17 17h-24l-17-17v-24z" fill="#fff" stroke="#8fa3b8" stroke-width="5" stroke-linejoin="round"/><path d="M-9-20H9L20-9V9L9 20H-9L-20 9V-9z" fill="none" stroke="#c9d5e0" stroke-width="3"/></g><path d="M80 14q12 0 14 14-14 0-14-14zM78 32q-10-2-8-14 10 4 8 14z" fill="#5fae6a"/>',
    fusee: '<rect width="100" height="100" rx="14" fill="#16213e"/><path d="M50 6q18 18 16 48H34Q32 24 50 6z" fill="#eef3f8"/><path d="M50 6q9 9 13 22H37Q41 15 50 6z" fill="#e2422f"/><circle cx="50" cy="38" r="7" fill="#5bb0dc" stroke="#7b8794" stroke-width="3"/><path d="M34 42 20 62l14-4zM66 42l14 20-14-4z" fill="#e2422f"/><path d="M38 58h24l-4 10H42z" fill="#7b8794"/><path d="M42 70h16l-8 24z" fill="#fbbf24"/><g fill="#fff"><circle cx="16" cy="20" r="2"/><circle cx="84" cy="26" r="2"/><circle cx="18" cy="82" r="2"/><circle cx="82" cy="80" r="2"/></g>',
    huppe: '<path d="M10 92h80" stroke="#6fb544" stroke-width="7" stroke-linecap="round"/><path d="M44 40Q34 12 14 8q4 6 6 12-8-4-14-2 8 4 12 10-6 0-10 4 18 2 28 18z" fill="#e8955a" stroke="#22201d" stroke-width="2.500" stroke-linejoin="round"/><path d="M66 44q12 0 28 12-18-4-28-4z" fill="#4b5360"/><path d="M36 48q0-14 16-14 14 0 16 12 0 6-6 10 2 22-14 30-18 0-20-10 0-14 8-28z" fill="#e8955a"/><path d="M30 60Q8 76 6 88l30-4q14-8 12-24z" fill="#22201d"/><path d="M12 82l28-8M18 74l26-6M28 66l18-4" stroke="#fff" stroke-width="4"/><circle cx="56" cy="44" r="2.500" fill="#22201d"/><path d="M42 84v8M50 84v8" stroke="#4b5360" stroke-width="3"/>',
    babyfoot: '<path d="M6 34h88v40H6z" fill="#8a5a34"/><path d="M14 40h72v26H14z" fill="#3f9f5b"/><path d="M50 40v26" stroke="#fff" stroke-width="2"/><circle cx="50" cy="53" r="3" fill="#fff"/><path d="M12 74h9v20h-9zM79 74h9v20h-9z" fill="#6b4425"/><g stroke="#aeb9c6" stroke-width="4" stroke-linecap="round"><path d="M28 16v58M44 16v58M58 24v64M74 24v64"/></g><g fill="#22201d"><circle cx="28" cy="16" r="5"/><circle cx="44" cy="16" r="5"/><circle cx="58" cy="88" r="5"/><circle cx="74" cy="88" r="5"/></g><g fill="#e2422f"><rect x="24" y="43" width="8" height="9" rx="2"/><rect x="24" y="56" width="8" height="9" rx="2"/><rect x="54" y="48" width="8" height="10" rx="2"/></g><g fill="#3d7bd0"><rect x="40" y="48" width="8" height="10" rx="2"/><rect x="70" y="43" width="8" height="9" rx="2"/><rect x="70" y="56" width="8" height="9" rx="2"/></g>',
    abbatiale: '<path d="M0 86q50-14 100 0v14H0z" fill="#7dbb7a"/><path d="M14 88V36l9-18 9 18v52zM68 88V36l9-18 9 18v52z" fill="#e6cf9f" stroke="#8a7650" stroke-width="3" stroke-linejoin="round"/><path d="M32 88V50l18-14 18 14v38z" fill="#f0dfb8" stroke="#8a7650" stroke-width="3" stroke-linejoin="round"/><path d="M14 36l9-18 9 18zM68 36l9-18 9 18z" fill="#7b6a58"/><path d="M40 88V72q0-10 10-10t10 10v16z" fill="#7a4a22"/><path d="M36 64q14-16 28 0" fill="none" stroke="#c49a4a" stroke-width="4"/><circle cx="50" cy="49" r="4" fill="#7b8794"/><path d="M20 46h6v10h-6zM74 46h6v10h-6z" fill="#7b6a58"/>',
    reineflorence: '<path d="M22 94q2-28 28-28t28 28z" fill="#22365c"/><path d="M28 66q4-10 22-10t22 10q-22 14-44 0z" fill="#fff" stroke="#c3cfdc" stroke-width="2"/><ellipse cx="50" cy="44" rx="15" ry="18" fill="#f3c9a5"/><path d="M33 42q-2-26 17-26t17 26q-4-12-17-10-13-2-17 10z" fill="#5a3820"/><path d="M34 24l2-16 8 8 6-11 6 11 8-8 2 16q-16-6-32 0z" fill="#fbbf24" stroke="#c98a0c" stroke-width="2.500" stroke-linejoin="round"/><circle cx="44" cy="44" r="2" fill="#22201d"/><circle cx="56" cy="44" r="2" fill="#22201d"/><path d="M45 53q5 3 10 0" fill="none" stroke="#b83a2e" stroke-width="2.500" stroke-linecap="round"/><circle cx="50" cy="78" r="4" fill="#e2422f" stroke="#fbbf24" stroke-width="2"/>',
    lampadaire: '<rect width="100" height="100" rx="14" fill="#2c3a5c"/><path d="M34 92V30" stroke="#11182b" stroke-width="6"/><path d="M24 14h20l-4 18H28z" fill="#ffe08a" stroke="#11182b" stroke-width="3"/><path d="M22 14h24l-12-9z" fill="#11182b"/><path d="M0 92h100" stroke="#7fa3c9" stroke-width="5"/><circle cx="66" cy="42" r="7" fill="#f3c9a5"/><path d="M57 38h18l-4-7H61z" fill="#8b7355"/><path d="M66 50v20" stroke="#8b7355" stroke-width="12" stroke-linecap="round"/><path d="M66 54 42 44M68 56l16-8" stroke="#8b7355" stroke-width="5" stroke-linecap="round"/><path d="M64 74 54 90M69 74l14 10" stroke="#4b5360" stroke-width="6" stroke-linecap="round"/><g stroke="#9fc3e6" stroke-width="2.500" stroke-linecap="round"><path d="M10 14l-3 9M56 10l-3 9M88 20l-3 9M12 50l-3 9M92 60l-3 9M50 58l-3 9M14 76l-3 8M80 8l-3 8"/></g>',
    gadget: '<path d="M10 86V40q0-6 6-6h68q6 0 6 6v46z" fill="#2b2622"/><path d="M36 34v-8q0-6 6-6h16q6 0 6 6v8" fill="none" stroke="#2b2622" stroke-width="6"/><path d="M10 58h80" stroke="#fbbf24" stroke-width="3"/><path d="M44 52h12v12H44z" fill="#fbbf24"/><path d="M14 14l16 6-16 6zM46 14l-16 6 16 6z" fill="#e2422f" transform="translate(20 -8)"/><circle cx="50" cy="12" r="3.500" fill="#8f2d12"/>',
    cerisier: '<path d="M50 96q6-24-2-40M50 66q16-6 24-20M48 60Q34 54 26 40" fill="none" stroke="#6b4a3a" stroke-width="8" stroke-linecap="round"/><g fill="#f7b6cb"><circle cx="28" cy="34" r="19"/><circle cx="52" cy="24" r="20"/><circle cx="75" cy="38" r="18"/><circle cx="50" cy="44" r="15"/></g><g fill="#fde3ec"><circle cx="24" cy="28" r="5"/><circle cx="46" cy="18" r="5"/><circle cx="62" cy="30" r="5"/><circle cx="80" cy="34" r="5"/><circle cx="36" cy="42" r="5"/><circle cx="54" cy="46" r="5"/></g><g fill="#f29ab4"><circle cx="18" cy="70" r="3"/><circle cx="80" cy="72" r="3"/><circle cx="30" cy="86" r="3"/><circle cx="70" cy="90" r="3"/></g>',
    sodaorange: '<path d="M42 6h14v14q0 6 6 10 20 10 20 32 0 30-32 30T18 62q0-22 18-32 6-4 6-10z" fill="#ffb02e" stroke="#c46f08" stroke-width="4" stroke-linejoin="round"/><path d="M40 4h18v8H40z" fill="#3d7bd0"/><path d="M26 52q24-8 48 0v18q-24 8-48 0z" fill="#fff3d6"/><circle cx="50" cy="61" r="8" fill="#f08a24"/><path d="M54 54q6-6 10-2-4 5-10 2z" fill="#4d9b6a"/><g fill="#ffe08a"><circle cx="34" cy="82" r="3"/><circle cx="50" cy="84" r="2.500"/><circle cx="66" cy="80" r="3"/><circle cx="36" cy="42" r="2.500"/><circle cx="62" cy="40" r="2.500"/></g><path d="M8 30q-6 14 0 28M92 30q6 14 0 28" fill="none" stroke="#c46f08" stroke-width="3" stroke-linecap="round"/>',
    aneculotte: '<path d="M0 90h100" stroke="#8fc48a" stroke-width="8"/><path d="M22 44h42l8-18 6-14 5 10 6-9 1 16 8 12-4 7-12-3-10 16H22q-6-8 0-17z" fill="#6b4a34" stroke="#3a2413" stroke-width="3" stroke-linejoin="round"/><path d="M20 46q-10 6-8 20" fill="none" stroke="#3a2413" stroke-width="4" stroke-linecap="round"/><circle cx="84" cy="33" r="2.200" fill="#fff"/><g stroke="#8f2d12" stroke-width="2"><path d="M22 58h10v28H22zM34 58h10v28H34zM54 58h10v28H54zM66 56h9v30h-9z" fill="#fff"/></g><path d="M22 65h10M22 73h10M22 81h10M34 65h10M34 73h10M34 81h10M54 65h10M54 73h10M54 81h10M66 65h9M66 73h9M66 81h9" stroke="#e2422f" stroke-width="3.500"/>',
    maineau: '<path d="M14 6h34v14H34v14H20V20h-6z" fill="#7b8794" stroke="#4b5360" stroke-width="3" stroke-linejoin="round"/><path d="M24 36q-2 16 2 28h4q4-14 0-28z" fill="#5bb0dc"/><path d="M8 74q8-14 26-10l18-4q8 0 4 8l-14 6 32-2q8 2 4 8L46 92H22Q8 90 8 74z" fill="#f3c9a5" stroke="#b9805a" stroke-width="3" stroke-linejoin="round"/><g fill="#5bb0dc"><circle cx="16" cy="58" r="3"/><circle cx="42" cy="54" r="3"/><circle cx="46" cy="42" r="2.500"/></g><g fill="#8b5cf6"><circle cx="70" cy="20" r="4"/><circle cx="82" cy="20" r="4"/><circle cx="82" cy="32" r="4"/><circle cx="82" cy="44" r="4"/></g>',
    saturne: '<rect width="100" height="100" rx="14" fill="#1b2447"/><path d="M10 62q-10 14 40 0t40-28q-4-8-26-2" fill="none" stroke="#d9c08a" stroke-width="7"/><circle cx="50" cy="48" r="22" fill="#e8b45c"/><path d="M30 42q20 6 40 0M29 52q20 6 42 0" stroke="#c98f3a" stroke-width="4" fill="none"/><path d="M10 62q-10 14 40 0t40-28" fill="none" stroke="#f0dcae" stroke-width="6" stroke-linecap="round"/><circle cx="82" cy="76" r="5" fill="#f08a24"/><g fill="#fff"><circle cx="16" cy="18" r="2"/><circle cx="80" cy="14" r="2"/><circle cx="26" cy="86" r="2"/><circle cx="54" cy="90" r="1.500"/></g>',
    granderoue: '<rect width="100" height="100" rx="14" fill="#cfe6f7"/><path d="M50 46 32 94M50 46l18 48" stroke="#6b7785" stroke-width="5"/><circle cx="50" cy="46" r="34" fill="none" stroke="#8b5cf6" stroke-width="4"/><path d="M50 12v68M16 46h68M26 22l48 48M74 22 26 70" stroke="#8b5cf6" stroke-width="2"/><g stroke="#22365c" stroke-width="2"><g fill="#e2422f"><rect x="44" y="6" width="12" height="9" rx="2"/><rect x="10" y="43" width="12" height="9" rx="2"/><rect x="68" y="68" width="12" height="9" rx="2"/></g><g fill="#fbbf24"><rect x="68" y="17" width="12" height="9" rx="2"/><rect x="20" y="68" width="12" height="9" rx="2"/><rect x="44" y="78" width="12" height="9" rx="2"/></g><g fill="#4d9b6a"><rect x="20" y="17" width="12" height="9" rx="2"/><rect x="78" y="43" width="12" height="9" rx="2"/></g></g><path d="M8 95h84" stroke="#8a7650" stroke-width="4" stroke-linecap="round"/>',
    bourdon: '<ellipse cx="36" cy="30" rx="18" ry="11" transform="rotate(24 36 30)" fill="#dcebf5" stroke="#9fb3c6" stroke-width="2.500"/><ellipse cx="58" cy="27" rx="18" ry="11" transform="rotate(-24 58 27)" fill="#dcebf5" stroke="#9fb3c6" stroke-width="2.500"/><ellipse cx="46" cy="56" rx="32" ry="23" fill="#2b2622"/><path d="M58 35q10 20 2 42 8-2 12-8V44q-6-7-14-9z" fill="#f8c21c"/><path d="M36 35q8 20 0 42-8-2-12-6 6-16 2-31 4-4 10-5z" fill="#f8c21c"/><path d="M14 56q0-10 10-16 4 16-2 30-8-6-8-14z" fill="#fff"/><circle cx="80" cy="56" r="12" fill="#2b2622"/><circle cx="84" cy="53" r="3" fill="#fff"/><path d="M84 45l6-10M88 47l8-6" stroke="#2b2622" stroke-width="3" stroke-linecap="round"/><path d="M36 78l-3 10M50 79v10M64 77l4 9" stroke="#2b2622" stroke-width="4" stroke-linecap="round"/>',
    hautforme: '<path d="M28 12h44l-4 50H32z" fill="#2b2622"/><path d="M31 48h38l-1 12H32z" fill="#8b5cf6"/><path d="M12 62q38 14 76 0l-4 10q-34 10-68 0z" fill="#2b2622"/><path d="M36 18l2 24" stroke="#6b645c" stroke-width="4" stroke-linecap="round"/><path d="M20 90l58-8" stroke="#7a4a22" stroke-width="5" stroke-linecap="round"/><circle cx="80" cy="82" r="5" fill="#fbbf24"/>',
    grille: '<rect width="100" height="100" rx="14" fill="#e7eef6"/><path d="M12 94V26M88 94V26" stroke="#2b2622" stroke-width="7"/><path d="M12 92h76M12 40h76" stroke="#2b2622" stroke-width="4"/><path d="M26 92V40M38 92V40M50 92V40M62 92V40M74 92V40" stroke="#2b2622" stroke-width="3"/><path d="M14 38q16-24 36-28 20 4 36 28" fill="none" stroke="#d9a22e" stroke-width="5"/><path d="M50 10v28M34 38q0-12 16-12t16 12" fill="none" stroke="#d9a22e" stroke-width="4"/><g fill="#fbbf24"><circle cx="12" cy="20" r="6"/><circle cx="88" cy="20" r="6"/><path d="M50 2l5 9H45z"/><circle cx="26" cy="62" r="4"/><circle cx="50" cy="62" r="4"/><circle cx="74" cy="62" r="4"/><circle cx="38" cy="74" r="4"/><circle cx="62" cy="74" r="4"/></g>'
  },
  jours: {
    '04-01': {
      femme: { dessin: 'parapluie', pages: [
        ['Elle chante sous la pluie', 'Debbie Reynolds est née un 1er avril, en 1932, à El Paso, au Texas. À 16 ans, elle gagne un concours de beauté, et le cinéma la remarque. En 1952, la voici vedette de Chantons sous la pluie, avec Gene Kelly !'],
        ['Apprendre à danser', 'Elle n’était pas danseuse : elle a tout appris pour le film, aux côtés de Gene Kelly. En 1957, sa chanson Tammy est numéro 1 en Amérique. Sa fille Carrie sera la princesse Leia de La Guerre des étoiles.']
      ] },
      homme: { dessin: 'piano', pages: [
        ['Rachmaninov retrouve l’élan', 'Le pianiste Serge Rachmaninov est né un 1er avril, en 1873, en Russie. À 24 ans, sa première symphonie est mal jouée, et il n’arrive plus à composer. Un médecin musicien, le docteur Dahl, lui redonne confiance.'],
        ['Merci, docteur !', 'Il le voit chaque jour pendant trois mois. Et les idées reviennent ! En 1901, Rachmaninov termine son deuxième concerto pour piano. C’est un triomphe, et il le dédie à son médecin. On le joue toujours partout.']
      ] },
      jour: { dessin: 'ordinateur', pages: [
        ['1976 : Apple est née', 'Le 1er avril 1976, en Californie, Steve Jobs et Steve Wozniak fondent Apple avec un ami. Pour démarrer, Jobs vend son minibus Volkswagen. Wozniak, lui, a construit l’ordinateur, pour le plaisir.'],
        ['Pourquoi une pomme ?', 'Jobs aimait les pommes, et trouvait le nom sympathique. Leur tout premier logo montrait le savant Newton, assis sous un pommier. L’année suivante, il devient la célèbre pomme croquée, aux couleurs de l’arc-en-ciel.']
      ] },
      nature: { dessin: 'hirondelle', pages: [
        ['L’hirondelle est de retour', 'Elle a passé l’hiver en Afrique. Au printemps, elle revient chez nous, après un voyage de plus de 6 000 kilomètres. Et elle ne pèse que 20 grammes ! Souvent, elle retrouve son nid de l’année d’avant.'],
        ['Une maçonne au plafond', 'Son nid est une petite coupe de boue et de paille, collée à une poutre de grange ou d’étable. Elle y élève deux familles dans l’été. Elle attrape ses insectes en plein vol, et elle boit même en volant.']
      ] },
      culture: { dessin: 'poissonavril', pages: [
        ['Poisson d’avril !', 'Pourquoi un poisson ? On ne le sait pas vraiment. On raconte que le Nouvel An se fêtait autrefois au printemps. En 1564, le roi Charles IX le fixe au 1er janvier. Aux étourdis, on aurait offert de faux cadeaux.'],
        ['L’arbre à spaghettis', 'En 1957, la télévision anglaise montre une famille qui cueille ses spaghettis... dans les arbres ! Des farces comme celle-là, il y en a chaque année. Et vous, avez-vous déjà accroché un poisson dans un dos ?']
      ] },
      region: { dessin: 'couteau', pages: [
        ['Savoie : le couteau Opinel', 'En 1890, à Albiez-le-Vieux, en Savoie, Joseph Opinel a 18 ans. Dans la forge familiale, il fabrique pour ses amis un couteau de poche, avec un manche en bois. Tout le monde en veut !'],
        ['Une main et une couronne', 'Sur chaque lame, on voit une main couronnée. En 1955, son fils Marcel ajoute la bague qui tourne et bloque la lame. Il s’en est vendu des centaines de millions, et un grand musée de New York l’expose.']
      ] }
    },
    '04-02': {
      femme: { dessin: 'papillonfleur', pages: [
        ['La dame aux papillons', 'Maria Sibylla Merian est née un 2 avril, en 1647, à Francfort. À 13 ans, elle élève des vers à soie et note tout dans son carnet. Elle dessine la chenille, puis le cocon, puis le papillon : personne ne l’avait si bien fait.'],
        ['À 52 ans, la grande aventure', 'En 1699, elle embarque avec sa fille Dorothea pour le Suriname, en Amérique du Sud. Elle y peint des insectes inconnus, sur leurs fleurs. Son livre émerveille l’Europe. L’Allemagne a mis son portrait sur un billet.']
      ] },
      homme: { dessin: 'caneton', pages: [
        ['Il était une fois Andersen', 'Hans Christian Andersen est né un 2 avril, en 1805, au Danemark. Son père est cordonnier, sa mère lave le linge. À 14 ans, il part seul pour la capitale. À sa mère inquiète, il promet : je deviendrai célèbre !'],
        ['Le vilain petit canard', 'Il a tenu parole. La Petite Sirène, La Petite Fille aux allumettes, Le Vilain Petit Canard : c’est lui. Il a écrit plus de 150 contes, traduits dans plus de cent langues. Et la Petite Sirène a sa statue à Copenhague.']
      ] },
      jour: { dessin: 'station', pages: [
        ['1968 : l’espace au cinéma', 'Le 2 avril 1968, à Washington, on découvre 2001, l’Odyssée de l’espace, de Stanley Kubrick. L’homme n’a pas encore marché sur la Lune ! Pour le tournage, on a construit une immense roue qui tourne vraiment.'],
        ['Une valse dans les étoiles', 'Un musicien avait composé la musique du film. Kubrick a finalement gardé les disques qu’il écoutait en travaillant. Voilà pourquoi les vaisseaux dansent sur Le Beau Danube bleu ! Le film a reçu l’Oscar des effets spéciaux.']
      ] },
      nature: { dessin: 'tulipe', pages: [
        ['La tulipe vient de Turquie', 'On la croit hollandaise, mais elle vient d’Orient. Elle est arrivée chez nous au seizième siècle, depuis la Turquie. Son nom viendrait d’ailleurs du mot turban, dont elle a un peu la forme.'],
        ['La folie des tulipes', 'Vers 1636, les Hollandais en sont fous. Un seul oignon de tulipe peut valoir plusieurs années de salaire ! Puis les prix sont redevenus sages. Au printemps, les champs de Hollande sont toujours rayés de couleurs.']
      ] },
      culture: { dessin: 'quatrechevaux', pages: [
        ['La 4 CV, motte de beurre', 'En 1946, au Salon de l’auto, à Paris, tout le monde veut la voir : la 4 CV Renault ! Elle est petite, ronde, et jaune. On l’appelle aussitôt la motte de beurre. Des ingénieurs l’avaient préparée en secret.'],
        ['Un million de 4 CV', 'Pourquoi ce jaune ? On avait récupéré de la peinture de l’armée, couleur sable. Première française fabriquée à plus d’un million d’exemplaires, la 4 CV a roulé jusqu’en 1961. Et vous, êtes-vous monté dedans ?']
      ] },
      region: { dessin: 'rocamadour', pages: [
        ['Lot : Rocamadour', 'Dans le Lot, Rocamadour est accroché à une falaise de 150 mètres. Le village en bas, les chapelles au milieu, le château tout en haut ! Pour monter, il y a plus de 200 marches. Autrefois, on les montait à genoux.'],
        ['L’épée et la cloche', 'On raconte que Roland y lança Durandal, son épée : elle est plantée dans le rocher. Dans la chapelle, une vieille cloche sonnerait toute seule quand des marins sont sauvés en mer. On y vient depuis neuf siècles.']
      ] }
    },
    '04-03': {
      femme: { dessin: 'micro', pages: [
        ['Doris Day voulait danser', 'Doris Day est née un 3 avril, en 1922, à Cincinnati, en Amérique. Elle rêve d’être danseuse. À 15 ans, une jambe cassée la garde à la maison. Alors elle prend des leçons de chant, et se découvre une voix en or !'],
        ['Que sera, sera', 'Son nom vient d’une de ses premières chansons, Day After Day. En 1956, elle joue dans L’Homme qui en savait trop, d’Alfred Hitchcock. Elle y chante Que sera, sera. Ensuite, elle a consacré sa vie aux animaux.']
      ] },
      homme: { dessin: 'motard', pages: [
        ['Brando et le blouson noir', 'Marlon Brando est né un 3 avril, en 1924, à Omaha, en Amérique. Le théâtre le révèle dans Un tramway nommé Désir. Au cinéma, L’Équipée sauvage lance une mode : la moto, le jean et le blouson de cuir.'],
        ['Du coton dans les joues', 'Pour Le Parrain, il se met du coton dans les joues, et le rôle est à lui ! Il tombe aussi amoureux de Tahiti : en 1966, la petite île de Tetiaroa devient la sienne. Il voulait y protéger la nature.']
      ] },
      jour: { dessin: 'poney', pages: [
        ['1860 : le courrier au galop', 'Le 3 avril 1860, le premier cavalier du Pony Express quitte Saint-Joseph, en Amérique. Un coup de canon donne le départ. Dans sa sacoche, 49 lettres pour la Californie, à l’autre bout du pays !'],
        ['Dix jours, au lieu d’un mois', 'Les cavaliers se relaient au galop, et changent de cheval tous les 15 à 25 kilomètres. Le courrier arrive en une dizaine de jours. L’aventure dure un an et demi, puis le télégraphe prend la suite. Lucky Luke l’a racontée !']
      ] },
      nature: { dessin: 'coucou', pages: [
        ['Coucou, le voilà !', 'On l’entend bien plus qu’on ne le voit. En avril, il rentre de voyage et chante son nom dans les bois : coucou ! On raconte qu’il faut alors avoir une pièce en poche : on sera riche toute l’année !'],
        ['Dans le nid des autres', 'Le coucou n’a pas de nid. La femelle pond chez un oiseau bien plus petit qu’elle. À trois semaines, le jeune coucou est deux fois plus gros que ses parents adoptifs. Et ils le nourrissent quand même !']
      ] },
      culture: { dessin: 'cubecouleurs', pages: [
        ['Le cube de monsieur Rubik', 'En 1974, à Budapest, Ernő Rubik est professeur d’architecture. Pour ses élèves, il fabrique un cube en bois dont les morceaux tournent. Il le mélange... et n’arrive plus à remettre les couleurs !'],
        ['Un mois pour réussir', 'Il lui a fallu un mois pour y parvenir. Vers 1980, le monde entier s’y met : cent millions de cubes en trois ans ! Aujourd’hui, les plus rapides le terminent en moins de quatre secondes. Vous y êtes arrivé ?']
      ] },
      region: { dessin: 'biscuit', pages: [
        ['Nantes : le petit-beurre', 'En 1886, à Nantes, Louis Lefèvre-Utile revient d’Angleterre, où il a étudié les biscuits. Il invente le sien, avec ses initiales : LU. Il en dessine lui-même la forme, avec quatre coins comme des oreilles.'],
        ['Comptez les dents', 'Quatre coins, comme les saisons. 52 dents, comme les semaines. Et 24 petits trous, comme les heures du jour ! Était-ce voulu ? On le raconte. L’usine, près de Nantes, en fait un milliard par an.']
      ] }
    },
    '04-04': {
      femme: { dessin: 'livre', pages: [
        ['La voix de Marguerite Duras', 'Marguerite Duras est née un 4 avril, en 1914, près de Saïgon. Elle y grandit, puis devient une grande romancière en France. Son vrai nom est Donnadieu : Duras est le village du Lot-et-Garonne où sa famille avait une maison.'],
        ['Un succès à 70 ans', 'En 1959, elle écrit les dialogues du film Hiroshima mon amour. En 1984, à soixante-dix ans, elle raconte sa jeunesse en Indochine dans L’Amant. Il reçoit le prix Goncourt et se vend dans le monde entier.']
      ] },
      homme: { dessin: 'cowboy', pages: [
        ['Elmer Bernstein, 200 films', 'Elmer Bernstein, compositeur de musiques de films, est né le 4 avril 1922 à New York. Enfant, il danse, il peint, il joue du piano. Il choisit la musique, et il en écrira pour plus de deux cents films et émissions.'],
        ['L’air des Sept Mercenaires', 'Pour Les Dix Commandements, on l’engage d’abord pour quelques danses : il finit par écrire toute la musique. En 1960, voici Les Sept Mercenaires. Cet air galopant a tant plu qu’il a servi ensuite à des publicités.']
      ] },
      jour: { dessin: 'ordinateur', pages: [
        ['4 avril 1975 : Microsoft', 'Le 4 avril 1975, deux amis d’enfance, Bill Gates et Paul Allen, créent une petite société en Amérique. Ils écrivent des programmes pour l’Altair, un ordinateur vendu en pièces à monter soi-même. Elle s’appelle Microsoft.'],
        ['Des fenêtres sur l’écran', 'En 1981, le géant IBM leur confie les programmes de son ordinateur. En 1985 arrive Windows, qui veut dire fenêtres : on clique sur des images au lieu de taper des ordres. Il sera dans les bureaux du monde entier.']
      ] },
      nature: { dessin: 'pissenlit', pages: [
        ['Le pissenlit, dent-de-lion', 'On l’appelle aussi dent-de-lion, à cause de ses feuilles en dents pointues. Les Anglais ont gardé ce nom français à leur façon : dandelion. Et pissenlit ? Le mot parle tout seul : la plante fait aller au petit coin !'],
        ['De la salade au café', 'Les jeunes feuilles se mangent en salade, avant la fleur. Les fleurs donnent une confiture dorée, la cramaillotte. Les racines grillées ont remplacé le café. Et la boule blanche ? On souffle, et les graines s’envolent.']
      ] },
      culture: { dessin: 'carrousel', pages: [
        ['Le Manège enchanté', 'En octobre 1964, un nouveau feuilleton arrive à la télévision : Le Manège enchanté, de Serge Danot. Il a tourné les premiers épisodes chez lui, dans son appartement. Il y en aura environ cinq cents, de cinq minutes.'],
        ['Tournicoti, tournicoton !', 'Vous souvenez-vous de Zébulon sur son ressort ? Et de Pollux, le chien fou de sucre, à l’accent anglais ? Il y avait aussi Margote et Ambroise l’escargot. Les Anglais ont adoré, eux aussi, dans leur propre version.']
      ] },
      region: { dessin: 'palette', pages: [
        ['Pont-Aven et ses peintres', 'À Pont-Aven, en Bretagne, on disait autrefois : quatorze moulins, quinze maisons ! La rivière y saute entre de gros rochers. Dès les années 1860, des peintres y viennent, pour la beauté du lieu et la vie pas chère.'],
        ['Gauguin au Bois d’Amour', 'En 1886 arrive Paul Gauguin. Avec ses amis, il loge à la pension Gloanec et peint au Bois d’Amour, au bord de l’eau. Leurs couleurs vives ont fait le tour du monde. On repart de Pont-Aven avec des galettes au beurre.']
      ] }
    },
    '04-05': {
      femme: { dessin: 'oeil', pages: [
        ['Bette Davis et ses yeux', 'L’actrice Bette Davis est née le 5 avril 1908 en Amérique. Son prénom, Bette, vient d’un roman français : La Cousine Bette, de Balzac. Ses grands yeux et son caractère en ont fait une reine du cinéma.'],
        ['Une chanson pour ses yeux', 'Dix fois candidate aux Oscars, elle en gagne deux. En 1950, elle triomphe dans Ève. En 1981, Kim Carnes chante Bette Davis Eyes, les yeux de Bette Davis : ravie, l’actrice lui écrit pour la remercier.']
      ] },
      homme: { dessin: 'couplescooter', pages: [
        ['Gregory Peck, l’élégant', 'Gregory Peck, l’acteur américain à la voix grave, est né le 5 avril 1916 en Californie. En 1953, il tourne Vacances romaines avec une débutante, Audrey Hepburn. Il demande que son nom à elle soit mis à côté du sien.'],
        ['La main dans la bouche', 'Dans le film, il glisse sa main dans la Bouche de la Vérité, à Rome, et la ressort cachée dans sa manche. Audrey Hepburn n’était pas prévenue : son cri est vrai ! Elle a gagné l’Oscar, comme il l’avait prédit.']
      ] },
      jour: { dessin: 'moai', pages: [
        ['1722 : l’île de Pâques', 'Le 5 avril 1722, le navigateur hollandais Jakob Roggeveen aperçoit une île perdue dans le Pacifique. C’est le dimanche de Pâques : il l’appelle l’île de Pâques. Elle est à plus de trois mille kilomètres du Chili.'],
        ['Les géants de pierre', 'Sur l’île, des centaines de statues, les moaï, avec leur grand nez et leur air sérieux. Elles font en moyenne quatre mètres et pèsent des tonnes. Les habitants les ont dressées en l’honneur de leurs ancêtres.']
      ] },
      nature: { dessin: 'cigogne', pages: [
        ['La cigogne est de retour', 'Au printemps, la cigogne revient d’Afrique. Ailes ouvertes, elle mesure presque deux mètres, pour quelques kilos seulement. Pour parler aux autres, elle ne chante pas : elle claque du bec, comme des castagnettes.'],
        ['Un nid pour des années', 'Chaque année, elle reprend son nid et y ajoute des branches. Il peut dépasser un mètre de large ! En Alsace, on aime la voir s’installer sur les toits. Et on racontait aux enfants qu’elle apportait les bébés.']
      ] },
      culture: { dessin: 'cloche', pages: [
        ['Les Trois Cloches de Piaf', 'Village au fond de la vallée... En 1946, Édith Piaf enregistre Les Trois Cloches avec les Compagnons de la chanson. Ils imitent les cloches avec leurs voix, sans aucun instrument. C’est un triomphe !'],
        ['La vie de Jean-François', 'La chanson vient de Suisse : elle est de Jean Villard, dit Gilles. Elle raconte la vie de Jean-François Nicot, du baptême au mariage, au rythme des cloches. En 1959, elle fait aussi un succès en Amérique.']
      ] },
      region: { dessin: 'kouglof', pages: [
        ['Le kouglof d’Alsace', 'Le kouglof est une brioche aux raisins, haute et ronde. Il cuit dans un moule en terre, avec une amande au creux de chaque côte. Beaucoup de ces moules sont faits à Soufflenheim, le village des potiers d’Alsace.'],
        ['Le cadeau des Rois mages', 'La légende dit qu’à Ribeauvillé, un potier nommé Kugel logea les Rois mages. Pour le remercier, ils firent un gâteau dans un de ses moules. Plus tard, Marie-Antoinette mit le kouglof à la mode à la cour.']
      ] }
    },
    '04-06': {
      femme: { dessin: 'cheval', pages: [
        ['Leonora Carrington rêve', 'Leonora Carrington, peintre anglaise, est née le 6 avril 1917. Sa mère lui raconte des légendes d’Irlande, et elle adore les chevaux. Elle en mettra dans ses tableaux, parmi des animaux que personne n’a jamais vus.'],
        ['De Paris au Mexique', 'À vingt ans, elle suit à Paris les surréalistes, ces peintres du rêve. Puis elle s’installe au Mexique, où elle est devenue une célébrité. Elle écrit aussi : l’héroïne de son roman Le Cornet acoustique a 92 ans !']
      ] },
      homme: { dessin: 'broche', pages: [
        ['René Lalique, bijoutier', 'René Lalique est né le 6 avril 1860, à Aÿ, en Champagne. Vers 1900, ses bijoux étonnent tout Paris. Il préfère la corne et le verre aux gros diamants, et il fait des broches en forme de libellules et de fleurs.'],
        ['Le magicien du verre', 'Il crée ensuite des flacons pour le parfumeur Coty, puis ouvre une verrerie en Alsace. Il décore des trains et des paquebots, et fait même des bouchons de radiateur en verre pour les belles voitures !']
      ] },
      jour: { dessin: 'bottes', pages: [
        ['6 avril 1974 : Abba gagne', 'Le 6 avril 1974, quatre Suédois inconnus chantent au concours Eurovision, en Angleterre. Ils portent des costumes brillants et des bottes argentées. Leur chanson, Waterloo, gagne : le monde découvre Abba.'],
        ['La plus aimée du concours', 'Un an plus tôt, ils avaient essayé, sans être choisis par leur pays. Ils ont bien fait d’insister ! Après Waterloo viendront Mamma Mia et Dancing Queen. En 2005, Waterloo est élue meilleure chanson de tout le concours.']
      ] },
      nature: { dessin: 'jacinthe', pages: [
        ['Les bois tout bleus', 'En avril, certains sous-bois deviennent bleus. C’est la jacinthe des bois, avec ses clochettes penchées du même côté. Chaque tige en porte de cinq à douze, et l’ensemble fait un grand tapis bleu sous les arbres.'],
        ['On vient la voir de loin', 'Près de Bruxelles, le bois de Hal en est si couvert que des milliers de promeneurs viennent chaque printemps. On regarde sans cueillir. En France, on en voit beaucoup dans le Nord, près de Boulogne.']
      ] },
      culture: { dessin: 'caramel', pages: [
        ['Carambar, le long caramel', 'Le Carambar naît en 1954, près de Lille, à la confiserie Delespaul-Havez. C’est une barre de caramel, d’où son nom. On raconte qu’une machine déréglée l’a inventée : la légende est jolie, mais fausse !'],
        ['Une blague dans le papier', 'Au début, l’emballage portait des points à collectionner pour avoir des cadeaux. Les blagues sont arrivées vers 1969. Depuis, on les lit à voix haute en mâchant, et tout le monde soupire. Vous en connaissez une ?']
      ] },
      region: { dessin: 'cornet', pages: [
        ['Les jardins sur l’eau', 'À Amiens, on jardine sur l’eau ! Les hortillonnages sont des centaines de petits jardins entourés de canaux : il y en a 65 kilomètres. On y va en barque à cornet, une longue barque plate au bout relevé.'],
        ['Le marché en barque', 'Autrefois, un millier de maraîchers y vivaient de leurs légumes et les apportaient en ville par l’eau. Quelques-uns cultivent encore. Et chaque année, en juin, on refait le marché sur l’eau comme dans le temps.']
      ] }
    },
    '04-07': {
      femme: { dessin: 'plume', pages: [
        ['Gabriela Mistral, poète', 'Gabriela Mistral est née le 7 avril 1889, dans un village du Chili. À quatorze ans déjà, elle aide à faire la classe. Elle écrit des poèmes et choisit son nom en l’honneur d’un poète de Provence, Frédéric Mistral.'],
        ['Du village au prix Nobel', 'Institutrice, elle s’occupe des écoles et des bibliothèques jusqu’au Mexique. En 1945, elle reçoit le prix Nobel de littérature : c’est la première fois pour un écrivain d’Amérique latine, homme ou femme !']
      ] },
      homme: { dessin: 'sitar', pages: [
        ['Ravi Shankar et son sitar', 'Le musicien indien Ravi Shankar est né le 7 avril 1920. À dix ans, il est à Paris avec la troupe de son frère, et il danse ! Puis il choisit le sitar, un grand luth indien à long manche, et devient le plus célèbre des joueurs.'],
        ['Le maître d’un Beatles', 'En 1966, George Harrison, des Beatles, devient son élève. Le monde entier veut alors entendre du sitar. Et la musique reste dans la famille : ses filles, Norah Jones et Anoushka Shankar, sont célèbres elles aussi.']
      ] },
      jour: { dessin: 'metre', pages: [
        ['7 avril 1795 : le mètre', 'Le 7 avril 1795, la France adopte le mètre. Avant, on comptait en pieds, en pouces, en toises, et tout changeait d’une ville à l’autre ! Le mètre est calculé d’après la Terre : il est le même pour tous.'],
        ['Un mètre gravé dans le mur', 'Pour que chacun s’habitue, on pose des mètres en marbre dans les rues de Paris. Il en reste un au 36, rue de Vaugirard, et un autre place Vendôme. On peut encore y vérifier la longueur de son bras !']
      ] },
      nature: { dessin: 'verterre', pages: [
        ['Le ver de terre au travail', 'Il n’a ni yeux ni oreilles, mais quel jardinier ! Le ver de terre creuse des galeries, et l’air et l’eau descendent jusqu’aux racines. Un jardin où l’on trouve des vers est un jardin en bonne santé.'],
        ['De petits tas précieux', 'Les petits tas de terre en tortillons, sur la pelouse, c’est lui. Ils nourrissent le sol, gratuitement. Et pourquoi sort-il quand il pleut ? Il respire par la peau : dans une galerie pleine d’eau, il manquerait d’air.']
      ] },
      culture: { dessin: 'cuisine', pages: [
        ['Les Tontons flingueurs', 'En 1963 sort Les Tontons flingueurs, de Georges Lautner, avec des dialogues de Michel Audiard. Le rôle principal était pour Jean Gabin. C’est finalement Lino Ventura qui le joue, avec Bernard Blier et Francis Blanche.'],
        ['La scène de la cuisine', 'De faux durs, une bouteille mystérieuse et des tartines à beurrer : la scène de la cuisine est devenue culte. À la sortie, on a peu parlé du film. Aujourd’hui, des familles entières en connaissent les répliques !']
      ] },
      region: { dessin: 'ocre', pages: [
        ['Roussillon, village rouge', 'Dans le Vaucluse, le village de Roussillon va du jaune au rouge vif : maisons, falaises, chemins, tout est couleur d’ocre. Cette terre colorée sert à faire de la peinture. À la fin de la visite, les chaussures aussi !'],
        ['Une idée vers 1780', 'Vers 1780, Jean-Étienne Astier, un habitant, a l’idée de tirer de ce sable une belle couleur. Les carrières et les usines d’ocre ont longtemps fait vivre le pays. Aujourd’hui, on se promène sur le sentier des Ocres.']
      ] }
    },
    '04-08': {
      femme: { dessin: 'cinemuet', pages: [
        ['Mary Pickford et ses boucles', 'Mary Pickford, étoile du cinéma muet, est née le 8 avril 1892 au Canada. Avec ses longues boucles, on l’appelle la petite fiancée de l’Amérique. En une seule année, 1909, elle tourne dans plus de cinquante films !'],
        ['La patronne', 'Très forte en affaires, elle est la première actrice à gagner plus d’un million par an. En 1919, elle crée sa société de cinéma avec Charlie Chaplin. Et le jour où elle coupe ses boucles, c’est à la une des journaux !']
      ] },
      homme: { dessin: 'guitare', pages: [
        ['Jacques Brel, le Bruxellois', 'Jacques Brel est né le 8 avril 1929 à Bruxelles. Il commence dans l’usine de carton de la famille, mais il préfère sa guitare. En 1956, Quand on n’a que l’amour le fait connaître. La suite, vous la fredonnez.'],
        ['Le Plat Pays et les îles', 'Ne me quitte pas, Le Plat Pays, Amsterdam... Au cinéma, il fait rire avec Lino Ventura dans L’Emmerdeur, en 1973. Puis il part vivre au soleil, aux îles Marquises, et leur offre une de ses plus belles chansons.']
      ] },
      jour: { dessin: 'milo', pages: [
        ['8 avril 1820 : la Vénus', 'Le 8 avril 1820, sur l’île grecque de Milo, un paysan trouve dans son champ une grande statue de marbre, en deux morceaux. C’est une Vénus de plus de deux mètres, vieille de deux mille ans. Des marins français l’admirent.'],
        ['Mais où sont ses bras ?', 'Offerte au roi Louis XVIII, la Vénus de Milo entre au Louvre en 1821. Ses bras n’ont jamais été retrouvés. Tenait-elle une pomme, un miroir ? Personne ne le sait, et c’est peut-être ce qui fait son charme.']
      ] },
      nature: { dessin: 'rossignol', pages: [
        ['Le rossignol chante la nuit', 'En avril, le rossignol rentre d’Afrique. C’est un petit oiseau brun, très discret : on l’entend, mais on ne le voit presque jamais. Il chante même la nuit, bien caché dans un buisson, pour attirer une compagne.'],
        ['Deux cents chansons', 'Il peut connaître jusqu’à deux cents airs différents, avec des sifflets, des roulades et des silences. Quand les autres oiseaux dorment, on n’entend que lui. Avez-vous déjà passé une soirée à l’écouter ?']
      ] },
      culture: { dessin: 'plateaujeu', pages: [
        ['Le Monopoly, quelle partie !', 'Au départ, il y a une Américaine, Elizabeth Magie. En 1904, elle invente un jeu où l’on achète des terrains. Trente ans plus tard, Charles Darrow en fait le Monopoly, que la maison Parker lance en 1935.'],
        ['Rue de la Paix', 'La version française a pris les rues de Paris : la rue de la Paix, les Champs-Élysées... Il s’en est vendu plus de 250 millions dans le monde. Et chez vous, qui tenait la banque ? Et qui finissait en prison ?']
      ] },
      region: { dessin: 'gouffre', pages: [
        ['Le gouffre de Padirac', 'Dans le Lot, un trou de trente-cinq mètres de large s’ouvre en pleine campagne. On racontait que le diable l’avait creusé d’un coup de talon, pour arrêter un saint et sa mule. La mule sauta par-dessus !'],
        ['Une rivière sous la terre', 'En 1889, Édouard-Alfred Martel y descend et découvre une rivière, à cent mètres sous terre. Il l’explore en canot, avec quelques amis. Depuis plus de cent ans, les visiteurs s’y promènent en barque.']
      ] }
    },
    '04-09': {
      femme: { dessin: 'famille', pages: [
        ['La maman des collines', 'L’actrice américaine Michael Learned est née un 9 avril, à Washington. Vous l’avez peut-être vue le soir : elle était Olivia, la maman de La Famille des collines. Oui, c’est bien une femme, malgré son prénom d’homme !'],
        ['Bonne nuit, John-Boy', 'Dans la série, la famille Walton vit à la campagne, avec sept enfants et les grands-parents. Le soir, d’une chambre à l’autre, chacun se dit bonne nuit. Ce rôle a valu à Michael Learned trois grands prix de la télévision.']
      ] },
      homme: { dessin: 'cascade', pages: [
        ['Belmondo, notre Bébel', 'Jean-Paul Belmondo est né le 9 avril 1933 à Neuilly. Son père est sculpteur. Au Conservatoire, un professeur lui annonce qu’avec sa tête, il n’aura que des seconds rôles. Il est devenu l’une des plus grandes vedettes !'],
        ['Il fait tout lui-même', 'Près de cinq millions de Français vont voir L’Homme de Rio, en 1964. Presque toutes les cascades, il les fait lui-même. Un jour, il glisse pour de vrai et se rattrape au bord du toit : la scène est restée dans le film !']
      ] },
      jour: { dessin: 'chanson', pages: [
        ['9 avril 1860 : une voix', 'Le 9 avril 1860, à Paris, l’inventeur Édouard-Léon Scott de Martinville chante Au clair de la lune devant sa machine. Elle dessine le son sur du papier, mais ne sait pas le rejouer. C’est dix-sept ans avant Edison.'],
        ['On l’entend enfin', 'En 2008, des chercheurs américains ont lu ces petits traits avec un ordinateur, et la voix est sortie ! Quelques secondes d’Au clair de la lune : c’est la plus vieille voix humaine que l’on puisse écouter.']
      ] },
      nature: { dessin: 'lezard', pages: [
        ['Le lézard prend le soleil', 'Vous l’avez vu filer sur un vieux mur ? C’est le lézard des murailles. Il ne sait pas faire sa chaleur tout seul : il se chauffe au soleil, jusqu’à 33 degrés. L’hiver, il dort dans un trou, et il ressort au printemps.'],
        ['Sa queue repousse', 'Si un chat l’attrape par la queue, il la laisse sur place et se sauve ! Une autre repousse en quelques semaines, un peu plus courte et plus sombre. Les savants l’étudient de près : quel beau tour de magie.']
      ] },
      culture: { dessin: 'guitare', pages: [
        ['Jeux interdits, à la guitare', 'En 1952, le film Jeux interdits de René Clément émeut le monde entier. Il gagne le Lion d’or à Venise et un Oscar. La petite Paulette est jouée par Brigitte Fossey, cinq ans. Ses vrais parents jouent ses parents !'],
        ['L’air que tout le monde joue', 'Toute la musique est jouée par un seul homme, le guitariste espagnol Narciso Yepes. L’air principal est une vieille romance dont on ne connaît pas l’auteur. Depuis, tous les apprentis guitaristes l’ont essayée.']
      ] },
      region: { dessin: 'canele', pages: [
        ['Le canelé de Bordeaux', 'Croustillant dehors, fondant dedans : c’est le canelé, petit gâteau de Bordeaux au rhum et à la vanille. Il cuit dans un moule en cuivre tout cannelé, qui lui donne sa forme et sa croûte de caramel.'],
        ['Merci aux vignerons', 'À Bordeaux, on se servait de blancs d’œufs pour clarifier le vin. Que faire des jaunes ? Des gâteaux ! On raconte que des religieuses en faisaient déjà, il y a des siècles. Et la vanille et le rhum arrivaient par le port.']
      ] }
    },
    '04-10': {
      femme: { dessin: 'baguettefee', pages: [
        ['Delphine Seyrig, la fée', 'Delphine Seyrig, actrice française, est née le 10 avril 1932 à Beyrouth, où son père était archéologue. On la reconnaît à sa voix, grave et musicale, comme un violoncelle. En 1961, L’Année dernière à Marienbad la rend célèbre.'],
        ['La marraine de Peau d’âne', 'En 1970, elle est la fée des Lilas dans Peau d’âne, avec Catherine Deneuve : une marraine élégante, qui donne des conseils en chantant. François Truffaut l’a filmée aussi : elle faisait rêver le jeune héros de Baisers volés.']
      ] },
      homme: { dessin: 'dromadaire', pages: [
        ['Omar Sharif, le prince', 'Omar Sharif, l’acteur égyptien, est né le 10 avril 1932 à Alexandrie. En 1962, il joue le prince du désert dans Lawrence d’Arabie. Trois ans plus tard, il est le docteur Jivago, et tout le monde fredonne sa chanson.'],
        ['Champion de bridge', 'Il parlait six langues et plaisait dans toutes. Sa grande passion, c’étaient les cartes : il apprend le bridge sur les tournages et devient un des meilleurs joueurs du monde. Il en a même donné des leçons dans les journaux.']
      ] },
      jour: { dessin: 'epingle', pages: [
        ['1849 : l’épingle de nourrice', 'Le 10 avril 1849, à New York, Walter Hunt fait breveter l’épingle de nourrice. Il devait quinze dollars à quelqu’un. En tordant un fil de fer, il a l’idée d’un petit ressort et d’un capuchon qui cache la pointe.'],
        ['Toutes les mamans en ont eu', 'Il vend son idée pour quatre cents dollars, et ne gagnera rien de plus. Son épingle, elle, a fait le tour du monde : elle a tenu les langes de millions de bébés. Y en a-t-il encore une dans votre boîte à couture ?']
      ] },
      nature: { dessin: 'taupe', pages: [
        ['La taupe, reine du tunnel', 'On voit ses petits tas de terre, presque jamais la taupe. Sous la pelouse, elle creuse des galeries qui peuvent faire deux cents mètres en tout. Les taupinières, c’est la terre qu’elle a sortie de chez elle.'],
        ['Un appétit d’ogre', 'Chaque jour, elle mange plus de la moitié de son poids, surtout des vers de terre. Elle fait même des réserves dans une petite chambre. Elle voit très mal, mais son nez et ses oreilles lui suffisent.']
      ] },
      culture: { dessin: 'mariniere', pages: [
        ['La marinière et ses rayures', 'En 1858, la marine française règle l’habit des matelots : un tricot à rayures, vingt et une blanches et presque autant de bleues. On raconte que les rayures aidaient à repérer un homme tombé à l’eau.'],
        ['De Chanel à Picasso', 'Coco Chanel, à Deauville, en fait un vêtement pour les dames. Picasso la porte dans son atelier, Jean Seberg dans À bout de souffle, et Jean Paul Gaultier en fait son uniforme. Et vous, en avez-vous eu une ?']
      ] },
      region: { dessin: 'colmar', pages: [
        ['Colmar, petite Venise', 'À Colmar, en Alsace, de petites maisons à colombages, roses, vertes ou bleues, se regardent dans la rivière. On appelle ce quartier la Petite Venise. Autrefois, c’étaient les maraîchers qui habitaient là.'],
        ['L’enfant de Colmar', 'Auguste Bartholdi est né ici, en 1834. C’est lui qui a sculpté la statue de la Liberté de New York ! Sa maison natale est devenue un musée. Hansi, le dessinateur des petites Alsaciennes, est aussi un enfant de Colmar.']
      ] }
    },
    '04-11': {
      femme: { dessin: 'livre', pages: [
        ['Marguerite, reine conteuse', 'Marguerite de Navarre, la grande sœur du roi François Ier, est née le 11 avril 1492. Elle apprend le latin, l’italien et l’espagnol : c’est l’une des femmes les plus savantes de son temps. Elle devient reine de Navarre.'],
        ['Soixante-douze histoires', 'Dans son livre, L’Heptaméron, dix voyageurs bloqués par la pluie se racontent des histoires, souvent drôles, pour passer le temps. Il y en a 72 ! Elle a aussi aidé des écrivains, comme Rabelais.']
      ] },
      homme: { dessin: 'robes', pages: [
        ['Oleg Cassini habille Jackie', 'Oleg Cassini, couturier américain, est né le 11 avril 1913 à Paris, dans une famille venue de Russie. À Hollywood, il habille Marilyn Monroe et Grace Kelly, qu’il a bien failli épouser.'],
        ['Trois cents tenues', 'En 1960, Jacqueline Kennedy le choisit comme couturier officiel. Il lui dessine plus de trois cents tenues, dont la robe de sa première grande fête à la Maison-Blanche. Partout, on veut s’habiller comme Jackie.']
      ] },
      jour: { dessin: 'capsule', pages: [
        ['11 avril 1970 : Apollo 13', 'Le 11 avril 1970, trois Américains partent pour la Lune à bord d’Apollo 13. En chemin, un réservoir éclate. Houston, nous avons un problème : la phrase est restée célèbre. Il faut renoncer à la Lune et rentrer.'],
        ['Rentrés sains et saufs', 'Les ingénieurs cherchent jour et nuit, et trouvent des solutions avec ce qu’il y a à bord. Le 17 avril, le vaisseau se pose sur l’eau : les trois hommes sont sauvés ! Le monde entier a suivi leur retour.']
      ] },
      nature: { dessin: 'ortie', pages: [
        ['L’ortie, amie des papillons', 'On l’évite, et pourtant ! L’ortie nourrit les chenilles de très beaux papillons, comme le paon-du-jour et le vulcain. En garder un coin au fond du jardin, c’est inviter les papillons chez soi.'],
        ['Bonne à manger', 'Cueillie avec des gants, elle fait une soupe délicieuse, pleine de fer et de vitamines : une fois cuite, elle ne pique plus. Au jardin, trempée dans l’eau, elle fait un bon engrais. On en a même fait de la toile !']
      ] },
      culture: { dessin: 'pave', pages: [
        ['Paris-Roubaix et ses pavés', 'Chaque printemps, les coureurs de Paris-Roubaix foncent sur des kilomètres de pavés. La première course a eu lieu en 1896. Le gagnant, Josef Fischer, avait dû éviter un cheval et des vaches sur la route !'],
        ['On gagne un vrai pavé', 'Le vainqueur reçoit un pavé, un vrai, posé sur un socle. Fausto Coppi, Louison Bobet et Eddy Merckx l’ont gagnée. Bernard Hinault n’aimait pas du tout cette course : il l’a gagnée quand même, en 1981 !']
      ] },
      region: { dessin: 'pastille', pages: [
        ['La pastille de Vichy', 'En 1825, le chimiste Darcet découvre que le sel de l’eau de Vichy aide à digérer. Des pharmaciens de la ville en font une pastille blanche. Ses huit côtés, qui la font reconnaître partout, arrivent en 1856.'],
        ['Le bonbon de l’impératrice', 'L’impératrice Eugénie, femme de Napoléon III, en raffolait : aussitôt, tout le monde en voulut. D’abord vendue en pharmacie, la pastille est devenue un bonbon, que l’on gardait dans son sac pour l’après-repas.']
      ] }
    },
    '04-12': {
      femme: { dessin: 'opera', pages: [
        ['Montserrat Caballé, la voix', 'Montserrat Caballé, grande chanteuse d’opéra, est née le 12 avril 1933 à Barcelone, dans une famille modeste. Des mécènes l’aident à étudier. En 1965, à New York, elle remplace une autre chanteuse, et c’est un triomphe.'],
        ['Un duo surprise', 'En 1987, elle chante avec Freddie Mercury, le chanteur de rock du groupe Queen. Leur chanson, Barcelona, étonne tout le monde. Cinq ans plus tard, elle accompagne les Jeux olympiques de Barcelone.']
      ] },
      homme: { dessin: 'toureiffel', pages: [
        ['Robert Delaunay, la couleur', 'Le peintre Robert Delaunay est né le 12 avril 1885 à Paris. À quatre ans, ses parents l’emmènent voir la tour Eiffel, toute neuve. Il en restera émerveillé : il l’a peinte de très nombreuses fois, rouge et dansante !'],
        ['Robert et Sonia', 'En 1910, il épouse Sonia, une peintre elle aussi. Ensemble, ils remplissent leurs tableaux de cercles aux couleurs vives, comme des soleils. Sonia met ces couleurs sur des robes et des tissus : un grand succès !']
      ] },
      jour: { dessin: 'fusee', pages: [
        ['12 avril 1961 : Gagarine', 'Le 12 avril 1961, le Russe Youri Gagarine devient le premier homme dans l’espace. Il fait le tour de la Terre en 108 minutes. Il mesurait moins d’un mètre soixante : une chance, la cabine était toute petite !'],
        ['N’ayez pas peur !', 'Il redescend en parachute, dans un champ, en combinaison orange. Une fermière et une petite fille reculent, effrayées. N’ayez pas peur, leur dit-il, je viens de l’espace et je cherche un téléphone pour appeler Moscou !']
      ] },
      nature: { dessin: 'huppe', pages: [
        ['La huppe, oiseau couronné', 'Une crête orange à pointes noires, qu’elle ouvre comme un éventail : la huppe est un des plus beaux oiseaux de nos campagnes. Son nom ressemble à son cri. Écoutez bien, au printemps : oup, oup, oup !'],
        ['Un long bec bien utile', 'Elle passe l’hiver en Afrique et revient aux beaux jours. Avec son long bec un peu courbé, elle fouille l’herbe et attrape vers et insectes. Son nid, elle l’installe dans un arbre creux ou un vieux mur.']
      ] },
      culture: { dessin: 'babyfoot', pages: [
        ['Le baby-foot du café', 'Qui a inventé le baby-foot ? On ne sait pas vraiment ! Des Français, des Allemands, des Anglais et des Espagnols le réclament. En France, on cite souvent Lucien Rosengart, connu aussi pour ses petites voitures.'],
        ['Et les roulettes ?', 'Dans les années 1960, il y en a un dans presque tous les cafés. Chacun a ses règles, et on discute autant qu’on joue. Dans les années 30, on l’appelait foot-ball en miniature. Vous étiez plutôt devant ou derrière ?']
      ] },
      region: { dessin: 'abbatiale', pages: [
        ['Conques, village de pèlerins', 'Dans l’Aveyron, le village de Conques accueille depuis neuf cents ans les pèlerins de Saint-Jacques-de-Compostelle. Au milieu des maisons se dresse une immense église, l’abbatiale Sainte-Foy.'],
        ['124 personnages de pierre', 'Au-dessus de la porte, 124 petits personnages sont sculptés. En 1837, l’écrivain Prosper Mérimée fit sauver l’église. Ses vitraux d’aujourd’hui sont de Pierre Soulages, le peintre du noir, un enfant du pays.']
      ] }
    },
    '04-13': {
      femme: { dessin: 'reineflorence', pages: [
        ['Catherine, la Florentine', 'Catherine de Médicis est née le 13 avril 1519 à Florence, en Italie. À quatorze ans, elle épouse le futur roi Henri II et devient reine de France. Elle fait construire le palais des Tuileries et agrandir Chenonceau.'],
        ['Reine et gourmande', 'On raconte qu’elle est arrivée avec ses cuisiniers, et qu’elle nous a fait connaître les artichauts et la fourchette. Tout n’est peut-être pas vrai, mais elle était gourmande ! C’était aussi une excellente cavalière.']
      ] },
      homme: { dessin: 'lampadaire', pages: [
        ['Stanley Donen, sous la pluie', 'Le cinéaste américain Stanley Donen est né le 13 avril 1924. Enfant, il voit un film de Fred Astaire plus de trente fois, et il apprend à danser. En 1952, avec Gene Kelly, il réalise Chantons sous la pluie.'],
        ['Danser au plafond', 'Dans un autre film, Fred Astaire danse sur les murs et au plafond ! Le truc de Donen : la chambre était dans un grand cylindre qui tournait, avec la caméra fixée dedans. Il a aussi tourné Charade, avec Audrey Hepburn.']
      ] },
      jour: { dessin: 'gadget', pages: [
        ['13 avril 1953 : James Bond', 'Le 13 avril 1953 paraît à Londres Casino Royale, le premier roman de Ian Fleming. On y découvre un agent secret élégant : James Bond. L’histoire se passe en France, au bord de la mer, dans une ville inventée.'],
        ['Le nom d’un ami des oiseaux', 'Fleming l’a écrit en deux mois, en Jamaïque. Pour son héros, il voulait un nom tout simple : il l’a pris sur un livre d’oiseaux, écrit par un vrai James Bond ! Au cinéma, Sean Connery lui a donné son visage en 1962.']
      ] },
      nature: { dessin: 'cerisier', pages: [
        ['Les cerisiers en fleurs', 'Au Japon, quand les cerisiers fleurissent, on sort pique-niquer dessous en famille ou entre amis. Cette fête s’appelle hanami, et elle a plus de mille ans. La météo annonce même l’arrivée des fleurs !'],
        ['Une neige rose', 'La fête dure peu : au bout de quelques jours, les pétales s’envolent comme une neige rose. En France aussi, on se retrouve sous les cerisiers, comme au parc de Sceaux, près de Paris. On admire, sans secouer les branches.']
      ] },
      culture: { dessin: 'sodaorange', pages: [
        ['Orangina, secouez-moi !', 'Léon Beton avait des orangers en Algérie. En 1936, il lance une boisson à l’orange, imaginée avec un pharmacien espagnol. En 1951, son fils Jean-Claude lui donne sa bouteille ronde et granuleuse, comme une orange.'],
        ['Un défaut devenu une idée', 'La pulpe tombe au fond ? Qu’à cela ne tienne : secouez-moi ! Ce défaut est devenu un jeu. Et les affiches de Villemot, avec leurs belles couleurs, ont fait le reste. En 1957, on en vend cinquante millions de bouteilles.']
      ] },
      region: { dessin: 'aneculotte', pages: [
        ['Les ânes en culotte de Ré', 'À l’île de Ré, les ânes portaient un pantalon ! Ils travaillaient dans les marais salants, au milieu des moustiques. Pour protéger leurs jambes, on leur cousait une culotte dans de vieux rideaux.'],
        ['Un baudet tout ébouriffé', 'Ce sont des baudets du Poitou, de grands ânes au poil si long qu’il s’emmêle. En 1977, il n’en restait que 44 dans le monde. Des éleveurs les ont sauvés, et ils sont des centaines aujourd’hui.']
      ] }
    },
    '04-14': {
      femme: { dessin: 'maineau', pages: [
        ['Anne Sullivan, la patience', 'Anne Sullivan, institutrice américaine, est née le 14 avril 1866. Elle-même voyait très mal. À vingt ans, elle est appelée auprès d’Helen Keller, une petite fille qui ne voit pas et n’entend pas. Il faut tout inventer.'],
        ['Un mot : eau', 'Un jour de 1887, Anne fait couler de l’eau sur la main d’Helen, et écrit le mot eau dans l’autre main. La petite comprend : chaque chose a un nom ! En quelques mois, elle en apprend près de six cents. Helen écrira des livres.']
      ] },
      homme: { dessin: 'saturne', pages: [
        ['Huygens et les anneaux', 'Christian Huygens, savant hollandais, est né le 14 avril 1629. En 1655, avec une lunette fabriquée avec son frère, il découvre Titan, la grosse lune de Saturne. Il comprend aussi que cette planète porte un anneau.'],
        ['L’horloge enfin à l’heure', 'Avant lui, une horloge se trompait d’un quart d’heure par jour. Avec son balancier, elle ne perd plus que quelques secondes ! En 2005, une sonde a atterri sur Titan. Elle portait son nom : Huygens.']
      ] },
      jour: { dessin: 'granderoue', pages: [
        ['14 avril 1900 : l’Exposition', 'Le 14 avril 1900, Paris ouvre l’Exposition universelle. Il y a une grande roue, des pavillons de tous les pays et le cinéma des frères Lumière sur écran géant. Le Grand Palais et le Petit Palais sont construits pour elle.'],
        ['Le trottoir qui roule', 'La grande attraction, c’est le trottoir roulant : trois kilomètres, à deux vitesses ! Cet été-là, Paris inaugure aussi son métro. Il est venu cinquante millions de visiteurs, plus que la France n’avait d’habitants.']
      ] },
      nature: { dessin: 'bourdon', pages: [
        ['Le bourdon, tôt levé', 'Rond, velu et bruyant, le bourdon est l’un des premiers à sortir au printemps. Son manteau de poils lui permet de voler quand il fait encore frais, et que les abeilles restent chez elles.'],
        ['Une reine courageuse', 'Au printemps, c’est la reine que l’on voit d’abord. Elle a passé l’hiver seule, et cherche un trou dans la terre pour y faire son nid. De fleur en fleur, le bourdon transporte le pollen : le jardin lui dit merci.']
      ] },
      culture: { dessin: 'hautforme', pages: [
        ['Milord, d’Édith Piaf', 'Allez, venez, Milord ! En 1959, Édith Piaf enregistre cette chanson écrite par un jeune homme peu connu, Georges Moustaki. La musique est de sa grande amie, Marguerite Monnot, à qui l’on doit aussi L’Hymne à l’amour.'],
        ['Une fille du port', 'Une fille du port console un beau monsieur au cœur triste, et elle finit par le faire danser. Le disque se vend à des centaines de milliers d’exemplaires, et il est même numéro un en Allemagne. Le refrain vous revient ?']
      ] },
      region: { dessin: 'grille', pages: [
        ['Nancy : la place Stanislas', 'À Nancy, la place Stanislas brille de tout son or. Six grandes grilles, forgées par Jean Lamour, l’entourent comme des bijoux. Des fontaines, un opéra, des cafés : c’est l’une des plus belles places d’Europe.'],
        ['Le cadeau de Stanislas', 'Stanislas, ancien roi de Pologne, était duc de Lorraine et beau-père de Louis XV. Il fit bâtir la place en quatre ans, par l’architecte Héré, jusqu’en 1755. En 2021, les Français l’ont élue monument préféré.']
      ] }
    }
  }
};
