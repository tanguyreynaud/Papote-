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
    joutes: '<path d="M0 84c16-6 32 6 50 0s34-6 50 0v12H0z" fill="#60a5fa"/><path d="M4 72h52l-6 14H12z" fill="#dc2626"/><path d="M12 72 50 40h10L30 72z" fill="#f1f5f9" stroke="#94a3b8" stroke-width="2"/><path d="M46 40h20" stroke="#7c4a1e" stroke-width="5"/><path d="M52 40l2-16h10l1 16z" fill="#fff" stroke="#94a3b8" stroke-width="2"/><circle cx="59" cy="15" r="7" fill="#f2c9a5"/><path d="M52 12c2-7 12-7 14 0z" fill="#dc2626"/><path d="M36 28 97 22" stroke="#a16b3c" stroke-width="4" stroke-linecap="round"/><path d="M66 22h13v18H66z" fill="#2563eb"/><path d="M69 31h7M72.500 26v10" stroke="#fff" stroke-width="3"/>',
    traineau: '<path d="M0 78c30-8 70-8 100 0v18H0z" fill="#e0f2fe"/><path d="M4 82h44c6 0 8-6 4-10" stroke="#7c4a1e" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M10 78V64M36 78V64" stroke="#7c4a1e" stroke-width="4"/><path d="M8 48h32v18H8z" fill="#c98a3c" stroke="#7c4a1e" stroke-width="2"/><path d="M48 66l16-2" stroke="#475569" stroke-width="2"/><path d="M62 70c0-10 6-12 16-10l6-8 3 6 9 4-6 6-4 2v14h-4V74H70v10h-4z" fill="#475569"/><path d="M64 64c-6-2-6-10 0-12" stroke="#475569" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M24 48V10" stroke="#475569" stroke-width="3"/><path d="M24 10h28v18H24z" fill="#dc2626"/><path d="M34 10v18M24 19h28" stroke="#fff" stroke-width="6"/><path d="M34 10v18M24 19h28" stroke="#1d4ed8" stroke-width="3"/>',
    tunnel: '<path d="M0 90 30 26l14 18L62 6l38 84z" fill="#94a3b8"/><path d="M62 6 48 34l8-4 6 8 6-8 8 6zM30 26l-8 18 8-4 8 6 3-6z" fill="#fff"/><path d="M22 92V72a28 28 0 0 1 56 0v20z" fill="#64748b" stroke="#475569" stroke-width="3"/><path d="M29 92V73a21 21 0 0 1 42 0v19z" fill="#1e293b"/><path d="M50 60v6M50 72v7M50 84v8" stroke="#fbbf24" stroke-width="4"/><circle cx="38" cy="68" r="2.500" fill="#fde68a"/><circle cx="62" cy="68" r="2.500" fill="#fde68a"/>',
    edelweiss: '<path d="M50 56v40" stroke="#4d9b6a" stroke-width="5"/><path d="M50 84c-12 0-18-6-20-14 12 0 18 6 20 14z" fill="#4d9b6a"/><g fill="#f8fafc" stroke="#94a3b8" stroke-width="2.500"><path d="M50 40 38 6h12l12-2z"/><path d="M50 40 70 10l10 10zM50 40l42-4-4 14zM50 40l34 28-13 5zM50 40l4 40-14-4zM50 40 18 70l-4-13zM50 40 6 40l5-13zM50 40 18 14l13-6z"/></g><g fill="#fbbf24"><circle cx="50" cy="40" r="7"/><circle cx="38" cy="38" r="5"/><circle cx="62" cy="38" r="5"/><circle cx="43" cy="50" r="5"/><circle cx="57" cy="50" r="5"/><circle cx="50" cy="28" r="5"/></g>',
    pedalo: '<circle cx="84" cy="16" r="10" fill="#fbbf24"/><path d="M0 76c16-6 32 6 50 0s34-6 50 0v20H0z" fill="#60a5fa"/><path d="M6 66h84l6 6c-4 8-10 10-16 10H16C8 82 6 74 6 66z" fill="#fbbf24"/><path d="M22 66V44h6l6 14h16v8zM50 66V44h6l6 14h14v8z" fill="#ef4444"/><circle cx="33" cy="28" r="7" fill="#f2c9a5"/><circle cx="61" cy="28" r="7" fill="#f2c9a5"/><path d="M28 36h10l4 18H30zM56 36h10l4 18H58z" fill="#2563eb"/><path d="M36 52l14 2 4 10M64 52l14 2 4 10" stroke="#f2c9a5" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M54 21h14l-3-6h-8z" fill="#fff" stroke="#94a3b8"/>',
    telepherique: '<path d="M0 96 34 44l12 14L74 10l26 50v36z" fill="#94a3b8"/><path d="M74 10 60 34l8-3 6 8 6-8 8 4z" fill="#fff"/><path d="M0 62 78 14" stroke="#1e293b" stroke-width="3"/><path d="M30 44v12" stroke="#1e293b" stroke-width="3"/><path d="M14 56h34v26H14z" fill="#dc2626"/><path d="M18 60h12v11H18zM33 60h11v11H33z" fill="#dbeafe"/><path d="M14 76h34" stroke="#fff" stroke-width="3"/>',
    gratteciel: '<path d="M0 0h100v96H0z" fill="#fde68a"/><path d="M4 96V46h20v50zM76 96V36h20v60z" fill="#64748b"/><path d="M28 96V56h18v40z" fill="#94a3b8"/><path d="M44 96V30h6V18h5V4h3v14h5v12h7v66z" fill="#334155"/><path d="M50 38v52M58 38v52M65 38v52M9 54v36M16 54v36M82 44v46M90 44v46M34 64v28M41 64v28" stroke="#fbbf24" stroke-width="3" stroke-dasharray="4 5"/>',
    nenuphar: '<path d="M0 0h100v100H0z" fill="#60a5fa"/><path d="M50 76 90 62c4 16-18 30-40 30S6 78 10 64s40-14 62-8z" fill="#4d9b6a"/><ellipse cx="20" cy="26" rx="18" ry="9" fill="#4d9b6a"/><path d="M20 26l16-6v10z" fill="#60a5fa"/><path d="M50 74C30 72 22 58 22 46c10 2 16 8 18 14-2-14 2-26 10-34 8 8 12 20 10 34 2-6 8-12 18-14 0 12-8 26-28 28z" fill="#f9a8d4" stroke="#db2777" stroke-width="2"/><path d="M50 74c-8-6-10-16-6-28h12c4 12 2 22-6 28z" fill="#fce7f3"/><circle cx="50" cy="62" r="5" fill="#fbbf24"/>',
    plongeur: '<path d="M0 0h100v100H0z" fill="#1d4ed8"/><path d="M0 0h100v26c-30 10-70 10-100 0z" fill="#3b82f6"/><path d="M54 0v100" stroke="#fde68a" stroke-width="2"/><path d="M40 90V60l-6-22h16l-4 22v30z" fill="#0f172a"/><circle cx="42" cy="28" r="8" fill="#f2c9a5"/><path d="M35 25h14v6H35z" fill="#0f172a"/><path d="M34 42 24 62M50 42l4 18" stroke="#0f172a" stroke-width="5" stroke-linecap="round"/><path d="M36 88h14l4 10H32z" fill="#fbbf24"/><path d="M60 58c4-16 22-20 34-8l-6 1c4 6 2 12-2 16-1-6-6-8-12-8-6 1-10 0-14-1z" fill="#94a3b8"/><circle cx="68" cy="52" r="1.800" fill="#0f172a"/><circle cx="38" cy="14" r="3" fill="#bfdbfe"/><circle cx="46" cy="8" r="2" fill="#bfdbfe"/>',
    pilotis: '<circle cx="86" cy="14" r="9" fill="#fbbf24"/><path d="M0 84h100v12H0z" fill="#fde68a"/><path d="M8 62v24M26 62v24M44 62v24M58 62v24M76 62v24M92 62v24" stroke="#7c4a1e" stroke-width="4"/><path d="M6 36h40v26H6z" fill="#60a5fa"/><path d="M56 36h38v26H56z" fill="#f9a8d4"/><path d="M2 38 26 16l24 22zM52 38l23-22 23 22z" fill="#dc2626"/><path d="M14 44h10v18H14zM64 44h10v18H64z" fill="#fff"/><path d="M30 44h10v9H30zM80 44h9v9h-9z" fill="#fef9c3"/><path d="M46 62 54 84M50 72h4" stroke="#7c4a1e" stroke-width="3"/>',
    gymnaste: '<path d="M6 34h88M20 34v60M80 34v60" stroke="#a16b3c" stroke-width="5" stroke-linecap="round"/><path d="M46 34 50 50M56 34 52 50" stroke="#f2c9a5" stroke-width="4" stroke-linecap="round"/><circle cx="51" cy="44" r="6" fill="#7c4a1e"/><path d="M46 50h10l-2 18h-7z" fill="#fff" stroke="#dc2626" stroke-width="2"/><path d="M50 68 32 86M53 68l18 14" stroke="#f2c9a5" stroke-width="5" stroke-linecap="round"/><path d="M34 6h32v18H34z" fill="#1e293b"/><text x="50" y="20" font-size="14" font-weight="bold" text-anchor="middle" fill="#fbbf24">1.00</text>',
    goeland: '<path d="M0 84c16-6 32 6 50 0s34-6 50 0v12H0z" fill="#60a5fa"/><path d="M40 78v10M52 78v10" stroke="#f472b6" stroke-width="4"/><path d="M8 66c20 0 14-34 38-34 20 0 34 10 44 28-18 0-20 20-48 20-18 0-26-6-34-14z" fill="#fff" stroke="#94a3b8" stroke-width="2.500"/><path d="M40 48c22-4 40 2 56 14-20 4-46 4-56-14z" fill="#94a3b8"/><path d="M86 58l12 5-12 2z" fill="#1e293b"/><circle cx="36" cy="24" r="14" fill="#fff" stroke="#94a3b8" stroke-width="2.500"/><path d="M30 34h20v8H26z" fill="#fff"/><path d="M24 20 4 26l4 6 16-2z" fill="#fbbf24"/><circle cx="32" cy="21" r="2.500" fill="#1e293b"/>',
    bouteilleverte: '<path d="M44 6h12v14c0 10 14 18 14 40 0 18-6 34-20 34S30 78 30 60c0-22 14-30 14-40z" fill="#22a06b" stroke="#15803d" stroke-width="3"/><path d="M42 4h16v7H42z" fill="#fbbf24"/><path d="M33 52h34v18H33z" fill="#fef9c3"/><circle cx="44" cy="82" r="3" fill="#dcfce7"/><circle cx="54" cy="78" r="2" fill="#dcfce7"/><circle cx="50" cy="40" r="3" fill="#dcfce7"/><circle cx="56" cy="30" r="2" fill="#dcfce7"/><path d="M76 66h18l-3 28H79z" fill="#dbeafe" stroke="#94a3b8" stroke-width="2"/><circle cx="85" cy="80" r="2" fill="#60a5fa"/><circle cx="88" cy="74" r="2" fill="#60a5fa"/>',
    maisongranit: '<path d="M0 86h100v10H0z" fill="#94a3b8"/><path d="M10 86V46h80v40z" fill="#a8a29e" stroke="#78716c" stroke-width="3"/><path d="M4 48 18 18h64l14 30z" fill="#475569"/><path d="M18 18v-10h10v10M72 18v-10h10v10" fill="#a8a29e" stroke="#78716c" stroke-width="3"/><path d="M42 86V64a8 8 0 0 1 16 0v22z" fill="#1d4ed8"/><path d="M18 58h14v14H18zM68 58h14v14H68z" fill="#fef9c3" stroke="#57534e" stroke-width="3"/><path d="M34 36V26l6-6 6 6v10zM56 36V26l6-6 6 6v10z" fill="#a8a29e" stroke="#78716c" stroke-width="2"/><path d="M12 80h20M68 80h20M34 54h8M58 54h8" stroke="#78716c" stroke-width="2"/><circle cx="25" cy="78" r="6" fill="#ec4899"/><circle cx="75" cy="78" r="6" fill="#ec4899"/>',
    metro: '<path d="M14 96V34c0-14 8-20 16-22M86 96V34c0-14-8-20-16-22" stroke="#15803d" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M22 34h56v18H22z" fill="#fde68a" stroke="#15803d" stroke-width="4"/><text x="50" y="48" font-size="14" font-weight="bold" text-anchor="middle" fill="#15803d">METRO</text><circle cx="32" cy="12" r="7" fill="#f97316"/><circle cx="68" cy="12" r="7" fill="#f97316"/><path d="M24 96V84h52v12zM30 84V74h40v10zM36 74v-8h28v8z" fill="#cbd5e1" stroke="#64748b" stroke-width="2"/>',
    chardonneret: '<path d="M20 98C30 80 34 70 34 58" stroke="#4d9b6a" stroke-width="5" fill="none"/><path d="M18 58c4-18 28-18 32 0-4 8-28 8-32 0z" fill="#4d9b6a"/><path d="M20 52 12 36l12 8 2-14 8 12 8-12 2 14 12-8-8 16z" fill="#a855f7"/><path d="M50 60c0-20 16-28 28-22 12 6 12 26 2 34-8 8-24 6-30-12z" fill="#e7c9a0"/><path d="M70 44c14 4 22 20 24 40-12-4-26-16-28-30z" fill="#1e293b"/><path d="M72 58l18 14" stroke="#fbbf24" stroke-width="6"/><circle cx="60" cy="32" r="14" fill="#fff"/><path d="M60 18c10 0 15 8 14 18-6-2-8-10-14-12z" fill="#1e293b"/><path d="M48 38c-3-14 8-18 14-12 2 8-2 16-8 18z" fill="#dc2626"/><path d="M48 32 34 34l14 5z" fill="#f5e6c8" stroke="#a16b3c"/><circle cx="56" cy="31" r="2.500" fill="#1e293b"/>',
    visagesable: '<path d="M0 0h100v100H0z" fill="#fde68a"/><path d="M0 0h100v18c-20 8-34-4-52 0S16 24 0 18z" fill="#60a5fa"/><path d="M0 20c16 6 30-2 48-2s32 8 52 2" stroke="#fff" stroke-width="4" fill="none"/><path d="M50 32c-18 0-24 14-22 28 2 16 12 26 22 26s20-10 22-26c2-14-4-28-22-28z" fill="none" stroke="#b7793a" stroke-width="4"/><path d="M28 60C16 50 24 26 50 28s34 24 22 34c-2-14-10-20-20-22-8 8-16 10-24 20z" fill="none" stroke="#b7793a" stroke-width="4"/><path d="M38 58h6M57 58h6M42 73c5 5 11 5 16 0" stroke="#b7793a" stroke-width="4" stroke-linecap="round"/><path d="M76 92 94 70" stroke="#7c4a1e" stroke-width="4" stroke-linecap="round"/>',
    sommet: '<path d="M0 96 26 50l12 14L58 20l42 76z" fill="#94a3b8"/><path d="M58 20 44 50l8-4 6 10 6-10 10 4zM26 50 14 72l12-6 8 6 4-8z" fill="#fff"/><path d="M58 22V2" stroke="#7c4a1e" stroke-width="3"/><path d="M58 3h18v6H58z" fill="#dc2626"/><path d="M58 10h16v6H58z" fill="#2563eb"/><path d="M72 50 90 82" stroke="#fbbf24" stroke-width="2"/><circle cx="74" cy="46" r="4" fill="#dc2626"/><circle cx="84" cy="62" r="4" fill="#2563eb"/>',
    sondemars: '<path d="M0 0h100v100H0z" fill="#fcd5b5"/><path d="M0 72c30-8 60 6 100-2v30H0z" fill="#c2562c"/><circle cx="16" cy="84" r="6" fill="#8f3b1c"/><circle cx="84" cy="88" r="8" fill="#8f3b1c"/><path d="M28 56 14 78M72 56l14 22M50 60v20" stroke="#64748b" stroke-width="4"/><path d="M8 80h14M78 80h14M43 82h14" stroke="#475569" stroke-width="5" stroke-linecap="round"/><path d="M24 44h52l-6 16H30z" fill="#e2e8f0" stroke="#64748b" stroke-width="3"/><path d="M36 44V28h9v16z" fill="#475569"/><path d="M62 44V26" stroke="#64748b" stroke-width="4"/><path d="M48 18c4 14 22 16 30 2z" fill="#fff" stroke="#64748b" stroke-width="3"/><circle cx="16" cy="16" r="6" fill="#fff7ed"/>',
    voielactee: '<path d="M0 0h100v100H0z" fill="#1e1b4b"/><path d="M-4 76C20 60 30 50 48 40S86 20 104-2v30C84 46 70 52 56 62S20 88-4 104z" fill="#818cf8" opacity=".6"/><path d="M-4 88C24 70 36 60 52 50S88 30 104 12" stroke="#e0e7ff" stroke-width="9" stroke-dasharray="1 7" stroke-linecap="round" fill="none"/><g fill="#fff"><circle cx="14" cy="16" r="2"/><circle cx="34" cy="28" r="1.500"/><circle cx="52" cy="12" r="2.500"/><circle cx="74" cy="72" r="2"/><circle cx="90" cy="54" r="1.500"/><circle cx="60" cy="84" r="1.500"/><circle cx="20" cy="42" r="1.500"/></g><path d="M0 100V88l12-10 8 8 10-12 8 14 12-6 12 8 14-12 10 10 14-8v20z" fill="#0f172a"/>',
    charavoile: '<path d="M0 76h100v20H0z" fill="#fde68a"/><path d="M0 66h100v12H0z" fill="#60a5fa"/><path d="M36 74V6c26 8 40 34 42 62z" fill="#ef4444"/><path d="M36 28c14 0 26 6 34 16M36 48c16-2 30 2 40 10" stroke="#fff" stroke-width="4" fill="none"/><path d="M36 4v72" stroke="#475569" stroke-width="4"/><path d="M8 76h76" stroke="#1d4ed8" stroke-width="7" stroke-linecap="round"/><circle cx="18" cy="84" r="9" fill="#1e293b"/><circle cx="82" cy="84" r="9" fill="#1e293b"/><circle cx="18" cy="84" r="3" fill="#e2e8f0"/><circle cx="82" cy="84" r="3" fill="#e2e8f0"/><circle cx="24" cy="56" r="6" fill="#f2c9a5"/><path d="M18 62h12l6 12H16z" fill="#fbbf24"/>',
    pasdelune: '<path d="M0 0h100v100H0z" fill="#0f172a"/><circle cx="20" cy="20" r="12" fill="#3b82f6"/><path d="M12 16c6-6 10 2 16-2M14 26c4-2 8 2 12 0" stroke="#86efac" stroke-width="3" fill="none"/><path d="M0 64c30-10 70-10 100 0v36H0z" fill="#cbd5e1"/><path d="M66 24c0-8 16-8 16 0v14H66z" fill="#fff" stroke="#94a3b8" stroke-width="2"/><path d="M69 25h11v7H69z" fill="#f59e0b"/><path d="M62 38h24v22H62z" fill="#fff" stroke="#94a3b8" stroke-width="2"/><path d="M66 60v14h-7M82 60v14h7" stroke="#e2e8f0" stroke-width="7" fill="none"/><path d="M22 68c10-3 16 4 14 12s-14 10-18 2c-2-6 0-12 4-14z" fill="#94a3b8"/><path d="M20 74h14M19 79h15M20 84h12" stroke="#64748b" stroke-width="2.500"/><circle cx="46" cy="14" r="1.500" fill="#fff"/><circle cx="54" cy="34" r="1.500" fill="#fff"/>',
    figue: '<path d="M40 16c0-6 2-10 6-12l5 4c-3 4-2 6-1 9 14 8 24 24 22 44-2 20-14 30-28 30S18 80 18 62c0-20 10-38 22-46z" fill="#6d28d9"/><path d="M36 30c-8 10-12 22-10 38M46 26c0 20-2 40-4 60M54 32c6 14 8 30 4 46" stroke="#a78bfa" stroke-width="2.500" fill="none"/><path d="M52 66a24 24 0 0 1 46 0c0 18-10 28-23 28S52 84 52 66z" fill="#fef9c3" stroke="#6d28d9" stroke-width="4"/><ellipse cx="75" cy="70" rx="14" ry="16" fill="#e11d48"/><path d="M75 58v24M67 62l16 16M83 62 67 78" stroke="#fecdd3" stroke-width="3" stroke-dasharray="2 4"/>',
    frisbee: '<path d="M0 80h100v16H0z" fill="#4d9b6a"/><ellipse cx="62" cy="26" rx="30" ry="11" fill="#ef4444"/><ellipse cx="62" cy="23" rx="20" ry="6" fill="#fca5a5"/><path d="M6 20h20M2 30h24M10 40h20" stroke="#94a3b8" stroke-width="4" stroke-linecap="round"/><path d="M44 78c-2-12 4-16 14-16h14l8-14 4 8 10 3-6 9-8 1-4 12 6 12M50 74 38 90M58 74v16" stroke="#a16b3c" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M50 60h26v14H50zM80 50l14 8-6 8-10-2z" fill="#a16b3c"/><circle cx="85" cy="57" r="1.800" fill="#1e293b"/>',
    trainjaune: '<path d="M0 60 24 24l14 16L62 8l38 48v10H0z" fill="#86c79b"/><path d="M62 8 50 24l6-2 6 6 6-6 8 4z" fill="#fff"/><path d="M0 66h100v8H0zM6 74h10v22H6zM34 74h10v22H34zM60 74h10v22H60zM86 74h10v22H86z" fill="#a8a29e"/><path d="M6 44h40v20H6zM50 44h44v20H50z" fill="#fbbf24"/><path d="M6 58h40v4H6zM50 58h44v4H50z" fill="#dc2626"/><path d="M10 48h8v7h-8zM22 48h8v7h-8zM34 48h8v7h-8zM54 48h8v7h-8zM66 48h8v7h-8zM80 48h10v7H80z" fill="#dbeafe"/><path d="M46 60h4" stroke="#1e293b" stroke-width="3"/>',
    tacot: '<path d="M0 86h100v10H0z" fill="#d6b98c"/><path d="M14 66V46h18l4 14h22v-8h26v14z" fill="#dc2626"/><path d="M12 24h40v5H12z" fill="#1e293b"/><path d="M16 28v20M48 28v32" stroke="#1e293b" stroke-width="3"/><circle cx="26" cy="36" r="6" fill="#f2c9a5"/><path d="M19 33h14l-2-6H21z" fill="#475569"/><path d="M42 58l-6-12M32 46h8" stroke="#7c4a1e" stroke-width="3"/><circle cx="24" cy="74" r="15" fill="#fff" stroke="#1e293b" stroke-width="5"/><circle cx="78" cy="76" r="12" fill="#fff" stroke="#1e293b" stroke-width="5"/><path d="M24 60v28M10 74h28M78 65v22M67 76h22" stroke="#1e293b" stroke-width="2.500"/><circle cx="88" cy="54" r="5" fill="#fbbf24"/><path d="M4 60c-4-2-4-8 0-10" stroke="#94a3b8" stroke-width="4" fill="none"/>',
    myrtille: '<path d="M50 4c-4 18-20 20-24 36M50 10c4 16 18 18 24 32" stroke="#7c4a1e" stroke-width="4" fill="none"/><path d="M54 18c14-14 30-12 38-6-6 12-22 16-38 6zM46 22C32 10 18 14 10 20c8 12 22 12 36 2z" fill="#4d9b6a"/><g fill="#3730a3"><circle cx="28" cy="54" r="19"/><circle cx="72" cy="56" r="19"/><circle cx="50" cy="76" r="20"/></g><g fill="#818cf8"><path d="M28 44l3 5 6-1-3 5 3 5-6-1-3 5-3-5-6 1 3-5-3-5 6 1zM72 46l3 5 6-1-3 5 3 5-6-1-3 5-3-5-6 1 3-5-3-5 6 1zM50 66l3 5 6-1-3 5 3 5-6-1-3 5-3-5-6 1 3-5-3-5 6 1z"/></g>',
    capri: '<path d="M0 0h100v100H0z" fill="#fdba74"/><circle cx="50" cy="40" r="16" fill="#fef08a"/><path d="M0 70c16-6 32 6 50 0s34-6 50 0v30H0z" fill="#1d4ed8"/><path d="M58 72 64 34l8-8 6 14 6 30zM80 72l6-22 6-6 6 28z" fill="#a16b3c"/><path d="M0 72V44l14-10 16 18 10 20z" fill="#7c4a1e"/><circle cx="10" cy="34" r="8" fill="#15803d"/><circle cx="20" cy="42" r="5" fill="#15803d"/><path d="M40 82h24l-5 8H45z" fill="#fff"/><path d="M52 80V58l14 20z" fill="#fff"/><path d="M36 48h28" stroke="#fdba74" stroke-width="2"/>',
    machineecrire: '<path d="M26 4h48v32H26z" fill="#fff" stroke="#94a3b8" stroke-width="2"/><path d="M33 12h34M33 20h28M33 28h20" stroke="#475569" stroke-width="3"/><path d="M12 34h76v10H12z" fill="#1e293b"/><circle cx="9" cy="39" r="6" fill="#64748b"/><circle cx="91" cy="39" r="6" fill="#64748b"/><path d="M18 44h64l12 46H6z" fill="#15803d"/><g fill="#fef9c3"><circle cx="28" cy="58" r="4"/><circle cx="39" cy="58" r="4"/><circle cx="50" cy="58" r="4"/><circle cx="61" cy="58" r="4"/><circle cx="72" cy="58" r="4"/><circle cx="24" cy="70" r="4"/><circle cx="37" cy="70" r="4"/><circle cx="50" cy="70" r="4"/><circle cx="63" cy="70" r="4"/><circle cx="76" cy="70" r="4"/><path d="M30 79h40v6H30z"/></g>',
    tortue: '<path d="M0 0h100v100H0z" fill="#7dd3fc"/><path d="M0 88c20-6 40 4 60 0s30-4 40 0v12H0z" fill="#fde68a"/><path d="M28 44C14 34 8 18 14 8c14 6 26 18 30 30zM34 66C24 68 16 78 14 88c12 0 22-6 28-16zM70 66c6 4 14 12 18 10 0-8-4-14-12-18z" fill="#4d9b6a"/><ellipse cx="52" cy="54" rx="28" ry="20" fill="#15803d"/><path d="M52 36l12 10-4 16H44l-4-16zM40 46l-14 4M64 46l14 4M44 62l-6 10M60 62l6 10M52 36v-2" stroke="#a7f3d0" stroke-width="3" fill="none"/><circle cx="88" cy="48" r="10" fill="#4d9b6a"/><circle cx="91" cy="45" r="2.500" fill="#0f172a"/><path d="M78 50h6" stroke="#4d9b6a" stroke-width="8"/>',
    drivein: '<path d="M0 0h100v100H0z" fill="#1e1b4b"/><path d="M12 10h76v42H12z" fill="#fef9c3" stroke="#94a3b8" stroke-width="4"/><circle cx="40" cy="28" r="7" fill="#f2a5a5"/><circle cx="58" cy="28" r="7" fill="#c98a3c"/><path d="M28 50c0-10 6-14 12-14s10 4 10 14zM48 50c0-10 4-14 10-14s12 4 12 14z" fill="#475569"/><path d="M22 54v10M78 54v10" stroke="#94a3b8" stroke-width="4"/><path d="M0 88h100v12H0z" fill="#334155"/><path d="M4 74h40v14H4zM54 74h42v14H54z" fill="#ef4444"/><path d="M54 74h42v14H54z" fill="#22a7c9"/><path d="M12 74l4-9h16l5 9zM62 74l4-9h18l5 9z" fill="#dbeafe"/><circle cx="13" cy="88" r="6" fill="#0f172a"/><circle cx="35" cy="88" r="6" fill="#0f172a"/><circle cx="64" cy="88" r="6" fill="#0f172a"/><circle cx="86" cy="88" r="6" fill="#0f172a"/>',
    citeinca: '<path d="M0 100V62l22-16 16 14L58 14l22 40 20-10v56z" fill="#4d7c55"/><path d="M58 14l10 18-8 6-8-6-6 8z" fill="#86a98b"/><path d="M8 100V84h84v16z" fill="#8b8577"/><path d="M16 84V72h68v12z" fill="#a8a294"/><path d="M24 72V60h14v12zM46 72V56h14v16zM66 72V62h12v10z" fill="#c9c3b4"/><path d="M29 72v-6h4v6zM51 72v-7h4v7zM70 72v-5h4v5z" fill="#57534e"/><path d="M8 90h84M16 78h68M30 84v6M52 84v6M74 84v6" stroke="#78716c" stroke-width="1.5"/><path d="M4 34c6-6 12-2 14 0 8-4 12 2 12 6H4z" fill="#fff"/>',
    menthe: '<path d="M50 96C50 70 50 40 50 16" stroke="#3f7d3a" stroke-width="4" stroke-linecap="round"/><path d="M50 78C30 82 14 72 8 58c18-4 36 4 42 20zM50 78c20 4 36-6 42-20-18-4-36 4-42 20z" fill="#4c9a4a"/><path d="M50 52C34 54 22 46 18 34c16-2 28 4 32 18zM50 52c16 2 28-6 32-18-16-2-28 4-32 18z" fill="#66b35f"/><path d="M50 30C40 28 34 20 36 10c10 2 14 10 14 20zM50 30c10-2 16-10 14-20-10 2-14 10-14 20z" fill="#86cb7a"/><path d="M48 76C36 72 24 64 14 60M52 76c12-4 24-12 34-16M48 50c-8-4-16-10-24-14M52 50c8-4 16-10 24-14" stroke="#2f6b2f" stroke-width="1.5" fill="none"/>',
    kway: '<path d="M30 28L10 44l6 34 12-4V92h44V74l12 4 6-34-20-16z" fill="#1d4ed8"/><path d="M34 30c-4-16 6-24 16-24s20 8 16 24c-10 8-22 8-32 0z" fill="#1e40af"/><path d="M39 28c-2-10 4-15 11-15s13 5 11 15c-7 5-15 5-22 0z" fill="#eef2ff"/><path d="M50 34v58" stroke="#facc15" stroke-width="3.5"/><path d="M28 74h44" stroke="#1e3a8a" stroke-width="2"/><path d="M34 60h10v10H34zM56 60h10v10H56z" fill="#1e40af"/><path d="M18 8l-3 8M30 2l-3 8M84 8l-3 8M74 2l-3 8M92 22l-3 8" stroke="#60a5fa" stroke-width="3" stroke-linecap="round"/>',
    melon: '<circle cx="38" cy="50" r="32" fill="#c9cf9a"/><path d="M38 18c-14 18-14 46 0 64M38 18c14 18 14 46 0 64M18 26c-10 16-10 32 0 48M58 26c10 16 10 32 0 48" stroke="#6b8e4e" stroke-width="3" fill="none"/><path d="M38 18c0-6 4-10 10-10" stroke="#5b7a3a" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M36 74c8 22 48 24 60-8-18 8-42 10-60 8z" fill="#fb923c"/><path d="M36 74c8 22 48 24 60-8" stroke="#8aa35f" stroke-width="5" fill="none"/><path d="M36 74c18 2 42 0 60-8" stroke="#fdba74" stroke-width="3" fill="none"/>',
    adn: '<path d="M34 6h32M31 20h36M40 34h22M36 62h26M31 76h38M36 92h28" stroke="#94a3b8" stroke-width="4" stroke-linecap="round"/><path d="M30 4c0 30 40 34 40 60 0 12-6 22-8 32" stroke="#0f766e" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M70 4c0 30-40 34-40 60 0 12 6 22 8 32" stroke="#f97316" stroke-width="7" fill="none" stroke-linecap="round"/>',
    berceau: '<path d="M12 48h76l-10 30H22z" fill="#d6a86c"/><path d="M12 48h76l-2 7H14z" fill="#b8854a"/><path d="M8 84c24 12 60 12 84 0" stroke="#8a5a2b" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M28 78l-4 10M72 78l4 10" stroke="#8a5a2b" stroke-width="5"/><path d="M12 48C10 24 26 12 44 12v36z" fill="#fbcfe8"/><path d="M44 12c-10 8-14 22-14 36" stroke="#f9a8d4" stroke-width="3" fill="none"/><circle cx="54" cy="40" r="9" fill="#f7cfa8"/><path d="M48 48c10-8 30-6 36 0z" fill="#fff"/><path d="M50 40c1 2 3 2 4 0M57 40c1 2 3 2 4 0" stroke="#5b3a22" stroke-width="1.5" fill="none"/><path d="M80 18c-4-6-12 0 0 10 12-10 4-16 0-10z" fill="#ef4444"/>',
    tomate: '<path d="M50 28c26-12 44 6 42 28-2 24-20 36-42 36S10 80 8 56C6 34 24 16 50 28z" fill="#dc2626"/><path d="M22 42c4-8 10-10 16-10" stroke="#fca5a5" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M50 28c-8-8-18-8-24-4 8 2 12 6 14 12 4-2 7-4 10-8 3 4 6 6 10 8 2-6 6-10 14-12-6-4-16-4-24 4z" fill="#3f8f3a"/><path d="M50 28c0-8 2-14 6-20" stroke="#3f8f3a" stroke-width="5" fill="none" stroke-linecap="round"/>',
    optimist: '<path d="M0 80h100v20H0z" fill="#38bdf8"/><path d="M36 10v60" stroke="#8a5a2b" stroke-width="4"/><path d="M38 24L80 8 84 62H38z" fill="#fff" stroke="#cbd5e1" stroke-width="2"/><path d="M38 60L80 8" stroke="#94a3b8" stroke-width="2"/><path d="M14 68h72l-6 20H22z" fill="#f59e0b"/><path d="M14 68h72l-1 5H15z" fill="#b45309"/><circle cx="58" cy="56" r="6" fill="#f2c49b"/><path d="M50 70c0-10 16-10 16 0z" fill="#ef4444"/><path d="M52 54c0-8 12-8 12 0z" fill="#1d4ed8"/><path d="M0 88c10-6 16 6 26 0s16 6 26 0 16 6 26 0 14 4 22 0" stroke="#e0f2fe" stroke-width="3" fill="none"/>',
    ilepins: '<circle cx="80" cy="18" r="10" fill="#fbbf24"/><path d="M0 70h100v30H0z" fill="#0ea5b7"/><path d="M8 72c10-18 30-22 46-20 20 2 32 10 38 20z" fill="#eed9a3"/><path d="M18 62c8-10 24-14 38-10 12 2 20 6 24 12z" fill="#6aa35c"/><path d="M34 58V34M56 56V26" stroke="#8a5a2b" stroke-width="4"/><path d="M18 36c0-14 32-14 32 0zM38 28c0-16 38-16 38 0z" fill="#2f7a44"/><path d="M6 84c8-5 14 5 22 0s14 5 22 0 14 5 22 0 14 5 22 0" stroke="#cffafe" stroke-width="3" fill="none"/>',
    olivier: '<path d="M6 30C34 28 66 42 94 74" stroke="#7a5a35" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M22 30c2-12 12-18 24-20 0 12-10 20-24 20zM44 37c4-12 16-18 28-18-2 12-14 20-28 18zM66 50c6-10 18-12 28-10-4 10-16 14-28 10zM18 31c2 12 12 18 22 20 2-12-10-20-22-20z" fill="#7d9a6a"/><path d="M50 41v14M72 55v14" stroke="#7a5a35" stroke-width="2"/><ellipse cx="50" cy="68" rx="11" ry="15" fill="#7fa33a"/><ellipse cx="73" cy="82" rx="10" ry="13" fill="#2f2440"/><path d="M45 62c1-4 3-5 5-5" stroke="#c4dd86" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M69 77c1-3 2-4 4-4" stroke="#8b7aa8" stroke-width="3" fill="none" stroke-linecap="round"/>',
    saxophone: '<path d="M28 10h14c4 0 6 4 6 8v46c0 8 12 8 14 0l6-22c2-6 20-4 20 0-2 0-4 4-6 12l-6 22c-6 22-44 22-44-6V22H28z" fill="#e0a526"/><path d="M66 42c4-6 22-4 24 0-6 4-18 4-24 0z" fill="#8a5a10"/><path d="M20 10h10v8H20z" fill="#292524"/><g fill="#fff4cc" stroke="#a87412" stroke-width="1.5"><circle cx="40" cy="32" r="4"/><circle cx="40" cy="44" r="4"/><circle cx="40" cy="56" r="4"/><circle cx="46" cy="74" r="4"/></g><path d="M8 40v16M8 40l10-3v14" stroke="#475569" stroke-width="3" fill="none"/><circle cx="5" cy="57" r="4" fill="#475569"/><circle cx="15" cy="53" r="4" fill="#475569"/>',
    ail: '<path d="M50 6c-2 14-4 20-6 26C22 40 10 54 12 70c2 14 20 20 38 20s36-6 38-20c2-16-10-30-32-38-2-6-4-12-2-26z" fill="#f6e6ea"/><path d="M50 34C36 46 30 64 38 88M50 34c14 12 20 30 12 54M44 34C28 44 18 58 22 82M56 34c16 10 26 24 22 48" stroke="#cf7f9b" stroke-width="3" fill="none"/><path d="M38 88c-3 4-6 6-10 7M50 90v7M62 88c3 4 6 6 10 7" stroke="#a89a86" stroke-width="2.5" stroke-linecap="round" fill="none"/>',
    carotte: '<path d="M58 40C78 52 60 66 14 94c-3 2-6-1-4-4C36 42 46 28 58 40z" fill="#f97316"/><path d="M40 50l8 6M32 62l8 6M24 76l6 4M52 58l-6 0" stroke="#c2540a" stroke-width="2.5" stroke-linecap="round"/><path d="M58 40C52 24 58 10 66 6c4 10 2 22-8 34zM60 42c4-16 16-24 28-24-2 12-12 22-28 24zM60 44c12-6 26-4 34 4-10 6-22 4-34-4z" fill="#4c9a3f"/>',
    sauterelle: '<path d="M22 56c10-10 40-12 70 2-20 8-50 14-68 8z" fill="#6cb644"/><path d="M36 52c20-10 40-6 60 4-20 4-42 6-60-4z" fill="#8ed15e"/><circle cx="20" cy="58" r="9" fill="#5aa336"/><circle cx="17" cy="55" r="2.5" fill="#1c1917"/><path d="M18 50C20 26 44 10 78 12M16 50C10 30 12 14 26 4" stroke="#4d7c2a" stroke-width="2" fill="none"/><path d="M52 62L70 28l14 62" stroke="#4d8f2c" stroke-width="5" fill="none" stroke-linejoin="round" stroke-linecap="round"/><path d="M30 66l-8 22M42 68l2 22" stroke="#4d8f2c" stroke-width="3.5" stroke-linecap="round"/>',
    scooter: '<circle cx="22" cy="80" r="12" fill="#292524"/><circle cx="78" cy="80" r="12" fill="#292524"/><circle cx="22" cy="80" r="5" fill="#d6d3d1"/><circle cx="78" cy="80" r="5" fill="#d6d3d1"/><path d="M26 28L16 66c-8 0-12 6-12 12h12l16-6h22c2-16 10-24 22-24 12 0 20 12 20 24H66L54 76H30l8-46z" fill="#7cc5b0"/><path d="M50 46h38c4 0 4 6 0 6H54z" fill="#7a4a24"/><path d="M18 24h18" stroke="#44403c" stroke-width="5" stroke-linecap="round"/><circle cx="22" cy="32" r="5" fill="#fde68a"/>',
    lapin: '<path d="M34 40C20 20 24 4 32 4s12 18 12 34zM60 38C58 18 64 2 72 4s8 20-4 36z" fill="#b08a66"/><path d="M35 34c-6-12-5-22-3-24 4 2 7 14 7 24zM64 34c0-12 3-22 6-24 3 4 1 16-4 26z" fill="#f3c6bd"/><circle cx="50" cy="52" r="22" fill="#b08a66"/><ellipse cx="50" cy="62" rx="12" ry="9" fill="#f5eadb"/><circle cx="42" cy="48" r="3" fill="#1c1917"/><circle cx="58" cy="48" r="3" fill="#1c1917"/><path d="M47 57h6l-3 4z" fill="#c2726a"/><path d="M30 60l-12-3M30 64l-12 3M70 60l12-3M70 64l12 3" stroke="#78583c" stroke-width="1.5"/><path d="M26 100c0-18 10-28 24-28s24 10 24 28z" fill="#b08a66"/><path d="M38 100c0-12 24-12 24 0z" fill="#f5eadb"/>',
    hommefusee: '<path d="M0 88c30-10 70-10 100 0v12H0z" fill="#d9774f"/><path d="M0 94c30-8 70-8 100 0" stroke="#fff" stroke-width="2" fill="none"/><path d="M32 60l-6 22M68 60l6 22" stroke="#fbbf24" stroke-width="7" stroke-linecap="round"/><path d="M32 60l-3 12M68 60l3 12" stroke="#fff7c2" stroke-width="3" stroke-linecap="round"/><path d="M28 26h12v34H28zM60 26h12v34H60z" fill="#94a3b8"/><circle cx="50" cy="16" r="10" fill="#f8fafc"/><path d="M42 16h16v4H42z" fill="#334155"/><path d="M40 28h20v28H40z" fill="#f8fafc"/><path d="M40 40h20" stroke="#ef4444" stroke-width="4"/><path d="M45 56l-3 22M55 56l3 22" stroke="#e2e8f0" stroke-width="8" stroke-linecap="round"/><path d="M40 32L24 44M60 32l16 12" stroke="#e2e8f0" stroke-width="6" stroke-linecap="round"/>',
    bruyere: '<path d="M50 98C48 70 50 40 52 8M50 80C38 66 26 50 22 26M51 70c12-12 22-26 26-46" stroke="#6b7f45" stroke-width="3" fill="none"/><g fill="#b65fa8"><circle cx="52" cy="10" r="5"/><circle cx="46" cy="20" r="5"/><circle cx="57" cy="24" r="5"/><circle cx="46" cy="34" r="5"/><circle cx="56" cy="40" r="5"/><circle cx="22" cy="26" r="5"/><circle cx="18" cy="38" r="5"/><circle cx="30" cy="38" r="5"/><circle cx="26" cy="52" r="5"/><circle cx="78" cy="24" r="5"/><circle cx="82" cy="36" r="5"/><circle cx="70" cy="38" r="5"/><circle cx="74" cy="50" r="5"/></g><g fill="#d58fcb"><circle cx="52" cy="30" r="4"/><circle cx="45" cy="48" r="4"/><circle cx="56" cy="54" r="4"/><circle cx="24" cy="45" r="4"/><circle cx="36" cy="54" r="4"/><circle cx="76" cy="43" r="4"/><circle cx="64" cy="54" r="4"/></g>',
    trampoline: '<path d="M0 86h100v14H0z" fill="#f0d79c"/><path d="M0 62h100v24H0z" fill="#7dd3fc"/><path d="M16 74v16M84 74v16M34 76v14M66 76v14" stroke="#64748b" stroke-width="4"/><ellipse cx="50" cy="74" rx="38" ry="8" fill="#ef4444"/><ellipse cx="50" cy="73" rx="30" ry="5" fill="#1e293b"/><circle cx="50" cy="18" r="8" fill="#f2c49b"/><path d="M42 16c0-10 16-10 16 0z" fill="#7a4a24"/><path d="M43 28h14v16H43z" fill="#facc15"/><path d="M44 30L30 18M56 30l14-12" stroke="#f2c49b" stroke-width="5" stroke-linecap="round"/><path d="M46 44L36 56M54 44l10 12" stroke="#2563eb" stroke-width="6" stroke-linecap="round"/>',
    tropezienne: '<path d="M42 84h16v8H42zM30 92h40v5H30z" fill="#a8c5e6"/><ellipse cx="50" cy="80" rx="48" ry="7" fill="#dbeafe"/><path d="M8 66h84v6c0 8-84 8-84 0z" fill="#d08a3c"/><path d="M8 54h84v13c0 6-84 6-84 0z" fill="#fff3cf"/><path d="M8 54c0-16 20-24 42-24s42 8 42 24c-12 6-72 6-84 0z" fill="#d9933f"/><path d="M50 44l-22 13v18l30 1V57z" fill="#dbeafe"/><path d="M50 44l8 12v9l-8-9zM50 44L28 56v1l22-8z" fill="#f3c989"/><path d="M50 50l8 8v11l-8-7zM50 50L28 58v10l22-6z" fill="#fff8e1"/><path d="M50 62l8 7v7l-8-6zM50 62L28 68v6l22-4z" fill="#e2a45a"/><g fill="#fff"><path d="M24 42h4v4h-4zM36 36h4v4h-4zM50 33h4v4h-4zM62 36h4v4h-4zM74 41h4v4h-4zM66 47h4v4h-4zM80 49h4v4h-4zM16 49h4v4h-4zM56 41h4v4h-4zM40 44h4v4h-4z"/></g>',
    grandelephant: '<path d="M0 88h100v12H0z" fill="#e3c878"/><circle cx="84" cy="16" r="10" fill="#fbbf24"/><path d="M34 34c22-8 50-2 54 22 1 8 0 20-1 36H73V72c-8 3-18 3-24 0v20H35V66c-6-8-8-24-1-32z" fill="#8493a3"/><path d="M88 54c6 6 6 14 4 22" stroke="#8493a3" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="28" cy="44" r="18" fill="#93a2b2"/><path d="M14 46C8 56 10 68 9 78c0 6-4 6-6 3" stroke="#93a2b2" stroke-width="9" fill="none" stroke-linecap="round"/><path d="M36 30c14-4 22 8 18 22-3 10-12 14-18 6-6-8-6-22 0-28z" fill="#6f7e8f"/><path d="M18 58c-2 6 0 10 6 12" stroke="#fffbea" stroke-width="4.500" fill="none" stroke-linecap="round"/><circle cx="21" cy="40" r="2.500" fill="#1c1917"/>',
    creach: '<path d="M0 82c20-8 80-8 100 0v18H0z" fill="#57705a"/><path d="M0 92c14-6 22 4 36 0s22 4 36 0 20 2 28 0v8H0z" fill="#1b86a6"/><path d="M58 18L100 6v24zM42 18L0 6v24z" fill="#fde68a"/><path d="M40 28h20l6 56H34z" fill="#f8fafc"/><path d="M39 38h22l1 11H38zM37 60h26l1 12H36z" fill="#1f2937"/><path d="M36 24h28v5H36z" fill="#1f2937"/><path d="M42 12h16v12H42z" fill="#fbbf24"/><path d="M40 12c2-10 18-10 20 0z" fill="#1f2937"/>',
    arc: '<path d="M0 90h100v10H0z" fill="#a8a29e"/><path d="M12 14h76v76H66V56c0-20-32-20-32 0v34H12z" fill="#e7d9b8"/><path d="M8 24h84v5H8zM12 10h76v6H12z" fill="#cbb98f"/><path d="M34 56c0-20 32-20 32 0" stroke="#b8a478" stroke-width="3" fill="none"/><path d="M17 50h12v24H17zM71 50h12v24H71z" fill="#cbb98f"/><path d="M18 34h10v10H18zM72 34h10v10H72z" fill="#d8c9a1"/><path d="M42 90V60h4v30zM46 60h4v30h-4zM50 60h4v30h-4z" fill="none"/>',
    bigorneau: '<path d="M0 78c20-8 80-8 100 0v22H0z" fill="#78716c"/><path d="M8 78c6-14 10-14 14 0M82 78c4-16 10-14 12 0" stroke="#4d8f4a" stroke-width="5" fill="none"/><path d="M50 10c22 12 38 34 34 52-4 16-22 20-38 18-18-2-32-12-28-28C22 34 36 24 50 10z" fill="#57534e"/><path d="M50 12c-4 12 10 16 20 18M36 26c4 16 26 22 46 24M22 42c8 18 34 26 60 26" stroke="#a8a29e" stroke-width="3" fill="none"/><ellipse cx="38" cy="66" rx="17" ry="12" fill="#292524"/><ellipse cx="38" cy="66" rx="12" ry="8" fill="#b45309"/><path d="M38 60c6 2 6 10 0 10s-6-6-1-7" stroke="#78350f" stroke-width="1.5" fill="none"/>',
    trainbleu: '<circle cx="82" cy="16" r="9" fill="#fef3c7"/><path d="M0 28h84c10 0 16 10 16 24v22H0z" fill="#1e3a8a"/><path d="M0 34h88M0 66h100" stroke="#e0b040" stroke-width="3"/><path d="M6 40h16v18H6zM28 40h16v18H28zM50 40h16v18H50zM72 40h16l4 18H72z" fill="#fde68a"/><path d="M6 40h5v18H6zM28 40h5v18h-5zM50 40h5v18h-5z" fill="#b91c1c"/><circle cx="16" cy="80" r="8" fill="#292524"/><circle cx="38" cy="80" r="8" fill="#292524"/><circle cx="66" cy="80" r="8" fill="#292524"/><circle cx="86" cy="80" r="8" fill="#292524"/><path d="M0 90h100" stroke="#78716c" stroke-width="4"/>',
    langouste: '<path d="M42 30C30 10 16 6 6 10M58 30C70 10 84 6 94 10" stroke="#c2410c" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M36 42L16 34M35 50H12M36 58L16 68M64 42l20-8M65 50h23M64 58l20 10" stroke="#c2410c" stroke-width="4" stroke-linecap="round"/><path d="M50 22c14 0 18 14 16 28-1 8-4 12-16 12s-15-4-16-12c-2-14 2-28 16-28z" fill="#dc4a26"/><path d="M36 62h28l-3 8H39zM39 71h22l-2 7H41zM41 79h18l-2 6H43z" fill="#e8663f"/><path d="M50 84L32 94c4 4 12 4 18 0 6 4 14 4 18 0z" fill="#c2410c"/><circle cx="43" cy="30" r="3" fill="#1c1917"/><circle cx="57" cy="30" r="3" fill="#1c1917"/><path d="M50 36v22" stroke="#f59e7a" stroke-width="2"/>',
    manchot: '<path d="M50 6c18 0 22 14 24 34 2 24 0 44-24 50-24-6-26-26-24-50C28 20 32 6 50 6z" fill="#1f2937"/><path d="M50 30c14 0 16 14 16 28 0 16-4 26-16 28-12-2-16-12-16-28 0-14 2-28 16-28z" fill="#fff"/><circle cx="43" cy="20" r="3.5" fill="#fff"/><circle cx="57" cy="20" r="3.5" fill="#fff"/><circle cx="43" cy="20" r="1.8" fill="#000"/><circle cx="57" cy="20" r="1.8" fill="#000"/><path d="M45 25h10l-5 7z" fill="#f59e0b"/><path d="M36 92h12M52 92h12" stroke="#f59e0b" stroke-width="6" stroke-linecap="round"/><path d="M50 52L24 46v22l26 6 26-6V46z" fill="#22a06b"/><path d="M50 52v22" stroke="#0f5132" stroke-width="2.5"/><path d="M30 53l14 3M30 59l14 3M70 53l-14 3M70 59l-14 3" stroke="#d1fae5" stroke-width="2"/>',
    dolder: '<path d="M0 90h100v10H0z" fill="#a8a29e"/><path d="M4 90V60l12-12 12 12v30zM72 90V60l12-12 12 12v30z" fill="#e9b872"/><path d="M2 62l14-16 14 16zM70 62l14-16 14 16z" fill="#9a3b26"/><path d="M30 26h40v64H30z" fill="#efe3c8"/><path d="M26 28L50 8l24 20z" fill="#9a3b26"/><path d="M50 8V0" stroke="#57534e" stroke-width="2.5"/><path d="M30 28h40M30 42h40M30 56h40M42 28v28M58 28v28M30 42l12-14M70 42L58 28M30 56l12-14M70 56L58 42" stroke="#7a3f22" stroke-width="3"/><path d="M47 45h7v8h-7zM47 31h7v8h-7z" fill="#475569"/><path d="M40 90V74c0-12 20-12 20 0v16z" fill="#57534e"/>',
    piolet: '<path d="M0 100L34 40l16 22L70 22l30 78z" fill="#94a3b8"/><path d="M70 22l12 30-8-4-6 8-6-8-6 4zM34 40l8 11-6 4-6-3-6 5z" fill="#fff"/><path d="M70 22V2" stroke="#57534e" stroke-width="2.5"/><path d="M70 2h7v12h-7z" fill="#15803d"/><path d="M77 2h6v12h-6z" fill="#fff"/><path d="M83 2h7v12h-7z" fill="#dc2626"/><path d="M12 92L44 56" stroke="#8a5a2b" stroke-width="5" stroke-linecap="round"/><path d="M34 48c10 0 18 8 20 20" stroke="#334155" stroke-width="5" fill="none" stroke-linecap="round"/>',
    pinparasol: '<path d="M0 86h100v14H0z" fill="#e8cf96"/><path d="M50 88c-4-20-2-30 0-42M50 62L30 42M51 58l20-18" stroke="#8a5a35" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M4 40c-2-10 10-14 16-16C26 10 42 8 52 10c14-4 26 4 30 12 8 0 16 8 14 18-14 8-74 8-92 0z" fill="#2f7a44"/><path d="M18 30c6-6 14-8 22-8M54 20c8 0 14 2 20 8" stroke="#5aa86a" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M78 88c-6 0-9-6-6-12 2-4 10-4 12 0 3 6 0 12-6 12z" fill="#7a4a24"/><path d="M72 80l6 5 6-5M73 75l5 5 5-5" stroke="#c08a55" stroke-width="1.5" fill="none"/>',
    minigolf: '<path d="M6 60L70 44l26 24-66 26z" fill="#3f9a4f"/><path d="M6 60L70 44l26 24-66 26z" fill="none" stroke="#b91c1c" stroke-width="4"/><path d="M34 72l8-34h22l6 26z" fill="#f8fafc"/><path d="M38 40l15-18 15 18z" fill="#dc2626"/><path d="M53 34L32 14M53 34L74 14M53 34L32 52M53 34l22 16" stroke="#92400e" stroke-width="4" stroke-linecap="round"/><path d="M47 69c0-10 11-12 12-2z" fill="#1c1917"/><circle cx="22" cy="78" r="5" fill="#fff" stroke="#94a3b8"/><path d="M84 62V34" stroke="#57534e" stroke-width="2.5"/><path d="M84 34l12 5-12 5z" fill="#facc15"/>',
    aiguilles: '<path d="M0 60h100v40H0z" fill="#1682a0"/><path d="M8 72l6-36 6-6 5 12 6 30zM36 76l8-58 6-8 6 14 4 20 6 32zM74 74l4-30 6-8 5 16 5 22z" fill="#5b5566"/><path d="M14 36l6-6 2 40h-8zM44 18l6-8 2 64h-10zM78 44l6-8 1 36h-9z" fill="#8a8296"/><path d="M2 74c10-6 16 4 28 0s20 6 34 2 20 4 34-2" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M0 88c10-5 16 5 26 0s16 5 26 0 16 5 26 0 14 4 22 0" stroke="#8fd3e2" stroke-width="3" fill="none"/><path d="M66 20q5-6 9 0 5-6 9 0" stroke="#334155" stroke-width="2.5" fill="none"/>',
    panicaut: '<rect width="100" height="100" rx="14" fill="#cfe6f5"/><path d="M0 70q30-12 56-2t44-4v22q0 14-14 14H14Q0 100 0 86z" fill="#f3dfae"/><path d="M50 78V40M50 62L26 44M50 58l24-18M50 76L30 74M50 76l22-2" stroke="#6f9aa8" stroke-width="4.500" fill="none" stroke-linecap="round"/><path d="M72.0 30.0L60.9 35.2L63.7 47.2L52.7 41.8L45.1 51.4L42.5 39.5L30.2 39.5L37.9 30.0L30.2 20.5L42.5 20.5L45.1 8.6L52.7 18.2L63.7 12.8L60.9 24.8z" fill="#9cc4d8" stroke="#3f6f8a" stroke-width="2" stroke-linejoin="round"/><ellipse cx="50" cy="25.6" rx="9.24" ry="11.44" fill="#5b7fd6" stroke="#2f4a9a" stroke-width="2"/><path d="M38.0 42.0L30.4 45.6L32.4 53.7L24.8 50.0L19.7 56.6L17.9 48.5L9.5 48.5L14.8 42.0L9.5 35.5L17.9 35.5L19.7 27.4L24.8 34.0L32.4 30.3L30.4 38.4z" fill="#9cc4d8" stroke="#3f6f8a" stroke-width="2" stroke-linejoin="round"/><ellipse cx="23" cy="39" rx="6.3" ry="7.8" fill="#5b7fd6" stroke="#2f4a9a" stroke-width="2"/><path d="M92.0 38.0L84.4 41.6L86.4 49.7L78.8 46.0L73.7 52.6L71.9 44.5L63.5 44.5L68.8 38.0L63.5 31.5L71.9 31.5L73.7 23.4L78.8 30.0L86.4 26.3L84.4 34.4z" fill="#9cc4d8" stroke="#3f6f8a" stroke-width="2" stroke-linejoin="round"/><ellipse cx="77" cy="35" rx="6.3" ry="7.8" fill="#5b7fd6" stroke="#2f4a9a" stroke-width="2"/><path d="M50 78l-20-10-2 8-8 2 10 6zM50 78l20-10 2 8 8 2-10 6z" fill="#9cc4d8" stroke="#3f6f8a" stroke-width="2.500" stroke-linejoin="round"/>',
    bernique: '<rect width="100" height="100" rx="14" fill="#a9d8e6"/><path d="M0 70q20-14 50-10t50 2v24q0 14-14 14H14Q0 100 0 86z" fill="#7a7f8a"/><path d="M12 68q8-32 38-44 30 12 38 44-38 14-76 0z" fill="#d9b36a" stroke="#6b4a1a" stroke-width="3" stroke-linejoin="round"/><path d="M50 24v48M50 24L32 71M50 24l18 47M50 24L18 68M50 24l32 44" stroke="#8a6428" stroke-width="2.500"/><path d="M20 56q30 10 60 0M30 42q20 7 40 0" stroke="#fff3d0" stroke-width="2.500" fill="none"/><path d="M8 84q8-6 14 0t14 0" stroke="#5f9e3c" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="80" cy="84" r="4" fill="#5b6070"/><circle cx="66" cy="88" r="3" fill="#5b6070"/>',
    dinan: '<rect width="100" height="100" rx="14" fill="#cfe6f5"/><path d="M0 82h100v4q0 14-14 14H14Q0 100 0 86z" fill="#b8a98e"/><path d="M8 40h36v44H8zM56 34h36v50H56z" fill="#f7ecd6" stroke="#6b3d1a" stroke-width="3"/><path d="M4 42L26 14l22 28zM52 36L74 8l22 28z" fill="#55627a" stroke="#2f3a4d" stroke-width="3" stroke-linejoin="round"/><path d="M8 58h36M26 40v18M8 40l18 18 18-18M56 54h36M74 34v20M56 34l18 20 18-20" stroke="#8a4a22" stroke-width="3.500" fill="none"/><path d="M14 64h10v10H14zM62 60h10v11H62z" fill="#7cc0de" stroke="#6b3d1a" stroke-width="2.500"/><path d="M30 84V64h10v20zM78 84V60h10v24z" fill="#a33b2a" stroke="#5a1f14" stroke-width="2.500"/><path d="M12 76h14v4H12zM60 73h14v4H60z" fill="#d6294b"/><path d="M44 92q6-4 12 0M18 92q6-4 12 0M72 92q6-4 12 0" stroke="#8a7a5e" stroke-width="2.500" fill="none"/>'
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
    },
    '07-16': {
      femme: { dessin: 'cinema', pages: [
        ['Ginger Rogers, la danse', 'Ginger Rogers est née un 16 juillet, en 1911, en Amérique. Son vrai prénom est Virginia. Une petite cousine n’arrivait pas à le dire : « Ginger ! » Le nom lui est resté. À 14 ans, elle gagne un concours de charleston.'],
        ['Avec Fred Astaire', 'De 1933 à 1949, elle danse dans dix films avec Fred Astaire. Robes longues, escaliers brillants, claquettes : on en sortait le cœur léger. En 1941, elle reçoit un Oscar pour un rôle où elle ne danse pas !']
      ] },
      homme: { dessin: 'traineau', pages: [
        ['Amundsen au pôle Sud', 'Roald Amundsen est né un 16 juillet, en 1872, en Norvège. On raconte qu’adolescent, il dormait la fenêtre ouverte en plein hiver, pour s’habituer au froid. Il rêvait déjà d’être explorateur.'],
        ['Le premier tout en bas', 'Chez les gens du Grand Nord, il apprend à conduire les chiens et à porter la fourrure. Le 14 décembre 1911, son équipe est la première à atteindre le pôle Sud. Il y plante le drapeau de la Norvège.']
      ] },
      jour: { dessin: 'tunnel', pages: [
        ['Un trou dans le mont Blanc', 'Le 16 juillet 1965, le général de Gaulle et le président italien Saragat inaugurent le tunnel du Mont-Blanc. Il fait 11,6 kilomètres. C’est alors le plus long tunnel routier du monde.'],
        ['Embrassades sous la roche', 'Les Italiens creusaient d’un côté, les Français de l’autre. En août 1962, la dernière roche tombe, et les ouvriers s’embrassent ! Au-dessus de leurs têtes, il y a jusqu’à 2 480 mètres de montagne.']
      ] },
      nature: { dessin: 'edelweiss', pages: [
        ['L’edelweiss en manteau', 'Son nom vient de l’allemand : noble et blanc. L’edelweiss porte un manteau de poils, doux comme de la laine. Ses pétales blancs n’en sont pas : ce sont de petites feuilles. Les vraies fleurs sont au milieu, toutes jaunes.'],
        ['Une preuve d’amour', 'On raconte que les amoureux grimpaient sur les rochers pour en offrir une à leur belle. Elle vient pourtant de très loin : d’Asie, des montagnes de l’Himalaya. Aujourd’hui, on la regarde, et on la laisse pousser.']
      ] },
      culture: { dessin: 'pedalo', pages: [
        ['En avant, le pédalo !', 'Léonard de Vinci avait déjà dessiné un bateau à pédales. En 1936, à Juan-les-Pins, un charpentier de marine, Jean-Eugène Canton, pose un siège sur deux flotteurs. Il dépose le nom : le Pédalo.'],
        ['Trois tours et puis revient', 'C’était l’année des premiers congés payés. On louait un pédalo pour une demi-heure, on partait vers le large, et l’on tournait en rond en riant. Qui pédalait, et qui se laissait promener ?']
      ] },
      region: { dessin: 'telepherique', pages: [
        ['L’aiguille du Midi', 'À Chamonix, depuis 1955, un téléphérique monte à l’aiguille du Midi. En une vingtaine de minutes, on passe de la ville aux neiges éternelles, à 3 842 mètres. Le second câble n’a aucun pylône !'],
        ['Un pas dans le vide', 'Là-haut, le mont Blanc est juste en face. On voit les Alpes françaises, suisses et italiennes. Les plus courageux entrent dans une cage de verre : sous leurs pieds, mille mètres de vide. Vous essayeriez ?']
      ] }
    },
    '07-17': {
      femme: { dessin: 'gratteciel', pages: [
        ['Berenice et New York', 'Berenice Abbott est née un 17 juillet, en 1898, en Amérique. À Paris, elle devient l’assistante du photographe Man Ray. Bientôt, artistes et écrivains viennent dans son studio pour un portrait.'],
        ['Une ville qui change', 'Elle sauve des milliers de photos du vieux Paris, prises par Eugène Atget. En rentrant, elle fait la même chose pour New York : ses rues, ses ponts, ses gratte-ciel tout neufs. Le livre de 1939 est célèbre.']
      ] },
      homme: { dessin: 'feutre', pages: [
        ['Cagney, dur et danseur', 'James Cagney est né un 17 juillet, en 1899, à New York. À ses débuts, il danse sur scène, dans une troupe de garçons habillés en filles. Plus tard, au cinéma, il devient le plus célèbre des gangsters.'],
        ['Un Oscar en dansant', 'En 1943, il reçoit l’Oscar pour un film où il chante et danse, « La Glorieuse Parade ». Et sa phrase la plus célèbre, « Sale rat ! », il ne l’a jamais dite ainsi. Chez lui, il avait une ferme et aimait peindre.']
      ] },
      jour: { dessin: 'manege', pages: [
        ['1955 : Disneyland ouvre', 'Le 17 juillet 1955, en Californie, Walt Disney ouvre son grand parc. Il y a mis presque tout son argent. On attend environ 15 000 invités : il en vient presque le double, avec de faux billets !'],
        ['Quelle journée !', 'Les voitures font la queue sur onze kilomètres. Il fait si chaud que le goudron tout frais retient les talons des dames ! Mais les enfants sont ravis. Dès la première année, plus de trois millions de visiteurs viennent.']
      ] },
      nature: { dessin: 'panicaut', pages: [
        ['Le chardon bleu des dunes', 'Bleu comme la mer, piquant comme un hérisson : c’est le panicaut. On dirait un chardon, mais il est cousin de la carotte ! Il fleurit tout l’été dans le sable, là où presque rien ne pousse.'],
        ['Des racines de trois mètres', 'Pour trouver l’eau, ses racines descendent jusqu’à deux ou trois mètres sous le sable. Elles tiennent la dune en place. On ne le cueille pas : il est protégé. Mais on peut l’admirer !']
      ] },
      culture: { dessin: 'plongeur', pages: [
        ['Le Grand Bleu', 'En 1988, un film donne envie de plonger. « Le Grand Bleu », de Luc Besson, raconte deux amis qui descendent sous la mer sans bouteille, toujours plus profond. Jean Reno y joue Enzo, le grand Italien.'],
        ['Un homme et des dauphins', 'Le film s’inspire d’un vrai plongeur, Jacques Mayol, l’homme-dauphin. Tourné en partie dans les îles grecques, il attire plus de neuf millions de Français. Sa musique, d’Éric Serra, reçoit un César.']
      ] },
      region: { dessin: 'pilotis', pages: [
        ['Aude : Gruissan', 'Sur la plage de Gruissan, des centaines de petits chalets de bois ont les pieds en l’air. Ils sont posés sur des pilotis : quand la mer monte, elle passe dessous ! Le film « 37°2 le matin » les a rendus célèbres.'],
        ['Un village en rond', 'Le vieux village s’enroule en cercles autour de sa tour, la tour Barberousse. Elle guettait autrefois les pirates. Plus loin, l’eau des salins devient toute rose : c’est une algue minuscule qui la colore.']
      ] }
    },
    '07-18': {
      femme: { dessin: 'gymnaste', pages: [
        ['Nadia et le dix parfait', 'Le 18 juillet 1976, aux Jeux de Montréal, une Roumaine de 14 ans s’élance aux barres. Nadia Comaneci ne fait aucune faute. Le tableau affiche 1.00. Le public ne comprend pas. Qu’a-t-elle donc raté ?'],
        ['Une note impossible', 'Rien du tout ! C’est un dix, mais le tableau n’était pas prévu pour : personne n’en avait jamais eu aux Jeux. Elle en aura d’autres la même semaine, et trois médailles d’or. Une petite fée était née.']
      ] },
      homme: { dessin: 'velo', pages: [
        ['Gino Bartali, le Juste', 'Gino Bartali est né un 18 juillet, en 1914, près de Florence, en Italie. Il gagne le Tour de France en 1938, puis encore en 1948, dix ans plus tard ! Toute l’Italie connaît ce grimpeur.'],
        ['Un secret dans le vélo', 'Pendant la guerre, il cachait des papiers dans le cadre de son vélo, et disait qu’il s’entraînait. Des centaines de Juifs ont été sauvés. Il en parlait à peine : les bonnes actions, disait-il, se portent dans l’âme.']
      ] },
      jour: { dessin: 'fiole', pages: [
        ['1898 : le polonium', 'Le 18 juillet 1898, à Paris, Pierre et Marie Curie annoncent qu’ils ont trouvé une matière inconnue. Dans leur texte, un mot nouveau apparaît pour la première fois : « radio-actif ».'],
        ['Le nom d’un pays', 'Marie est née en Pologne, un pays effacé de la carte à cette époque. Elle propose d’appeler sa découverte le polonium, pour qu’on n’oublie pas son pays. Quelques mois plus tard, ce sera le radium.']
      ] },
      nature: { dessin: 'bernique', pages: [
        ['La bernique, bien accrochée', 'On l’appelle bernique, patelle, arapède ou chapeau chinois. Elle colle si fort au rocher qu’on n’arrive pas à la décoller ! Sa coquille épouse la pierre, et y laisse même une marque ronde.'],
        ['Elle rentre à la maison', 'Quand la mer la couvre, elle part brouter les algues. Avant que l’eau baisse, elle revient exactement à sa place ! Et ses dents, minuscules, sont plus solides que tout ce qu’on connaît dans la nature.']
      ] },
      culture: { dessin: 'bouteilleverte', pages: [
        ['Perrier, une bulle du Gard', 'À Vergèze, dans le Gard, une source fait des bulles toute seule. Un médecin, Louis Perrier, l’achète en 1898. Un riche Anglais, John Harmsworth, y croit tant qu’il la rachète, et garde le nom du docteur.'],
        ['Une drôle de bouteille', 'Il met l’eau dans une bouteille verte au ventre rond. On raconte qu’il a copié les massues avec lesquelles il faisait sa gymnastique. Et en Angleterre, il la vend comme le champagne des eaux ! Avec ou sans citron ?']
      ] },
      region: { dessin: 'maisongranit', pages: [
        ['Bretagne : Locronan', 'À Locronan, près de Quimper, on se croirait dans un film. Autour de la place, de belles maisons de granit. Autrefois, on tissait ici des voiles pour les bateaux de toute l’Europe, et le village était riche.'],
        ['Silence, on tourne !', 'Rien n’a changé, ou presque. Alors les cinéastes adorent ! « Tess », « Chouans ! » et « Un long dimanche de fiançailles » ont été filmés ici. Et chaque année en juillet, on marche en procession derrière saint Ronan.']
      ] }
    },
    '07-19': {
      femme: { dessin: 'microscope', pages: [
        ['La savante du placard', 'Rosalyn Yalow est née un 19 juillet, en 1921, à New York. Ses parents n’avaient pas pu faire d’études. Elle veut être physicienne. À l’université, elle est la seule femme parmi 400 professeurs et chercheurs !'],
        ['Du placard au Nobel', 'Dans un hôpital, on lui donne pour laboratoire un ancien placard à balais. Avec un collègue, elle y invente une façon de mesurer des traces infimes dans le sang. En 1977, elle reçoit le prix Nobel de médecine.']
      ] },
      homme: { dessin: 'danseuse', pages: [
        ['Degas et ses danseuses', 'Edgar Degas est né un 19 juillet, en 1834, à Paris. Ce peintre va à l’Opéra comme d’autres au marché. Il regarde les danseuses répéter, nouer un ruban, se frotter la cheville. Plus de la moitié de ses œuvres parlent d’elles.'],
        ['La petite danseuse', 'Vers 1880, il modèle une fillette de 14 ans en cire, avec de vrais cheveux et un vrai jupon de tissu. À l’époque, on n’avait jamais vu cela. Il aimait aussi les chevaux de course, saisis comme sur une photo.']
      ] },
      jour: { dessin: 'metro', pages: [
        ['1900 : le métro de Paris', 'Le 19 juillet 1900, à 13 heures, le métro de Paris accueille ses premiers voyageurs. La ligne 1 va de la porte de Vincennes à la porte Maillot. C’est l’année de la grande Exposition universelle.'],
        ['Des entrées comme des fleurs', 'Un ingénieur, Fulgence Bienvenüe, a mené le chantier. Hector Guimard a dessiné les entrées, avec leurs tiges de fer comme des plantes. Preniez-vous le métro en première, ou en seconde classe ?']
      ] },
      nature: { dessin: 'chardonneret', pages: [
        ['Le chardonneret', 'Un visage rouge vif, une aile noire barrée de jaune : on le croirait peint à la main. Son nom vient du chardon, dont il adore les graines. Pour les attraper, il se suspend la tête en bas, comme un acrobate.'],
        ['Un doux gazouillis', 'Son chant est si joli qu’on le gardait autrefois en cage. C’est fini : il est protégé, et chante en liberté. Au jardin, laissez monter quelques chardons. Il viendra peut-être avec toute sa bande, en gazouillant.']
      ] },
      culture: { dessin: 'visagesable', pages: [
        ['Aline', '« Et j’ai crié, crié… » En 1965, le jeune Christophe chante un visage dessiné sur le sable. On raconte qu’il a trouvé le prénom chez son dentiste : l’assistante s’appelait Aline !'],
        ['Deux fois un triomphe', 'Il l’aurait écrite chez sa grand-mère, à l’heure du déjeuner. Tout l’été, on ne chante qu’elle. En 1979, il la ressort, et c’est encore un succès ! Combien de petites filles s’appelèrent Aline après cela ?']
      ] },
      region: { dessin: 'plage', pages: [
        ['Deauville et ses planches', 'Au bord de la plage de Deauville, en Normandie, on marche sur un long chemin de bois depuis les années 1920. Il est fait d’un bois des tropiques, si solide qu’une planche dure environ 25 ans.'],
        ['Une cabine à son nom', 'Le long des planches, des centaines de cabines de bain. Sur leurs barrières, on lit des noms de stars : acteurs et cinéastes d’Amérique, invités au festival de septembre. On cherche son préféré en se promenant.']
      ] }
    },
    '07-20': {
      femme: { dessin: 'chapeaumelon', pages: [
        ['Diana Rigg, ou Emma Peel', 'Diana Rigg est née un 20 juillet, en 1938, en Angleterre. Petite, elle a vécu en Inde. En 1965, elle devient Emma Peel dans « Chapeau melon et bottes de cuir ». Élégante et drôle, elle met les bandits au tapis.'],
        ['Un nom bien trouvé', 'Les créateurs voulaient une héroïne qui plaise aux hommes : en anglais, « man appeal », ou « M. appeal ». Dites-le vite, cela fait Emma Peel ! Elle a aussi épousé James Bond, au cinéma, et joué au théâtre toute sa vie.']
      ] },
      homme: { dessin: 'sommet', pages: [
        ['Hillary sur l’Everest', 'Edmund Hillary est né un 20 juillet, en 1919, en Nouvelle-Zélande. Il élevait des abeilles avec son père. Le 29 mai 1953, avec le sherpa Tenzing Norgay, il arrive au sommet de l’Everest, le toit du monde.'],
        ['Des écoles pour merci', 'Là-haut, il prend Tenzing en photo, mais ne demande pas la sienne ! Ensuite, il aide les gens du Népal à bâtir des écoles et des hôpitaux. En Nouvelle-Zélande, son visage est sur les billets de cinq dollars.']
      ] },
      jour: { dessin: 'sondemars', pages: [
        ['1976 : bonjour, Mars', 'Le 20 juillet 1976, un robot américain se pose en douceur sur la planète Mars. Il s’appelle Viking 1. Quelques minutes plus tard, il envoie sa première photo. Et que montre-t-elle ? Son propre pied !'],
        ['Des cailloux rouges', 'C’était la toute première photo prise sur le sol de Mars. Bientôt arrive une image en couleurs : une plaine rouge, couverte de cailloux. Le robot a tenu bon, tout seul là-bas, pendant plus de six ans !']
      ] },
      nature: { dessin: 'voielactee', pages: [
        ['La Voie lactée', 'Par une nuit d’été sans lune, loin des lampes, levez les yeux. Cette longue traînée blanche, ce sont des milliards d’étoiles, si lointaines qu’elles se mélangent. Notre Soleil est l’une d’elles.'],
        ['Du lait renversé', 'Les Grecs disaient qu’une déesse, Héra, avait laissé tomber des gouttes de lait dans le ciel. En 1609, Galilée y pointe sa lunette et découvre les étoiles. Ailleurs, on l’appelle le chemin des oiseaux.']
      ] },
      culture: { dessin: 'tente', pages: [
        ['Les colonies de vacances', 'L’idée vient de Suisse. En 1876, un pasteur, Bion, emmène 68 enfants de la ville respirer l’air des montagnes. La France suit bientôt. En 1955, un million de petits Français partent en colo !'],
        ['La valise et le nom cousu', 'On cousait son nom sur chaque chaussette. Il y avait les dortoirs, les chants dans le car, le jeu de piste et la carte postale aux parents. Êtes-vous parti en colo ? Ou étiez-vous monitrice, ou moniteur ?']
      ] },
      region: { dessin: 'charavoile', pages: [
        ['Le Touquet, Paris-Plage', 'Alphonse Daloz possède ici des dunes, et y plante une forêt. En 1882, le patron du journal Le Figaro lui souffle un nom pour sa plage : Paris-Plage ! Les belles villas poussent entre les pins et la mer.'],
        ['Rouler avec le vent', 'La plage est si large et si plate qu’on y roule à la voile. Trois roues, un mât, et le vent fait le reste. Louis Blériot, l’aviateur, organisait déjà des courses de chars à voile sur cette côte, à Berck.']
      ] }
    },
    '07-21': {
      femme: { dessin: 'radio', pages: [
        ['Kay Starr', 'Kay Starr est née un 21 juillet, en 1922, en Oklahoma, en Amérique. On raconte que son premier public, ce furent les poules de sa mère : petite, elle leur chantait des chansons dans la basse-cour !'],
        ['La valse du rock', 'En 1952, « Wheel of Fortune », la roue de la fortune, arrive en tête des ventes en Amérique. Puis elle mélange deux danses dans « The Rock and Roll Waltz ». Une valse et du rock, sur le même disque !']
      ] },
      homme: { dessin: 'livre', pages: [
        ['Hemingway à Paris', 'Ernest Hemingway est né un 21 juillet, en 1899, en Amérique. Jeune journaliste, il s’installe à Paris en 1921. Il y retrouve d’autres écrivains, et y prépare ses premiers grands romans.'],
        ['Le vieil homme et la mer', 'Il adorait la pêche en mer, sur son bateau. En 1952, il raconte un vieux pêcheur, seul face à un poisson géant : c’est « Le Vieil Homme et la mer ». Deux ans plus tard, il reçoit le prix Nobel. L’avez-vous lu ?']
      ] },
      jour: { dessin: 'pasdelune', pages: [
        ['L’homme sur la Lune', 'Le 21 juillet 1969, à 3 h 56 du matin en France, Neil Armstrong pose le pied sur la Lune. « C’est un petit pas pour l’homme, un bond de géant pour l’humanité. » Le monde entier retient son souffle.'],
        ['Une nuit devant la télé', 'Buzz Aldrin le rejoint vingt minutes après. Ils rapportent plus de 20 kilos de pierres. Sur la Terre, des centaines de millions de gens regardent, parfois chez un voisin. Et vous, où étiez-vous cette nuit-là ?']
      ] },
      nature: { dessin: 'figue', pages: [
        ['La figue, fleur secrète', 'On n’a jamais vu fleurir un figuier. C’est normal : ses fleurs sont cachées à l’intérieur de la figue ! Elles sont toutes petites, serrées les unes contre les autres. Quand on la croque, c’est un vrai bouquet.'],
        ['Les figuiers du roi', 'Louis XIV en raffolait. Il avait, dit-on, fait planter 700 figuiers à Versailles. Selon la sorte, la figue est verte, violette ou presque noire. La préférez-vous fraîche, en confiture ou séchée, avec une noix ?']
      ] },
      culture: { dessin: 'frisbee', pages: [
        ['Le Frisbee, un moule volant', 'En 1937, un jeune Américain, Fred Morrison, joue avec Lucile à lancer un couvercle en fer. Puis un moule à gâteau. Sur la plage, un passant leur en offre 25 cents. Il tient son idée !'],
        ['D’une tarte à la plage', 'En 1957, son disque en plastique est vendu partout. Le nom vient d’une pâtisserie, Frisbie : les étudiants s’amusaient à lancer ses moules à tarte. Depuis, on y joue sur le sable, et les chiens adorent.']
      ] },
      region: { dessin: 'trainjaune', pages: [
        ['Pyrénées : le train jaune', 'Depuis 1910, un petit train jaune et rouge grimpe dans les Pyrénées. On le surnomme le Canari. Il roule sur 63 kilomètres, de pont en viaduc, et prend tout son temps : environ trois heures.'],
        ['La gare des nuages', 'Il s’arrête à Bolquère, la plus haute gare de France : 1 593 mètres. Il passe sur un pont suspendu, le seul du pays où roule encore un train. L’été, on ouvre des wagons sans toit. Tenez bien votre chapeau !']
      ] }
    },
    '07-22': {
      femme: { dessin: 'liberte', pages: [
        ['La voix de la Liberté', 'Emma Lazarus est née un 22 juillet, en 1849, à New York. Poète, elle aidait les familles qui arrivaient d’Europe. En 1883, on lui demande quelques vers pour payer le socle de la statue de la Liberté.'],
        ['Un poème retrouvé', 'La statue y parle : c’est une mère qui tend sa lampe à ceux qui n’ont rien. On l’oublie. Une admiratrice le retrouve en librairie. Depuis 1903, il est gravé sur une plaque, dans le socle, et l’Amérique le connaît.']
      ] },
      homme: { dessin: 'phare', pages: [
        ['Hopper, peintre du silence', 'Edward Hopper est né un 22 juillet, en 1882, près de New York. Il peint des phares, des maisons au soleil, des gens qui rêvent à la fenêtre. Jeune, il était venu trois fois à Paris.'],
        ['Un café, la nuit', 'En 1942, il peint un petit café encore ouvert dans la ville endormie. C’est l’un des tableaux les plus connus d’Amérique. La femme en rouge, c’est Jo, son épouse. Elle a posé pour presque tous ses personnages.']
      ] },
      jour: { dessin: 'tacot', pages: [
        ['1894 : la première course', 'Le 22 juillet 1894, un journal, Le Petit Journal, organise la première course de voitures. Il faut aller de Paris à Rouen : 126 kilomètres. Vingt et une voitures partent de la porte Maillot, à vapeur ou à essence.'],
        ['Une pause pour déjeuner', 'À Mantes, tout le monde s’arrête pour manger ! Le comte de Dion arrive le premier, à environ 19 kilomètres à l’heure. Mais son engin à vapeur demande un chauffeur. Le prix va donc à Panhard et à Peugeot.']
      ] },
      nature: { dessin: 'myrtille', pages: [
        ['La myrtille des bois', 'La vraie, la sauvage, est toute petite. Elle pousse à ras du sol, dans les bois de montagne. Sa chair est violette et parfumée. La grosse myrtille du marché est une cousine, blanche à l’intérieur.'],
        ['La langue bleue', 'On part avec un petit seau, on en cueille dix, on en mange neuf. Impossible de mentir : la langue est toute bleue ! Dans les Vosges, on en fait des tartes. Avec du sucre, ou un peu de crème ?']
      ] },
      culture: { dessin: 'capri', pages: [
        ['Capri, c’est fini', 'À l’été 1965, on n’entend qu’elle. Hervé Vilard n’a pas 19 ans. On raconte qu’il a vu une affiche de l’île de Capri dans le métro. Le titre lui vient tout seul : « Capri, c’est fini ».'],
        ['Un enfant devenu vedette', 'Il a grandi loin des siens, et un prêtre lui a fait aimer la musique et les livres. Sa première chanson se vend à des millions de disques. Il la chante en sept langues ! Avez-vous dansé un slow dessus ?']
      ] },
      region: { dessin: 'dinan', pages: [
        ['Dinan, derrière ses murs', 'En Bretagne, au-dessus de la Rance, Dinan est entourée de près de trois kilomètres de remparts. On se promène dessus, comme un guetteur. Il y a quatorze tours, et quatre belles portes.'],
        ['La rue qui grimpe', 'Entre la ville et le port, la rue du Jerzual monte, et elle monte bien ! De chaque côté, de vieilles maisons à colombages. Un été sur deux, on fait la fête en habits du Moyen Âge.']
      ] }
    },
    '07-23': {
      femme: { dessin: 'telescope', pages: [
        ['Vera Rubin et les galaxies', 'Vera Rubin est née un 23 juillet, en 1928, en Amérique. Fillette, elle regarde les étoiles depuis sa chambre. Avec son père, elle fabrique une lunette en carton. Elle sera astronome.'],
        ['L’invisible dans le ciel', 'Dans un grand observatoire, il n’y a pas de toilettes pour dames. Elle dessine une jupe sur la porte, et voilà ! Plus tard, elle montre que les galaxies contiennent une matière que l’on ne voit pas : la matière noire.']
      ] },
      homme: { dessin: 'feutre', pages: [
        ['Le père de Philip Marlowe', 'Raymond Chandler est né un 23 juillet, en 1888, à Chicago. Il travaille dans une compagnie de pétrole. À plus de 40 ans, il perd sa place. Alors il se met à écrire des histoires policières.'],
        ['Un détective honnête', 'Son premier roman, « Le Grand Sommeil », paraît en 1939. On y rencontre Philip Marlowe, dur en paroles, mais droit. Le cinéma s’en empare. Chandler a commencé à 50 ans : il n’est jamais trop tard !']
      ] },
      jour: { dessin: 'machineecrire', pages: [
        ['1829 : écrire à la machine', 'Le 23 juillet 1829, un Américain, William Burt, dépose l’idée d’une machine à écrire. C’est une boîte en bois, avec un levier que l’on tourne pour choisir chaque lettre. Il voulait gagner du temps.'],
        ['Plus lente que la plume', 'Hélas, elle était très lente ! En 1873, Christopher Sholes en crée une bien meilleure, avec presque le même clavier qu’aujourd’hui. Tac tac tac, ding ! Avez-vous appris à taper avec tous les doigts ?']
      ] },
      nature: { dessin: 'tortue', pages: [
        ['La tortue de mer', 'Une nuit, elle sort de l’eau et creuse un trou dans le sable, avec ses nageoires. Elle y pond une centaine d’œufs, les recouvre, et repart. Deux mois plus tard, les petits courent vers les vagues.'],
        ['Retour à la maison', 'Des dizaines d’années après, devenue grande, elle revient pondre sur la plage où elle est née, ou tout près. Pour se guider, elle sentirait l’aimant de la Terre. La plus grosse, la tortue luth, pèse 400 kilos !']
      ] },
      culture: { dessin: 'drivein', pages: [
        ['Le cinéma en voiture', 'En 1933, en Amérique, Richard Hollingshead a une idée. Dans son allée, il pose un projecteur sur le capot de sa voiture et tend un drap entre deux arbres. Il vient d’inventer le drive-in.'],
        ['Un film sous les étoiles', 'On payait 25 cents par personne, et on restait assis chez soi, dans sa voiture ! À la fin des années 1950, il y en avait plus de 4 000 en Amérique. Pratique pour les bébés… et pour les amoureux.']
      ] },
      region: { dessin: 'vachette', pages: [
        ['Aubrac, le grand plateau', 'Entre Aveyron, Lozère et Cantal, l’Aubrac est un océan d’herbe. Fin mai, les vaches y montent pour l’été, décorées de fleurs. Elles ont de belles cornes, et les yeux cernés de noir, comme maquillés.'],
        ['Un ruban de fromage', 'Dans les burons, de petites maisons de pierre, on faisait le fromage. On sert ici l’aligot : une purée mêlée de tome fraîche, qui file en longs rubans. Et à Laguiole, on fabrique le célèbre couteau de poche.']
      ] }
    },
    '07-24': {
      femme: { dessin: 'etoile', pages: [
        ['Lynda Carter, l’héroïne', 'L’actrice américaine Lynda Carter est née un 24 juillet, en 1951. Elle a été Wonder Woman à la télévision, de 1975 à 1979. On raconte qu’elle n’avait que 25 dollars en banque le jour où elle a obtenu le rôle !'],
        ['Elle tournait, et hop !', 'Pour se changer en héroïne, elle tournait sur elle-même. L’idée vient d’elle : l’équipe ne savait pas comment montrer la métamorphose, et cette ancienne danseuse a proposé une pirouette. Vous en souvenez-vous ?']
      ] },
      homme: { dessin: 'epee', pages: [
        ['Alexandre Dumas, conteur', 'L’écrivain Alexandre Dumas est né un 24 juillet, en 1802, à Villers-Cotterêts, dans l’Aisne. En 1844, il publie Les Trois Mousquetaires. On raconte que l’histoire, parue en feuilleton, a fait bondir les ventes du journal !'],
        ['Son château de roman', 'Devenu célèbre, il se fait construire près de Paris le château de Monte-Cristo, du nom d’un de ses héros. Dans le parc, un petit château d’If lui sert de bureau. Il donne de grandes fêtes, et fait lui-même la cuisine.']
      ] },
      jour: { dessin: 'citeinca', pages: [
        ['Une cité dans les nuages', 'Le 24 juillet 1911, au Pérou, l’explorateur américain Hiram Bingham grimpe une montagne des Andes avec un paysan du pays. Là-haut, un jeune garçon le guide. Et soudain, des murs de pierre : c’est Machu Picchu.'],
        ['Des pierres bien taillées', 'Les Incas avaient bâti là des terrasses et des murs aux pierres parfaitement ajustées. Les gens du pays, eux, n’avaient pas oublié la cité : des paysans y cultivaient leurs champs. Aujourd’hui, on y vient du monde entier.']
      ] },
      nature: { dessin: 'menthe', pages: [
        ['La menthe, froide ou pas ?', 'Croquez une feuille de menthe : votre bouche semble plus froide. Pourtant, sa température ne baisse pas ! Le menthol trompe les nerfs qui sentent le froid. Le piment fait l’inverse : il donne l’impression de brûler.'],
        ['La nymphe devenue plante', 'On raconte que la menthe doit son nom à une nymphe de la Grèce antique, transformée en plante. Aujourd’hui, on la retrouve partout : dans le taboulé, les bonbons et le dentifrice. L’aimez-vous plutôt en sirop ou en tisane ?']
      ] },
      culture: { dessin: 'kway', pages: [
        ['Le K-Way, né d’une averse', 'Paris, 1965. À la terrasse du Café de la Paix, Léon-Claude Duhamel regarde les passants surpris par la pluie. Il imagine alors un coupe-vent très léger, qui se plie dans une pochette et s’attache autour de la taille.'],
        ['Un nom à l’américaine', 'Il l’appelle d’abord « En-cas », comme en cas de pluie. L’année suivante, il devient K-Way : cela sonne américain ! Il s’en vend 250 000 dès 1966, puis des millions. De quelle couleur était le vôtre ?']
      ] },
      region: { dessin: 'melon', pages: [
        ['Le melon de Cavaillon', 'En Provence, Cavaillon est la ville du melon. Elle a eu un admirateur célèbre : Alexandre Dumas, l’auteur des Trois Mousquetaires. Dans les années 1860, la bibliothèque de la ville lui demande quelques-uns de ses romans.'],
        ['Livres contre melons', 'Dumas offre bien plus : toute son œuvre, au moins 400 volumes ! En échange, il demande douze melons par an, toute sa vie. La ville accepte aussitôt. Et vous, le melon, vous le préférez nature ou avec du jambon ?']
      ] }
    },
    '07-25': {
      femme: { dessin: 'adn', pages: [
        ['Rosalind Franklin', 'La chimiste anglaise Rosalind Franklin est née un 25 juillet, en 1920. Enfant, elle brillait déjà en maths et en sciences. Elle a travaillé plusieurs années à Paris, où elle a appris à étudier la matière avec des rayons X.'],
        ['La photo de l’ADN', 'De retour à Londres, son équipe obtient une image de l’ADN, qui porte notre hérédité. On y devine sa forme, comme un escalier en spirale. Cette photo a aidé à résoudre l’une des plus belles énigmes de la science.']
      ] },
      homme: { dessin: 'sherif', pages: [
        ['Walter Brennan', 'L’acteur américain Walter Brennan est né un 25 juillet, en 1894. C’est le vieux grognon au grand cœur des westerns. Dans Rio Bravo, il est Stumpy, l’adjoint bougon de John Wayne. Vous souvenez-vous de lui ?'],
        ['Trois Oscars en cinq ans', 'Pour les films de 1936, de 1938 et de 1940, il reçoit l’Oscar du meilleur second rôle : trois fois le même prix ! Plus tard, il devient une vedette de la télévision. À plus de 60 ans, il y joue un grand-père de la campagne.']
      ] },
      jour: { dessin: 'berceau', pages: [
        ['Bienvenue, Louise !', 'Le 25 juillet 1978, en Angleterre, naît Louise Brown, une petite fille de 2,6 kilos. C’est le premier bébé au monde dont la vie a commencé dans un laboratoire, avant de grandir dans le ventre de sa maman.'],
        ['Son autre prénom : Joy', 'Joy veut dire « joie », et c’est bien choisi ! Grâce aux travaux de Robert Edwards et de Patrick Steptoe, des millions de bébés sont nés ainsi depuis. Louise, elle, a grandi et elle est devenue maman à son tour.']
      ] },
      nature: { dessin: 'tomate', pages: [
        ['La tomate, une voyageuse', 'La tomate vient d’Amérique. Arrivée en Europe au XVIe siècle, elle a d’abord inquiété : on croyait qu’il ne fallait pas la manger ! Pendant longtemps, on l’a surtout cultivée pour décorer les jardins.'],
        ['Fruit ou légume ?', 'Pour le botaniste, la tomate est un fruit, puisqu’elle porte des graines. Pour le cuisinier, c’est un légume. Tout le monde a raison ! En salade, farcie ou en sauce : comment la préférez-vous ?']
      ] },
      culture: { dessin: 'optimist', pages: [
        ['L’Optimist, petit voilier', 'En 1947, en Floride, un club cherche un bateau à voile pour les enfants, simple et pas cher. Le constructeur Clark Mills en dessine un qui tient dans deux planches de contreplaqué. C’est l’Optimist, long d’à peine 2,40 mètres.'],
        ['Le nom d’un club', 'Le club s’appelait Optimist, et le voilier a gardé ce nom plein d’espoir. Aujourd’hui, des enfants du monde entier apprennent la voile sur cette coquille de noix. En avez-vous vu passer, en file, au bord de la mer ?']
      ] },
      region: { dessin: 'ilepins', pages: [
        ['Porquerolles en cadeau', 'En 1912, François Fournier, qui a fait fortune au Mexique, achète l’île de Porquerolles, dans le Var. On raconte qu’il l’a offerte à sa femme pendant leur voyage de noces, en lui demandant : « La veux-tu ? »'],
        ['Des vignes et des plages', 'La famille y a développé les cultures, et la vigne pousse encore sur l’île. Un parc national la protège. On y trouve la plage d’Argent et la plage Notre-Dame. Et vous, si l’on vous offrait une île, laquelle serait-ce ?']
      ] }
    },
    '07-26': {
      femme: { dessin: 'couronne', pages: [
        ['Helen Mirren, l’actrice', 'L’actrice anglaise Helen Mirren est née un 26 juillet, en 1945, à Londres. Son vrai nom est russe : Mironoff. Sa famille paternelle venait de Russie, et on y a conduit un taxi londonien pour gagner sa vie !'],
        ['Reine au cinéma', 'En 2006, elle joue la reine Elizabeth II dans le film The Queen. Ce rôle lui vaut l’Oscar de la meilleure actrice. On raconte que l’envie de jouer lui est venue à 13 ans, devant une pièce de Shakespeare montée à l’école.']
      ] },
      homme: { dessin: 'disque', pages: [
        ['Mick Jagger, le chanteur', 'Mick Jagger, le chanteur des Rolling Stones, est né un 26 juillet, en 1943, à Dartford, en Angleterre. Il était à l’école primaire avec un certain Keith Richards. Puis chacun est parti de son côté.'],
        ['Des disques sous le bras', 'En 1961, ils se croisent sur un quai de gare. Mick porte des disques sous le bras, et Keith les remarque. Ils parlent musique, et bientôt naissent les Rolling Stones ! Une plaque rappelle la rencontre à la gare.']
      ] },
      jour: { dessin: 'globe', pages: [
        ['Une langue pour tous', 'Le 26 juillet 1887, à Varsovie, paraît un petit livre signé « Docteur Esperanto », c’est-à-dire « celui qui espère ». L’auteur, Louis-Lazare Zamenhof, propose une langue facile, commune à tous les peuples.'],
        ['Seize règles seulement', 'Toute la grammaire tient en seize règles, avec un dictionnaire d’environ 900 mots. Très vite, des curieux l’apprennent dans toute l’Europe. Et le surnom de l’auteur est devenu le nom de la langue : l’espéranto !']
      ] },
      nature: { dessin: 'olivier', pages: [
        ['L’olivier, le doyen', 'À Roquebrune-Cap-Martin, près de Menton, un olivier aurait plus de 2 000 ans ! On dit que c’est l’un des plus vieux arbres de France. Il est classé « arbre remarquable », et chacun peut aller le saluer.'],
        ['Verte ou noire ?', 'L’olive verte et l’olive noire viennent du même arbre ! La verte est cueillie plus tôt, avant d’être mûre. La noire a mûri tranquillement sur la branche. Et vous, à l’apéritif, laquelle choisissez-vous ?']
      ] },
      culture: { dessin: 'saxophone', pages: [
        ['Petite Fleur, de Bechet', 'En 1952, Sidney Bechet enregistre un air très doux, Petite Fleur. Ce musicien de La Nouvelle-Orléans joue de la clarinette et du saxophone. Il s’est installé en France, où le public l’adore. L’air vous revient-il ?'],
        ['La France pour scène', 'En 1949, Bechet triomphe à Paris. Peu après, il s’installe chez nous pour de bon. Il fait danser la jeunesse avec Les Oignons et Dans les rues d’Antibes. Y avez-vous dansé, vous aussi ?']
      ] },
      region: { dessin: 'ail', pages: [
        ['L’ail rose de Lautrec', 'On raconte qu’un marchand s’arrêta un jour dans une auberge de Lautrec, dans le Tarn. Comme il n’avait pas d’argent, il paya son repas avec de jolies gousses roses. L’aubergiste les planta… et l’ail rose était né !'],
        ['Une fête au mois d’août', 'Cet ail se vend en grappe, que l’on appelle une manouille. Chaque année, début août, le village lui fait une fête. Et la soupe à l’ail rose est la spécialité du coin. En mettez-vous dans le gigot ou dans la salade ?']
      ] }
    },
    '07-27': {
      femme: { dessin: 'danseuse', pages: [
        ['Pina Bausch et la danse', 'La chorégraphe allemande Pina Bausch est née un 27 juillet, en 1940, à Solingen. Ses parents tenaient un restaurant. Petite fille, elle y observait les clients, et elle aimait déjà danser pour eux.'],
        ['Des œillets sur la scène', 'Elle a inventé une danse proche du théâtre. Pour un spectacle, elle couvre la scène d’œillets. En l’an 2000, elle en reprend un autre avec des hommes et des femmes de plus de 65 ans. Danser n’a pas d’âge !']
      ] },
      homme: { dessin: 'fleur', pages: [
        ['Alexandre Dumas fils', 'L’écrivain Alexandre Dumas fils est né un 27 juillet, en 1824, à Paris. Son père, qui porte le même nom, a écrit Les Trois Mousquetaires. En 1848, le fils trouve son propre succès : un roman, La Dame aux camélias.'],
        ['Des camélias à l’opéra', 'Le roman devient une pièce de théâtre en 1852. L’année suivante, le compositeur italien Verdi en tire un opéra, La Traviata. On le chante encore dans le monde entier. Aimez-vous l’opéra ?']
      ] },
      jour: { dessin: 'carotte', pages: [
        ['Quoi de neuf, docteur ?', 'Le 27 juillet 1940, un lapin malin fait ses débuts dans un dessin animé américain de Tex Avery. C’est Bugs Bunny ! Sa phrase préférée, « Quoi de neuf, docteur ? », va faire rire plusieurs générations.'],
        ['La voix du lapin', 'Sa voix américaine était celle de l’acteur Mel Blanc. On raconte qu’il croquait de vraies carottes pendant les enregistrements ! Et vous, quel personnage de dessin animé vous faisait rire ?']
      ] },
      nature: { dessin: 'sauterelle', pages: [
        ['Sauterelle ou criquet ?', 'Pour les reconnaître, regardez les antennes. Celles de la sauterelle sont longues et fines, parfois plus longues que son corps. Celles du criquet sont courtes et épaisses. Un secret à confier à vos petits-enfants !'],
        ['Des oreilles aux genoux', 'La grande sauterelle verte entend avec ses pattes de devant : ses oreilles sont juste sous les genoux ! Le mâle chante en frottant ses ailes, surtout le soir. Au jardin, elle aide aussi en mangeant des larves.']
      ] },
      culture: { dessin: 'scooter', pages: [
        ['Vacances romaines', 'En 1953, Audrey Hepburn joue une princesse qui s’échappe pour découvrir Rome en liberté. Elle rencontre un journaliste, Gregory Peck, et les voilà en scooter dans les rues. Avez-vous vu ce film au cinéma ?'],
        ['La main dans la bouche', 'Devant la Bouche de la Vérité, une grande tête de pierre, Gregory Peck fait semblant d’avoir perdu sa main. On raconte qu’il n’avait pas prévenu Audrey : son cri est un vrai cri ! Elle a reçu l’Oscar pour ce rôle.']
      ] },
      region: { dessin: 'creach', pages: [
        ['Ouessant, l’île aux phares', 'Au large du Finistère, Ouessant est tout à l’ouest de la France. Le phare du Créac’h, rayé noir et blanc, est l’un des plus puissants du monde. Autrefois, les hommes naviguaient et les femmes menaient l’île.'],
        ['Des moutons de poche', 'Le mouton d’Ouessant est le plus petit de France : moins de 50 centimètres au garrot ! L’île abrite aussi une abeille noire devenue rare. Et dans les vieilles maisons, les meubles sont faits de bois rejeté par la mer.']
      ] }
    },
    '07-28': {
      femme: { dessin: 'lapin', pages: [
        ['Beatrix Potter et le lapin', 'L’Anglaise Beatrix Potter, auteure et dessinatrice, est née un 28 juillet, en 1866. En 1893, pour égayer un petit garçon malade, elle lui envoie une lettre illustrée. C’est l’histoire de Pierre Lapin !'],
        ['L’amie des moutons', 'Des éditeurs refusent son livre. Elle le fait imprimer elle-même, et c’est le succès ! Elle achète alors une ferme, où elle élève des moutons. Elle a légué ses terres pour que le paysage reste aussi beau.']
      ] },
      homme: { dessin: 'cinema', pages: [
        ['Joe E. Brown, grand sourire', 'L’acteur comique américain Joe E. Brown est né un 28 juillet. Vers dix ans, il était déjà acrobate dans un cirque ! Vous l’avez peut-être vu dans Certains l’aiment chaud, avec Marilyn Monroe.'],
        ['Nul n’est parfait !', 'Dans ce film de 1959, il joue un millionnaire amoureux d’un musicien déguisé en femme. Quand celui-ci avoue enfin qu’il est un homme, il répond, ravi, que personne n’est parfait. C’est la dernière réplique du film !']
      ] },
      jour: { dessin: 'hommefusee', pages: [
        ['L’homme-fusée des Jeux', 'Le 28 juillet 1984, les Jeux olympiques s’ouvrent à Los Angeles. Soudain, un homme s’envole dans le stade avec une fusée sur le dos ! C’est le pilote Bill Suitor. Il traverse le stade, puis se pose sur la piste.'],
        ['84 pianos d’un coup', 'Le stade n’est pas au bout de ses surprises : 84 pianos à queue se mettent à jouer ensemble ! Puis chaque spectateur lève un carton, et les gradins dessinent les drapeaux du monde. L’avez-vous vu à la télévision ?']
      ] },
      nature: { dessin: 'bruyere', pages: [
        ['La bruyère se réveille', 'À la fin de l’été, les landes deviennent roses et violettes : c’est la bruyère. Son nom savant, Calluna, vient d’un mot grec qui veut dire « embellir ». Un joli nom pour une petite plante qui se contente de peu !'],
        ['Un miel au goût de caramel', 'Quand les autres fleurs se font rares, les abeilles sont ravies de la trouver. Elles en font un miel épais, presque une gelée, au goût de caramel. Et vous, êtes-vous plutôt miel de bruyère ou miel d’acacia ?']
      ] },
      culture: { dessin: 'trampoline', pages: [
        ['Les clubs de plage', 'En 1935, Le Journal de Mickey a moins d’un an. Il a une idée : ouvrir un club pour les enfants, au bord de la mer. Au programme : du sport, des jeux et des concours. Y avez-vous joué, ou inscrit vos enfants ?'],
        ['Toujours en pleine forme', 'Ces clubs existent encore ! Il y en a près de 90 sur les plages de France, et des centaines de milliers d’enfants y passent chaque été. On y saute, on y nage… et les parents lisent tranquilles sous le parasol.']
      ] },
      region: { dessin: 'tropezienne', pages: [
        ['La tarte tropézienne', 'Dans les années 1950, Alexandre Micka, pâtissier d’origine polonaise, s’installe à Saint-Tropez. Il y vend une brioche ronde, fourrée de crème. On raconte que la recette lui venait de sa grand-mère.'],
        ['Baptisée par Bardot', 'En 1955, une équipe de cinéma tourne dans le village et se régale. Brigitte Bardot conseille au pâtissier de donner un nom à son gâteau. Ce sera la tarte tropézienne ! Y avez-vous déjà goûté ?']
      ] }
    },
    '07-29': {
      femme: { dessin: 'courrier', pages: [
        ['Clara Bow, la moderne', 'L’actrice américaine Clara Bow est née un 29 juillet, en 1905, à Brooklyn. En 1921, elle gagne le concours d’un magazine, et le cinéma muet lui ouvre ses portes. Elle va devenir l’une de ses plus grandes vedettes.'],
        ['Elle avait ce petit truc', 'En 1927, elle joue une vendeuse dans le film It, « ça » en français : ce charme qu’on ne sait pas expliquer. On l’appelle alors la « It girl ». On raconte qu’elle a reçu 45 000 lettres en un seul mois !']
      ] },
      homme: { dessin: 'guitare', pages: [
        ['Mikis Theodorakis', 'Le compositeur grec Mikis Theodorakis est né un 29 juillet, en 1925, sur l’île de Chios. En 1964, il écrit la musique du film Zorba le Grec. Son air le plus célèbre fait aussitôt penser à la Grèce et au soleil.'],
        ['Une danse de cinéma', 'La danse de Zorba, le sirtaki, semble très ancienne. Elle est pourtant née avec le film ! On raconte que l’acteur Anthony Quinn, blessé au pied, glissait ses pas au lieu de sauter. L’avez-vous déjà dansée ?']
      ] },
      jour: { dessin: 'arc', pages: [
        ['L’Arc de Triomphe est fini', 'Le 29 juillet 1836, à Paris, on inaugure l’Arc de Triomphe. Napoléon l’avait voulu trente ans plus tôt ! Haut de 50 mètres, il domine les Champs-Élysées. Êtes-vous déjà monté là-haut pour admirer Paris ?'],
        ['Un arc en toile peinte', 'On raconte qu’en 1810, pour l’entrée de Napoléon et de sa jeune épouse Marie-Louise, l’arc était loin d’être prêt. On en fabriqua un faux, grandeur nature, en bois et en toile peinte. Les mariés passèrent dessous !']
      ] },
      nature: { dessin: 'bigorneau', pages: [
        ['Le bigorneau et sa porte', 'Ce petit escargot de mer broute les algues sur les rochers. Quand la mer se retire, il rentre dans sa coquille et ferme la porte avec un petit couvercle, l’opercule. Il attend ainsi le retour de l’eau.'],
        ['À table, avec une épingle', 'Le bigorneau mesure environ 3 centimètres. On le ramasse à marée basse, puis on le déguste en le tirant de sa coquille avec une épingle. Un peu de pain, du beurre salé… En avez-vous déjà ramassé ?']
      ] },
      culture: { dessin: 'trainbleu', pages: [
        ['Le Train Bleu', 'Dans les années 1920, un train de nuit très élégant file vers la Côte d’Azur. Ses wagons-lits bleu foncé, bordés d’or, lui donnent son surnom. On s’endort dans le nord, on se réveille au soleil !'],
        ['Des voyageurs célèbres', 'Coco Chanel et Winston Churchill l’ont pris. Agatha Christie y a imaginé une enquête, et l’on a même créé un ballet à son nom ! À Paris, un beau restaurant de la gare de Lyon s’appelle encore Le Train Bleu.']
      ] },
      region: { dessin: 'langouste', pages: [
        ['Camaret et sa tour', 'Au bout de la Bretagne, à Camaret-sur-Mer, une tour couleur ocre veille sur le port : c’est la Tour dorée. Elle a été construite par Vauban, au temps de Louis XIV. Elle est inscrite au patrimoine mondial de l’Unesco.'],
        ['Le port de la langouste', 'Camaret a d’abord vécu de la sardine, puis de la langouste. Près de la tour, une petite chapelle est décorée de maquettes de bateaux, offertes par des marins reconnaissants. Et vous, aimez-vous les fruits de mer ?']
      ] }
    },
    '07-30': {
      femme: { dessin: 'plume', pages: [
        ['Emily Brontë, romancière', 'L’Anglaise Emily Brontë est née un 30 juillet, en 1818, dans le Yorkshire. Enfant, elle invente des mondes imaginaires avec ses sœurs. En 1847, elle publie son seul roman, Les Hauts de Hurlevent.'],
        ['Un faux nom et du pain', 'Elle signe d’un autre nom, Ellis Bell, et son livre est devenu un classique. Elle aimait la lande et son gros chien, Keeper. On raconte qu’elle apprenait l’allemand tout en pétrissant le pain de la famille !']
      ] },
      homme: { dessin: 'montre', pages: [
        ['Henry Ford, bricoleur', 'L’Américain Henry Ford, le constructeur de voitures, est né un 30 juillet, en 1863, à la campagne. On raconte qu’enfant, il démonta sa montre et sut la remonter. Les voisins lui apportèrent bientôt les leurs !'],
        ['Quatre roues de vélo', 'En 1896, sa première voiture roule sur quatre roues de vélo. Douze ans plus tard, il lance la Ford T, simple et solide, bientôt fabriquée à la chaîne. Et vous, quelle a été votre première voiture ?']
      ] },
      jour: { dessin: 'manchot', pages: [
        ['Des livres à six pence', 'Le 30 juillet 1935, en Angleterre, paraissent les premiers livres Penguin, à six pence seulement. On raconte que l’éditeur Allen Lane en eut l’idée dans une gare : il ne trouvait rien de bon à lire pour son voyage !'],
        ['Le manchot du zoo', 'Penguin veut dire « manchot » en anglais. On raconte qu’un employé fut envoyé au zoo de Londres, carnet en main, pour en dessiner un ! Et vous, aimez-vous lire en voyage ? Plutôt un roman ou un policier ?']
      ] },
      nature: { dessin: 'grandelephant', pages: [
        ['L’éléphant et sa trompe', 'Avec sa trompe, l’éléphant sent, touche et attrape. Il y aspire aussi plusieurs litres d’eau, puis les verse dans sa bouche. Il ne boit donc pas par le nez, contrairement à ce que l’on croit souvent !'],
        ['Grand-mère ouvre la route', 'Chez les éléphants, c’est une femelle d’expérience qui guide la famille. On dit que sa mémoire l’aide à retrouver les points d’eau. Et la maman est patiente : elle attend son petit pendant environ 22 mois !']
      ] },
      culture: { dessin: 'livre', pages: [
        ['Le livre dans la poche', 'En 1953 naît Le Livre de Poche. Le premier titre est un roman de Pierre Benoit, Koenigsmark, vendu deux francs. On raconte que l’éditeur eut l’idée en voyant un soldat glisser un livre dans sa poche.'],
        ['Il en a vu, des couleurs', 'Avec sa couverture illustrée et ses tranches colorées, il ne ressemble pas aux livres sérieux. Mais il plaît à tous : il s’en est vendu plus d’un milliard ! En avez-vous encore, un peu jaunis, dans votre bibliothèque ?']
      ] },
      region: { dessin: 'dolder', pages: [
        ['Riquewihr et le Dolder', 'En Alsace, près de Colmar, le village de Riquewihr a gardé ses maisons à colombages. Il est protégé par le Dolder, une tour de guet de 25 mètres. Elle date du XIIIe siècle, comme les premiers remparts.'],
        ['Le village du riesling', 'Riquewihr doit sa fortune au vin, et son riesling est renommé. Le village compte parmi les plus beaux de France. Un petit musée y est consacré à Hansi, le célèbre dessinateur alsacien. L’avez-vous visité ?']
      ] }
    },
    '07-31': {
      femme: { dessin: 'chouette', pages: [
        ['J. K. Rowling, conteuse', 'L’Anglaise J. K. Rowling, qui a écrit Harry Potter, est née un 31 juillet, en 1965. Enfant, elle inventait déjà des histoires. Son idée la plus célèbre lui est venue dans un train en retard, entre Manchester et Londres !'],
        ['Douze fois non', 'Il lui a fallu des années pour écrire l’histoire de son petit sorcier. On raconte que douze éditeurs l’ont refusée, avant le bon ! Depuis, on la lit dans le monde entier. Vos petits-enfants la connaissent-ils ?']
      ] },
      homme: { dessin: 'piano', pages: [
        ['Louis de Funès au piano', 'Louis de Funès est né un 31 juillet, en 1914, à Courbevoie. Avant d’être l’acteur comique que tout le monde aime, il a fait bien des métiers. Il a surtout été pianiste de bar, à Paris, des nuits entières.'],
        ['Des roses pour se reposer', 'En 1966, La Grande Vadrouille, avec Bourvil, attire plus de 17 millions de spectateurs. Mais loin des caméras, il aimait le calme de son jardin et soignait ses roses. Quel est votre film préféré avec lui ?']
      ] },
      jour: { dessin: 'piolet', pages: [
        ['Au sommet du K2', 'Le 31 juillet 1954, deux Italiens, Achille Compagnoni et Lino Lacedelli, arrivent en haut du K2, à 8 611 mètres. C’est le deuxième plus haut sommet du monde. Personne n’y était encore monté !'],
        ['Au soleil couchant', 'Il est environ six heures du soir quand ils touchent au but, au soleil couchant. Toute une équipe les a aidés, avec des centaines de porteurs. On raconte que leurs noms restèrent secrets pendant des semaines !']
      ] },
      nature: { dessin: 'pinparasol', pages: [
        ['Le pin parasol', 'Au bord de la Méditerranée, on dirait une grande ombrelle verte, ouverte pour l’été. Jeune, ce pin est pourtant rond comme une boule ! C’est avec les années qu’il s’étale en parasol et offre son ombre.'],
        ['Des pignons à croquer', 'Ses grosses pommes de pin cachent des graines délicieuses, les pignons. Il faut être patient : elles mettent environ trois ans à mûrir ! On les croque en salade ou en gâteau. En avez-vous ramassé, enfant ?']
      ] },
      culture: { dessin: 'minigolf', pages: [
        ['Le minigolf est suisse', 'En 1954, à Ascona, en Suisse, ouvre un drôle de parcours : des pistes en béton, toutes aux mêmes mesures. Un paysagiste de Genève, Paul Bongni, les a mises au point. Le minigolf moderne est né !'],
        ['Les dames d’abord', 'Bien avant lui, en Écosse, des dames de Saint Andrews voulaient jouer au golf, elles aussi. En 1867, elles eurent leur club et leur petit parcours rien qu’à elles. Et vous, au minigolf, visiez-vous bien ?']
      ] },
      region: { dessin: 'aiguilles', pages: [
        ['Belle-Île et Sarah', 'En 1894, la grande comédienne Sarah Bernhardt découvre Belle-Île-en-Mer, en Bretagne. Elle y achète un fortin abandonné, face au large. Elle y passera de nombreux étés, loin du bruit de Paris.'],
        ['Les rochers de Monet', 'Avant elle, en 1886, le peintre Claude Monet avait posé là son chevalet. Il a peint plusieurs fois les aiguilles de Port-Coton, de hauts rochers battus par les vagues. Aimeriez-vous les voir, un jour de grand vent ?']
      ] }
    }
  }
};
