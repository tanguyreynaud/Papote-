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
    ocre: '<rect width="100" height="100" rx="14" fill="#cfe6f7"/><path d="M0 100V52l14-24 12 14L40 16l14 22 12-14 14 20 20-14v70z" fill="#d9632b"/><path d="M0 100V72l18-14 16 12 20-18 18 16 28-12v44z" fill="#e88b34"/><path d="M0 100V88q30-14 50-4t50-4v20z" fill="#f4c04e"/><path d="M88 34V18" stroke="#6b4a2a" stroke-width="3"/><path d="M80 22l8-18 8 18z" fill="#3f8f5b"/>'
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
    }
  }
};
