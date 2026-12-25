/*
 * « Journal du jour » : les histoires de juillet, par date (mois-jour). Écrites avec nos mots, faits vérifiés sur deux sites
 * (liens dans android/journal-sources-07.md, règles dans android/journal-mode-d-emploi.md).
 */
(window.PapoteJournalMois = window.PapoteJournalMois || {})['07'] = {
  // Dessins propres à ce mois (100 × 100), en plus de ceux de loisirs-journal.js.
  dessins: {
    cigale: '<path d="M50 4v92" stroke="#a16b3c" stroke-width="12"/><ellipse cx="50" cy="50" rx="13" ry="28" fill="#6b7a3a"/><circle cx="50" cy="24" r="12" fill="#55632c"/><circle cx="39" cy="21" r="5" fill="#b45309"/><circle cx="61" cy="21" r="5" fill="#b45309"/><path d="M42 34C18 48 16 72 26 90c10-10 18-28 20-50zM58 34c24 14 26 38 16 56-10-10-18-28-20-50z" fill="#dbeafe" stroke="#64748b" stroke-width="2" opacity=".9"/>',
    lavande: '<circle cx="78" cy="20" r="11" fill="#fbbf24"/><path d="M2 60c30-16 66-16 96 0v36H2z" fill="#86c79b"/><path d="M50 50 14 96h14zM50 50 40 96h14zM50 50l18 46h16z" fill="#8b5cf6"/><path d="M22 58V24M34 58V30M12 58V32" stroke="#4d9b6a" stroke-width="3"/><path d="M22 14v20M34 20v18M12 22v18" stroke="#7c3aed" stroke-width="8" stroke-linecap="round" stroke-dasharray="1 7"/>',
    borne: '<path d="M28 92V38a22 22 0 0 1 44 0v54z" fill="#fff" stroke="#94a3b8" stroke-width="3"/><path d="M28 44v-6a22 22 0 0 1 44 0v6z" fill="#dc2626"/><text x="50" y="37" font-size="16" font-weight="bold" text-anchor="middle" fill="#fff">N 7</text><path d="M38 60h24M42 72h16" stroke="#334155" stroke-width="4" stroke-linecap="round"/><path d="M8 92h84" stroke="#4d9b6a" stroke-width="7" stroke-linecap="round"/>',
    zeppelin: '<path d="M4 82c16-7 30-7 46 0s30 7 46 0v14H4z" fill="#60a5fa"/><ellipse cx="50" cy="38" rx="44" ry="15" fill="#e2e8f0" stroke="#64748b" stroke-width="3"/><path d="M8 32 2 20h12zM8 44 2 56h12z" fill="#94a3b8"/><path d="M8 38h82M22 28c16 5 40 5 56 0M22 48c16-5 40-5 56 0" stroke="#94a3b8" stroke-width="2" fill="none"/><path d="M32 53h14v8H32zM58 53h14v8H58z" fill="#a16b3c"/>',
    tournesol: '<path d="M50 50v46" stroke="#4d9b6a" stroke-width="7"/><path d="M50 82C32 82 26 72 24 64c14 0 24 6 26 18zM50 74c18 0 24-10 26-18-14 0-24 6-26 18z" fill="#4d9b6a"/><circle cx="50" cy="38" r="26" fill="none" stroke="#fbbf24" stroke-width="17" stroke-dasharray="10 3.6"/><circle cx="50" cy="38" r="19" fill="#7c4a1e"/><circle cx="50" cy="38" r="11" fill="none" stroke="#a16b3c" stroke-width="3" stroke-dasharray="3 3"/>',
    plage: '<path d="M0 60h100v36H0z" fill="#fde68a"/><path d="M0 44h100v18c-20 7-34-5-52 0s-30 6-48 0z" fill="#60a5fa"/><circle cx="16" cy="20" r="10" fill="#fbbf24"/><path d="M62 88 54 24" stroke="#a16b3c" stroke-width="4"/><path d="M22 34C26 12 74 2 86 26z" fill="#ef4444"/><path d="M42 31c0-12 6-17 12-19 8 0 12 6 14 16z" fill="#fff"/><path d="M14 84h26l6-12" stroke="#2563eb" stroke-width="5" fill="none" stroke-linecap="round"/>',
    cabane: '<path d="M0 74c18-6 32 6 50 0s32-6 50 0v22H0z" fill="#60a5fa"/><path d="M26 56v32M42 56v32M58 56v32M74 56v32" stroke="#7c4a1e" stroke-width="4"/><path d="M14 54h72v6H14z" fill="#a16b3c"/><path d="M26 30h48v24H26z" fill="#c08457"/><path d="M20 32 50 12l30 20z" fill="#b91c1c"/><path d="M44 38h12v16H44z" fill="#7c4a1e"/><path d="M31 38h8v8h-8zM61 38h8v8h-8z" fill="#fff"/>',
    fortbois: '<path d="M0 80h100v16H0z" fill="#60a5fa"/><path d="M12 80V56h76v24z" fill="#a16b3c"/><path d="M12 56l5-8 5 8 5-8 5 8 5-8 5 8 5-8 5 8 5-8 5 8 5-8 5 8 5-8 6 8z" fill="#7c4a1e"/><path d="M26 48V30h20v18zM54 48V24h22v24z" fill="#fde68a"/><path d="M22 32 36 16l14 16zM50 26 65 8l15 18z" fill="#64748b"/><path d="M43 80V64h14v16z" fill="#7c4a1e"/>',
    verluisant: '<path d="M0 0h100v100H0z" fill="#1e3a5f"/><circle cx="80" cy="18" r="9" fill="#fde68a"/><path d="M6 96c4-26 0-40-4-54M22 96c0-20 6-30 10-38M92 96c-4-20 0-34 4-44" stroke="#4d9b6a" stroke-width="5" fill="none"/><circle cx="68" cy="66" r="20" fill="#bef264" opacity=".35"/><circle cx="68" cy="66" r="12" fill="#d9f99d" opacity=".7"/><path d="M28 74c12-14 28-16 42-8" stroke="#7c4a1e" stroke-width="12" fill="none" stroke-linecap="round"/><circle cx="68" cy="66" r="6" fill="#ecfccb"/>',
    guinguette: '<path d="M0 72h100v24H0z" fill="#60a5fa"/><path d="M4 26c22 14 70 14 92 0" stroke="#64748b" stroke-width="2" fill="none"/><circle cx="20" cy="38" r="7" fill="#ef4444"/><circle cx="40" cy="42" r="7" fill="#fbbf24"/><circle cx="60" cy="42" r="7" fill="#22c55e"/><circle cx="80" cy="38" r="7" fill="#f472b6"/><path d="M20 64h60v8H20z" fill="#fff"/><path d="M20 64h10v8H20zM40 64h10v8H40zM60 64h10v8H60z" fill="#ef4444"/><path d="M46 64V50h8v14z" fill="#15803d"/><path d="M28 72v18M72 72v18" stroke="#7c4a1e" stroke-width="5"/>',
    imagerie: '<path d="M14 8h72v84H14z" fill="#fffbeb" stroke="#a16b3c" stroke-width="4"/><path d="M42 20h16v14H42z" fill="#1e293b"/><circle cx="50" cy="40" r="7" fill="#fcd9b6"/><path d="M39 48h22v20H39z" fill="#2563eb"/><path d="M42 48l16 18M58 48 42 66" stroke="#fff" stroke-width="3"/><path d="M41 68h7v14h-7zM52 68h7v14h-7z" fill="#dc2626"/><path d="M68 26v54" stroke="#7c4a1e" stroke-width="3"/><path d="M22 26h8v8h-8zM22 44h8v8h-8zM22 62h8v8h-8z" fill="#fbbf24"/>',
    liberte: '<path d="M28 96V80h44v16z" fill="#a8a29e"/><path d="M38 80c0-20 2-34 6-42h14c4 10 6 24 6 42z" fill="#5fa88f"/><circle cx="51" cy="29" r="8" fill="#5fa88f"/><path d="M40 24l-6-8M45 20l-2-10M52 19V8M58 21l4-9M62 26l8-6" stroke="#5fa88f" stroke-width="3" stroke-linecap="round"/><path d="M45 44 28 20" stroke="#5fa88f" stroke-width="7" stroke-linecap="round"/><path d="M28 4c7 7 5 14 0 15-6-1-6-9 0-15z" fill="#fbbf24"/><path d="M57 48h12v16H57z" fill="#478a74"/>',
    libellule: '<path d="M50 28v62" stroke="#0891b2" stroke-width="7" stroke-linecap="round" stroke-dasharray="7 2"/><path d="M50 38C30 18 12 20 6 28c8 12 26 16 44 12zM50 38c20-20 38-18 44-10-8 12-26 16-44 12zM50 46C32 44 14 52 10 62c14 6 32-2 40-14zM50 46c18-2 36 6 40 16-14 6-32-2-40-14z" fill="#cffafe" stroke="#0891b2" stroke-width="2"/><circle cx="50" cy="22" r="8" fill="#0e7490"/><circle cx="43" cy="17" r="6" fill="#22c55e"/><circle cx="57" cy="17" r="6" fill="#22c55e"/>',
    jukebox: '<path d="M18 92V42a32 32 0 0 1 64 0v50z" fill="#b91c1c"/><path d="M25 88V43a25 25 0 0 1 50 0v45" fill="none" stroke="#fbbf24" stroke-width="5"/><path d="M34 46a16 16 0 0 1 32 0v6H34z" fill="#1e293b"/><circle cx="50" cy="44" r="10" fill="#475569"/><circle cx="50" cy="44" r="3" fill="#fbbf24"/><path d="M34 58h32v6H34z" fill="#fff"/><path d="M36 70h28M36 77h28M36 84h28" stroke="#fde68a" stroke-width="3"/>',
    menhirs: '<circle cx="80" cy="18" r="10" fill="#fbbf24"/><path d="M0 70h100v26H0z" fill="#86c79b"/><path d="M8 84c-2-24 2-46 12-46s12 22 12 46zM38 78c-2-18 2-36 10-36s12 18 10 36zM64 86c-2-28 4-54 14-54s14 26 14 54z" fill="#a8a29e"/><path d="M14 50c2 8 0 16 2 24M72 46c4 10 0 20 4 30M46 52c2 6 0 10 2 18" stroke="#78716c" stroke-width="2" fill="none"/>',
    clavecin: '<path d="M10 40h52c6 0 10-22 30-22v22c0 14-10 20-22 20H10z" fill="#a16b3c"/><path d="M12 38C18 16 56 4 90 8L64 36z" fill="#c08457"/><path d="M10 48h44v12H10z" fill="#1e293b"/><path d="M16 48v7M22 48v7M28 48v7M34 48v7M40 48v7M46 48v7" stroke="#fff" stroke-width="3"/><path d="M10 60h44v6H10z" fill="#fff"/><path d="M18 66v28M50 66v28M84 56v38" stroke="#7c4a1e" stroke-width="5"/>',
    train: '<path d="M4 88h92" stroke="#64748b" stroke-width="5"/><path d="M12 40h34v32H12z" fill="#b91c1c"/><path d="M18 46h22v12H18z" fill="#dbeafe"/><path d="M46 50h40v22H46z" fill="#1e293b"/><path d="M72 50V34h8v16z" fill="#334155"/><circle cx="76" cy="22" r="7" fill="#cbd5e1"/><circle cx="62" cy="14" r="9" fill="#e2e8f0"/><circle cx="24" cy="78" r="9" fill="#475569"/><circle cx="54" cy="78" r="9" fill="#475569"/><circle cx="78" cy="78" r="9" fill="#475569"/>',
    martinet: '<circle cx="18" cy="20" r="11" fill="#fbbf24"/><path d="M50 44C36 28 18 30 4 46c18-4 32 2 40 12L36 84l14-14 14 14-8-26c8-10 22-16 40-12-14-16-32-18-46-2z" fill="#334155"/><circle cx="50" cy="44" r="8" fill="#334155"/><path d="M46 48c2 3 6 3 8 0" stroke="#e2e8f0" stroke-width="3" fill="none"/>',
    fourgonnette: '<path d="M6 74V38h54v36z" fill="#fbbf24"/><path d="M60 74V46h18l14 14v14z" fill="#dc2626"/><path d="M66 51h10l9 9H66z" fill="#dbeafe"/><path d="M14 38V26h24v12" fill="none" stroke="#64748b" stroke-width="3"/><path d="M38 32l12-8v14z" fill="#64748b"/><circle cx="24" cy="76" r="9" fill="#334155"/><circle cx="74" cy="76" r="9" fill="#334155"/><path d="M14 48h38M14 58h28" stroke="#fff" stroke-width="5"/><path d="M58 16l6 4M72 12l2 8M84 22l-6 6" stroke="#22c55e" stroke-width="5" stroke-linecap="round"/>',
    gois: '<path d="M0 34h100v62H0z" fill="#60a5fa"/><path d="M44 34h12l24 62H20z" fill="#a8a29e"/><path d="M50 40v8M50 56v10M50 76v14" stroke="#fff" stroke-width="3"/><path d="M80 66V20M72 66 80 40l8 26M74 30h12" stroke="#7c4a1e" stroke-width="4" fill="none"/><path d="M72 22h16v6H72z" fill="#dc2626"/><path d="M4 54c6-4 10 4 16 0M4 76c4-3 8 3 12 0" stroke="#fff" stroke-width="3" fill="none"/>',
    frida: '<path d="M20 96c0-20 12-28 30-28s30 8 30 28z" fill="#dc2626"/><path d="M42 58h16v14H42z" fill="#d9a066"/><ellipse cx="50" cy="44" rx="18" ry="22" fill="#e0ac78"/><path d="M31 44c-2-20 8-28 19-28s21 8 19 28c-4-8-6-14-19-14s-15 6-19 14z" fill="#1e293b"/><circle cx="34" cy="20" r="9" fill="#ec4899"/><circle cx="50" cy="13" r="10" fill="#ef4444"/><circle cx="66" cy="20" r="9" fill="#fbbf24"/><path d="M37 40c4-3 9-2 13 0 4-2 9-3 13 0" stroke="#1e293b" stroke-width="3" fill="none"/><circle cx="43" cy="46" r="2.500" fill="#1e293b"/><circle cx="57" cy="46" r="2.500" fill="#1e293b"/><path d="M44 58c4 3 8 3 12 0" stroke="#b91c1c" stroke-width="3" fill="none"/>',
    coquelicot: '<path d="M50 44c0 20-4 34 2 52" stroke="#4d9b6a" stroke-width="5" fill="none"/><path d="M51 74c-14 0-20-8-22-16M51 80c14 0 18-8 22-14" stroke="#4d9b6a" stroke-width="4" fill="none"/><path d="M50 40C28 50 12 38 18 20c12-10 26-4 32 8 6-12 20-18 32-8 6 18-10 30-32 20z" fill="#ef4444"/><path d="M50 40c-16 0-20-16-14-28 12-6 22-4 28 0 6 12 2 28-14 28z" fill="#dc2626"/><circle cx="50" cy="34" r="7" fill="#1e293b"/>',
    tente: '<circle cx="80" cy="18" r="10" fill="#fbbf24"/><path d="M0 78h100v18H0z" fill="#86c79b"/><path d="M50 24 10 82h80z" fill="#f59e0b"/><path d="M50 24 34 82h32z" fill="#7c4a1e"/><path d="M50 24 34 82h12zM50 24l16 58H54z" fill="#fde68a"/><path d="M50 24 46 16M50 24l4-8M10 82l-6 6M90 82l6 6" stroke="#7c4a1e" stroke-width="3"/>',
    fortmer: '<path d="M0 72c16-6 34 6 50 0s34-6 50 0v24H0z" fill="#3b82f6"/><path d="M10 74V36c26-6 54-6 80 0v38c-26 6-54 6-80 0z" fill="#d6c7a1"/><path d="M10 36c26 6 54 6 80 0v6c-26 6-54 6-80 0z" fill="#a8956a"/><path d="M20 50h7v8h-7zM34 52h7v8h-7zM48 53h7v8h-7zM62 52h7v8h-7zM75 50h7v8h-7z" fill="#57534e"/><path d="M66 34V16h10v18z" fill="#c4b48a"/><path d="M71 16V6l12 4-12 4" fill="#dc2626"/>',
    microscope: '<path d="M22 88h56" stroke="#334155" stroke-width="8" stroke-linecap="round"/><path d="M58 84c18-8 20-34 2-46" fill="none" stroke="#475569" stroke-width="8"/><path d="M38 14l14-6 14 34-14 6z" fill="#64748b"/><path d="M34 12 48 4l4 8-14 6z" fill="#1e293b"/><path d="M54 48l8-4 4 8-8 4z" fill="#fbbf24"/><path d="M30 66h36" stroke="#334155" stroke-width="5"/><path d="M14 30l8 12M22 30l-8 12M80 20l5 7 5-7M85 27v9" stroke="#db2777" stroke-width="4" stroke-linecap="round" fill="none"/>',
    pain: '<path d="M10 40c-8-14 6-22 18-20h40c14-4 28 6 20 20v38H10z" fill="#c08457"/><path d="M10 40c-8-14 6-22 18-20 12 0 20 8 14 20v38H10z" fill="#fde9c8" stroke="#a16b3c" stroke-width="3"/><path d="M52 24v54M64 24v54M76 24v54" stroke="#a16b3c" stroke-width="3"/><path d="M4 86h92" stroke="#7c4a1e" stroke-width="6" stroke-linecap="round"/>',
    hippocampe: '<path d="M44 18c14-8 26 4 22 18-2 8-10 10-8 18 4 14-2 24-12 26-10 1-12-12-4-12" fill="none" stroke="#f59e0b" stroke-width="13" stroke-linecap="round"/><path d="M46 20 24 30" stroke="#f59e0b" stroke-width="8" stroke-linecap="round"/><path d="M52 12l4-8 4 8 6-4v8" fill="#f59e0b"/><circle cx="50" cy="20" r="3" fill="#1e293b"/><path d="M66 48c10 0 12 10 4 14z" fill="#fbbf24"/><path d="M84 96c-6-14 6-22 0-38M14 96c6-12-4-20 0-32" stroke="#4d9b6a" stroke-width="5" fill="none"/>',
    remparts: '<circle cx="82" cy="16" r="9" fill="#fbbf24"/><path d="M0 74c16-6 34 6 50 0s34-6 50 0v22H0z" fill="#3b82f6"/><path d="M22 40V26l10-10 10 10v14zM46 40V22l12-12 12 12v18z" fill="#e7e5e4"/><path d="M20 27l12-13 12 13zM44 23 58 7l14 16z" fill="#475569"/><path d="M6 76V46h6v-7h9v7h8v-7h9v7h8v-7h9v7h8v-7h9v7h8v-7h9v7h5v30z" fill="#a8a29e"/><path d="M42 76V64a8 8 0 0 1 16 0v12z" fill="#57534e"/><path d="M14 58h12M68 56h14M16 68h16M70 68h12" stroke="#78716c" stroke-width="3"/>',
    caravelle: '<path d="M0 78c16-7 32 7 50 0s34-7 50 0v18H0z" fill="#60a5fa"/><path d="M14 62h72l-10 18H26z" fill="#a16b3c"/><path d="M34 62V14M62 62V8" stroke="#7c4a1e" stroke-width="4"/><path d="M20 22h28c5 11 5 21 0 32H20c5-11 5-21 0-32zM48 16h30c6 13 6 25 0 38H48c6-13 6-25 0-38z" fill="#fff" stroke="#94a3b8" stroke-width="2"/><path d="M64 26v18M55 35h18M35 30v16M27 38h16" stroke="#dc2626" stroke-width="4"/>',
    crabe: '<path d="M24 62 8 72M26 70 14 84M34 76l-6 14M76 62l16 10M74 70l12 14M66 76l6 14M30 50 18 38M70 50l12-12" stroke="#c2410c" stroke-width="6" stroke-linecap="round"/><path d="M18 40C4 34 4 16 16 12l2 12 10-8c4 12 0 22-10 24zM82 40c14-6 14-24 2-28l-2 12-10-8c-4 12 0 22 10 24z" fill="#ef4444"/><ellipse cx="50" cy="60" rx="30" ry="20" fill="#ef4444"/><path d="M42 42v-8M58 42v-8" stroke="#c2410c" stroke-width="4"/><circle cx="42" cy="31" r="5" fill="#1e293b"/><circle cx="58" cy="31" r="5" fill="#1e293b"/><path d="M40 66c6 5 14 5 20 0" stroke="#7f1d1d" stroke-width="3" fill="none"/>',
    cornet: '<path d="M28 46h44L50 97z" fill="#e0a458"/><path d="M36 48l22 30M50 48l14 18M64 48 42 78M50 48 36 66" stroke="#a16b3c" stroke-width="2.5"/><circle cx="35" cy="34" r="16" fill="#f9a8d4"/><circle cx="65" cy="34" r="16" fill="#86c79b"/><circle cx="50" cy="19" r="16" fill="#fde68a"/><path d="M26 46h48" stroke="#c98a3c" stroke-width="7" stroke-linecap="round"/>',
    etoilemer: '<path d="M50 6c6 0 9 24 14 28s28 1 30 7-20 18-22 24 10 26 5 30-22-12-27-12-22 16-27 12 7-24 5-30S4 47 6 41s25-3 30-7S44 6 50 6z" fill="#f97316" stroke="#c2410c" stroke-width="3"/><path d="M50 18v22M80 44 60 50M70 80 57 62M30 80l13-18M20 44l20 6" stroke="#fed7aa" stroke-width="5" stroke-linecap="round" stroke-dasharray="1 8"/><circle cx="50" cy="53" r="4" fill="#fed7aa"/>',
    chateausable: '<path d="M0 82h100v14H0z" fill="#f0c674"/><path d="M12 84V46h6v6h6v-6h6v14h12V32h5v6h6v-6h5v28h12V46h6v6h6v-6h6v38z" fill="#e0a458" stroke="#b7793a" stroke-width="2"/><path d="M42 84V72a8 8 0 0 1 16 0v12z" fill="#7c4a1e"/><path d="M50 32V8" stroke="#7c4a1e" stroke-width="3"/><path d="M50 8l20 7-20 7z" fill="#ef4444"/><circle cx="22" cy="68" r="3" fill="#7c4a1e"/><circle cx="78" cy="68" r="3" fill="#7c4a1e"/>',
    barque: '<circle cx="82" cy="18" r="10" fill="#fbbf24"/><path d="M42 62V10" stroke="#7c4a1e" stroke-width="4"/><path d="M12 40 74 6c2 20-10 38-32 46z" fill="#fff" stroke="#94a3b8" stroke-width="2"/><path d="M6 58c26 6 62 6 88-4-4 18-14 28-22 28H26C16 82 8 72 6 58z" fill="#ef4444"/><path d="M8 65c26 6 58 6 83-3" stroke="#fbbf24" stroke-width="5" fill="none"/><path d="M0 82c16-6 32 6 50 0s34-6 50 0v14H0z" fill="#2563eb"/>',
    satellite: '<path d="M6 92a90 90 0 0 1 88 0v8H6z" fill="#60a5fa"/><path d="M50 14V4M50 72v8" stroke="#64748b" stroke-width="4"/><circle cx="50" cy="43" r="29" fill="#e2e8f0" stroke="#64748b" stroke-width="3"/><path d="M31 26h38M23 36h54M23 52h54M32 62h36" stroke="#1d4ed8" stroke-width="6" stroke-dasharray="7 4"/><path d="M21 44h58" stroke="#f59e0b" stroke-width="4"/><path d="M8 20l3 3M90 16l-3 3M90 66l-3-2" stroke="#fbbf24" stroke-width="5" stroke-linecap="round"/>',
    salicorne: '<path d="M0 78c20-6 40-6 100 0v18H0z" fill="#c9a26b"/><path d="M0 88c20-5 34 5 52 0s32-5 48 0v12H0z" fill="#60a5fa"/><path d="M50 82V16M50 60 28 34M50 60l22-26M50 74 22 60M50 74l28-14M28 34V18M72 34V18M22 60V44M78 60V44" stroke="#3f8f4f" stroke-width="9" stroke-linecap="round"/><path d="M50 80V16M50 60 28 34M50 60l22-26M28 34V18M72 34V18" stroke="#a7d98b" stroke-width="3" stroke-dasharray="2 7"/>',
    cartepostale: '<path d="M6 22h88v58H6z" fill="#fff" stroke="#94a3b8" stroke-width="3"/><path d="M52 30v42" stroke="#94a3b8" stroke-width="2"/><path d="M14 36h30M14 46h30M14 56h30M14 66h18" stroke="#2563eb" stroke-width="3" stroke-linecap="round"/><path d="M60 56h26M60 64h26M60 72h18" stroke="#64748b" stroke-width="3"/><path d="M70 28h17v20H70z" fill="#fca5a5" stroke="#dc2626" stroke-width="2"/><circle cx="68" cy="40" r="9" fill="none" stroke="#475569" stroke-width="2"/>',
    bigben: '<path d="M0 88h100v8H0z" fill="#4d9b6a"/><path d="M34 88V30h32v58z" fill="#e0b872"/><path d="M30 30 50 4l20 26z" fill="#475569"/><path d="M40 56v32M50 56v32M60 56v32" stroke="#b7793a" stroke-width="3"/><circle cx="50" cy="42" r="11" fill="#fff" stroke="#1e293b" stroke-width="3"/><path d="M50 42v-7M50 42l5 3" stroke="#1e293b" stroke-width="2.5" stroke-linecap="round"/><path d="M14 36c-6 6-6 14 0 20M24 40c-4 4-4 8 0 12M86 36c6 6 6 14 0 20M76 40c4 4 4 8 0 12" stroke="#f59e0b" stroke-width="4" fill="none" stroke-linecap="round"/>',
    bernard: '<path d="M0 82h100v14H0z" fill="#fde68a"/><path d="M34 80C22 40 50 8 92 12 84 24 92 34 88 48S74 82 34 80z" fill="#e0a458" stroke="#a16b3c" stroke-width="3"/><path d="M42 70c0-28 18-46 46-52M56 76c0-20 10-34 32-40" stroke="#a16b3c" stroke-width="4" fill="none"/><path d="M38 60 14 54M38 70 10 72M40 78l-22 10" stroke="#dc2626" stroke-width="6" stroke-linecap="round"/><path d="M16 60C2 56 2 40 12 38l2 8 8-4c2 8 0 16-6 18z" fill="#ef4444"/><path d="M38 56 30 40M44 54l-4-16" stroke="#dc2626" stroke-width="3"/><circle cx="30" cy="38" r="4" fill="#1e293b"/><circle cx="40" cy="36" r="4" fill="#1e293b"/>',
    transat: '<circle cx="80" cy="18" r="10" fill="#fbbf24"/><path d="M0 84h100v12H0z" fill="#fde68a"/><path d="M14 84 72 30M86 84 28 22" stroke="#a16b3c" stroke-width="6" stroke-linecap="round"/><path d="M28 22c2 34 18 48 52 44l-6 10C38 80 20 58 18 28z" fill="#ef4444"/><path d="M24 30c2 28 18 42 50 41" stroke="#fff" stroke-width="4" fill="none"/>',
    calanque: '<path d="M0 0h100v100H0z" fill="#bfe3f7"/><path d="M0 100V22l14-8 16 18 8 40-4 28zM100 100V12L84 22 74 40l-10 30 6 30z" fill="#f1e6d0" stroke="#cbb58c" stroke-width="2"/><path d="M0 70c16-5 30 5 50 0s34-5 50 0v30H0z" fill="#22a7c9"/><path d="M50 70V38l16 26H50" fill="#fff"/><path d="M38 70h28l-6 9H44z" fill="#ef4444"/><circle cx="14" cy="16" r="9" fill="#4d9b6a"/><circle cx="88" cy="16" r="10" fill="#4d9b6a"/>',
    appareilphoto: '<path d="M8 32h22l6-12h28l6 12h22v54H8z" fill="#334155"/><path d="M8 44h84v10H8zM8 66h84" fill="#7c4a1e"/><circle cx="50" cy="58" r="22" fill="#cbd5e1"/><circle cx="50" cy="58" r="15" fill="#1e293b"/><circle cx="50" cy="58" r="8" fill="#60a5fa"/><circle cx="46" cy="54" r="3" fill="#fff"/><path d="M14 24h12v8H14z" fill="#dc2626"/><path d="M76 38h9" stroke="#fbbf24" stroke-width="5"/>',
    machaon: '<path d="M48 48C36 14 14 8 4 18c0 20 16 34 42 36zM52 48c12-34 34-40 44-30 0 20-16 34-42 36z" fill="#fde047" stroke="#1e293b" stroke-width="4"/><path d="M47 54C26 54 16 66 20 82l8 2 4 12 4-12c8-6 11-18 11-30zM53 54c21 0 31 12 27 28l-8 2-4 12-4-12c-8-6-11-18-11-30z" fill="#fde047" stroke="#1e293b" stroke-width="4"/><path d="M14 20l16 22M26 20l12 24M86 20 70 42M74 20 62 44" stroke="#1e293b" stroke-width="4"/><path d="M24 74l12 4M76 74l-12 4" stroke="#3b82f6" stroke-width="5"/><circle cx="38" cy="76" r="4" fill="#dc2626"/><circle cx="62" cy="76" r="4" fill="#dc2626"/><path d="M50 40v34M50 42 42 26M50 42l8-16" stroke="#1e293b" stroke-width="4" stroke-linecap="round"/>',
    vignettes: '<path d="M10 26 44 16l16 54-34 10z" fill="#fff" stroke="#94a3b8" stroke-width="3"/><path d="M40 18h38v58H40z" fill="#fff" stroke="#94a3b8" stroke-width="3"/><path d="M45 24h28v38H45z" fill="#60a5fa"/><circle cx="59" cy="36" r="7" fill="#f2c9a5"/><path d="M52 33c2-7 12-7 14 0z" fill="#7c4a1e"/><path d="M47 62c0-12 6-17 12-17s12 5 12 17z" fill="#dc2626"/><path d="M48 69h22" stroke="#334155" stroke-width="4"/><circle cx="82" cy="80" r="13" fill="#fff" stroke="#1e293b" stroke-width="3"/><path d="M82 74l6 4-2 7h-8l-2-7z" fill="#1e293b"/>',
    phoque: '<path d="M0 78h100v18H0z" fill="#fde68a"/><path d="M0 60h100v20H0z" fill="#60a5fa"/><path d="M12 82C8 60 10 26 34 24c20-2 22 18 26 30 6 14 18 18 30 14l6-8c2 12-2 24-12 24z" fill="#94a3b8"/><path d="M34 84l-6 10 20-2-2-10z" fill="#64748b"/><circle cx="28" cy="38" r="3.5" fill="#1e293b"/><circle cx="42" cy="38" r="3.5" fill="#1e293b"/><ellipse cx="35" cy="46" rx="5" ry="3.5" fill="#1e293b"/><path d="M28 49 16 47M28 52l-11 3M42 49l12-2M42 52l11 3" stroke="#475569" stroke-width="2"/>',
    paquebot: '<circle cx="84" cy="16" r="9" fill="#fbbf24"/><path d="M4 58h92L84 82H18z" fill="#1e293b"/><path d="M6 64h87" stroke="#dc2626" stroke-width="4"/><path d="M20 44h60v14H20zM28 34h44v10H28z" fill="#fff" stroke="#94a3b8" stroke-width="2"/><path d="M34 34V14h11v20zM56 34V14h11v20z" fill="#dc2626"/><path d="M34 18h11M56 18h11" stroke="#1e293b" stroke-width="5"/><path d="M26 51h50M34 39h34" stroke="#2563eb" stroke-width="4" stroke-dasharray="4 5"/><path d="M0 82c16-6 32 6 50 0s34-6 50 0v14H0z" fill="#60a5fa"/>',
    grillon: '<path d="M4 88h92" stroke="#4d9b6a" stroke-width="8" stroke-linecap="round"/><path d="M58 66 74 26l12 58M38 70 30 86M50 72l-2 14" stroke="#1e293b" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/><ellipse cx="54" cy="60" rx="32" ry="13" fill="#7c4a1e"/><path d="M40 50c16-4 32 0 46 9" stroke="#c98a3c" stroke-width="4" fill="none"/><circle cx="24" cy="58" r="14" fill="#1e293b"/><circle cx="19" cy="55" r="3" fill="#fff"/><path d="M18 46C14 28 20 18 34 10M26 45c0-12 8-18 22-20" stroke="#1e293b" stroke-width="3" fill="none"/><path d="M8 32c-4 4-4 8 0 12M2 26c-4 8-4 16 0 24" stroke="#f59e0b" stroke-width="3" fill="none"/>',
    collierperles: '<ellipse cx="50" cy="48" rx="36" ry="38" fill="none" stroke="#fde68a" stroke-width="3"/><g><circle cx="50" cy="86" r="10" fill="#ef4444"/><circle cx="30" cy="80" r="9" fill="#fbbf24"/><circle cx="70" cy="80" r="9" fill="#22a7c9"/><circle cx="17" cy="64" r="8" fill="#22c55e"/><circle cx="83" cy="64" r="8" fill="#f97316"/><circle cx="13" cy="46" r="7" fill="#a855f7"/><circle cx="87" cy="46" r="7" fill="#ef4444"/><circle cx="18" cy="29" r="6" fill="#ef4444"/><circle cx="82" cy="29" r="6" fill="#22c55e"/><circle cx="30" cy="17" r="5" fill="#22a7c9"/><circle cx="70" cy="17" r="5" fill="#fbbf24"/></g>',
    cristal: '<path d="M0 84h100v12H0z" fill="#4d9b6a"/><path d="M14 84 30 40l16 44zM34 84 56 12l14 72zM62 84l16-50 12 50z" fill="#93c5fd" stroke="#1d4ed8" stroke-width="3" stroke-linejoin="round"/><path d="M56 12l-6 72M30 40l2 44M78 34l-2 50" stroke="#fff" stroke-width="4"/><circle cx="24" cy="20" r="11" fill="#f1f5f9" stroke="#94a3b8" stroke-width="3"/>',
    chameau: '<circle cx="16" cy="18" r="10" fill="#fbbf24"/><path d="M0 84c30-8 60-8 100 0v12H0z" fill="#fde68a"/><path d="M26 60v28M38 62v26M60 62v26M70 58v30" stroke="#a16b3c" stroke-width="7"/><path d="M18 52c4-10 14-10 18-8 6-20 20-20 26 0 8 4 12 0 14-12l2-12 16 2c2 8-2 10-8 10-2 20-10 34-24 36H26c-8-2-10-8-8-16z" fill="#c98a3c"/><path d="M36 44c6-14 20-14 26 0l2 10H34z" fill="#dc2626"/><circle cx="84" cy="25" r="2" fill="#1e293b"/>',
    lampions: '<path d="M0 14c30 14 70 14 100 0" stroke="#475569" stroke-width="3" fill="none"/><path d="M22 22v10M50 24v14M78 22v10" stroke="#475569" stroke-width="3"/><ellipse cx="22" cy="48" rx="16" ry="18" fill="#2563eb"/><ellipse cx="50" cy="56" rx="17" ry="20" fill="#fff" stroke="#cbd5e1" stroke-width="2"/><ellipse cx="78" cy="48" rx="16" ry="18" fill="#dc2626"/><path d="M6 48h32M34 50h32M34 62h32M62 48h32M9 39h26M9 57h26M65 39h26M65 57h26" stroke="#fbbf24" stroke-width="2"/><path d="M22 66v14M50 76v16M78 66v14" stroke="#f59e0b" stroke-width="5"/>',
    lucane: '<path d="M34 50 16 40M32 62H12M34 74 18 88M66 50l18-10M68 62h20M66 74l16 14" stroke="#1e293b" stroke-width="5" stroke-linecap="round"/><path d="M44 30C22 28 22 8 32 2c-2 10 2 12 8 14-2 4 0 8 6 12zM56 30C78 28 78 8 68 2c2 10-2 12-8 14 2 4 0 8-6 12z" fill="#b45309"/><path d="M36 28h28v12H36z" fill="#1e293b"/><path d="M34 40h32v10H34z" fill="#451a03"/><path d="M32 50h36c4 24-4 42-18 46-14-4-22-22-18-46z" fill="#7c2d12"/><path d="M50 50v44" stroke="#451a03" stroke-width="3"/>',
    chantilly: '<path d="M22 58c-6-10 4-18 12-16-4-12 10-18 16-26 4 8 20 14 16 26 10-2 18 8 12 16z" fill="#fffbeb" stroke="#e2d6b5" stroke-width="3"/><path d="M34 44c10 6 22 6 32 0M28 54c14 5 30 5 44 0" stroke="#e2d6b5" stroke-width="3" fill="none"/><path d="M14 58h72c-2 18-14 28-28 28H42C28 86 16 76 14 58z" fill="#60a5fa"/><path d="M34 90h32" stroke="#1d4ed8" stroke-width="7" stroke-linecap="round"/><circle cx="58" cy="26" r="7" fill="#ef4444"/><path d="M58 20c2-6 6-8 10-8" stroke="#4d9b6a" stroke-width="3" fill="none"/>',
    pierre: '<path d="M18 30 34 10l46 8 6 60-12 14H20l-8-22z" fill="#475569" stroke="#1e293b" stroke-width="3"/><path d="M24 34h50M22 42h54M28 26h34" stroke="#fbbf24" stroke-width="4" stroke-dasharray="4 3 8 3"/><path d="M20 53h58M20 60h58" stroke="#93c5fd" stroke-width="3" stroke-dasharray="6 3 2 3"/><path d="M20 70h58M22 77h54M24 84h46" stroke="#f1f5f9" stroke-width="3" stroke-dasharray="3 3"/>',
    oursin: '<path d="M50 50 50 4M50 50 73 10M50 50 90 27M50 50 96 50M50 50 90 73M50 50 73 90M50 50 50 96M50 50 27 90M50 50 10 73M50 50 4 50M50 50 10 27M50 50 27 10M50 50 62 6M50 50 83 17M50 50 95 38M50 50 95 62M50 50 83 83M50 50 62 94M50 50 38 94M50 50 17 83M50 50 5 62M50 50 5 38M50 50 17 17M50 50 38 6" stroke="#6d28d9" stroke-width="3" stroke-linecap="round"/><circle cx="50" cy="50" r="25" fill="#7c3aed"/><path d="M50 28v44M31 39l38 22M69 39 31 61" stroke="#c4b5fd" stroke-width="3" stroke-dasharray="2 5"/><circle cx="50" cy="50" r="6" fill="#fbbf24"/>',
    embouteillage: '<path d="M0 88h100v8H0z" fill="#64748b"/><path d="M4 70h42v14H4zM54 70h42v14H54z" fill="#dc2626"/><path d="M12 70l6-12h16l8 12z" fill="#93c5fd"/><path d="M62 70l6-12h16l8 12z" fill="#93c5fd"/><path d="M54 70h42v14H54z" fill="#2563eb"/><path d="M14 58V48h22v10M64 58V46h10v12h12V50h-8" fill="#c98a3c" stroke="#7c4a1e" stroke-width="2"/><circle cx="14" cy="86" r="6" fill="#1e293b"/><circle cx="37" cy="86" r="6" fill="#1e293b"/><circle cx="64" cy="86" r="6" fill="#1e293b"/><circle cx="87" cy="86" r="6" fill="#1e293b"/><path d="M22 6h46l14 12-14 12H22z" fill="#22a06b" stroke="#fff" stroke-width="3"/><path d="M30 18h32" stroke="#fff" stroke-width="5" stroke-linecap="round"/><path d="M46 30v14" stroke="#64748b" stroke-width="5"/>',
    joutes: '<path d="M0 84c16-6 32 6 50 0s34-6 50 0v12H0z" fill="#60a5fa"/><path d="M4 72h52l-6 14H12z" fill="#dc2626"/><path d="M12 72 50 40h10L30 72z" fill="#f1f5f9" stroke="#94a3b8" stroke-width="2"/><path d="M46 40h20" stroke="#7c4a1e" stroke-width="5"/><path d="M52 40l2-16h10l1 16z" fill="#fff" stroke="#94a3b8" stroke-width="2"/><circle cx="59" cy="15" r="7" fill="#f2c9a5"/><path d="M52 12c2-7 12-7 14 0z" fill="#dc2626"/><path d="M36 28 97 22" stroke="#a16b3c" stroke-width="4" stroke-linecap="round"/><path d="M66 22h13v18H66z" fill="#2563eb"/><path d="M69 31h7M72.500 26v10" stroke="#fff" stroke-width="3"/>'
  },
  jours: {
    '07-01': {
      femme: { dessin: 'cinema', pages: [
        ['La première dame du cinéma', 'Alice Guy est née un 1er juillet, en 1873, à Saint-Mandé. Secrétaire chez Léon Gaumont, elle voit naître les premiers films. On montre surtout la rue. Elle, elle veut raconter des histoires.'],
        ['La Fée aux choux', 'Elle tourne « La Fée aux choux », où une fée fait naître les bébés dans un jardin. La voilà première réalisatrice du monde ! Pour un autre film, elle réunit 300 figurants. L’Italie lui a offert une médaille.']
      ] },
      homme: { dessin: 'biplan', pages: [
        ['Blériot et ses phares', 'Louis Blériot est né un 1er juillet, en 1872, à Cambrai. Avant les avions, cet ingénieur fabrique des phares pour les premières automobiles. L’affaire marche bien, et lui permet de se lancer dans les machines volantes.'],
        ['La Manche en 37 minutes', 'Le 25 juillet 1909, au lever du soleil, il décolle près de Calais. Trente-sept minutes plus tard, il est en Angleterre ! C’est le premier à passer la Manche en avion. Un journal anglais lui remet 25 000 francs.']
      ] },
      jour: { dessin: 'velo', pages: [
        ['1903 : le premier Tour', 'Le 1er juillet 1903, à Montgeron, près de Paris, 60 coureurs enfourchent leur vélo devant une auberge, le Réveil-Matin. C’est le départ du tout premier Tour de France. Un journal, L’Auto, a eu l’idée pour se faire connaître.'],
        ['Six étapes seulement', 'Il y a 2 428 kilomètres à faire, en six étapes. On roule même la nuit ! Une vingtaine de coureurs reviennent à Paris le 19 juillet. Le vainqueur, Maurice Garin, un ancien ramoneur, a presque trois heures d’avance.']
      ] },
      nature: { dessin: 'cigale', pages: [
        ['La cigale attend la chaleur', 'Seul le mâle chante, pour séduire. Il fait vibrer deux petites membranes sur son ventre creux, qui sert de caisse, comme une guitare. Il lui faut de la chaleur : au-dessous d’une vingtaine de degrés, silence !'],
        ['Des années sous la terre', 'Avant de chanter, la cigale vit longtemps sous la terre, où elle boit la sève des racines. Puis, un soir d’été, elle sort et grimpe sur un arbre. Son concert atteint 90 décibels, le bruit d’une tondeuse à gazon.']
      ] },
      culture: { dessin: 'borne', pages: [
        ['La Nationale 7', 'C’était la route des vacances. Elle allait de Paris à Menton, près de mille kilomètres, par Nevers, Lyon et Avignon. On partait à l’aube, le pique-nique dans le coffre, et l’on comptait les bornes blanches et rouges.'],
        ['Trenet l’a chantée', 'En 1955, Charles Trenet en fait une chanson gaie comme un départ. L’été, les bouchons duraient des heures, et l’on déjeunait au bord de la route. À Lapalisse, des passionnés refont l’embouteillage, en voitures d’époque !']
      ] },
      region: { dessin: 'lavande', pages: [
        ['Provence : la mer violette', 'En juillet, le plateau de Valensole devient tout violet, à perte de vue. Autrefois, on y voyait surtout des amandiers. La plante des grands champs est souvent du lavandin, un cousin plus costaud de la lavande.'],
        ['Du champ au flacon', 'La récolte commence à la mi-juillet. Il faut une montagne de fleurs pour un petit flacon d’huile. On en parfume le savon et le linge. Et les abeilles, elles, en font un miel très parfumé, que l’on récolte en juin et en juillet.']
      ] }
    },
    '07-02': {
      femme: { dessin: 'plume', pages: [
        ['Une pièce pour un poème', 'Wisława Szymborska est née un 2 juillet, en 1923, en Pologne. Petite, elle écrit déjà des vers. Son père lui donne une pièce pour chaque poème, à condition qu’il soit drôle ! Elle devient une grande poétesse.'],
        ['Le Nobel et les ciseaux', 'En 1996, elle reçoit le prix Nobel de littérature. Elle parlait avec humour des petites choses de tous les jours. Pour ses amis, elle découpait des journaux et leur fabriquait des cartes postales farfelues.']
      ] },
      homme: { dessin: 'tennis', pages: [
        ['Lacoste et la valise', 'René Lacoste est né un 2 juillet, en 1904, à Paris. Ce champion de tennis a gagné deux fois Wimbledon. En 1923, à Boston, il voit une valise en crocodile et parie avec son capitaine : s’il gagne, elle est à lui.'],
        ['Le crocodile sur le cœur', 'Il perd le match, mais un journaliste raconte l’histoire, et on l’appelle « le Crocodile ». En 1933, il lance une chemise légère à manches courtes, avec le petit animal brodé dessus. C’est le polo, porté partout depuis.']
      ] },
      jour: { dessin: 'zeppelin', pages: [
        ['1900 : un géant dans le ciel', 'Le 2 juillet 1900, au-dessus du lac de Constance, en Allemagne, un immense cigare s’élève. Il mesure 128 mètres, plus long qu’un terrain de football. C’est le premier dirigeable du comte Zeppelin.'],
        ['Un hangar sur l’eau', 'Le vol dure 17 à 18 minutes, avec cinq hommes à bord. Son hangar flottait sur le lac et tournait avec le vent, pour faciliter la sortie. Trente ans plus tard, d’autres zeppelins emmenaient des voyageurs en Amérique.']
      ] },
      nature: { dessin: 'tournesol', pages: [
        ['Le tournesol regarde l’est', 'Quand il est jeune, le tournesol suit vraiment le soleil, d’est en ouest. La nuit, il revient l’attendre à l’est. Une fois adulte, il ne bouge plus : presque tous les tournesols d’un champ regardent le soleil levant.'],
        ['Une fleur faite de fleurs', 'Tourné vers l’est, il se réchauffe plus tôt le matin, et les abeilles aiment ça. Son cœur n’est pas une fleur, mais des centaines de toutes petites. Chacune donne une graine : pour l’huile, ou pour les mésanges.']
      ] },
      culture: { dessin: 'plage', pages: [
        ['Monsieur Hulot à la plage', 'Une pipe, un petit chapeau, une voiture qui pétarade : en 1953, Jacques Tati invente Monsieur Hulot, le vacancier le plus maladroit et le plus poli de France. Dans le film, on parle à peine, et l’on rit beaucoup.'],
        ['La plage existe toujours', 'Le film a été tourné en 1951 à Saint-Marc-sur-Mer, près de Saint-Nazaire. L’Hôtel de la Plage est toujours là. Et Monsieur Hulot aussi : sa statue, penchée en avant, regarde les baigneurs, les mains sur les reins.']
      ] },
      region: { dessin: 'cabane', pages: [
        ['Arcachon : maisons perchées', 'Au milieu du bassin d’Arcachon, deux maisons de bois tiennent debout sur l’eau, sur de longues pattes. Ce sont les cabanes tchanquées. Le mot est gascon : il vient des échasses des bergers des Landes.'],
        ['Les gardiens des huîtres', 'La première date de 1883. Des gardiens y vivaient, pour surveiller les parcs à huîtres, à marée haute comme à marée basse. Autour, l’île aux Oiseaux change de taille : dix fois plus grande quand la mer se retire !']
      ] }
    },
    '07-03': {
      femme: { dessin: 'ski', pages: [
        ['Perrine, reine du slalom', 'Perrine Pelen est née un 3 juillet, en 1960, près de Paris. Elle devient pourtant l’une des meilleures skieuses du monde. À 16 ans, elle gagne déjà une course de Coupe du monde. Elle en gagnera quinze, toutes en slalom.'],
        ['Trois médailles olympiques', 'Elle rapporte une médaille des Jeux de 1980, puis deux de Sarajevo, en 1984. L’année suivante, elle est championne du monde de slalom. Elle a ensuite travaillé pour faire connaître les montagnes de Savoie.']
      ] },
      homme: { dessin: 'micro', pages: [
        ['Eddy, un gamin de Belleville', 'Eddy Mitchell est né un 3 juillet, en 1942, à Paris. Il s’appelle Claude Moine. Il est coursier dans une banque quand il découvre le rock. Avec des copains, il fonde un groupe que l’on baptise Les Chaussettes noires.'],
        ['La Dernière Séance', 'En 1961, « Daniela » passe sur tous les électrophones. Plus tard, il chante « La Dernière Séance », puis en fait une émission. De 1982 à 1998, il y montre deux vieux films américains, comme au cinéma du quartier.']
      ] },
      jour: { dessin: 'fortbois', pages: [
        ['1608 : bonjour, Québec', 'Le 3 juillet 1608, un Français, Samuel de Champlain, débarque au bord d’un très grand fleuve, le Saint-Laurent. Avec moins de trente hommes, il y bâtit une maison de bois. C’est le début de la ville de Québec.'],
        ['Là où le fleuve se resserre', 'Les Amérindiens appelaient déjà cet endroit Québec, là où le fleuve se rétrécit. La maison servait de logis, de fort et de magasin : on y échangeait des fourrures. Plus de quatre siècles après, on y parle toujours français.']
      ] },
      nature: { dessin: 'verluisant', pages: [
        ['Une lampe dans l’herbe', 'Par une nuit douce, une petite lumière verte brille dans l’herbe. C’est un ver luisant. Ce n’est pas un ver, mais un insecte. La femelle n’a pas d’ailes : elle allume le bout de son ventre pour appeler le mâle.'],
        ['Un ami du jardinier', 'Le mâle, lui, vole et la cherche du haut des airs. Leurs petits adorent les escargots et les limaces : voilà un jardinier de plus ! Pour les aider, le mieux est d’éteindre les lampes du jardin, la nuit.']
      ] },
      culture: { dessin: 'guinguette', pages: [
        ['Dimanche à la guinguette', 'Le dimanche, les Parisiens prenaient le train pour les bords de Marne. À Nogent ou à Joinville, on mangeait une friture au bord de l’eau, puis on dansait au son de l’accordéon : la java, la polka, la valse.'],
        ['Un petit vin a donné le nom', 'On y servait le « guinguet », un petit vin blanc bon marché. Voilà d’où vient le mot guinguette. Des peintres, comme Renoir, y trouvaient leurs modèles. Chez Gégène, à Joinville, on danse encore, plus de cent ans après.']
      ] },
      region: { dessin: 'imagerie', pages: [
        ['Épinal et ses images', 'À Épinal, dans les Vosges, Jean-Charles Pellerin imprime depuis 1796 de grandes feuilles de couleurs vives. On y voit des soldats, des saints, le Petit Poucet. Des colporteurs les vendaient dans toute la France.'],
        ['L’image cachée', 'Les enfants y cherchaient aussi un personnage caché dans le dessin : c’étaient les devinettes d’Épinal. Au début, les couleurs étaient posées au pochoir. L’imprimerie travaille toujours, et l’on peut la visiter.']
      ] }
    },
    '07-04': {
      femme: { dessin: 'cinema', pages: [
        ['Gina Lollobrigida', 'Gina Lollobrigida est née un 4 juillet, en 1927, dans un village près de Rome. En 1947, un concours de beauté la fait connaître. Dix ans plus tard, toute l’Europe l’appelle « la Lollo ». Elle a même été la belle Esmeralda.'],
        ['Une artiste en vrai', 'Après le cinéma, elle change de métier. Photographe, elle parcourt le monde et publie plusieurs livres. Puis elle revient à sa première passion, la sculpture. Ses statues de marbre et de bronze ont été montrées à Paris.']
      ] },
      homme: { dessin: 'chapeau', pages: [
        ['Garibaldi, né à Nice', 'Giuseppe Garibaldi est né un 4 juillet, en 1807, à Nice. Il commence comme marin et navigue sur toutes les mers. Il devient le héros de l’Italie : en 1860, il aide à réunir en un seul pays ses nombreux royaumes.'],
        ['Mille chemises rouges', 'Ses volontaires étaient mille, tous en chemise rouge. Après la victoire, il ne demande rien et rentre cultiver sa terre, sur la petite île de Caprera. En Italie, presque chaque ville a sa rue ou sa place Garibaldi.']
      ] },
      jour: { dessin: 'liberte', pages: [
        ['La Liberté est offerte', 'Le 4 juillet 1884, à Paris, la France remet la statue de la Liberté à l’ambassadeur des États-Unis. Elle est là, debout, 46 mètres de haut. Bartholdi l’a dessinée, et Gustave Eiffel a imaginé sa charpente de fer.'],
        ['350 morceaux, 214 caisses', 'Pour traverser l’océan, on la démonte en 350 morceaux, rangés dans 214 caisses. Elle arrive à New York en juin 1885, sur un bateau français, l’Isère. On la remonte comme un jeu de construction. Quel cadeau !']
      ] },
      nature: { dessin: 'libellule', pages: [
        ['La libellule, as du vol', 'Elle fonce, s’arrête en l’air, repart en marche arrière : la libellule est une acrobate. Et rien ne lui échappe. Chacun de ses gros yeux est fait de près de 30 000 petites facettes, et elle voit presque tout autour d’elle.'],
        ['Une enfance sous l’eau', 'Elle passe d’abord un an ou plus au fond de la mare, sans ailes. Un beau matin, elle grimpe sur une tige, quitte sa vieille peau et s’envole. Elle attrape en plein vol des moustiques par dizaines. Merci à elle !']
      ] },
      culture: { dessin: 'jukebox', pages: [
        ['Une pièce dans le juke-box', 'On glissait une pièce, on appuyait sur une lettre et un chiffre, et le bras allait chercher le disque. Dans les cafés des années 1950 et 1960, le juke-box faisait danser les jeunes. Quelle chanson choisissiez-vous ?'],
        ['Le grand-père de 1889', 'Le premier est né dans un bar de San Francisco, le 23 novembre 1889. C’était un phonographe, avec une fente pour la pièce. Il a eu un succès fou. Les modèles les plus célèbres avaient des tubes lumineux et des bulles.']
      ] },
      region: { dessin: 'menhirs', pages: [
        ['Bretagne : Carnac', 'À Carnac, dans le Morbihan, près de 3 000 pierres se tiennent debout, en longues rangées. Elles ont été dressées il y a plus de 6 000 ans, bien avant les pyramides d’Égypte. Pourquoi ? Personne ne le sait vraiment.'],
        ['L’armée changée en pierre', 'La légende a sa réponse. Des soldats romains poursuivaient saint Cornély. Arrivé devant la mer, il se retourne et les change tous en pierre. Voilà pourquoi les menhirs sont si bien alignés !']
      ] }
    },
    '07-05': {
      femme: { dessin: 'clavecin', pages: [
        ['La dame du clavecin', 'Wanda Landowska est née un 5 juillet, en 1879, à Varsovie. Le clavecin, l’ancêtre du piano, dormait dans les musées. Elle le fait revivre. En 1912, la maison Pleyel, à Paris, en construit un exprès pour elle.'],
        ['Bach à sa manière', 'À Saint-Leu-la-Forêt, elle ouvre une école et une petite salle de concert dans son jardin. On venait de loin l’écouter. À un ami musicien, elle aurait dit : « Jouez Bach à votre façon, moi, je le joue à la sienne ! »']
      ] },
      homme: { dessin: 'chapiteau', pages: [
        ['Barnum, roi du spectacle', 'Phineas Barnum est né un 5 juillet, en 1810, aux États-Unis. En 1841, il ouvre à New York un musée plein de curiosités, où toute la ville se presse. Il fait aussi venir d’Europe Jenny Lind, une immense chanteuse.'],
        ['Un éléphant pour vedette', 'À 60 ans, il se lance dans le cirque. Sa grande vedette est Jumbo, un éléphant venu de Londres. En Amérique, « jumbo » veut dire énorme, comme le Jumbo-Jet. Et en France, une grande tente de fête s’appelle un barnum !']
      ] },
      jour: { dessin: 'train', pages: [
        ['1841 : le voyage organisé', 'Le 5 juillet 1841, en Angleterre, près de 500 personnes montent dans un train loué par Thomas Cook, un menuisier. Pour un shilling, elles vont de Leicester à Loughborough. Beaucoup n’ont jamais pris le train.'],
        ['Fanfare et petits gâteaux', 'À l’arrivée, une fanfare les attend, puis un pique-nique sur des nappes blanches. Le succès est tel que Cook continue. En 1855, il emmène ses clients à Paris. Il vient d’inventer le métier d’agent de voyages.']
      ] },
      nature: { dessin: 'martinet', pages: [
        ['Le martinet vit en l’air', 'Ces cris aigus, les soirs d’été, ce sont les martinets. On les prend pour des hirondelles, mais ils sont tout noirs, avec des ailes en forme de faux. Ils mangent, boivent et dorment en volant !'],
        ['Dix mois sans se poser', 'Un martinet peut voler près de dix mois sans se poser. Pour dormir, il monte très haut et repose une moitié de son cerveau à la fois. Il ne s’arrête que pour son nid, sous nos toits. Et dès août, il repart en Afrique.']
      ] },
      culture: { dessin: 'fourgonnette', pages: [
        ['La caravane du Tour', 'Une heure ou deux avant les coureurs, il y a la caravane ! Des voitures en forme de saucisson ou de bouteille, de la musique, et des cadeaux qui volent. Beaucoup de gens viennent au bord de la route rien que pour elle.'],
        ['Des cadeaux par millions', 'Elle date de 1930. Henri Desgrange, le patron du Tour, cherche alors de l’argent, et des marques acceptent de payer pour défiler. Aujourd’hui, on y lance jusqu’à 14 millions de petits cadeaux en trois semaines.']
      ] },
      region: { dessin: 'gois', pages: [
        ['Vendée : la route sous l’eau', 'Entre le continent et l’île de Noirmoutier, il y a une route de quatre kilomètres : le passage du Gois. Deux fois par jour, la mer la recouvre. On n’y roule qu’à marée basse, quelques heures seulement.'],
        ['Des perchoirs pour distraits', 'Si l’eau arrive trop vite, on grimpe sur l’une des balises, de grands perchoirs plantés au bord. À marée basse, on ramasse des coques et des palourdes. Et chaque année, des coureurs à pied y font la course avec la mer !']
      ] }
    },
    '07-06': {
      femme: { dessin: 'frida', pages: [
        ['Frida et ses fleurs', 'Frida Kahlo est née un 6 juillet, en 1907, près de Mexico. À 18 ans, elle doit garder le lit. On lui installe un miroir, et elle se met à peindre. Elle se peint elle-même, des fleurs dans les cheveux.'],
        ['La maison bleue', 'Voilà la plus célèbre peintre du Mexique. Elle vivait dans une maison toute bleue, avec des singes et des perroquets, et portait de grandes jupes brodées. En 1939, le Louvre lui achète un tableau. Sa maison est un musée.']
      ] },
      homme: { dessin: 'guitare', pages: [
        ['Bill Haley et sa mèche', 'Bill Haley est né un 6 juillet, en 1925, aux États-Unis. Enfant, il se fabrique une guitare en carton. Ses parents, tous deux musiciens, lui en offrent une vraie. Il ajoute une petite mèche en virgule sur le front.'],
        ['Rock Around the Clock', 'En 1954, il enregistre « Rock Around the Clock ». L’année d’après, un film la rend célèbre, et la jeunesse du monde entier danse le rock. Son groupe s’appelle les Comets, un clin d’œil à la comète de Halley.']
      ] },
      jour: { dessin: 'fiole', pages: [
        ['1885 : Pasteur sauve Joseph', 'Le 6 juillet 1885, à Paris, un petit Alsacien de 9 ans, Joseph Meister, arrive avec sa mère chez Louis Pasteur. Un chien enragé l’a mordu. Le savant a un vaccin, encore jamais essayé. Le soir même, on commence.'],
        ['Le gardien de l’Institut', 'Dix jours de piqûres, et Joseph rentre chez lui, en pleine forme. La nouvelle fait le tour du monde. De partout, on envoie de l’argent pour bâtir l’Institut Pasteur. Joseph, devenu grand, en a été le gardien.']
      ] },
      nature: { dessin: 'coquelicot', pages: [
        ['Le coquelicot dit cocorico', 'Rouge comme la crête du coq ! C’est de là que vient son nom : autrefois, on disait « coquerico », comme le chant de l’oiseau. Il aime la terre remuée, le bord des chemins et les champs de blé.'],
        ['Une salière et un bonbon', 'Quand la fleur est finie, il reste une petite boîte percée de trous. Le vent la secoue, et les graines s’échappent, comme d’une salière. À Nemours, on cueille les pétales à la main, pour en faire des bonbons rouges.']
      ] },
      culture: { dessin: 'tente', pages: [
        ['Les vacances sous la tente', 'Une toile, deux mâts, des piquets que l’on cherche dans l’herbe : le camping ! Dès 1910, la France a son club de campeurs. En 1936, les congés payés arrivent, et des familles découvrent la mer, la tente sur le vélo.'],
        ['Le réchaud et la lampe', 'Dans les années 1950, on empile tout dans la voiture : la table pliante, le réchaud bleu, les matelas à gonfler. Le soir, on joue aux cartes avec les voisins. On les retrouvait parfois tous les étés, au même endroit.']
      ] },
      region: { dessin: 'fortmer', pages: [
        ['Charente : Fort Boyard', 'Entre l’île d’Aix et l’île d’Oléron, un fort de pierre sort de la mer. Il mesure 68 mètres de long. On commence les travaux en 1804, sous Napoléon. Bâtir sur un banc de sable, quelle affaire : on finit en 1857 !'],
        ['Sauvé par la télévision', 'Entre-temps, les canons tirent plus loin, et le fort ne sert presque plus. En 1990, un jeu télévisé s’y installe, avec ses clés, son Père Fouras et ses tigres. Des équipes de nombreux pays sont venues y jouer.']
      ] }
    },
    '07-07': {
      femme: { dessin: 'microscope', pages: [
        ['Fille ou garçon ?', 'Nettie Stevens est née un 7 juillet, en 1861, aux États-Unis. Professeur, elle met de l’argent de côté pour faire des études. À 35 ans, elle entre enfin à l’université, et devient une grande biologiste.'],
        ['Le secret des vers de farine', 'En 1905, elle regarde au microscope de simples vers de farine. Elle découvre ce qui fait naître une fille ou un garçon : un tout petit bâtonnet, nommé Y, transmis par le père. On l’avait cherché pendant des siècles !']
      ] },
      homme: { dessin: 'palette', pages: [
        ['Chagall, le peintre qui vole', 'Marc Chagall est né un 7 juillet, en 1887, à Vitebsk, aujourd’hui en Biélorussie. Dans ses tableaux, les amoureux s’envolent au-dessus des toits, et les chèvres jouent du violon. Il a choisi la France pour y vivre.'],
        ['Un cadeau pour l’Opéra', 'À plus de 75 ans, il peint un nouveau plafond pour l’Opéra de Paris : 220 mètres carrés de couleurs, inaugurés en 1964. On y voit des danseuses, et même la tour Eiffel. Il n’a rien voulu toucher : c’était son merci.']
      ] },
      jour: { dessin: 'pain', pages: [
        ['1928 : le pain en tranches', 'Le 7 juillet 1928, dans une petite ville du Missouri, en Amérique, une boulangerie vend le premier pain déjà coupé en tranches. L’inventeur de la machine, Otto Rohwedder, est un ancien bijoutier.'],
        ['Seize ans de patience', 'Il y travaillait depuis 1912. Un incendie avait brûlé ses plans : il a tout recommencé. Les boulangers hésitaient, mais les clients adorent ! En Amérique, une bonne idée est « la meilleure depuis le pain en tranches ».']
      ] },
      nature: { dessin: 'hippocampe', pages: [
        ['L’hippocampe, papa poisson', 'Une tête de cheval, une queue de singe : c’est pourtant un poisson ! Et c’est le père qui porte les petits. La mère dépose ses œufs dans la poche qu’il a sur le ventre.'],
        ['Un danseur accroché', 'Avant cela, les deux amoureux dansent longtemps, en imitant leurs gestes. Il nage debout, tout doucement, et s’accroche aux herbes avec sa queue pour ne pas être emporté. On en trouve dans le bassin d’Arcachon.']
      ] },
      culture: { dessin: 'theatre', pages: [
        ['Avignon, théâtre sous le ciel', 'En 1947, Jean Vilar monte trois pièces à Avignon, dont une dans la grande cour du palais des Papes, à la belle étoile. L’année suivante, on choisit le mois de juillet. Le Festival d’Avignon est né.'],
        ['Gérard Philipe arrive', 'En 1951, Gérard Philipe rejoint la troupe. Il est la plus grande vedette du moment, et le public accourt, des jeunes surtout. Depuis, chaque été, toute la ville devient un théâtre, jusque dans les rues et les cours.']
      ] },
      region: { dessin: 'remparts', pages: [
        ['Bretagne : Saint-Malo', 'On fait le tour de Saint-Malo par le haut : une heure de marche sur les remparts, la ville d’un côté, la mer de l’autre. De là partaient les corsaires, avec une lettre du roi, et Jacques Cartier, en route vers le Canada.'],
        ['Les chiens du soir', 'Autrefois, on lâchait la nuit de gros chiens sur la plage, pour garder les bateaux. Aujourd’hui, à marée basse, on va à pied sec jusqu’aux petites îles. Mais gare à l’heure : la mer revient vite, et l’île redevient une île !']
      ] }
    },
    '07-08': {
      femme: { dessin: 'theatre', pages: [
        ['Mimie Mathy, l’ange gardien', 'Mimie Mathy est née un 8 juillet, en 1957, à Lyon. Cette comédienne pleine de malice débute au Petit Théâtre de Bouvard. Puis elle forme un trio très drôle avec Michèle Bernier et Isabelle de Botton.'],
        ['Un claquement de doigts', 'Depuis 1997, elle est Joséphine, l’ange gardien de la télévision. Elle arrive avec son grand sac, arrange tout, et repart d’un claquement de doigts. Elle a même sa statue de cire au musée Grévin, à Paris.']
      ] },
      homme: { dessin: 'renard', pages: [
        ['La Fontaine et ses bêtes', 'Jean de La Fontaine est né un 8 juillet, en 1621, à Château-Thierry. Son père surveillait les eaux et les forêts du roi. Il fera de même, et connaîtra bien le renard, le loup, la grenouille et le héron.'],
        ['Toujours dans la lune', 'Il a écrit près de 240 fables. Derrière le lion, on reconnaît souvent le roi Louis XIV ! On le disait très distrait : il aurait salué un jeune homme sans voir que c’était son fils. Et vous, laquelle savez-vous par cœur ?']
      ] },
      jour: { dessin: 'caravelle', pages: [
        ['En route pour l’Inde', 'Le 8 juillet 1497, Vasco de Gama quitte Lisbonne avec quatre navires et environ 170 hommes. Le Portugal cherche une route par la mer pour rapporter les épices d’Asie. Personne ne l’a encore trouvée.'],
        ['Noël au bout du monde', 'Il fait le tour de l’Afrique. À Noël, il longe une côte et l’appelle Natal, Noël en portugais. En mai 1498, il arrive enfin en Inde. Poivre et cannelle pourront venir jusqu’à nos cuisines par bateau.']
      ] },
      nature: { dessin: 'crabe', pages: [
        ['Pourquoi de travers ?', 'Le crabe marche de côté, et vite ! Il a huit pattes pour courir, et deux pinces pour se défendre. Des savants japonais y voient une ruse : celui qui le poursuit ne sait jamais de quel côté il va filer.'],
        ['Du petit pois au géant', 'Il existe près de 7 000 sortes de crabes. Certains sont minuscules. Le plus grand, pattes ouvertes, mesure près de quatre mètres ! Les nôtres se cachent sous les rochers. L’épuisette est prête ?']
      ] },
      culture: { dessin: 'cornet', pages: [
        ['Qui a inventé le cornet ?', 'On raconte qu’en 1904, à la grande foire de Saint Louis, en Amérique, un marchand de glaces n’avait plus de coupes. Son voisin, Ernest Hamwi, vendait des gaufres. Il en roule une : voilà le cornet !'],
        ['Vanille ou fraise ?', 'À New York, Italo Marchiony avait eu presque la même idée un an plus tôt, avec des coupes qui se mangent. Peu importe le premier : il faut lécher vite, avant que ça coule. Quel était votre parfum préféré ?']
      ] },
      region: { dessin: 'rose', pages: [
        ['Oise : Gerberoy en roses', 'Près de Beauvais, Gerberoy n’a que 80 habitants environ, mais c’est une ville ! Le roi Philippe Auguste lui a donné ce titre en 1202. On l’appelle donc la plus petite ville de France.'],
        ['Un rosier par maison', 'En 1901, le peintre Henri Le Sidaner tombe amoureux du village. Il plante un grand jardin et demande à ses voisins de fleurir leurs murs. Depuis, les roses grimpent partout. En juin, on leur fait une grande fête.']
      ] }
    },
    '07-09': {
      femme: { dessin: 'livre', pages: [
        ['La dame en rose', 'Barbara Cartland est née un 9 juillet, en 1901, en Angleterre. Reine du roman d’amour, elle a écrit plus de 700 livres. Ses héroïnes trouvent toujours le grand amour à la dernière page.'],
        ['Des romans à voix haute', 'Elle ne tapait pas ses romans : elle les dictait, des milliers de mots par jour. Elle aimait les robes roses et son petit chien. En 1976, elle en publie 23 en une seule année. Un record ! En avez-vous lu un ?']
      ] },
      homme: { dessin: 'guitare', pages: [
        ['Pierre Perret, l’ami Pierrot', 'Pierre Perret est né un 9 juillet, en 1934, à Castelsarrasin. Ses parents y tenaient le Café du Pont. Il y apprend les mots savoureux des clients. Il étudie aussi le saxophone, et décroche un premier prix.'],
        ['Les jolies colonies', 'Brassens l’encourage à chanter. En 1966, toute la France reprend « Les Jolies Colonies de vacances ». Il y aura aussi « Lily », pleine de tendresse, et « Le Zizi », qui a fait rire tout le pays. Laquelle chantiez-vous ?']
      ] },
      jour: { dessin: 'tennis', pages: [
        ['1877 : le premier Wimbledon', 'Le 9 juillet 1877, près de Londres, 22 hommes jouent le premier tournoi de Wimbledon. Le club voulait surtout payer la réparation de son rouleau, celui qui aplatit le gazon. L’entrée coûte un shilling.'],
        ['La pluie, déjà !', 'La finale est retardée par la pluie. Environ 200 personnes voient gagner l’Anglais Spencer Gore. Les dames arrivent en 1884. Et le tournoi se joue toujours sur l’herbe, en juillet.']
      ] },
      nature: { dessin: 'etoilemer', pages: [
        ['L’étoile de mer', 'Ce n’est pas un poisson, et elle n’a pas de vrais yeux. Au bout de chaque bras, une petite tache lui dit s’il fait clair ou sombre. Elle a le plus souvent cinq bras. S’il lui en manque un, il repousse !'],
        ['Des centaines de pieds', 'Dessous, des centaines de petites ventouses la font avancer, tout doucement. Pour manger une moule, elle tire sur la coquille, puis sort son estomac et le glisse dedans. Si vous en trouvez une, remettez-la à l’eau.']
      ] },
      culture: { dessin: 'chateausable', pages: [
        ['Le bon château de sable', 'Un seau, une pelle, et un grand château. Le secret, disent les savants, c’est le sable humide, mais pas trempé. L’eau fait comme une colle entre les grains. Trop d’eau, et la tour s’écroule !'],
        ['Haut comme sept étages', 'En 2021, au Danemark, des sculpteurs en ont bâti un de plus de 21 mètres, avec près de 5 000 tonnes de sable. Le vôtre était plus petit, mais il avait sûrement des douves, et un drapeau tout en haut.']
      ] },
      region: { dessin: 'barque', pages: [
        ['Collioure en couleurs', 'En 1905, le peintre Matisse passe l’été à Collioure, près de l’Espagne. Il invite son ami Derain. Le port est si lumineux qu’ils peignent avec des couleurs éclatantes, comme jamais avant. Un nouvel art est né : le fauvisme.'],
        ['Un clocher dans la mer', 'On peut suivre leurs pas : des copies de leurs tableaux sont posées là où ils ont peint. Le clocher a les pieds dans l’eau. Et l’on goûte les anchois, salés et rangés à la main, un par un. Une vraie spécialité !']
      ] }
    },
    '07-10': {
      femme: { dessin: 'tarte', pages: [
        ['L’école des tartes', 'Mary McLeod Bethune est née un 10 juillet, en 1875, en Amérique, dans une famille d’anciens esclaves. Un jour, une fillette lui dit : « Pose ce livre, tu ne sais pas lire. » Elle décide d’apprendre.'],
        ['De la tarte à l’université', 'En 1904, elle ouvre une école pour filles en Floride. Pour la payer, elle vend des tartes à la patate douce ! Sa petite école est devenue une université. Elle a conseillé le président Roosevelt, et a sa statue à Washington.']
      ] },
      homme: { dessin: 'plume', pages: [
        ['Marcel Proust, la nuit', 'Marcel Proust est né un 10 juillet, en 1871, à Paris. Il est l’auteur d’« À la recherche du temps perdu », un roman en sept volumes. Il y fait revivre son enfance, les vacances à la campagne et les baisers du soir.'],
        ['Une chambre en liège', 'Il écrivait la nuit et dormait le jour. Pour ne plus entendre la rue, il avait fait tapisser sa chambre de liège ! En 1919, il reçoit le prix Goncourt. Le village de ses vacances a pris le nom du roman : Illiers-Combray.']
      ] },
      jour: { dessin: 'satellite', pages: [
        ['L’Amérique en direct', 'Le 10 juillet 1962, une fusée emporte Telstar, une boule de moins d’un mètre. Ce satellite va faire passer des images de télévision au-dessus de l’Atlantique. En Bretagne, une antenne géante l’attend.'],
        ['Sept minutes de magie', 'La nuit suivante, à Pleumeur-Bodou, l’image arrive d’Amérique, bien nette ! Elle dure sept minutes. En retour, la France envoie une chanson d’Yves Montand. L’antenne se visite encore, sous sa grande boule blanche.']
      ] },
      nature: { dessin: 'salicorne', pages: [
        ['La salicorne', 'On dirait un petit cactus sans piquants. La salicorne pousse au bord de la mer et aime la terre salée que les autres plantes fuient. On la cueille l’été, jeune et verte. Elle croque sous la dent, avec un goût d’iode.'],
        ['Du verre et du savon', 'On la cuit comme des haricots verts, ou on la met au vinaigre, comme les cornichons. Autrefois, on la brûlait : ses cendres servaient à faire du verre et du savon. Et en automne, elle devient toute rouge.']
      ] },
      culture: { dessin: 'cartepostale', pages: [
        ['Bons baisers de la plage', '« Il fait beau, on se baigne, gros bisous. » La carte postale est née en Autriche, le 1er octobre 1869. La France l’adopte l’année suivante. Elle n’avait pas d’image : une simple carte pour écrire deux mots.'],
        ['La tour Eiffel s’envoie', 'En 1889, une carte de la tour Eiffel part dans toute la France. Vers 1900, c’est la folie : on en collectionne des albums entiers. Qui vous en envoyait, l’été ? Et les gardiez-vous dans une boîte ?']
      ] },
      region: { dessin: 'phare', pages: [
        ['Bretagne : l’île de Bréhat', 'On prend le bateau, et on laisse la voiture sur le quai : à Bréhat, on va à pied ou à vélo. L’île est toute petite, 3,5 kilomètres de long. Le climat y est si doux que les mimosas y fleurissent.'],
        ['L’île aux fleurs', 'Hortensias, agapanthes, camélias : on l’appelle l’île aux fleurs. Au nord, le phare du Paon est planté dans des rochers roses. Et un très vieux moulin tourne sans vent : c’est la marée qui le fait marcher !']
      ] }
    },
    '07-11': {
      femme: { dessin: 'tasse', pages: [
        ['Suzanne Vega, la voix', 'Suzanne Vega est née un 11 juillet, en 1959, en Californie. Elle débute dans les petits cafés de New York. En 1987, un disque la rend célèbre, avec deux chansons : « Luka » et « Tom’s Diner ».'],
        ['Une chanson au café', '« Tom’s Diner » raconte un petit déjeuner dans un café, sans aucun instrument. Un savant allemand choisit cette voix si pure pour mettre au point la musique sur ordinateur, le MP3. On appelle Suzanne « la mère du MP3 » !']
      ] },
      homme: { dessin: 'cowboy', pages: [
        ['Yul Brynner, sans cheveux', 'Yul Brynner est né un 11 juillet, en 1920, à Vladivostok, en Russie. Avant le cinéma, il vit en France : il est trapéziste dans un cirque, puis joue de la guitare et chante dans les cabarets de Paris.'],
        ['Un roi et sept cow-boys', 'Pour « Le Roi et moi », il se rase la tête. Il gardera ce crâne lisse toute sa vie ! Il joue ce roi plus de 4 000 fois au théâtre, et reçoit un Oscar pour le film. En 1960, il mène « Les Sept Mercenaires ».']
      ] },
      jour: { dessin: 'bigben', pages: [
        ['1859 : Big Ben sonne', 'Le 11 juillet 1859, à Londres, une énorme cloche sonne pour la première fois : Big Ben. Elle pèse plus de 13 tonnes. Seize chevaux l’avaient tirée à travers la ville. C’est bien la cloche qui s’appelle Big Ben.'],
        ['Réglée avec des sous', 'Pour la mettre à l’heure, on pose une vieille pièce d’un penny sur son balancier, et elle gagne moins d’une demi-seconde par jour. En 1949, des étourneaux posés sur l’aiguille l’ont retardée de plus de quatre minutes !']
      ] },
      nature: { dessin: 'bernard', pages: [
        ['Le bernard-l’ermite', 'Son ventre est tout mou. Alors ce petit crustacé loge dans une coquille vide, et l’emporte partout. Quand il grandit, il déménage. Souvent, une anémone vit sur son toit : elle pique les curieux !'],
        ['Chacun son tour !', 'On voit parfois une chose étonnante sur la plage. Devant une grande coquille vide, ils se rangent par taille. Le plus gros s’y installe et laisse la sienne au suivant, jusqu’au plus petit !']
      ] },
      culture: { dessin: 'transat', pages: [
        ['Le transat vient de loin', 'Son nom vient des paquebots transatlantiques. Au début du 20e siècle, les voyageurs s’y allongeaient sur le pont, face à la mer. En 1936, avec les congés payés, le transat descend sur la plage.'],
        ['Attention aux doigts !', 'De la toile rayée, deux cadres de bois, et un petit mystère : dans quel sens l’ouvrir ? Sans accoudoirs, il s’appelle une chilienne. Une fois qu’on est dedans, on y est si bien qu’on ne veut plus se lever.']
      ] },
      region: { dessin: 'calanque', pages: [
        ['Provence : Cassis', 'Entre Marseille et Cassis, la mer entre dans la roche blanche. Ce sont les calanques. On y va à pied ou en bateau : Port-Miou, Port-Pin, En-Vau. L’eau y est verte et bleue, et les pins poussent sur la pierre.'],
        ['La pierre des ports', 'Au-dessus du port se dresse le cap Canaille, une falaise de 394 mètres. Avec la pierre de Cassis, on a fait les quais de grands ports de la Méditerranée. Dans les maisons, on en faisait aussi des éviers.']
      ] }
    },
    '07-12': {
      femme: { dessin: 'livre', pages: [
        ['Malala veut l’école', 'Malala Yousafzai est née un 12 juillet, en 1997, au Pakistan. Son père tenait une école de filles. Quand on veut fermer ces écoles, la petite Malala prend la parole. Le monde entier finit par l’écouter.'],
        ['Un Nobel pour une élève', 'En 2014, elle reçoit le prix Nobel de la paix. Elle a 17 ans, et elle va encore en classe ! Elle étudie ensuite à la grande université d’Oxford. Son combat : que chaque enfant puisse aller à l’école.']
      ] },
      homme: { dessin: 'appareilphoto', pages: [
        ['Eastman, monsieur Kodak', 'George Eastman est né un 12 juillet, en 1854, en Amérique. Avant lui, prendre une photo demandait un gros matériel. En 1888, il vend une petite boîte toute simple, avec une pellicule de cent photos : le Kodak.'],
        ['« Appuyez sur le bouton… »', '« … nous faisons le reste », disait la réclame. On renvoyait tout l’appareil à l’usine, et il revenait avec les photos et une pellicule neuve. Eastman a donné une fortune aux écoles et aux musiciens. Souriez !']
      ] },
      jour: { dessin: 'football', pages: [
        ['1998 : et un, et deux…', 'Le 12 juillet 1998, au Stade de France, les Bleus jouent la finale de la Coupe du monde contre le Brésil. Zinédine Zidane marque deux fois avant la pause, et deux fois de la tête, sur corner. Tout le pays saute de joie.'],
        ['Trois à zéro !', 'À la dernière minute, Emmanuel Petit marque le troisième. La France est championne du monde pour la première fois. Sur les Champs-Élysées, la foule chante toute la nuit. Et vous, où étiez-vous ce soir-là ?']
      ] },
      nature: { dessin: 'machaon', pages: [
        ['Le machaon du potager', 'C’est l’un de nos plus grands papillons. Le machaon a des ailes jaunes et noires, avec deux petites queues, des taches bleues et deux ronds rouges. Il vole de fleur en fleur, les jours de soleil.'],
        ['Une chenille gourmande', 'Sa chenille est verte, rayée de noir et piquée d’orange. Elle adore le fenouil, l’aneth et les feuilles de carotte. Si on la dérange, elle sort une petite corne orange qui sent très mauvais. Au large !']
      ] },
      culture: { dessin: 'vignettes', pages: [
        ['L’album Panini', 'Il manquait toujours le même joueur ! À Modène, en Italie, les frères Panini distribuent des journaux. Vers 1960, ils ont l’idée de mettre des images de footballeurs dans des pochettes. En 1961, voici le premier album.'],
        ['Je l’ai, je l’ai pas', 'En 1970, leur album de la Coupe du monde part à la conquête de la planète. Dans la cour de l’école, on échange ses doubles : « Je l’ai… je l’ai… je l’ai pas ! » Vos enfants les collectionnaient-ils ?']
      ] },
      region: { dessin: 'phoque', pages: [
        ['Picardie : baie de Somme', 'À marée basse, la mer s’en va très loin, et des phoques se reposent sur le sable. La baie de Somme en a la plus grande colonie de France. Depuis le phare du Hourdel, on les observe sans les déranger.'],
        ['Le petit train à vapeur', 'Depuis 1887, un train à vapeur fait le tour de la baie, tout doucement. Par la fenêtre, on voit les moutons brouter l’herbe salée. Jules Verne venait au Crotoy. On se demande s’il y rêvait déjà de voyages !']
      ] }
    },
    '07-13': {
      femme: { dessin: 'moulin', pages: [
        ['La plume de Julia Daudet', 'Julia Daudet est née un 13 juillet, en 1844, à Paris. Femme de lettres, elle épouse Alphonse Daudet, l’auteur des « Lettres de mon moulin ». Ils travaillent ensemble. Elle écrit aussi ses propres livres.'],
        ['« Pas une page… »', '« Pas une page qu’elle n’ait revue ou retouchée », disait Alphonse. Elle publie des poèmes et ses souvenirs de petite Parisienne. Le jeudi, son salon était plein : Zola, Maupassant et les Goncourt y venaient causer.']
      ] },
      homme: { dessin: 'feutre', pages: [
        ['Le charpentier d’Hollywood', 'Harrison Ford est né un 13 juillet, en 1942, à Chicago. Acteur sans grand rôle, il gagne sa vie comme menuisier. Parmi ses clients, il y a des cinéastes. L’un d’eux s’appelle George Lucas.'],
        ['Un chapeau et un fouet', 'En 1977, Lucas lui donne un rôle dans « La Guerre des étoiles », et tout change. En 1981, il devient Indiana Jones, le professeur au chapeau qui court après les trésors. Et il est aussi pilote d’avion, pour de vrai.']
      ] },
      jour: { dessin: 'paquebot', pages: [
        ['1930 : le premier but', 'Le 13 juillet 1930, en Uruguay, commence la première Coupe du monde de football. La France joue contre le Mexique. À la 19e minute, Lucien Laurent marque, d’une belle volée. C’est le premier but de l’histoire !'],
        ['Deux semaines en mer', 'Lucien Laurent travaillait chez Peugeot. Pour venir, l’équipe avait passé deux semaines sur un paquebot, le Conte Verde, avec les Belges et les Roumains. Résultat : la France gagne 4 à 1 !']
      ] },
      nature: { dessin: 'grillon', pages: [
        ['Le grillon violoniste', 'Il ne chante pas avec sa bouche : il frotte ses ailes l’une contre l’autre, comme un archet sur un violon. Seul le mâle joue, pour attirer une belle. Ses ailes ne lui servent même pas à voler !'],
        ['Un chanteur à sa porte', 'Le grillon des champs creuse un terrier, profond comme une main ouverte. Il se met devant sa porte et donne son concert. Dès qu’on approche, silence ! Il rentre. Attendez sans bouger, et il recommence.']
      ] },
      culture: { dessin: 'collierperles', pages: [
        ['Le Club Med sous la tente', 'En 1950, un Belge, Gérard Blitz, installe 200 tentes de l’armée américaine sur une plage de Majorque. Pas d’eau courante, pas d’électricité, mais la mer, le sport et la bonne humeur. Le Club Méditerranée est né.'],
        ['Payer avec un collier', 'On y dit « tu » à tout le monde. Les clients sont les « gentils membres ». Et comme on vit en maillot de bain, plus de porte-monnaie : on paie ses boissons avec les boules d’un collier de couleurs !']
      ] },
      region: { dessin: 'cristal', pages: [
        ['Poitou : le Futuroscope', 'Près de Poitiers, il n’y avait que des champs. Un élu, René Monory, y imagine un parc du futur. Il ouvre le 31 mai 1987, avec des bâtiments de verre et de métal aux formes de cristaux.'],
        ['Du cinéma géant', 'Pas de manège au début : on venait voir une image immense, qui vous enveloppait. On n’avait jamais vu ça. On y regardait aussi travailler des robots. Depuis, le parc a reçu des dizaines de millions de visiteurs.']
      ] }
    },
    '07-14': {
      femme: { dessin: 'chameau', pages: [
        ['La dame du désert', 'Gertrude Bell est née un 14 juillet, en 1868, en Angleterre. À Oxford, elle est l’une des premières femmes à étudier l’histoire, et brille. Puis elle part voyager à travers les déserts d’Orient.'],
        ['Un musée à Bagdad', 'Elle apprend l’arabe et le persan, et ne part jamais sans son appareil photo. Elle aide ensuite à créer le grand musée de Bagdad, en Irak. Pour commencer, elle y apporte des objets de sa propre collection.']
      ] },
      homme: { dessin: 'palette', pages: [
        ['Klimt, le peintre en or', 'Gustav Klimt est né un 14 juillet, en 1862, près de Vienne, en Autriche. Son père gravait l’or. Le fils s’en souviendra : il colle de vraies feuilles d’or sur ses tableaux. Ils brillent comme des bijoux.'],
        ['Le Baiser', 'Son tableau le plus connu montre deux amoureux enlacés sur un tapis de fleurs, dans un grand manteau doré. Il l’a peint au début du 20e siècle. On le voit partout, sur des affiches, des tasses et des foulards.']
      ] },
      jour: { dessin: 'lampions', pages: [
        ['1880 : la première fête', 'Le 14 juillet 1880, la France célèbre sa première fête nationale. La loi vient tout juste d’être votée, huit jours plus tôt ! À Paris, l’armée défile à Longchamp, sur le champ de courses.'],
        ['Deux anniversaires en un', 'La date rappelle la Bastille, en 1789, et aussi la grande fête de 1790, où les Français s’étaient réunis au Champ-de-Mars. Le défilé est passé aux Champs-Élysées en 1919. Ce soir, bal et feu d’artifice !']
      ] },
      nature: { dessin: 'lucane', pages: [
        ['Le lucane cerf-volant', 'C’est le géant de nos coléoptères : le mâle mesure jusqu’à huit centimètres. Ses énormes pinces ressemblent aux bois d’un cerf. Il s’en sert pour lutter avec ses rivaux. Il a l’air terrible, mais ne craignez rien !'],
        ['Une vie dans le vieux bois', 'Il passe trois à cinq ans sous terre, petit ver blanc qui mange du bois mort. Puis il vole un seul été, le soir, presque debout dans l’air. On le trouve près des vieux chênes. Un vieux tronc est une maison !']
      ] },
      culture: { dessin: 'accordeon', pages: [
        ['Le bal des pompiers', 'On raconte qu’un 14 juillet, en 1937, des Parisiens suivent les pompiers de Montmartre jusqu’à leur caserne, après le défilé. Pour leur faire plaisir, on ouvre les portes. Le bal des pompiers est né.'],
        ['Une valse dans la cour', 'Au début, les pompiers faisaient aussi des démonstrations de gymnastique. L’idée a plu à toutes les casernes. Des lampions, un accordéon, la cour pleine de monde : avez-vous déjà dansé avec un pompier ?']
      ] },
      region: { dessin: 'chantilly', pages: [
        ['Chantilly et sa crème', 'On dit que Vatel, le maître d’hôtel du château de Chantilly, a inventé la crème fouettée. C’est une légende : on battait déjà la crème avant lui. Mais c’est bien Chantilly qui lui a donné son nom.'],
        ['Le goûter des princes', 'Au 18e siècle, le prince de Condé fait bâtir un petit hameau dans son parc, avec des maisons de paysans. Une baronne y goûte la crème et la trouve merveilleuse. Le secret : une crème très froide, et bien grasse.']
      ] }
    },
    '07-15': {
      femme: { dessin: 'disque', pages: [
        ['Linda Ronstadt', 'Linda Ronstadt est née un 15 juillet, en 1946, dans l’Arizona, en Amérique. Chez elle, on chantait en famille. Avec « Blue Bayou », elle devient l’une des grandes voix des années 1970.'],
        ['Les chansons de mon père', 'Son père lui avait appris des airs du Mexique. En 1987, elle leur offre un disque entier : « Canciones de mi padre », les chansons de mon père. Ses musiciens ont eu du succès aussi : ils ont formé les Eagles !']
      ] },
      homme: { dessin: 'palette', pages: [
        ['Rembrandt et la lumière', 'Rembrandt est né un 15 juillet, en 1606, à Leyde, en Hollande, dans une famille de dix enfants. On l’inscrit à l’université, mais lui veut peindre. À Amsterdam, tout le monde veut bientôt son portrait.'],
        ['Une nuit… en plein jour', 'Son tableau géant, « La Ronde de nuit », date de 1642. Mais la scène n’est pas la nuit ! La toile était devenue sombre avec le temps. En 1947, on le nettoie, et les couleurs reviennent. Le nom, lui, est resté.']
      ] },
      jour: { dessin: 'pierre', pages: [
        ['1799 : la pierre de Rosette', 'Le 15 juillet 1799, dit-on, en Égypte, des soldats français trouvent une pierre noire près de la ville de Rosette. Un officier, Bouchard, comprend sa valeur : le même texte y est gravé en trois écritures.'],
        ['La clé des pharaons', 'L’une est du grec, que l’on sait lire. Une autre est en hiéroglyphes, un mystère depuis plus de mille ans. En 1822, le Français Champollion trouve la clé. Il a travaillé sur une simple copie, sans avoir la pierre !']
      ] },
      nature: { dessin: 'oursin', pages: [
        ['L’oursin, hérisson de mer', 'On l’appelle aussi la châtaigne de mer. Ses piquants bougent : ils le protègent, et l’aident à marcher. Il a aussi cinq rangées de petits pieds à ventouses, bien cachés, pour s’accrocher aux rochers.'],
        ['La lanterne d’Aristote', 'Sa bouche est dessous, avec cinq dents. Il s’en sert pour brouter les algues, comme une petite chèvre sous-marine. Les savants ont donné à cette mâchoire un bien joli nom : la lanterne d’Aristote.']
      ] },
      culture: { dessin: 'embouteillage', pages: [
        ['Bison Futé est arrivé', 'Le 2 août 1975, c’est le grand départ : 600 kilomètres de bouchons en France ! L’année suivante, l’État invente un petit Indien malin, Bison Futé, qui dit aux vacanciers quand prendre la route.'],
        ['Une girafe ou un dauphin ?', 'On avait aussi pensé à une girafe, à un dauphin et à un lapin. Sur sa carte en papier, les bouchons étaient en noir et les petites routes, les itinéraires bis, en vert. Les preniez-vous, pour pique-niquer à l’ombre ?']
      ] },
      region: { dessin: 'joutes', pages: [
        ['Sète et ses jouteurs', 'À Sète, on se bat sur l’eau ! Deux grandes barques, une bleue et une rouge, foncent l’une vers l’autre. Tout en haut, à trois mètres, un homme en blanc, une lance et un bouclier de bois. Plouf, le perdant !'],
        ['Depuis 1666', 'Des pêcheurs d’Aigues-Mortes ont fait découvrir ce jeu à Sète le 29 juillet 1666. Des hautbois et des tambours accompagnent les rameurs. Fin août, à la Saint-Louis, toute la ville se presse au bord du canal.']
      ] }
    }
  }
};
