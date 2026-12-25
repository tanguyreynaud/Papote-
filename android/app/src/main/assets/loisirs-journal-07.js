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
    falaise: '<path d="M0 96V16h60c12 10 10 30 18 40s16 18 22 40z" fill="#d6c7a1"/><path d="M14 40h16v20H14zM34 34h18v26H34z" fill="#fff7ed"/><path d="M11 41 22 28l11 13zM31 35 43 20l12 15z" fill="#b45309"/><path d="M24 72h14v18H24zM46 70h16v20H46z" fill="#fff7ed"/><path d="M21 73l10-10 10 10zM43 71l11-11 11 11z" fill="#b45309"/><path d="M19 48h5v6h-5zM41 42h5v8h-5zM29 78h4v6h-4zM52 76h4v7h-4z" fill="#7c4a1e"/><path d="M12 16V6M6 10h12" stroke="#7c4a1e" stroke-width="3"/>'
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
        ['L’hippocampe, papa poisson', 'Une tête de cheval, une queue de singe : l’hippocampe est pourtant un poisson. Chez lui, c’est le père qui porte les petits ! La mère dépose ses œufs dans la poche qu’il a sur le ventre, et il les garde.'],
        ['Un danseur accroché', 'Avant cela, les deux amoureux dansent longtemps, en imitant leurs gestes. Il nage debout, tout doucement, et s’accroche aux herbes avec sa queue pour ne pas être emporté. On en trouve dans le bassin d’Arcachon.']
      ] },
      culture: { dessin: 'theatre', pages: [
        ['Avignon, théâtre sous le ciel', 'En 1947, Jean Vilar monte trois pièces à Avignon, dont une dans la grande cour du palais des Papes, à la belle étoile. L’année suivante, on choisit le mois de juillet. Le Festival d’Avignon est né.'],
        ['Gérard Philipe arrive', 'En 1951, Gérard Philipe rejoint la troupe. Il est la plus grande vedette du moment, et le public accourt, des jeunes surtout. Depuis, chaque été, toute la ville devient un théâtre, jusque dans les rues et les cours.']
      ] },
      region: { dessin: 'falaise', pages: [
        ['Lot : Rocamadour', 'À Rocamadour, les maisons, les chapelles et le château s’accrochent à la falaise, les uns au-dessus des autres. Pour monter au sanctuaire, il faut gravir plus de 200 marches. Des pèlerins le faisaient à genoux.'],
        ['L’épée dans le rocher', 'Levez la tête : une vieille épée est plantée dans la roche. La légende dit que c’est Durandal, l’épée de Roland, le neveu de Charlemagne, et qu’elle a volé jusqu’ici. Un petit fromage de chèvre porte le nom du village.']
      ] }
    }
  }
};
