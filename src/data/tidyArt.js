// 🧹 싹 정리 단어 퍼즐 — 그림(인라인 SVG) 모음 · 외부 이미지 요청 0 · ₩0 · 오프라인 OK
// · TIDY_BG   : 방마다의 배경 장면 11장 (kitchen · store · travel · school · market · hospital · home · cafe · transit · feel · verbs) — 360×430
// · TIDY_ICON : 상자(분류) 아이콘 33개 + 물건 카드 240개 + 동사 카드 43개 + 반짝이 1개
// (말문 월드·영고학원 3D 같은 그림 파일 — 그림은 언어와 무관)
export const TIDY_BG = {
  kitchen: `<svg viewBox="0 0 360 430" width="360" height="430" aria-hidden="true">
  <defs>
    <linearGradient id="tdkbWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF4DE"/><stop offset="1" stop-color="#F9E4C3"/></linearGradient>
    <pattern id="tdkbTile" width="40" height="34" patternUnits="userSpaceOnUse"><path d="M40 0H0V34" fill="none" stroke="#F0D9B5" stroke-width="1.6"/></pattern>
    <linearGradient id="tdkbSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#A6DDF3"/><stop offset="1" stop-color="#E9F8FD"/></linearGradient>
    <linearGradient id="tdkbFloor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#EAC08A"/><stop offset="1" stop-color="#DFAE6E"/></linearGradient>
    <linearGradient id="tdkbIsland" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FCE7C2"/><stop offset="1" stop-color="#F3D29E"/></linearGradient>
    <linearGradient id="tdkbShelf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F6D7A4"/><stop offset="1" stop-color="#E4B67A"/></linearGradient>
  </defs>
  <!-- wall + tiles -->
  <rect width="360" height="256" fill="url(#tdkbWall)"/>
  <rect width="360" height="254" fill="url(#tdkbTile)"/>
  <!-- window -->
  <rect x="112" y="4" width="136" height="82" rx="12" fill="#FFFDF8" stroke="#E7CDA3" stroke-width="3"/>
  <rect x="119" y="11" width="122" height="68" rx="8" fill="url(#tdkbSky)"/>
  <circle cx="216" cy="29" r="10" fill="#FFE27A"/>
  <ellipse cx="146" cy="32" rx="15" ry="5.5" fill="#fff" opacity=".9"/><ellipse cx="159" cy="29" rx="10" ry="4.5" fill="#fff" opacity=".9"/>
  <ellipse cx="190" cy="44" rx="12" ry="4.5" fill="#fff" opacity=".8"/>
  <path d="M119 72 C138 56 158 66 174 61 C194 54 220 65 241 59 L241 79 L119 79 Z" fill="#B4DFA2"/>
  <path d="M119 79 C144 70 164 76 188 73 C210 70 230 76 241 73 L241 79 L119 79 Z" fill="#9BD08C"/>
  <path d="M180 11V79 M119 45H241" stroke="#FFFDF8" stroke-width="4"/>
  <!-- plant on window sill -->
  <rect x="154" y="88" width="20" height="12" rx="4" fill="#F08A6C"/>
  <path d="M164 88 C160 80 156 78 152 76 M164 88 C167 80 172 76 176 78 M164 88 C164 80 164 76 164 72" stroke="#66AE5D" stroke-width="2.8" fill="none" stroke-linecap="round"/>
  <!-- framed picture (left) -->
  <g transform="rotate(-2 46 50)">
    <rect x="18" y="18" width="56" height="62" rx="6" fill="#FFF8EA" stroke="#D8AC74" stroke-width="4"/>
    <rect x="25" y="25" width="42" height="48" rx="3" fill="#FFE9C7"/>
    <circle cx="39" cy="45" r="8" fill="#FFAE4D"/><circle cx="52" cy="53" r="7" fill="#FF8B7B"/>
    <path d="M39 37 C41 33 45 32 48 32" stroke="#6DAF5A" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    <path d="M31 66 C39 62 54 62 61 66" stroke="#E9C08E" stroke-width="2.4" fill="none" stroke-linecap="round"/>
  </g>
  <!-- hanging shelf with jars (right) -->
  <rect x="270" y="54" width="78" height="7" rx="3.5" fill="#D7A267"/>
  <rect x="277" y="32" width="16" height="22" rx="4" fill="#FF9D89"/><rect x="279" y="27" width="12" height="6" rx="2" fill="#E0B25E"/>
  <rect x="297" y="22" width="14" height="32" rx="4" fill="#7FC8DC"/><rect x="300" y="14" width="8" height="9" rx="2" fill="#5AA6BA"/>
  <rect x="317" y="36" width="20" height="18" rx="4" fill="#B8DD90"/><rect x="317" y="32" width="20" height="6" rx="3" fill="#8FBE66"/>
  <!-- wall shelves (rows 1 & 2) -->
  <rect x="10" y="165" width="340" height="10" rx="5" fill="url(#tdkbShelf)" stroke="#D7A267" stroke-width="1.5"/>
  <rect x="10" y="241" width="340" height="10" rx="5" fill="url(#tdkbShelf)" stroke="#D7A267" stroke-width="1.5"/>
  <g fill="#D7A267"><path d="M20 175 h13 l-13 13 Z"/><path d="M340 175 h-13 l13 13 Z"/><path d="M20 251 h13 l-13 13 Z"/><path d="M340 251 h-13 l13 13 Z"/></g>
  <!-- floor -->
  <rect x="0" y="252" width="360" height="178" fill="url(#tdkbFloor)"/>
  <g stroke="#C9965A" stroke-width="1.4" opacity=".45" fill="none">
    <path d="M0 290 H360 M0 326 H360 M0 364 H360 M0 402 H360"/>
    <path d="M70 252 V290 M170 290 V326 M40 326 V364 M240 326 V364 M120 364 V402 M300 364 V402 M210 402 V430 M60 402 V430"/>
  </g>
  <!-- island (rows 3 & 4) -->
  <ellipse cx="180" cy="414" rx="168" ry="12" fill="#7C5024" opacity=".16"/>
  <rect x="14" y="252" width="332" height="162" rx="20" fill="url(#tdkbIsland)" stroke="#E2BB85" stroke-width="3"/>
  <rect x="24" y="260" width="312" height="146" rx="15" fill="#FFF4DE" opacity=".55"/>
  <g transform="rotate(-2 252 322)">
    <rect x="190" y="300" width="140" height="92" rx="14" fill="#FFE3B8" stroke="#EFCB96" stroke-width="2.5"/>
    <rect x="198" y="308" width="124" height="76" rx="10" fill="none" stroke="#F6D7AB" stroke-width="2" stroke-dasharray="6 6"/>
  </g>
  <ellipse cx="44" cy="262" rx="14" ry="4" fill="#7C5024" opacity=".15"/>
  <rect x="33" y="253" width="22" height="14" rx="5" fill="#F08A6C"/>
  <path d="M44 254 C39 244 35 242 31 240 M44 254 C47 244 52 240 56 242 M44 254 C43 244 43 240 44 236" stroke="#66AE5D" stroke-width="3" fill="none" stroke-linecap="round"/>
</svg>`,

  store: `<svg viewBox="0 0 360 430" width="360" height="430" aria-hidden="true">
  <defs>
    <linearGradient id="tdsbWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#EAF6FF"/><stop offset="1" stop-color="#D9ECF9"/></linearGradient>
    <linearGradient id="tdsbShelf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="0.55" stop-color="#F2F9FF"/><stop offset="1" stop-color="#DDEDF9"/></linearGradient>
    <linearGradient id="tdsbFloor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#CFE3F1"/><stop offset="1" stop-color="#B7D2E5"/></linearGradient>
  </defs>
  <rect width="360" height="430" fill="url(#tdsbWall)"/>
  <!-- awning -->
  <rect x="0" y="0" width="360" height="26" fill="#2F9A6C"/>
  <g>
    <path d="M0 26 h36 a18 18 0 0 1 -36 0 Z" fill="#2F9A6C"/><path d="M36 26 h36 a18 18 0 0 1 -36 0 Z" fill="#FFFFFF"/><path d="M72 26 h36 a18 18 0 0 1 -36 0 Z" fill="#2F9A6C"/><path d="M108 26 h36 a18 18 0 0 1 -36 0 Z" fill="#FFFFFF"/><path d="M144 26 h36 a18 18 0 0 1 -36 0 Z" fill="#2F9A6C"/><path d="M180 26 h36 a18 18 0 0 1 -36 0 Z" fill="#FFFFFF"/><path d="M216 26 h36 a18 18 0 0 1 -36 0 Z" fill="#2F9A6C"/><path d="M252 26 h36 a18 18 0 0 1 -36 0 Z" fill="#FFFFFF"/><path d="M288 26 h36 a18 18 0 0 1 -36 0 Z" fill="#2F9A6C"/><path d="M324 26 h36 a18 18 0 0 1 -36 0 Z" fill="#FFFFFF"/>
  </g>
  <!-- 24 sign -->
  <rect x="132" y="38" width="96" height="34" rx="10" fill="#FFFFFF" stroke="#2F9A6C" stroke-width="3"/>
  <text x="180" y="63" text-anchor="middle" font-size="22" font-weight="900" fill="#237A55" font-family="Arial, Helvetica, sans-serif">24</text>
  <circle cx="146" cy="55" r="4" fill="#FFC93C"/><circle cx="214" cy="55" r="4" fill="#FFC93C"/>
  <!-- shelf unit -->
  <rect x="12" y="82" width="336" height="322" rx="20" fill="url(#tdsbShelf)" stroke="#9CC7E2" stroke-width="3"/>
  <rect x="18" y="88" width="10" height="310" rx="5" fill="#C2DDEF" opacity=".9"/>
  <rect x="332" y="88" width="10" height="310" rx="5" fill="#C2DDEF" opacity=".9"/>
  <!-- shelf boards -->
  <!-- four shelf boards (3 cols x 4 rows) -->
  <rect x="22" y="165" width="316" height="10" rx="5" fill="#8FC3E0" stroke="#6FA8C9" stroke-width="1.5"/>
  <rect x="22" y="241" width="316" height="10" rx="5" fill="#8FC3E0" stroke="#6FA8C9" stroke-width="1.5"/>
  <rect x="22" y="318" width="316" height="10" rx="5" fill="#8FC3E0" stroke="#6FA8C9" stroke-width="1.5"/>
  <rect x="22" y="394" width="316" height="10" rx="5" fill="#8FC3E0" stroke="#6FA8C9" stroke-width="1.5"/>
  <!-- floor -->
  <rect x="0" y="406" width="360" height="24" fill="url(#tdsbFloor)"/>
  <g stroke="#A9C8DE" stroke-width="1.2" opacity=".7"><path d="M0 418 H360 M60 406 V418 M150 406 V418 M240 406 V418 M330 406 V418 M30 418 V430 M110 418 V430 M200 418 V430 M290 418 V430"/></g>
  <ellipse cx="180" cy="421" rx="166" ry="7" fill="#2C6A94" opacity=".12"/>
</svg>`,

  travel: `<svg viewBox="0 0 360 430" width="360" height="430" aria-hidden="true">
  <defs>
    <linearGradient id="tdtbWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#EDF6FF"/><stop offset="1" stop-color="#DCEBF9"/></linearGradient>
    <linearGradient id="tdtbCase" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C3B0F0"/><stop offset="1" stop-color="#A68CE0"/></linearGradient>
    <linearGradient id="tdtbInner" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FBF8FF"/><stop offset="1" stop-color="#EEE6FF"/></linearGradient>
    <linearGradient id="tdtbSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#A9DDF6"/><stop offset="1" stop-color="#E7F7FE"/></linearGradient>
  </defs>
  <rect width="360" height="430" fill="url(#tdtbWall)"/>
  <!-- window with sky + plane -->
  <rect x="24" y="12" width="150" height="58" rx="14" fill="#FFFFFF" stroke="#C9DDEF" stroke-width="3"/>
  <rect x="31" y="19" width="136" height="44" rx="9" fill="url(#tdtbSky)"/>
  <ellipse cx="60" cy="34" rx="15" ry="5.5" fill="#fff" opacity=".9"/><ellipse cx="72" cy="31" rx="10" ry="4.5" fill="#fff" opacity=".9"/>
  <path d="M118 38 l16 -5 l4 6 l-6 1 l-1 5 l-3 -4 l-10 2 l1 -3 Z" fill="#5C7FA8" opacity=".85"/>
  <!-- ticket sticking out at right -->
  <g transform="rotate(8 286 42)">
    <rect x="238" y="22" width="96" height="40" rx="7" fill="#FFFFFF" stroke="#7FB8E8" stroke-width="2.5"/>
    <path d="M262 22 V62" stroke="#BFDCF2" stroke-width="2" stroke-dasharray="4 4"/>
    <rect x="270" y="32" width="52" height="5" rx="2.5" fill="#BFDCF2"/><rect x="270" y="43" width="34" height="5" rx="2.5" fill="#DCEBF8"/>
    <circle cx="250" cy="42" r="7" fill="#FFD34D" stroke="#D9A021" stroke-width="1.5"/>
  </g>
  <!-- suitcase -->
  <path d="M134 94 C134 76 226 76 226 94" fill="none" stroke="#7E66C2" stroke-width="8" stroke-linecap="round"/>
  <rect x="16" y="90" width="328" height="324" rx="30" fill="url(#tdtbCase)" stroke="#7E66C2" stroke-width="4"/>
  <rect x="30" y="104" width="300" height="304" rx="22" fill="url(#tdtbInner)" stroke="#CDBBEF" stroke-width="2.5"/>
  <rect x="120" y="104" width="16" height="304" fill="#D9CCF5" opacity=".55"/>
  <rect x="224" y="104" width="16" height="304" fill="#D9CCF5" opacity=".55"/>
  <rect x="36" y="110" width="288" height="294" rx="17" fill="none" stroke="#B9A3EA" stroke-width="2" stroke-dasharray="6 6" opacity=".8"/>
  <!-- corner guards -->
  <path d="M16 122 C16 106 28 94 44 92 L52 92 C40 96 32 104 30 116 Z" fill="#8E76CC" opacity=".75"/>
  <path d="M344 122 C344 106 332 94 316 92 L308 92 C320 96 328 104 330 116 Z" fill="#8E76CC" opacity=".75"/>
  <path d="M16 378 C16 394 28 406 44 408 L52 408 C40 404 32 396 30 384 Z" fill="#8E76CC" opacity=".75"/>
  <path d="M344 378 C344 394 332 406 316 408 L308 408 C320 404 328 396 330 384 Z" fill="#8E76CC" opacity=".75"/>
  <!-- stamp labels -->
  <circle cx="70" cy="398" r="8" fill="#FFD34D" opacity=".8"/>
  <ellipse cx="180" cy="420" rx="168" ry="8" fill="#5A4A8C" opacity=".14"/>
</svg>`,

  school: `<svg viewBox="0 0 360 430" width="360" height="430" aria-hidden="true">
  <defs>
    <linearGradient id="tdscWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF6E2"/><stop offset="1" stop-color="#FBE8C6"/></linearGradient>
    <linearGradient id="tdscBoard" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4C9E72"/><stop offset="1" stop-color="#357A56"/></linearGradient>
    <linearGradient id="tdscDesk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFBF2"/><stop offset="1" stop-color="#FCEFD8"/></linearGradient>
    <linearGradient id="tdscFloor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E8C48E"/><stop offset="1" stop-color="#D7A96B"/></linearGradient>
  </defs>
  <rect width="360" height="430" fill="url(#tdscWall)"/>
  <rect x="0" y="104" width="360" height="150" fill="#F3DDB8"/>
  <rect x="0" y="104" width="360" height="6" fill="#E9CB9C"/>
  <!-- blackboard -->
  <rect x="46" y="12" width="190" height="82" rx="8" fill="#8B5A2B" stroke="#6B4220" stroke-width="3"/>
  <rect x="52" y="18" width="178" height="66" rx="4" fill="url(#tdscBoard)"/>
  <path d="M66 36 H150 M66 50 H196 M66 64 H170" stroke="#EAF6EE" stroke-width="4" opacity=".85" stroke-linecap="round"/>
  <path d="M160 36 H204" stroke="#FFE27A" stroke-width="4" opacity=".85" stroke-linecap="round"/>
  <rect x="54" y="86" width="174" height="6" rx="3" fill="#A66F38"/>
  <!-- clock -->
  <circle cx="290" cy="36" r="22" fill="#FFFFFF" stroke="#2C7A3E" stroke-width="3.4"/>
  <path d="M290 36 V22 M290 36 L301 41" stroke="#3A2A1E" stroke-width="3" stroke-linecap="round"/>
  <circle cx="290" cy="36" r="3" fill="#E85D4A"/>
  <!-- window -->
  <rect x="318" y="14" width="34" height="74" rx="6" fill="#FFFDF8" stroke="#E7CDA3" stroke-width="3"/>
  <rect x="322" y="18" width="26" height="66" rx="4" fill="#BFE6F7"/>
  <path d="M335 18 V84 M322 51 H348" stroke="#FFFDF8" stroke-width="3"/>
  <!-- big desk surface (item mat) -->
  <ellipse cx="180" cy="420" rx="172" ry="9" fill="#7C5024" opacity=".14"/>
  <rect x="14" y="98" width="332" height="314" rx="22" fill="url(#tdscDesk)" stroke="#E2BB85" stroke-width="3"/>
  <rect x="22" y="104" width="316" height="298" rx="16" fill="none" stroke="#F1DDBC" stroke-width="2" stroke-dasharray="7 7"/>
  <!-- desk props -->
  <g transform="rotate(-24 26 104)" opacity="0"><rect x="34" y="120" width="10" height="36" rx="2" fill="#FFC93C" stroke="#D9A021" stroke-width="1.6"/><path d="M34 156 L39 166 L44 156 Z" fill="#F2D7B0" stroke="#A66F38" stroke-width="1.4"/><rect x="34" y="114" width="10" height="7" rx="2" fill="#F28B82" stroke="#C9604F" stroke-width="1.3"/></g>
  <g transform="rotate(18 318 128)"><rect x="304" y="118" width="26" height="16" rx="4" fill="#FFC4D0" stroke="#D9708A" stroke-width="1.6"/><rect x="318" y="118" width="12" height="16" rx="4" fill="#9AD3F0" stroke="#4789B8" stroke-width="1.4"/></g>
  <rect x="0" y="406" width="360" height="24" fill="url(#tdscFloor)"/>
</svg>`,
  market: `<svg viewBox="0 0 360 430" width="360" height="430" aria-hidden="true">
  <defs>
    <linearGradient id="tdmkWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F1FBF0"/><stop offset="1" stop-color="#DDF3E1"/></linearGradient>
    <linearGradient id="tdmkShelf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="0.55" stop-color="#F7FDF5"/><stop offset="1" stop-color="#E4F5E4"/></linearGradient>
    <linearGradient id="tdmkFloor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#CFE9D3"/><stop offset="1" stop-color="#B5D9BC"/></linearGradient>
  </defs>
  <rect width="360" height="430" fill="url(#tdmkWall)"/>
  <!-- awning -->
  <rect x="0" y="0" width="360" height="14" fill="#F2953A"/>
  <g>
    <path d="M0 22 h30 a15 15 0 0 1 -30 0 Z" fill="#F2953A"/>
    <path d="M30 22 h30 a15 15 0 0 1 -30 0 Z" fill="#FFFDF8"/>
    <path d="M60 22 h30 a15 15 0 0 1 -30 0 Z" fill="#F2953A"/>
    <path d="M90 22 h30 a15 15 0 0 1 -30 0 Z" fill="#FFFDF8"/>
    <path d="M120 22 h30 a15 15 0 0 1 -30 0 Z" fill="#F2953A"/>
    <path d="M150 22 h30 a15 15 0 0 1 -30 0 Z" fill="#FFFDF8"/>
    <path d="M180 22 h30 a15 15 0 0 1 -30 0 Z" fill="#F2953A"/>
    <path d="M210 22 h30 a15 15 0 0 1 -30 0 Z" fill="#FFFDF8"/>
    <path d="M240 22 h30 a15 15 0 0 1 -30 0 Z" fill="#F2953A"/>
    <path d="M270 22 h30 a15 15 0 0 1 -30 0 Z" fill="#FFFDF8"/>
    <path d="M300 22 h30 a15 15 0 0 1 -30 0 Z" fill="#F2953A"/>
    <path d="M330 22 h30 a15 15 0 0 1 -30 0 Z" fill="#FFFDF8"/>
  </g>
  <!-- sign -->
  <rect x="112" y="30" width="136" height="38" rx="11" fill="#FFFFFF" stroke="#2F8A52" stroke-width="3"/>
  <text x="180" y="56" text-anchor="middle" font-size="20" font-weight="900" fill="#237A45" font-family="Arial, Helvetica, sans-serif">MARKET</text>
  <circle cx="124" cy="49" r="4.5" fill="#F2554B"/><circle cx="236" cy="49" r="4.5" fill="#FFC93C"/>
  <!-- shelf unit -->
  <rect x="12" y="78" width="336" height="328" rx="20" fill="url(#tdmkShelf)" stroke="#8FCB9E" stroke-width="3"/>
  <rect x="18" y="84" width="10" height="316" rx="5" fill="#B9E2C2" opacity=".9"/>
  <rect x="332" y="84" width="10" height="316" rx="5" fill="#B9E2C2" opacity=".9"/>
  <!-- shelf boards -->
  <!-- four shelf boards (3 cols x 4 rows) -->
  <rect x="22" y="165" width="316" height="10" rx="5" fill="#8FCB9E" stroke="#5FA874" stroke-width="1.5"/>
  <rect x="22" y="241" width="316" height="10" rx="5" fill="#8FCB9E" stroke="#5FA874" stroke-width="1.5"/>
  <rect x="22" y="318" width="316" height="10" rx="5" fill="#8FCB9E" stroke="#5FA874" stroke-width="1.5"/>
  <rect x="22" y="394" width="316" height="10" rx="5" fill="#8FCB9E" stroke="#5FA874" stroke-width="1.5"/>
  <!-- floor -->
  <rect x="0" y="406" width="360" height="24" fill="url(#tdmkFloor)"/>
  <g stroke="#A6CFAF" stroke-width="1.2" opacity=".7"><path d="M0 418 H360 M60 406 V418 M150 406 V418 M240 406 V418 M330 406 V418 M30 418 V430 M110 418 V430 M200 418 V430 M290 418 V430"/></g>
  <ellipse cx="180" cy="421" rx="166" ry="7" fill="#2C6A44" opacity=".12"/>
</svg>`,
  hospital: `<svg viewBox="0 0 360 430" width="360" height="430" aria-hidden="true">
  <defs>
    <linearGradient id="tdhsWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#EEF9FC"/><stop offset="1" stop-color="#D9EEF5"/></linearGradient>
    <linearGradient id="tdhsMat" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#F0F9FC"/></linearGradient>
    <linearGradient id="tdhsFloor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#CFE3EC"/><stop offset="1" stop-color="#B9D4E0"/></linearGradient>
  </defs>
  <rect width="360" height="430" fill="url(#tdhsWall)"/>
  <path d="M0 100 H360" stroke="#C6E2EC" stroke-width="3"/>
  <!-- cross sign -->
  <circle cx="52" cy="50" r="26" fill="#FFFFFF" stroke="#E85D4A" stroke-width="3.4"/>
  <path d="M45 37 H59 V45 H67 V59 H59 V67 H45 V59 H37 V45 H45 Z" fill="#E85D4A"/>
  <!-- board -->
  <rect x="96" y="28" width="176" height="42" rx="12" fill="#FFFFFF" stroke="#7FB8D6" stroke-width="3"/>
  <path d="M116 50 H168 M180 42 H240 M180 54 H226" stroke="#8FCBE3" stroke-width="4" stroke-linecap="round"/>
  <!-- IV drip -->
  <path d="M312 14 V96" stroke="#9FB4C4" stroke-width="3"/>
  <path d="M298 16 H326" stroke="#9FB4C4" stroke-width="3" stroke-linecap="round"/>
  <rect x="300" y="26" width="24" height="36" rx="7" fill="#E3F3FB" stroke="#7FB8D6" stroke-width="2"/>
  <path d="M312 62 V96" stroke="#7FC8EA" stroke-width="2.4"/>
  <!-- big clean mat (item area) -->
  <ellipse cx="180" cy="420" rx="172" ry="9" fill="#2C6A94" opacity=".12"/>
  <rect x="12" y="94" width="336" height="320" rx="22" fill="url(#tdhsMat)" stroke="#A9D6E8" stroke-width="3"/>
  <rect x="20" y="100" width="320" height="304" rx="16" fill="none" stroke="#CDE7F2" stroke-width="2" stroke-dasharray="7 7"/>
  <!-- first aid box prop -->
  <g transform="rotate(8 318 126)" opacity="0"><rect x="298" y="108" width="40" height="32" rx="7" fill="#FFFFFF" stroke="#E85D4A" stroke-width="2.4"/><rect x="310" y="102" width="16" height="8" rx="3" fill="#E85D4A"/><path d="M310 124 H326 M318 116 V132" stroke="#E85D4A" stroke-width="5" stroke-linecap="round"/></g>
  <!-- bandage prop -->
  <g transform="rotate(-20 50 128)" opacity="0"><rect x="30" y="118" width="40" height="16" rx="8" fill="#F2D0A0" stroke="#C98A4B" stroke-width="1.8"/><rect x="43" y="118" width="14" height="16" fill="#FFF3DC" stroke="#C98A4B" stroke-width="1.2"/><circle cx="50" cy="126" r="1.8" fill="#C98A4B"/></g>
  <rect x="0" y="406" width="360" height="24" fill="url(#tdhsFloor)"/>
</svg>`,
  home: `<svg viewBox="0 0 360 430" width="360" height="430" aria-hidden="true">
  <defs>
    <linearGradient id="tdhmWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF7EA"/><stop offset="1" stop-color="#FFE8CF"/></linearGradient>
    <linearGradient id="tdhmWood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FDF2E0"/><stop offset="1" stop-color="#F6E3C7"/></linearGradient>
    <linearGradient id="tdhmFloor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E8C48E"/><stop offset="1" stop-color="#D7A96B"/></linearGradient>
  </defs>
  <rect width="360" height="430" fill="url(#tdhmWall)"/>
  <!-- picture frame (left) -->
  <g transform="rotate(-2 58 44)">
    <rect x="26" y="14" width="64" height="54" rx="8" fill="#FFF8EA" stroke="#D8AC74" stroke-width="4"/>
    <rect x="33" y="21" width="50" height="40" rx="4" fill="#FFE9C7"/>
    <circle cx="49" cy="39" r="8" fill="#FFAE4D"/><circle cx="65" cy="46" r="7" fill="#FF8B7B"/>
    <path d="M37 55 C50 49 68 51 80 57" stroke="#E9C08E" stroke-width="2.4" fill="none"/>
  </g>
  <!-- window with sky (right) -->
  <rect x="236" y="10" width="100" height="70" rx="12" fill="#FFFDF8" stroke="#E7CDA3" stroke-width="3"/>
  <rect x="243" y="17" width="86" height="56" rx="8" fill="#A6DDF3"/>
  <circle cx="308" cy="33" r="9" fill="#FFE27A"/>
  <ellipse cx="264" cy="33" rx="14" ry="5" fill="#fff" opacity=".9"/><ellipse cx="276" cy="30" rx="9" ry="4" fill="#fff" opacity=".9"/>
  <path d="M243 62 C258 50 274 58 288 53 C302 48 318 56 329 52 L329 73 H243 Z" fill="#B4DFA2"/>
  <path d="M243 73 C262 65 282 71 300 68 C314 66 324 70 329 69 L329 73 H243 Z" fill="#9BD08C"/>
  <path d="M286 17 V73 M243 45 H329" stroke="#FFFDF8" stroke-width="4"/>
  <!-- hanging shelf (middle) -->
  <rect x="132" y="18" width="86" height="7" rx="3.5" fill="#D7A267"/>
  <rect x="140" y="8" width="14" height="10" rx="3" fill="#FF9D89"/><rect x="162" y="4" width="12" height="14" rx="3" fill="#9AD3F0"/><rect x="184" y="9" width="14" height="9" rx="3" fill="#FFD34D"/>
  <!-- shelf unit -->
  <rect x="12" y="82" width="336" height="322" rx="20" fill="url(#tdhmWood)" stroke="#E0BC8C" stroke-width="3"/>
  <rect x="18" y="88" width="10" height="310" rx="5" fill="#EBD0A8" opacity=".9"/>
  <rect x="332" y="88" width="10" height="310" rx="5" fill="#EBD0A8" opacity=".9"/>
  <!-- four shelf boards (3 cols x 4 rows) -->
  <rect x="22" y="165" width="316" height="10" rx="5" fill="#E0B67E" stroke="#C0945A" stroke-width="1.5"/>
  <rect x="22" y="241" width="316" height="10" rx="5" fill="#E0B67E" stroke="#C0945A" stroke-width="1.5"/>
  <rect x="22" y="318" width="316" height="10" rx="5" fill="#E0B67E" stroke="#C0945A" stroke-width="1.5"/>
  <rect x="22" y="394" width="316" height="10" rx="5" fill="#E0B67E" stroke="#C0945A" stroke-width="1.5"/>
  <!-- floor -->
  <rect x="0" y="406" width="360" height="24" fill="url(#tdhmFloor)"/>
  <g stroke="#C99E68" stroke-width="1.2" opacity=".7"><path d="M0 418 H360 M60 406 V418 M150 406 V418 M240 406 V418 M330 406 V418 M30 418 V430 M110 418 V430 M200 418 V430 M290 418 V430"/></g>
  <ellipse cx="180" cy="421" rx="166" ry="7" fill="#8C6A3C" opacity=".12"/>
</svg>`,
  cafe: `<svg viewBox="0 0 360 430" width="360" height="430" aria-hidden="true">
  <defs>
    <linearGradient id="tdcfWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF3E0"/><stop offset="1" stop-color="#FBE2C0"/></linearGradient>
    <linearGradient id="tdcfShelf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFBF4"/><stop offset="1" stop-color="#F7E8D2"/></linearGradient>
    <linearGradient id="tdcfFloor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#D9A96B"/><stop offset="1" stop-color="#C08B4E"/></linearGradient>
  </defs>
  <rect width="360" height="430" fill="url(#tdcfWall)"/>
  <!-- awning -->
  <rect x="0" y="0" width="360" height="24" fill="#B5573A"/>
  <g>
    <path d="M0 24 h36 a18 18 0 0 1 -36 0 Z" fill="#B5573A"/><path d="M36 24 h36 a18 18 0 0 1 -36 0 Z" fill="#FFF3E0"/>
    <path d="M72 24 h36 a18 18 0 0 1 -36 0 Z" fill="#B5573A"/><path d="M108 24 h36 a18 18 0 0 1 -36 0 Z" fill="#FFF3E0"/>
    <path d="M144 24 h36 a18 18 0 0 1 -36 0 Z" fill="#B5573A"/><path d="M180 24 h36 a18 18 0 0 1 -36 0 Z" fill="#FFF3E0"/>
    <path d="M216 24 h36 a18 18 0 0 1 -36 0 Z" fill="#B5573A"/><path d="M252 24 h36 a18 18 0 0 1 -36 0 Z" fill="#FFF3E0"/>
    <path d="M288 24 h36 a18 18 0 0 1 -36 0 Z" fill="#B5573A"/><path d="M324 24 h36 a18 18 0 0 1 -36 0 Z" fill="#FFF3E0"/>
  </g>
  <!-- menu board (left) -->
  <rect x="22" y="34" width="100" height="42" rx="8" fill="#3E4A3A" stroke="#2A3328" stroke-width="3"/>
  <path d="M32 46 H80 M32 54 H96 M32 62 H72" stroke="#F7F1DC" stroke-width="3" stroke-linecap="round" opacity=".85"/>
  <circle cx="106" cy="43" r="5" fill="#FFD34D"/>
  <!-- hanging lamps (right) -->
  <path d="M232 28 V40 M292 28 V44" stroke="#7A5230" stroke-width="2.6"/>
  <path d="M220 40 C220 50 244 50 244 40 Z" fill="#F2953A" stroke="#A55A10" stroke-width="2"/>
  <path d="M280 44 C280 54 304 54 304 44 Z" fill="#58B368" stroke="#2C7A3E" stroke-width="2"/>
  <circle cx="232" cy="46" r="3" fill="#FFE27A"/><circle cx="292" cy="50" r="3" fill="#FFE27A"/>
  <!-- shelf unit -->
  <rect x="12" y="82" width="336" height="322" rx="20" fill="url(#tdcfShelf)" stroke="#DDBB8B" stroke-width="3"/>
  <rect x="18" y="88" width="10" height="310" rx="5" fill="#EBD0A8" opacity=".9"/>
  <rect x="332" y="88" width="10" height="310" rx="5" fill="#EBD0A8" opacity=".9"/>
  <!-- four shelf boards -->
  <rect x="22" y="165" width="316" height="10" rx="5" fill="#C98A4B" stroke="#9E6427" stroke-width="1.5"/>
  <rect x="22" y="241" width="316" height="10" rx="5" fill="#C98A4B" stroke="#9E6427" stroke-width="1.5"/>
  <rect x="22" y="318" width="316" height="10" rx="5" fill="#C98A4B" stroke="#9E6427" stroke-width="1.5"/>
  <rect x="22" y="394" width="316" height="10" rx="5" fill="#C98A4B" stroke="#9E6427" stroke-width="1.5"/>
  <!-- floor -->
  <rect x="0" y="406" width="360" height="24" fill="url(#tdcfFloor)"/>
  <g stroke="#A9743A" stroke-width="1.2" opacity=".55"><path d="M0 418 H360 M45 406 V430 M90 418 V430 M135 406 V430 M180 418 V430 M225 406 V430 M270 418 V430 M315 406 V430"/></g>
  <ellipse cx="180" cy="421" rx="166" ry="7" fill="#6B4226" opacity=".14"/>
</svg>`,
  transit: `<svg viewBox="0 0 360 430" width="360" height="430" aria-hidden="true">
  <defs>
    <linearGradient id="tdtrWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#EAF5FF"/><stop offset="1" stop-color="#D6E9FA"/></linearGradient>
    <linearGradient id="tdtrBoard" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#EAF3FB"/></linearGradient>
    <linearGradient id="tdtrFloor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B9C6D4"/><stop offset="1" stop-color="#A4B2C2"/></linearGradient>
  </defs>
  <rect width="360" height="430" fill="url(#tdtrWall)"/>
  <!-- sky strip + clouds -->
  <rect x="0" y="0" width="360" height="30" fill="#7FC8EA"/>
  <ellipse cx="50" cy="14" rx="20" ry="7" fill="#fff" opacity=".9"/><ellipse cx="68" cy="11" rx="13" ry="6" fill="#fff" opacity=".9"/>
  <ellipse cx="290" cy="15" rx="24" ry="8" fill="#fff" opacity=".9"/><ellipse cx="270" cy="12" rx="14" ry="6" fill="#fff" opacity=".9"/>
  <!-- road sign (left) -->
  <rect x="60" y="34" width="8" height="48" fill="#8FA2B3"/>
  <rect x="20" y="34" width="88" height="26" rx="8" fill="#2F7CC0" stroke="#1B5488" stroke-width="3"/>
  <path d="M32 47 H62 M62 47 L54 40 M62 47 L54 54 M74 47 H96" stroke="#FFFFFF" stroke-width="3.4" stroke-linecap="round" fill="none"/>
  <!-- bus stop sign (right) -->
  <rect x="292" y="52" width="7" height="30" fill="#8FA2B3"/>
  <circle cx="295" cy="44" r="16" fill="#4BA3D3" stroke="#1F6690" stroke-width="2.6"/>
  <rect x="285" y="38" width="20" height="12" rx="3" fill="#FFFFFF"/>
  <circle cx="289" cy="53" r="1.8" fill="#3A4654"/><circle cx="301" cy="53" r="1.8" fill="#3A4654"/>
  <!-- signal lamp (middle) -->
  <rect x="176" y="34" width="18" height="34" rx="6" fill="#3A4654" stroke="#1E262E" stroke-width="2"/>
  <circle cx="185" cy="43" r="4" fill="#E85D4A"/><circle cx="185" cy="52" r="4" fill="#FFC93C"/><circle cx="185" cy="61" r="4" fill="#58B368"/>
  <!-- shelf unit -->
  <rect x="12" y="82" width="336" height="322" rx="20" fill="url(#tdtrBoard)" stroke="#9FB6CE" stroke-width="3"/>
  <rect x="18" y="88" width="10" height="310" rx="5" fill="#D3E2EF" opacity=".9"/>
  <rect x="332" y="88" width="10" height="310" rx="5" fill="#D3E2EF" opacity=".9"/>
  <!-- four shelf boards -->
  <rect x="22" y="165" width="316" height="10" rx="5" fill="#8FA8C0" stroke="#6B87A3" stroke-width="1.5"/>
  <rect x="22" y="241" width="316" height="10" rx="5" fill="#8FA8C0" stroke="#6B87A3" stroke-width="1.5"/>
  <rect x="22" y="318" width="316" height="10" rx="5" fill="#8FA8C0" stroke="#6B87A3" stroke-width="1.5"/>
  <rect x="22" y="394" width="316" height="10" rx="5" fill="#8FA8C0" stroke="#6B87A3" stroke-width="1.5"/>
  <!-- floor (road) -->
  <rect x="0" y="406" width="360" height="24" fill="url(#tdtrFloor)"/>
  <path d="M0 418 H360" stroke="#FFE04D" stroke-width="2.6" stroke-dasharray="18 14"/>
  <ellipse cx="180" cy="421" rx="166" ry="7" fill="#3A4654" opacity=".12"/>
</svg>`,
  feel: `<svg viewBox="0 0 360 430" width="360" height="430" aria-hidden="true">
  <defs>
    <linearGradient id="tdfeWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF2F8"/><stop offset="0.55" stop-color="#EEF3FF"/><stop offset="1" stop-color="#E4F1FF"/></linearGradient>
    <linearGradient id="tdfeBoard" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFEFB"/><stop offset="1" stop-color="#FBF3FF"/></linearGradient>
    <linearGradient id="tdfeFloor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E6D3EE"/><stop offset="1" stop-color="#D4BEE2"/></linearGradient>
  </defs>
  <rect width="360" height="430" fill="url(#tdfeWall)"/>
  <!-- rainbow -->
  <g fill="none" stroke-width="5" opacity=".75">
    <path d="M96 78 A84 84 0 0 1 264 78" stroke="#FF9FB0"/>
    <path d="M106 78 A74 74 0 0 1 254 78" stroke="#FFD34D"/>
    <path d="M116 78 A64 64 0 0 1 244 78" stroke="#8FD69C"/>
    <path d="M126 78 A54 54 0 0 1 234 78" stroke="#9AD3F0"/>
  </g>
  <!-- sun + cloud -->
  <circle cx="54" cy="34" r="16" fill="#FFD84A" stroke="#D9A021" stroke-width="2.4"/>
  <path d="M54 8 V14 M54 54 V60 M28 34 H34 M74 34 H80 M36 16 L40 20 M68 48 L72 52 M72 16 L68 20 M40 48 L36 52" stroke="#F2953A" stroke-width="2.8" stroke-linecap="round"/>
  <path d="M270 44 C264 36 272 26 282 29 C285 18 304 18 308 29 C318 26 326 34 322 42 C326 48 320 54 312 52 H280 C274 52 270 49 270 44 Z" fill="#FFFFFF" stroke="#8FB2CC" stroke-width="2.4"/>
  <!-- floating hearts -->
  <path d="M150 28 C144 24 143 19 146 16 C149 14 151 16 152 18 C153 16 155 14 158 16 C161 19 160 24 150 28 Z" fill="#FF9FB0" opacity=".8"/>
  <path d="M196 20 C192 17 191 14 193 12 C195 10 197 12 198 13 C199 12 201 10 203 12 C205 14 204 17 196 20 Z" fill="#FFC93C" opacity=".85"/>
  <!-- shelf unit -->
  <rect x="12" y="82" width="336" height="322" rx="20" fill="url(#tdfeBoard)" stroke="#D8C3EB" stroke-width="3"/>
  <rect x="18" y="88" width="10" height="310" rx="5" fill="#EADFF5" opacity=".9"/>
  <rect x="332" y="88" width="10" height="310" rx="5" fill="#EADFF5" opacity=".9"/>
  <!-- four shelf boards -->
  <rect x="22" y="165" width="316" height="10" rx="5" fill="#C9B4E8" stroke="#A48CCB" stroke-width="1.5"/>
  <rect x="22" y="241" width="316" height="10" rx="5" fill="#C9B4E8" stroke="#A48CCB" stroke-width="1.5"/>
  <rect x="22" y="318" width="316" height="10" rx="5" fill="#C9B4E8" stroke="#A48CCB" stroke-width="1.5"/>
  <rect x="22" y="394" width="316" height="10" rx="5" fill="#C9B4E8" stroke="#A48CCB" stroke-width="1.5"/>
  <!-- floor -->
  <rect x="0" y="406" width="360" height="24" fill="url(#tdfeFloor)"/>
  <g stroke="#B79ECC" stroke-width="1.2" opacity=".6"><path d="M0 418 H360 M60 406 V418 M150 406 V418 M240 406 V418 M330 406 V418 M30 418 V430 M110 418 V430 M200 418 V430 M290 418 V430"/></g>
  <ellipse cx="180" cy="421" rx="166" ry="7" fill="#6B4A8C" opacity=".12"/>
</svg>`,
  verbs: `<svg viewBox="0 0 360 430" width="360" height="430" aria-hidden="true">
  <defs>
    <linearGradient id="tdvbWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF8EA"/><stop offset="1" stop-color="#FFEFD6"/></linearGradient>
    <linearGradient id="tdvbBoard" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFEFB"/><stop offset="1" stop-color="#FFF8E8"/></linearGradient>
  </defs>
  <rect width="360" height="430" fill="url(#tdvbWall)"/>
  <!-- bunting -->
  <path d="M0 22 Q 90 46 180 24 T 360 22" fill="none" stroke="#E7C48E" stroke-width="2"/>
  <g>
    <path d="M22 25 L40 28 L31 46 Z" fill="#FF9F68"/><path d="M56 30 L74 32 L65 50 Z" fill="#7FB8E8"/><path d="M92 32 L110 32 L101 50 Z" fill="#FFD34D"/><path d="M128 30 L146 28 L137 46 Z" fill="#8FD69C"/><path d="M200 28 L218 30 L209 48 Z" fill="#FF9FB0"/><path d="M236 30 L254 32 L245 50 Z" fill="#7FB8E8"/><path d="M272 29 L290 27 L281 45 Z" fill="#FFD34D"/><path d="M306 27 L324 24 L315 42 Z" fill="#FF9F68"/><path d="M338 24 L354 21 L346 39 Z" fill="#8FD69C"/>
  </g>
  <!-- clock (left) -->
  <circle cx="54" cy="74" r="23" fill="#FFFFFF" stroke="#4B6A8C" stroke-width="3"/>
  <circle cx="54" cy="74" r="17" fill="#F2F9FF"/>
  <path d="M54 74 V61 M54 74 L64 79" stroke="#4B6A8C" stroke-width="2.6" stroke-linecap="round"/>
  <circle cx="54" cy="74" r="2.6" fill="#E85D4A"/>
  <!-- calendar (right) -->
  <rect x="284" y="50" width="48" height="48" rx="7" fill="#FFFFFF" stroke="#D9756A" stroke-width="2.6"/>
  <path d="M284 62 H332" stroke="#D9756A" stroke-width="2.2"/>
  <rect x="284" y="50" width="48" height="12" rx="6" fill="#E85D4A"/>
  <g fill="#F0B9B2"><circle cx="296" cy="74" r="2.6"/><circle cx="306" cy="74" r="2.6"/><circle cx="316" cy="74" r="2.6"/><circle cx="296" cy="84" r="2.6"/><circle cx="306" cy="84" r="2.6"/></g>
  <circle cx="316" cy="84" r="3.4" fill="#58B368"/>
  <!-- board -->
  <rect x="18" y="104" width="324" height="306" rx="20" fill="url(#tdvbBoard)" stroke="#E9C48C" stroke-width="3"/>
  <g fill="#F1DDB9"><circle cx="40" cy="126" r="2"/><circle cx="180" cy="126" r="2"/><circle cx="320" cy="126" r="2"/><circle cx="40" cy="392" r="2"/><circle cx="180" cy="392" r="2"/><circle cx="320" cy="392" r="2"/></g>
  <!-- four shelves (rows) -->
  <rect x="32" y="165" width="296" height="10" rx="5" fill="#F5D9A8" stroke="#DDB77C" stroke-width="1.5"/>
  <rect x="32" y="241" width="296" height="10" rx="5" fill="#F5D9A8" stroke="#DDB77C" stroke-width="1.5"/>
  <rect x="32" y="318" width="296" height="10" rx="5" fill="#F5D9A8" stroke="#DDB77C" stroke-width="1.5"/>
  <rect x="32" y="394" width="296" height="10" rx="5" fill="#F5D9A8" stroke="#DDB77C" stroke-width="1.5"/>
  <ellipse cx="180" cy="421" rx="168" ry="7" fill="#8C6A3C" opacity=".14"/>
</svg>`,
};

export const TIDY_ICON = {
  // ---------- 상자(분류) 아이콘 12개 (기존 4방) ----------
  cat_waste: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 4 C25 7 27 18 16 28 C5 18 7 7 16 4 Z" fill="#5FBE72"/><path d="M16 9 V25 M16 14 L20 11 M16 18 L12 15" stroke="#DBF5DF" stroke-width="2" stroke-linecap="round" fill="none"/></svg>`,
  cat_tools: `<svg viewBox="0 0 32 32" aria-hidden="true"><g stroke-linecap="round"><rect x="13.5" y="16" width="5" height="13" rx="2.5" fill="#8C5A2E"/><path d="M10 4 H22 C24 4 25 6 25 8 V14 C25 17 22 18 20 18 H12 C10 18 7 17 7 14 V8 C7 6 8 4 10 4 Z" fill="#F2A13C" stroke="#C97A1E" stroke-width="1.6"/><path d="M12 8 V14 M16 8 V14 M20 8 V14" stroke="#C97A1E" stroke-width="2"/></g></svg>`,
  cat_dishes: `<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="12.5" fill="#E3F4FC" stroke="#57A6D0" stroke-width="2"/><circle cx="16" cy="16" r="7.5" fill="#FFFFFF" stroke="#9ACDE8" stroke-width="1.6"/><circle cx="16" cy="16" r="3" fill="#BFE3F4"/></svg>`,
  cat_drinks: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M8 10 H24 L21 28 H11 Z" fill="#BFE6F7" stroke="#4B8FB5" stroke-width="1.8" stroke-linejoin="round"/><path d="M17 11 L22 3" stroke="#E85D4A" stroke-width="2.4" stroke-linecap="round"/><path d="M10.5 17 H21.5" stroke="#4B8FB5" stroke-width="1.6"/><circle cx="14" cy="22" r="1.5" fill="#fff"/><circle cx="18" cy="24" r="1.2" fill="#fff"/></svg>`,
  cat_snacks: `<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="12.5" fill="#E0A962" stroke="#A66F38" stroke-width="1.8"/><circle cx="12" cy="12" r="1.9" fill="#6B4226"/><circle cx="20" cy="13" r="1.9" fill="#6B4226"/><circle cx="15" cy="20" r="1.9" fill="#6B4226"/><circle cx="21" cy="21" r="1.6" fill="#6B4226"/></svg>`,
  cat_ready: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 4 L28 26 C29 28 28 29 26 29 H6 C4 29 3 28 4 26 Z" fill="#FFFDF5" stroke="#B8B0A0" stroke-width="1.8" stroke-linejoin="round"/><rect x="11" y="20" width="10" height="9" rx="1.5" fill="#2E4630"/><circle cx="14" cy="14" r="1" fill="#C9C2B0"/><circle cx="18" cy="17" r="1" fill="#C9C2B0"/></svg>`,
  cat_summer: `<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="7" fill="#FFC93C" stroke="#E2A60E" stroke-width="1.8"/><g stroke="#F2953A" stroke-width="2.4" stroke-linecap="round"><path d="M16 2 V5 M16 27 V30 M2 16 H5 M27 16 H30 M6 6 L8.2 8.2 M23.8 23.8 L26 26 M26 6 L23.8 8.2 M8.2 23.8 L6 26"/></g></svg>`,
  cat_winter: `<svg viewBox="0 0 32 32" aria-hidden="true"><g stroke="#4BA3D3" stroke-width="2.2" stroke-linecap="round" fill="none"><path d="M16 3 V29 M5 9 L27 23 M27 9 L5 23"/><path d="M16 8 L13 5 M16 8 L19 5 M16 24 L13 27 M16 24 L19 27 M8 12 L7 16 M8 12 L12 11 M24 20 L25 16 M24 20 L20 21 M24 12 L25 16 M24 12 L20 11 M8 20 L7 16 M8 20 L12 21"/></g></svg>`,
  cat_essentials: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M6 13 L15 4 H26 V15 L17 27 Z" fill="#FFD9A3" stroke="#C98A3C" stroke-width="1.8" stroke-linejoin="round"/><circle cx="21" cy="10" r="2.2" fill="#fff" stroke="#C98A3C" stroke-width="1.6"/><path d="M11 16 l5 -5" stroke="#C98A3C" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  cat_past: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M6 16 A10 10 0 1 1 11 24" fill="none" stroke="#B06BD1" stroke-width="2.6" stroke-linecap="round"/><path d="M5 20 L11 24 L7 29" fill="none" stroke="#B06BD1" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M16 11 V16 L20 18" stroke="#8A4BB0" stroke-width="2.2" stroke-linecap="round" fill="none"/></svg>`,
  cat_present: `<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="12" fill="#F2F9FF" stroke="#4BA3D3" stroke-width="2"/><path d="M16 9 V16 L21 19" stroke="#1F6690" stroke-width="2.4" stroke-linecap="round" fill="none"/><circle cx="16" cy="16" r="2" fill="#E85D4A"/></svg>`,
  cat_future: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M8 4 H24 M8 28 H24" stroke="#E2A60E" stroke-width="2.6" stroke-linecap="round"/><path d="M10 5 C10 12 14 14 16 16 C18 14 22 12 22 5 Z" fill="#FFE79A" stroke="#E2A60E" stroke-width="1.8" stroke-linejoin="round"/><path d="M10 27 C10 20 14 18 16 16 C18 18 22 20 22 27 Z" fill="#FFC93C" stroke="#E2A60E" stroke-width="1.8" stroke-linejoin="round"/><path d="M13 25 C14 22 15 21 16 20" stroke="#E2A60E" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>`,

  // ---------- 🏫 🛒 🏥 새 방 상자(분류) 아이콘 9개 ----------
  cat_stationery: `<svg viewBox="0 0 32 32" aria-hidden="true"><g transform="rotate(38 16 16)" stroke-linecap="round" stroke-linejoin="round"><rect x="12" y="5" width="8" height="18" rx="1.5" fill="#FFC93C" stroke="#D9A021" stroke-width="1.6"/><rect x="12" y="2.5" width="8" height="4" rx="1.5" fill="#F28B82" stroke="#C9604F" stroke-width="1.4"/><path d="M12 23 L16 29.5 L20 23 Z" fill="#F2D7B0" stroke="#A66F38" stroke-width="1.4"/><path d="M14.5 26.5 L16 29.5 L17.5 26.5 Z" fill="#4A3220"/></g></svg>`,
  cat_books: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M4 8 C8 6 12 7 16 10 C20 7 24 6 28 8 V25 C24 23 20 24 16 27 C12 24 8 23 4 25 Z" fill="#E4F5E7" stroke="#4E9A5B" stroke-width="1.8" stroke-linejoin="round"/><path d="M16 10 V27" stroke="#4E9A5B" stroke-width="1.6"/><path d="M7 13 C10 12 12 12 14 14 M7 17 C10 16 12 16 14 18 M18 14 C20 12 22 12 25 13 M18 18 C20 16 22 16 25 17" fill="none" stroke="#9BD0A6" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  cat_classroom: `<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="3" y="5" width="26" height="18" rx="3" fill="#3F8E63" stroke="#8B5A2B" stroke-width="2.4"/><path d="M7 11 H18 M7 15 H23 M7 19 H14" stroke="#EAF6EE" stroke-width="1.8" stroke-linecap="round"/><rect x="5" y="23" width="22" height="3.4" rx="1.7" fill="#8B5A2B"/><rect x="9" y="22" width="6" height="2" rx="1" fill="#FFFFFF"/></svg>`,
  cat_produce: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 11 C10 8 5 12 6 19 C7 25 11 29 16 27 C21 29 25 25 26 19 C27 12 22 8 16 11 Z" fill="#F2554B" stroke="#C2302A" stroke-width="1.8"/><path d="M16 11 C16 7 17 5 19 4" stroke="#8B5A2B" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M18 8 C21 4 26 5 26 5 C25 9 21 11 18 8 Z" fill="#66AE5D" stroke="#3E8647" stroke-width="1.4"/><ellipse cx="11" cy="16" rx="2" ry="3" fill="#fff" opacity=".4"/></svg>`,
  cat_meat: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M3 16 C8 8 18 8 23 16 C18 24 8 24 3 16 Z" fill="#9AD3F0" stroke="#4789B8" stroke-width="1.8" stroke-linejoin="round"/><path d="M23 16 L30 9 V23 Z" fill="#6FB3DC" stroke="#4789B8" stroke-width="1.8" stroke-linejoin="round"/><circle cx="10" cy="15" r="1.6" fill="#1E2B3C"/><path d="M13 19 C15 20 17 20 19 18" fill="none" stroke="#4789B8" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  cat_condiments: `<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="13" y="3" width="6" height="5" rx="1.5" fill="#E85D4A" stroke="#B23A2E" stroke-width="1.5"/><path d="M12 8 H20 L22 13 V28 C22 29 21 30 20 30 H12 C11 30 10 29 10 28 V13 Z" fill="#B84A2E" stroke="#7A2C18" stroke-width="1.8" stroke-linejoin="round"/><rect x="12" y="16" width="8" height="8" rx="1.5" fill="#FFF3DC" stroke="#7A2C18" stroke-width="1.2"/><path d="M14 20 H18" stroke="#C2302A" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  cat_symptoms: `<svg viewBox="0 0 32 32" aria-hidden="true"><g transform="rotate(35 16 16)"><rect x="13" y="3" width="6" height="20" rx="3" fill="#FFFFFF" stroke="#8FA2B3" stroke-width="1.8"/><circle cx="16" cy="25" r="4.6" fill="#E85D4A" stroke="#B23A2E" stroke-width="1.8"/><path d="M16 10 V24" stroke="#E85D4A" stroke-width="2.6" stroke-linecap="round"/></g></svg>`,
  cat_exam: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M8 5 V13 C8 18 11 21 15 21 C19 21 22 18 22 13 V5" fill="none" stroke="#4BA3D3" stroke-width="2.4" stroke-linecap="round"/><path d="M15 21 V24 C15 27 18 29 21 28" fill="none" stroke="#4BA3D3" stroke-width="2.4" stroke-linecap="round"/><circle cx="23" cy="27" r="4" fill="#DCE9F2" stroke="#4BA3D3" stroke-width="2"/><circle cx="8" cy="4.5" r="1.6" fill="#4BA3D3"/><circle cx="22" cy="4.5" r="1.6" fill="#4BA3D3"/></svg>`,
  cat_medicine: `<svg viewBox="0 0 32 32" aria-hidden="true"><g transform="rotate(-40 16 16)"><rect x="5" y="10" width="22" height="12" rx="6" fill="#FFFFFF" stroke="#8FA2B3" stroke-width="1.8"/><path d="M16 10 H21 C24.3 10 27 12.7 27 16 C27 19.3 24.3 22 21 22 H16 Z" fill="#E85D4A" stroke="#B23A2E" stroke-width="1.6"/><path d="M11 13 C11 12 12 11.5 13 11.5" stroke="#C5D0DA" stroke-width="1.6" fill="none" stroke-linecap="round"/></g></svg>`,

  // ---------- 🏠 ☕ 🚌 🌈 새 방 상자(분류) 아이콘 12개 ----------
  cat_living: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5 13 C5 10 7 9 9 9 H23 C25 9 27 10 27 13 V16 H5 Z" fill="#9AD3F0" stroke="#3E78AE" stroke-width="1.8"/><rect x="3" y="14" width="6" height="11" rx="2.6" fill="#7FB8E8" stroke="#3E78AE" stroke-width="1.8"/><rect x="23" y="14" width="6" height="11" rx="2.6" fill="#7FB8E8" stroke="#3E78AE" stroke-width="1.8"/><rect x="7" y="17" width="18" height="8" rx="2.4" fill="#BFE3F8" stroke="#3E78AE" stroke-width="1.8"/><path d="M7 25 V28 M25 25 V28" stroke="#8B5A2B" stroke-width="2.4" stroke-linecap="round"/></svg>`,
  cat_bath: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M4 15 V20 C4 25 8 28 16 28 C24 28 28 25 28 20 V15 Z" fill="#EAF6FF" stroke="#4BA3D3" stroke-width="2"/><rect x="3" y="13" width="26" height="4" rx="2" fill="#BFE3F8" stroke="#4BA3D3" stroke-width="1.8"/><circle cx="11" cy="9" r="3.4" fill="#FFFFFF" stroke="#4BA3D3" stroke-width="1.6"/><circle cx="18" cy="6" r="2.4" fill="#FFFFFF" stroke="#4BA3D3" stroke-width="1.5"/><circle cx="23" cy="10" r="2.8" fill="#FFFFFF" stroke="#4BA3D3" stroke-width="1.6"/></svg>`,
  cat_clean: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M25 3 L15 17" stroke="#C98A4B" stroke-width="2.8" stroke-linecap="round"/><path d="M13 15 C9 18 6 22 5 29 C10 29 14 27 18 24 C20 22 20 18 18 16 Z" fill="#FFD98A" stroke="#B98A3C" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 26 L12 19 M13 27 L15 19" stroke="#C9961F" stroke-width="1.5" stroke-linecap="round"/><path d="M25 18 L26 21 L29 22 L26 23 L25 26 L24 23 L21 22 L24 21 Z" fill="#7FB8E8" stroke="#3E78AE" stroke-width="1"/></svg>`,
  cat_cafedrink: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M24 13 C30 13 30 22 23 22" fill="none" stroke="#B98A4C" stroke-width="2.4"/><path d="M6 10 H24 L22 27 C22 28 21 29 20 29 H10 C9 29 8 28 8 27 Z" fill="#FFF7EC" stroke="#B98A4C" stroke-width="2"/><path d="M6 10 H24" stroke="#5A3A22" stroke-width="3"/><path d="M11 7 C10 5 12 4 11 2 M16 7 C15 5 17 4 16 2" fill="none" stroke="#C5D0DA" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  cat_dessert: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5 15 C5 8 27 8 27 15 Z" fill="#FF9FB0" stroke="#C9607A" stroke-width="1.8"/><rect x="4" y="14" width="24" height="5" rx="2.5" fill="#FFF4DC" stroke="#C9A26B" stroke-width="1.6"/><path d="M5 19 C5 25 27 25 27 19 Z" fill="#FFB8C6" stroke="#C9607A" stroke-width="1.8"/><circle cx="16" cy="8" r="3" fill="#E85D4A" stroke="#9E2F22" stroke-width="1.2"/></svg>`,
  cat_meal: `<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="13" cy="17" r="10" fill="#FFFFFF" stroke="#8FA2B3" stroke-width="2"/><circle cx="13" cy="17" r="5.4" fill="#F2F9FF" stroke="#C5D0DA" stroke-width="1.5"/><path d="M27 4 C25 4 25 9 26 12 V28 M27 4 V28 M28.5 4 V28" fill="none" stroke="#5B6B7C" stroke-width="1.8" stroke-linecap="round"/></svg>`,
  cat_public: `<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="4" y="5" width="24" height="19" rx="4" fill="#4BA3D3" stroke="#1F6690" stroke-width="2"/><rect x="7" y="8" width="18" height="7" rx="1.6" fill="#DDF2FC"/><circle cx="9" cy="25" r="3.2" fill="#3A4654"/><circle cx="23" cy="25" r="3.2" fill="#3A4654"/><circle cx="9.5" cy="19.5" r="1.6" fill="#FFE04D"/><circle cx="22.5" cy="19.5" r="1.6" fill="#FFE04D"/></svg>`,
  cat_road: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M6 30 L11 4 H21 L26 30 Z" fill="#5B6B7C" stroke="#3A4654" stroke-width="1.8"/><path d="M13 7 H19 M12 13 H20 M11 20 H21 M9 27 H23" stroke="#FFFFFF" stroke-width="2.2"/><rect x="22" y="4" width="7" height="9" rx="2" fill="#E85D4A" stroke="#9E2F22" stroke-width="1.4"/><path d="M25.5 12 V22" stroke="#5B6B7C" stroke-width="2.2"/></svg>`,
  cat_direction: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 12 V30" stroke="#8B5A2B" stroke-width="2.8" stroke-linecap="round"/><path d="M4 6 H22 L27 10 L22 14 H4 Z" fill="#8FD69C" stroke="#3F8E5A" stroke-width="1.8" stroke-linejoin="round"/><path d="M28 16 H10 L5 20 L10 24 H28 Z" fill="#7FB8E8" stroke="#3E78AE" stroke-width="1.8" stroke-linejoin="round"/></svg>`,
  cat_mood: `<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="13" fill="#FFD84A" stroke="#D9A021" stroke-width="2"/><circle cx="11" cy="13" r="1.8" fill="#5A3A14"/><circle cx="21" cy="13" r="1.8" fill="#5A3A14"/><path d="M10 19 C13 24 19 24 22 19" fill="none" stroke="#5A3A14" stroke-width="2.2" stroke-linecap="round"/></svg>`,
  cat_express: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M4 7 C4 4 6 3 9 3 H23 C26 3 28 4 28 7 V18 C28 21 26 22 23 22 H14 L8 28 V22 C5 22 4 20 4 18 Z" fill="#FF9FB0" stroke="#C9607A" stroke-width="2"/><path d="M16 18 C11 15 10 12 10 10 C10 8 12 7 14 7 C15 7 16 8 16 9 C16 8 17 7 18 7 C20 7 22 8 22 10 C22 12 21 15 16 18 Z" fill="#FFFFFF"/></svg>`,
  cat_weather: `<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="22" cy="10" r="6.6" fill="#FFD84A" stroke="#D9A021" stroke-width="1.6"/><path d="M22 1 V3.2 M31 10 H28.8 M28.5 3.5 L26.8 5.2 M28.5 16.5 L26.8 14.8" stroke="#F2953A" stroke-width="1.8" stroke-linecap="round"/><path d="M5 24 C2 21 4 16 8 17 C9 11 18 10 20 16 C25 14 29 18 27 22 C28 25 25 27 22 26 H9 C7 26 6 25 5 24 Z" fill="#FFFFFF" stroke="#8FB2CC" stroke-width="1.9"/></svg>`,

  // ---------- 🍳 부엌 정리 · 1세트 ----------
  k1_banana: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M32 30 C22 36 12 46 8 55 C17 58 27 50 32 40 Z" fill="#FFD94F" stroke="#D9A300" stroke-width="1.6"/>
  <path d="M32 30 C42 36 52 46 56 55 C47 58 37 50 32 40 Z" fill="#FFE37A" stroke="#D9A300" stroke-width="1.6"/>
  <path d="M32 28 C30 40 29 50 32 57 C35 50 35 40 34 28 Z" fill="#F6C331" stroke="#D9A300" stroke-width="1.6"/>
  <path d="M10 55 C15 52 19 49 22 45 M54 55 C49 52 45 49 42 45" fill="none" stroke="#C89000" stroke-width="1.5"/>
  <rect x="29.5" y="20" width="6" height="11" rx="2.5" fill="#8B5A2B"/>
  <path d="M38 40 C40 43 42 46 44 48 M26 40 C24 43 22 46 20 48" fill="none" stroke="#E5B21F" stroke-width="1.4"/>
</g></svg>`,
  k1_orange: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g fill="none" stroke-linecap="round" stroke-linejoin="round">
  <path d="M22 50 C10 42 12 26 26 22 C40 18 54 28 50 42 C46 54 30 56 24 47 C20 40 27 32 38 33" stroke="#FF9A2E" stroke-width="10"/>
  <path d="M22 50 C10 42 12 26 26 22 C40 18 54 28 50 42 C46 54 30 56 24 47 C20 40 27 32 38 33" stroke="#FFD9A3" stroke-width="3.2"/>
  <circle cx="45" cy="36" r="1.3" fill="#E27F12" stroke="none"/><circle cx="18" cy="33" r="1.3" fill="#E27F12" stroke="none"/><circle cx="34" cy="49" r="1.3" fill="#E27F12" stroke="none"/>
</g></svg>`,
  k1_onion: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M10 44 C14 24 32 10 52 14 C52 30 42 46 24 52 C17 53 12 50 10 44 Z" fill="#EAB45E" stroke="#C4872F" stroke-width="1.8"/>
  <path d="M17 43 C21 29 33 19 46 18 M22 47 C27 36 36 29 48 27 M14 39 C18 28 28 18 40 15" fill="none" stroke="#FBDD9C" stroke-width="2"/>
  <path d="M40 50 C46 44 52 42 58 42 C56 50 50 56 42 58 C38 56 38 53 40 50 Z" fill="#F3CA7C" stroke="#C4872F" stroke-width="1.8"/>
  <path d="M44 52 C48 48 52 46 55 45" fill="none" stroke="#FDE9BD" stroke-width="1.8"/>
</g></svg>`,
  k1_eggshell: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M38 12 L52 16 L56 26 L50 30 L46 24 L41 29 L36 22 Z" fill="#FFF8EC" stroke="#D6C3A8" stroke-width="1.7"/>
  <path d="M12 36 L18 33 L22 37 L27 32 L32 37 L37 32 L42 37 L47 33 L51 36 C50 48 42 56 31 56 C20 56 13 48 12 36 Z" fill="#FFF8EC" stroke="#D6C3A8" stroke-width="1.8"/>
  <path d="M17 40 C21 46 26 49 31 49 C36 49 41 46 45 40" fill="none" stroke="#EADBC3" stroke-width="2"/>
  <ellipse cx="31" cy="37" rx="15" ry="3.4" fill="#F0DFC3"/>
</g></svg>`,
  k1_knife: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(-42 32 32)" stroke-linejoin="round" stroke-linecap="round">
  <path d="M26 26 L56 21 C61 27 62 35 57 41 L26 38 Z" fill="#DCE5ED" stroke="#93A5B5" stroke-width="1.8"/>
  <path d="M30 30 L51 26" stroke="#FFFFFF" stroke-width="2" opacity=".85" fill="none"/>
  <rect x="5" y="26.5" width="22" height="11" rx="5" fill="#4B3A32"/>
  <circle cx="11.5" cy="32" r="1.7" fill="#CDBBA8"/><circle cx="19" cy="32" r="1.7" fill="#CDBBA8"/>
  <rect x="24" y="24.5" width="4.5" height="15" rx="2" fill="#8C99A6"/>
</g></svg>`,
  k1_scissors: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(-38 32 32)" stroke-linejoin="round" stroke-linecap="round">
  <path d="M30 34 L61 24 L31 37 Z" fill="#DCE5ED" stroke="#8FA2B3" stroke-width="1.5"/>
  <path d="M30 30 L61 40 L31 27 Z" fill="#C9D5DF" stroke="#8FA2B3" stroke-width="1.5"/>
  <path d="M31 32 L15 22" stroke="#E85D4A" stroke-width="5.5" fill="none"/>
  <path d="M31 32 L15 42" stroke="#E85D4A" stroke-width="5.5" fill="none"/>
  <ellipse cx="9" cy="17" rx="7" ry="5" transform="rotate(-35 9 17)" fill="none" stroke="#E85D4A" stroke-width="4.5"/>
  <ellipse cx="9" cy="47" rx="7" ry="5" transform="rotate(35 9 47)" fill="none" stroke="#E85D4A" stroke-width="4.5"/>
  <circle cx="31" cy="32" r="2.6" fill="#6D7C8A" stroke="none"/>
</g></svg>`,
  k1_peeler: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(-18 32 32)" stroke-linejoin="round" stroke-linecap="round">
  <rect x="28" y="30" width="8.5" height="29" rx="4.2" fill="#67BB5E" stroke="#43913C" stroke-width="1.6"/>
  <ellipse cx="32.2" cy="52" rx="1.8" ry="2.6" fill="#E9F5E7"/>
  <path d="M32.2 34 C32.2 26 22 24 20 15 M32.2 34 C32.2 26 42.4 24 44.4 15" fill="none" stroke="#9CAAB7" stroke-width="4.4"/>
  <rect x="12" y="10" width="40" height="10" rx="5" fill="#D6E0E9" stroke="#8FA2B3" stroke-width="1.7"/>
  <rect x="19" y="13.5" width="26" height="3" rx="1.5" fill="#5C6C7A"/>
</g></svg>`,
  k1_board: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(-7 32 32)">
  <rect x="5" y="15" width="54" height="38" rx="9" fill="#D99E60" stroke="#A66F38" stroke-width="2"/>
  <rect x="9.5" y="19.5" width="45" height="29" rx="6" fill="#EFC088"/>
  <path d="M15 27 C25 25 39 29 50 27 M14 34 C24 32 40 36 51 34 M16 41 C26 39 38 43 49 41" fill="none" stroke="#DDA86A" stroke-width="1.6" stroke-linecap="round"/>
  <circle cx="49" cy="25.5" r="3" fill="#FFF4E2" stroke="#A66F38" stroke-width="1.3"/>
</g></svg>`,
  k1_bowl: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M7 25 C7 44 18 56 32 56 C46 56 57 44 57 25 Z" fill="#7CC6E6" stroke="#4791B8" stroke-width="1.9"/>
  <ellipse cx="32" cy="25" rx="25" ry="7.5" fill="#E3F4FC" stroke="#4791B8" stroke-width="1.9"/>
  <path d="M13 35 C17 45 24 50 32 51" fill="none" stroke="#B9E2F4" stroke-width="2.6"/>
  <ellipse cx="32" cy="25.5" rx="13" ry="3.6" fill="#CDEBF8"/>
</g></svg>`,
  k1_chopsticks: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(-22 32 32)" stroke-linejoin="round">
  <path d="M4 19 L60 14 L60 18.5 L4 23 Z" fill="#C98A4B" stroke="#96622C" stroke-width="1.5"/>
  <path d="M4 28 L60 23 L60 27.5 L4 32 Z" fill="#E0A96E" stroke="#96622C" stroke-width="1.5"/>
  <path d="M11 18.5 L15 18.1 L15 22.4 L11 22.7 Z" fill="#7A4C25"/>
  <path d="M11 27.5 L15 27.1 L15 31.4 L11 31.7 Z" fill="#7A4C25"/>
  <path d="M50 15.1 L54 14.7 L54 19 L50 19.3 Z" fill="#7A4C25"/>
  <path d="M50 24.1 L54 23.7 L54 28 L50 28.3 Z" fill="#7A4C25"/>
</g></svg>`,
  k1_spoon: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(36 32 32)" stroke-linejoin="round" stroke-linecap="round">
  <rect x="29" y="28" width="6.5" height="31" rx="3.2" fill="#CBD6E0" stroke="#8FA2B3" stroke-width="1.6"/>
  <ellipse cx="32.2" cy="17" rx="11.5" ry="14.5" fill="#DCE5ED" stroke="#8FA2B3" stroke-width="1.8"/>
  <ellipse cx="32.2" cy="18" rx="7.6" ry="10" fill="#C2CED9"/>
  <path d="M27 11 C28 8.5 30 7 33 7" fill="none" stroke="#FFFFFF" stroke-width="2.2" opacity=".9"/>
</g></svg>`,
  k1_mug: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M21 13 C19 10 23 8 21 4.5 M33 13 C31 10 35 8 33 4.5" fill="none" stroke="#C5D0DA" stroke-width="2.2" opacity=".9"/>
  <path d="M46 25 C57 25 57 43 46 43 L46 37.5 C52 37.5 52 30.5 46 30.5 Z" fill="#FF7A6B" stroke="#C24A3A" stroke-width="1.8"/>
  <path d="M11 20 L45 20 L42 51 C41.5 54.5 38 56 34 56 L22 56 C18 56 14.5 54.5 14 51 Z" fill="#FF8575" stroke="#C24A3A" stroke-width="1.9"/>
  <rect x="10" y="15" width="36" height="9" rx="4.5" fill="#FFB8AC" stroke="#C24A3A" stroke-width="1.8"/>
  <ellipse cx="28" cy="19.5" rx="14" ry="2.8" fill="#7C3B31"/>
  <path d="M28 44 C24 40 21.5 37.5 24 35 C26 33 28 34.5 28 36.5 C28 34.5 30 33 32 35 C34.5 37.5 32 40 28 44 Z" fill="#FFFFFF" opacity=".85"/>
</g></svg>`,

  // ---------- 🍳 부엌 정리 · 2세트 ----------
  k2_applecore: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M24 18 C16 18 12 25 12 34 C12 46 20 56 28 56 C31 56 33 54 34 54 C36 54 38 56 41 56 C48 56 52 46 52 36 C52 27 48 20 42 18 C38 17 36 19 34 19 C31 19 28 18 24 18 Z" fill="#FF6B5E" stroke="#C9432F" stroke-width="1.8"/>
  <path d="M34 14 C34 9 37 6 41 5" fill="none" stroke="#7A4A25" stroke-width="2.6"/>
  <path d="M37 9 C42 5 48 6 50 8 C47 13 41 14 37 12 Z" fill="#6DBE63" stroke="#3F8F3A" stroke-width="1.4"/>
  <path d="M22 24 C17 30 16 40 19 48 C21 53 24 55 26 55" fill="none" stroke="#FFC0B6" stroke-width="5" opacity=".8"/>
  <path d="M40 24 C46 30 47 42 44 50" fill="none" stroke="#FFC0B6" stroke-width="5" opacity=".8"/>
  <circle cx="31" cy="42" r="1.5" fill="#5A2B1E"/><circle cx="38" cy="47" r="1.4" fill="#5A2B1E"/>
</g></svg>`,
  k2_teabag: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M36 22 C42 16 46 12 50 10" fill="none" stroke="#C9A96A" stroke-width="2"/>
  <rect x="46" y="4" width="14" height="11" rx="2.5" fill="#E85D4A" stroke="#B23A2E" stroke-width="1.5" transform="rotate(12 53 9)"/>
  <path d="M20 20 L44 20 L46 52 C46 55 44 57 41 57 L23 57 C20 57 18 55 18 52 Z" fill="#F7EAD0" stroke="#C9A96A" stroke-width="1.8"/>
  <path d="M22 24 H42 L43 46 H21 Z" fill="#C69051" opacity=".85"/>
  <path d="M24 30 C28 27 34 33 40 30 M24 38 C28 35 34 41 40 38" fill="none" stroke="#9A6A2E" stroke-width="1.6" opacity=".8"/>
  <path d="M20 20 C24 16 40 16 44 20" fill="#FFF7E4" stroke="#C9A96A" stroke-width="1.6"/>
</g></svg>`,
  k2_fishbone: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linecap="round" stroke-linejoin="round">
  <path d="M12 24 C20 26 26 30 28 32 C26 34 20 38 12 40 C14 36 14 28 12 24 Z" fill="#DCE5ED" stroke="#8FA2B3" stroke-width="1.8"/>
  <circle cx="18" cy="31" r="2" fill="#5A6B7A"/>
  <path d="M28 32 H52" stroke="#B8C6D2" stroke-width="3.2"/>
  <path d="M36 32 C34 26 36 20 38 16 M40 32 C38 26 40 20 42 16 M42 32 C46 26 48 22 50 18 M36 32 C34 38 36 44 38 48 M40 32 C38 38 40 44 42 48 M42 32 C46 38 48 42 50 46" fill="none" stroke="#B8C6D2" stroke-width="2.4"/>
  <path d="M52 32 L60 24 L58 32 L60 40 Z" fill="#DCE5ED" stroke="#8FA2B3" stroke-width="1.8"/>
</g></svg>`,
  k2_coffee: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M10 34 C16 26 48 26 54 34 C52 48 44 56 32 56 C20 56 12 48 10 34 Z" fill="#F6ECD9" stroke="#C9A46E" stroke-width="1.9"/>
  <path d="M14 34 C20 28 44 28 50 34 C45 41 19 41 14 34 Z" fill="#7A4B2A"/>
  <circle cx="24" cy="34" r="1.2" fill="#4E2C16"/><circle cx="32" cy="36" r="1.2" fill="#4E2C16"/><circle cx="40" cy="33" r="1.2" fill="#4E2C16"/>
  <ellipse cx="24" cy="34" rx="5" ry="3.4" transform="rotate(-24 24 34)" fill="#5E361C" stroke="#3C2010" stroke-width="1.2"/>
  <path d="M24 31.4 C25 34 25 35 24 36.6" fill="none" stroke="#3C2010" stroke-width="1.1"/>
  <ellipse cx="44" cy="34" rx="4.4" ry="3" transform="rotate(28 44 34)" fill="#5E361C" stroke="#3C2010" stroke-width="1.2"/>
</g></svg>`,
  k2_whisk: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(-16 32 32)" fill="none" stroke-linecap="round" stroke-linejoin="round">
  <path d="M32 40 C32 28 22 26 22 16 C22 8 28 4 32 4 C36 4 42 8 42 16 C42 26 32 28 32 40 Z" stroke="#B8C6D2" stroke-width="2.2"/>
  <path d="M32 40 C32 28 27 26 27 14 C27 8 30 4 32 4 C34 4 37 8 37 14 C37 26 32 28 32 40 Z" stroke="#D2DCE5" stroke-width="2"/>
  <path d="M32 40 C32 28 16 28 16 18 C16 10 24 4 32 4 C40 4 48 10 48 18 C48 28 32 28 32 40 Z" stroke="#9FB0BF" stroke-width="2"/>
  <rect x="28" y="40" width="8" height="20" rx="4" fill="#8FA2B3" stroke="#6E8091" stroke-width="1.6"/>
</g></svg>`,
  k2_ladle: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(30 32 32)" stroke-linejoin="round" stroke-linecap="round">
  <rect x="29" y="3" width="6" height="38" rx="3" fill="#CBD6E0" stroke="#8FA2B3" stroke-width="1.6"/>
  <path d="M14 40 H50 C50 52 43 60 32 60 C21 60 14 52 14 40 Z" fill="#DCE5ED" stroke="#8FA2B3" stroke-width="1.9"/>
  <ellipse cx="32" cy="40" rx="18" ry="4.4" fill="#B8C7D3" stroke="#8FA2B3" stroke-width="1.4"/>
  <path d="M22 46 C25 52 29 54 32 54" fill="none" stroke="#FFFFFF" stroke-width="2.2" opacity=".85"/>
</g></svg>`,
  k2_spatula: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(-24 32 32)" stroke-linejoin="round" stroke-linecap="round">
  <rect x="29" y="26" width="6" height="33" rx="3" fill="#C98A4B" stroke="#96622C" stroke-width="1.6"/>
  <path d="M18 8 C18 5 20 4 22 4 H42 C44 4 46 5 46 8 V22 C46 26 44 28 40 28 H24 C20 28 18 26 18 22 Z" fill="#DCE5ED" stroke="#8FA2B3" stroke-width="1.9"/>
  <path d="M24 12 V22 M32 11 V23 M40 12 V22" stroke="#8FA2B3" stroke-width="2.4"/>
  <circle cx="32" cy="54" r="2" fill="#7A4C25"/>
</g></svg>`,
  k2_tongs: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linecap="round" stroke-linejoin="round">
  <path d="M32 10 C22 18 15 34 15 56" fill="none" stroke="#9FB0BF" stroke-width="6.5"/>
  <path d="M32 10 C42 18 49 34 49 56" fill="none" stroke="#CBD6E0" stroke-width="6.5"/>
  <circle cx="32" cy="10" r="5" fill="#8FA2B3" stroke="#6E8091" stroke-width="1.5"/>
  <path d="M11 54 L19 54 M45 54 L53 54" stroke="#6E8091" stroke-width="3"/>
  <circle cx="32" cy="10" r="1.8" fill="#E9F1F7"/>
</g></svg>`,
  k2_plate: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round">
  <circle cx="32" cy="32" r="26" fill="#FFFFFF" stroke="#9ACDE8" stroke-width="2"/>
  <circle cx="32" cy="32" r="19.5" fill="#F2FAFE" stroke="#B9DFF0" stroke-width="1.6"/>
  <circle cx="32" cy="32" r="11" fill="#FFFFFF" stroke="#CFE8F5" stroke-width="1.4"/>
  <path d="M12 24 C16 16 24 10 32 9" fill="none" stroke="#FFFFFF" stroke-width="2.6" opacity=".9"/>
</g></svg>`,
  k2_fork: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(18 32 32)" stroke-linejoin="round" stroke-linecap="round">
  <path d="M22 32 C20 25 20 16 21 8 C21 5.5 24 5.5 24 8 V17 H27 V6 C27 3.5 30 3.5 30 6 V17 H33 V6 C33 3.5 36 3.5 36 6 V17 H39 V8 C39 5.5 42 5.5 42 8 C43 16 44 25 42 32 Z" fill="#DCE5ED" stroke="#8FA2B3" stroke-width="1.8"/>
  <rect x="29.5" y="31" width="5.5" height="28" rx="2.7" fill="#CBD6E0" stroke="#8FA2B3" stroke-width="1.6"/>
</g></svg>`,
  k2_wineglass: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M17 8 H47 C47 25 42 33 32 34 C22 33 17 25 17 8 Z" fill="#EDF8FE" stroke="#9ACDE8" stroke-width="2"/>
  <path d="M20 17 H44 C43 25 39 31 32 32 C25 31 21 25 20 17 Z" fill="#CE4B6B"/>
  <path d="M32 34 V52" stroke="#9ACDE8" stroke-width="2.8"/>
  <ellipse cx="32" cy="54" rx="12" ry="3.8" fill="#DDF0FA" stroke="#9ACDE8" stroke-width="2"/>
  <path d="M22 14 C22 18 23 22 25 25" fill="none" stroke="#FFFFFF" stroke-width="2.2" opacity=".9"/>
</g></svg>`,
  k2_cup: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M48 26 C59 26 59 44 48 44" fill="none" stroke="#D9A65B" stroke-width="5.5"/>
  <path d="M14 16 H46 L42 52 C41.5 56 39 58 35 58 H25 C21 58 18.5 56 18 52 Z" fill="#FFF4E0" stroke="#D9A65B" stroke-width="1.9"/>
  <ellipse cx="30" cy="16" rx="16" ry="4.4" fill="#FBE3BD" stroke="#D9A65B" stroke-width="1.8"/>
  <ellipse cx="30" cy="17" rx="12" ry="2.6" fill="#C98A4B"/>
  <path d="M18 30 H42" stroke="#EBD3AB" stroke-width="2"/>
</g></svg>`,

  // ---------- 🏪 편의점 진열 · 1세트 ----------
  s1_milk: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M18 22 L32 10 L46 22 Z" fill="#DCEEFB" stroke="#7FAED2" stroke-width="1.8"/>
  <rect x="18" y="22" width="28" height="36" rx="3.5" fill="#FFFFFF" stroke="#7FAED2" stroke-width="1.9"/>
  <path d="M18 38 H46 V46 H18 Z" fill="#6DB6E8"/>
  <path d="M32 41.5 C30 44 29.5 45.5 32 47.5 C34.5 45.5 34 44 32 41.5 Z" fill="#FFFFFF"/>
  <path d="M22 27 H42" stroke="#BFDCEE" stroke-width="2"/>
</g></svg>`,
  s1_bananamilk: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="27" y="6" width="10" height="9" rx="2.5" fill="#F2C14E" stroke="#C69324" stroke-width="1.6"/>
  <path d="M22 18 H42 C46 22 48 28 48 36 V52 C48 56 45 58 41 58 H23 C19 58 16 56 16 52 V36 C16 28 18 22 22 18 Z" fill="#FFE27A" stroke="#C69324" stroke-width="1.9"/>
  <rect x="16" y="34" width="32" height="14" fill="#FFF9E3" opacity=".9"/>
  <path d="M22 44 C26 36 38 34 44 40 C38 48 28 50 22 44 Z" fill="#FFD94F" stroke="#C69324" stroke-width="1.5"/>
  <path d="M22 34 H49" stroke="#E5C35A" stroke-width="1.4"/>
</g></svg>`,
  s1_cola: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <ellipse cx="32" cy="14" rx="12" ry="4.4" fill="#D9DEE3" stroke="#8E9AA6" stroke-width="1.6"/>
  <path d="M20 15 V51 C20 55 25 58 32 58 C39 58 44 55 44 51 V15" fill="#E44B43" stroke="#A92C26" stroke-width="1.9"/>
  <path d="M20 27 C26 33 38 33 44 27 V36 C38 42 26 42 20 36 Z" fill="#FFFFFF" opacity=".92"/>
  <circle cx="27" cy="46" r="2" fill="#FFD34D"/><circle cx="37" cy="49" r="1.5" fill="#FFD34D"/>
  <path d="M24 18 V50" stroke="#FF9C96" stroke-width="2.4" opacity=".8"/>
</g></svg>`,
  s1_water: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="27" y="5" width="10" height="7" rx="2.5" fill="#5AA9E0" stroke="#3A7FB0" stroke-width="1.5"/>
  <path d="M27 12 H37 V17 C43 20 46 26 46 34 V51 C46 55 43 58 39 58 H25 C21 58 18 55 18 51 V34 C18 26 21 20 27 17 Z" fill="#D6F0FD" stroke="#6FB3DC" stroke-width="1.9"/>
  <path d="M18 36 H46 V48 H18 Z" fill="#7FC8EA" opacity=".9"/>
  <path d="M24 24 C22 30 22 38 24 46" fill="none" stroke="#FFFFFF" stroke-width="2.4" opacity=".9"/>
  <circle cx="36" cy="42" r="2" fill="#FFFFFF" opacity=".8"/>
</g></svg>`,
  s1_chips: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M16 12 H48 L52 50 C52 55 49 58 44 58 H20 C15 58 12 55 12 50 Z" fill="#FFC93C" stroke="#D9A021" stroke-width="1.9"/>
  <path d="M16 12 L20 16 L24 12 L28 16 L32 12 L36 16 L40 12 L44 16 L48 12" fill="none" stroke="#D9A021" stroke-width="1.6"/>
  <ellipse cx="26" cy="36" rx="9" ry="6" transform="rotate(-24 26 36)" fill="#FFE8A6" stroke="#D9A021" stroke-width="1.5"/>
  <ellipse cx="40" cy="44" rx="8" ry="5.4" transform="rotate(18 40 44)" fill="#FFE8A6" stroke="#D9A021" stroke-width="1.5"/>
  <circle cx="40" cy="28" r="5" fill="#FF8A5B" stroke="#C95A2E" stroke-width="1.4"/>
</g></svg>`,
  s1_chocopie: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <circle cx="32" cy="32" r="23" fill="#7E4A28" stroke="#4E2A14" stroke-width="2"/>
  <circle cx="32" cy="32" r="17" fill="#9A6036"/>
  <path d="M18 28 C24 22 40 22 46 28 M16 36 C24 30 40 30 48 36 M20 44 C26 39 38 39 44 44" fill="none" stroke="#C58B5A" stroke-width="2" opacity=".85"/>
  <path d="M50 24 C56 30 56 42 48 48 C52 40 52 32 50 24 Z" fill="#F7EBD9" stroke="#C9AE8C" stroke-width="1.4"/>
  <circle cx="24" cy="26" r="1.6" fill="#FFE9CF" opacity=".8"/>
</g></svg>`,
  s1_candy: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M20 32 L6 20 C10 28 10 36 6 44 Z" fill="#FFB8D0" stroke="#D9577E" stroke-width="1.7"/>
  <path d="M44 32 L58 20 C54 28 54 36 58 44 Z" fill="#FFB8D0" stroke="#D9577E" stroke-width="1.7"/>
  <ellipse cx="32" cy="32" rx="14" ry="11" fill="#FF8FB1" stroke="#D9577E" stroke-width="1.9"/>
  <path d="M22 27 C26 24 38 24 42 27 M22 37 C26 40 38 40 42 37" fill="none" stroke="#FFFFFF" stroke-width="2.2" opacity=".85"/>
  <ellipse cx="28" cy="29" rx="3" ry="2" fill="#FFFFFF" opacity=".6"/>
</g></svg>`,
  s1_cookie: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round">
  <path d="M32 9 C45 9 55 19 55 32 C55 45 45 55 32 55 C19 55 9 45 9 32 C9 26 11 21 15 17 C18 20 23 19 23 14 C23 11 25 9 27 9 Z" fill="#E0A962" stroke="#B07A35" stroke-width="1.9"/>
  <circle cx="24" cy="28" r="2.8" fill="#6B4226"/><circle cx="38" cy="24" r="2.5" fill="#6B4226"/><circle cx="40" cy="40" r="2.8" fill="#6B4226"/><circle cx="26" cy="42" r="2.4" fill="#6B4226"/><circle cx="33" cy="33" r="2" fill="#6B4226"/>
  <path d="M16 38 C20 46 28 50 36 50" fill="none" stroke="#F2C98F" stroke-width="2.2" opacity=".8"/>
</g></svg>`,
  s1_kimbap: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round">
  <circle cx="32" cy="32" r="24" fill="#2E4630" stroke="#1B2C1C" stroke-width="2"/>
  <circle cx="32" cy="32" r="19.5" fill="#FFFDF5" stroke="#D9D2BE" stroke-width="1.4"/>
  <rect x="29" y="14" width="6" height="12" rx="2" fill="#F0764B"/>
  <rect x="22" y="24" width="9" height="6" rx="2" fill="#69B356" transform="rotate(-20 26 27)"/>
  <rect x="34" y="24" width="9" height="6" rx="2" fill="#FFD34D" transform="rotate(18 38 27)"/>
  <rect x="27" y="36" width="10" height="6" rx="2" fill="#F2A7A0"/>
  <circle cx="22" cy="36" r="2.6" fill="#69B356"/><circle cx="42" cy="36" r="2.6" fill="#FFD34D"/>
</g></svg>`,
  s1_ramen: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M18 20 L22 46 C24 40 28 44 30 38 C32 44 36 40 38 46 C40 40 44 42 46 36 L48 20 Z" fill="#FFE27A" stroke="#D9A021" stroke-width="1.7"/>
  <path d="M14 22 H50 L44 54 C43.5 57 41 58 38 58 H26 C23 58 20.5 57 20 54 Z" fill="#FF6B5E" stroke="#C43F36" stroke-width="1.9"/>
  <ellipse cx="32" cy="22" rx="18" ry="4.6" fill="#FFF3D9" stroke="#C43F36" stroke-width="1.8"/>
  <path d="M18 34 H46" stroke="#FFD9D3" stroke-width="3"/>
  <path d="M26 56 V44 M38 56 V44" stroke="#FFB3AA" stroke-width="2" opacity=".8"/>
  <path d="M26 10 C24 7 27 5 25 2 M38 10 C36 7 39 5 37 2" fill="none" stroke="#C5D0DA" stroke-width="2" opacity=".9"/>
</g></svg>`,
  s1_riceball: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M32 8 L55 50 C56.5 53 55 56 51 56 H13 C9 56 7.5 53 9 50 Z" fill="#FFFDF5" stroke="#BFB7A3" stroke-width="1.9"/>
  <path d="M23 36 H41 V56 H23 Z" fill="#2E4630"/>
  <circle cx="32" cy="24" r="1.4" fill="#D9D2BE"/><circle cx="26" cy="30" r="1.2" fill="#D9D2BE"/><circle cx="38" cy="30" r="1.2" fill="#D9D2BE"/>
</g></svg>`,
  s1_hotbar: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M8 56 L56 8" stroke="#C99B5C" stroke-width="3.4"/>
  <rect x="22" y="12" width="26" height="42" rx="13" transform="rotate(45 35 33)" fill="#E8794B" stroke="#B8502A" stroke-width="1.9"/>
  <path d="M27 29 C30 32 34 36 37 39" stroke="#FFC09E" stroke-width="3" fill="none" opacity=".85"/>
  <path d="M18 44 L26 36 M20 47 L28 39" stroke="#FFE0C9" stroke-width="2" fill="none"/>
</g></svg>`,

  // ---------- 🏪 편의점 진열 · 2세트 ----------
  s2_oj: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M16 20 H48 L44 54 C43.5 57 41 59 38 59 H26 C23 59 20.5 57 20 54 Z" fill="#FFE6C4" stroke="#D9915B" stroke-width="1.9"/>
  <path d="M17.5 30 H46.5 L44 54 C43.5 57 41 59 38 59 H26 C23 59 20.5 57 20 54 Z" fill="#FFA62E"/>
  <path d="M24 14 L32 30" stroke="#E85D4A" stroke-width="3.4"/>
  <circle cx="44" cy="18" r="9" fill="#FFC93C" stroke="#E0A018" stroke-width="1.8"/>
  <path d="M44 18 V10 M44 18 L50 22 M44 18 L38 22 M44 18 L50 14 M44 18 L38 14" stroke="#FFF3C4" stroke-width="1.5"/>
  <path d="M48 28 L52 26 L56 34 L51 36 Z" fill="#FFC93C" stroke="#E0A018" stroke-width="1.4"/>
  <ellipse cx="32" cy="20" rx="16" ry="4.4" fill="#FFF1DA" stroke="#D9915B" stroke-width="1.8"/>
</g></svg>`,
  s2_icedcoffee: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M38 6 L32 26" stroke="#E85D4A" stroke-width="3.2"/>
  <path d="M14 22 H50 L45 54 C44.5 57 42 59 39 59 H25 C22 59 19.5 57 19 54 Z" fill="#F6E3C8" stroke="#C9A06B" stroke-width="1.9"/>
  <path d="M16 30 H48 L45 54 C44.5 57 42 59 39 59 H25 C22 59 19.5 57 19 54 Z" fill="#8A5A35"/>
  <rect x="22" y="34" width="9" height="9" rx="2" fill="#D9F0FB" opacity=".85" transform="rotate(-12 26 38)"/>
  <rect x="34" y="38" width="9" height="9" rx="2" fill="#D9F0FB" opacity=".85" transform="rotate(14 38 42)"/>
  <rect x="12" y="18" width="40" height="7" rx="3.5" fill="#FFFFFF" stroke="#C9A06B" stroke-width="1.8"/>
  <path d="M15 31 H49" stroke="#EBD3AB" stroke-width="1.6"/>
</g></svg>`,
  s2_greentea: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="27" y="5" width="10" height="7" rx="2.5" fill="#5B9E4B" stroke="#3D7A31" stroke-width="1.5"/>
  <path d="M27 12 H37 V17 C43 20 46 26 46 34 V51 C46 55 43 58 39 58 H25 C21 58 18 55 18 51 V34 C18 26 21 20 27 17 Z" fill="#BFE6A8" stroke="#5B9E4B" stroke-width="1.9"/>
  <path d="M18 36 H46 V48 H18 Z" fill="#FFFDF2" opacity=".9"/>
  <path d="M23 44 C28 36 38 36 42 40 C38 48 28 50 23 44 Z" fill="#7DBB6A" stroke="#3D7A31" stroke-width="1.5"/>
  <path d="M24 24 C22 30 22 38 24 46" fill="none" stroke="#FFFFFF" stroke-width="2.4" opacity=".8"/>
</g></svg>`,
  s2_sparkling: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="27" y="5" width="10" height="7" rx="2.5" fill="#4BA3D3" stroke="#1F6690" stroke-width="1.5"/>
  <path d="M27 12 H37 V17 C43 20 46 26 46 34 V51 C46 55 43 58 39 58 H25 C21 58 18 55 18 51 V34 C18 26 21 20 27 17 Z" fill="#E3F6FF" stroke="#4BA3D3" stroke-width="1.9"/>
  <path d="M18 38 H46 V50 H18 Z" fill="#9AD8F5" opacity=".8"/>
  <circle cx="26" cy="30" r="2.6" fill="#FFFFFF" stroke="#4BA3D3" stroke-width="1.2"/>
  <circle cx="36" cy="26" r="2" fill="#FFFFFF" stroke="#4BA3D3" stroke-width="1.2"/>
  <circle cx="32" cy="44" r="2.8" fill="#FFFFFF" stroke="#4BA3D3" stroke-width="1.2"/>
  <circle cx="40" cy="40" r="1.8" fill="#FFFFFF" stroke="#4BA3D3" stroke-width="1.2"/>
  <circle cx="25" cy="48" r="1.6" fill="#FFFFFF" stroke="#4BA3D3" stroke-width="1.2"/>
</g></svg>`,
  s2_jelly: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M14 22 H50 L45 54 C44.5 57 42 59 39 59 H25 C22 59 19.5 57 19 54 Z" fill="#FFE9F0" stroke="#E88FB0" stroke-width="1.9"/>
  <path d="M16 26 C16 18 24 12 32 12 C40 12 48 18 48 26 Z" fill="#FF7FA8" stroke="#D9577E" stroke-width="1.8"/>
  <ellipse cx="32" cy="26" rx="16" ry="4" fill="#FFB3CB" stroke="#D9577E" stroke-width="1.6"/>
  <path d="M22 36 C26 42 38 42 42 36" fill="none" stroke="#FFC4D6" stroke-width="2.2"/>
  <circle cx="30" cy="36" r="2.6" fill="#FFD34D"/><circle cx="37" cy="46" r="2.2" fill="#FFD34D"/>
  <path d="M22 20 C23 16 26 14 29 13" fill="none" stroke="#FFFFFF" stroke-width="2" opacity=".8"/>
</g></svg>`,
  s2_chocolate: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(-10 32 32)" stroke-linejoin="round" stroke-linecap="round">
  <rect x="16" y="8" width="32" height="48" rx="4" fill="#6B3F22" stroke="#452510" stroke-width="1.9"/>
  <path d="M16 24 H48 M16 40 H48 M27 8 V40 M37 8 V40" stroke="#452510" stroke-width="1.6"/>
  <rect x="16" y="6" width="32" height="8" rx="3" fill="#8A5632" stroke="#452510" stroke-width="1.4"/>
  <path d="M14 42 H50 L48 56 C47.5 58 45.5 59 43 59 H21 C18.5 59 16.5 58 16 56 Z" fill="#EDE3F7" stroke="#B9A6CC" stroke-width="1.7"/>
  <path d="M22 48 H42" stroke="#B9A6CC" stroke-width="2"/>
</g></svg>`,
  s2_popcorn: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <circle cx="22" cy="18" r="7" fill="#FFF3D6" stroke="#D9B36A" stroke-width="1.6"/>
  <circle cx="33" cy="13" r="8" fill="#FFF8E4" stroke="#D9B36A" stroke-width="1.6"/>
  <circle cx="44" cy="18" r="7" fill="#FFF3D6" stroke="#D9B36A" stroke-width="1.6"/>
  <circle cx="28" cy="24" r="6" fill="#FFF8E4" stroke="#D9B36A" stroke-width="1.6"/>
  <circle cx="39" cy="24" r="6" fill="#FFF3D6" stroke="#D9B36A" stroke-width="1.6"/>
  <path d="M14 26 H50 L45 56 H19 Z" fill="#FFFFFF" stroke="#E85D4A" stroke-width="1.9"/>
  <path d="M18 26 L22 56 M26 26 L28 56 M36 26 L36 56 M46 26 L42 56" stroke="#E85D4A" stroke-width="4"/>
</g></svg>`,
  s2_crackers: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="10" y="24" width="38" height="30" rx="5" transform="rotate(-8 29 39)" fill="#EBC98D" stroke="#B98B45" stroke-width="1.9"/>
  <rect x="18" y="10" width="38" height="30" rx="5" transform="rotate(6 37 25)" fill="#F4DCA8" stroke="#B98B45" stroke-width="1.9"/>
  <g fill="#B98B45"><circle cx="28" cy="19" r="1.6"/><circle cx="37" cy="17" r="1.6"/><circle cx="46" cy="20" r="1.6"/><circle cx="30" cy="28" r="1.6"/><circle cx="40" cy="27" r="1.6"/><circle cx="48" cy="30" r="1.6"/></g>
  <g fill="#B98B45" opacity=".8"><circle cx="20" cy="38" r="1.5"/><circle cx="30" cy="40" r="1.5"/><circle cx="40" cy="36" r="1.5"/></g>
</g></svg>`,
  s2_sandwich: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M8 52 L56 52 L32 12 Z" fill="#F7E3B0" stroke="#C9A05B" stroke-width="2"/>
  <path d="M15 44 L49 44" stroke="#69B356" stroke-width="4" stroke-linecap="round"/>
  <path d="M17 38 L47 38" stroke="#F0764B" stroke-width="3.4" stroke-linecap="round"/>
  <path d="M20 31 L44 31" stroke="#FFD34D" stroke-width="3.4" stroke-linecap="round"/>
  <path d="M24 24 L40 24" stroke="#F7E3B0" stroke-width="3.4"/>
  <path d="M32 13 L32 52" stroke="#D9B877" stroke-width="1.2" opacity=".4"/>
</g></svg>`,
  s2_bento: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round">
  <rect x="6" y="16" width="52" height="36" rx="7" fill="#E85D4A" stroke="#B23A2E" stroke-width="2"/>
  <rect x="11" y="20" width="42" height="28" rx="4" fill="#2F2A25"/>
  <ellipse cx="22" cy="29" rx="8" ry="6" fill="#FFFDF5"/>
  <circle cx="22" cy="40" r="4.5" fill="#E85D4A"/><circle cx="22" cy="40" r="2" fill="#FFD34D"/>
  <rect x="31" y="23" width="9" height="9" rx="2" fill="#FFD34D"/>
  <rect x="42" y="23" width="9" height="10" rx="2" fill="#69B356"/>
  <rect x="31" y="35" width="20" height="10" rx="2" fill="#F2A7A0"/>
  <path d="M34 40 H48" stroke="#D9756A" stroke-width="1.6"/>
</g></svg>`,
  s2_tteokbokki: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M15 22 H49 L44 54 C43.5 57 41 59 38 59 H26 C23 59 20.5 57 20 54 Z" fill="#FFF0E0" stroke="#D9A65B" stroke-width="1.9"/>
  <ellipse cx="32" cy="22" rx="17" ry="4.6" fill="#E44B43" stroke="#A92C26" stroke-width="1.8"/>
  <ellipse cx="26" cy="21" rx="5" ry="3" fill="#FFF8EC" stroke="#D9A65B" stroke-width="1.2"/>
  <ellipse cx="36" cy="23" rx="5" ry="3" fill="#FFF8EC" stroke="#D9A65B" stroke-width="1.2"/>
  <ellipse cx="31" cy="19" rx="4" ry="2.4" fill="#FFE0C9" stroke="#D9756A" stroke-width="1.2"/>
  <circle cx="40" cy="18" r="1.4" fill="#69B356"/><circle cx="22" cy="19" r="1.4" fill="#69B356"/>
  <path d="M18 38 H46" stroke="#E85D4A" stroke-width="3"/>
  <path d="M25 10 C23 7 26 5 24 2 M39 10 C37 7 40 5 38 2" fill="none" stroke="#C5D0DA" stroke-width="2" opacity=".9"/>
</g></svg>`,
  s2_sausage: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M6 58 L58 6" stroke="#C99B5C" stroke-width="3.4"/>
  <rect x="17" y="20" width="30" height="24" rx="12" transform="rotate(-45 32 32)" fill="#E8794B" stroke="#B8502A" stroke-width="1.9"/>
  <path d="M20 40 C24 36 28 32 32 28" stroke="#FFC09E" stroke-width="3" fill="none" opacity=".85"/>
  <path d="M36 22 L40 26 M40 18 L44 22 M32 26 L36 30" stroke="#FFD34D" stroke-width="2.4" fill="none"/>
  <rect x="42" y="10" width="12" height="10" rx="3" transform="rotate(-45 48 15)" fill="#FFF8E4" stroke="#C99B5C" stroke-width="1.5"/>
</g></svg>`,

  // ---------- 🧳 여행 가방 · 1세트 ----------
  t1_tshirt: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M22 11 L9 20 L14 31 L20 28 V56 H44 V28 L50 31 L55 20 L42 11 C40 17 36 20 32 20 C28 20 24 17 22 11 Z" fill="#7FB8E8" stroke="#4E86BE" stroke-width="1.9"/>
  <path d="M22 11 C24 17 28 20 32 20 C36 20 40 17 42 11" fill="none" stroke="#4E86BE" stroke-width="2"/>
  <path d="M26 40 H38" stroke="#BFE0FA" stroke-width="2.4"/>
</g></svg>`,
  t1_shorts: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M16 14 H48 L53 48 L39 53 L32 31 L25 53 L11 48 Z" fill="#FFB25B" stroke="#D9822A" stroke-width="1.9"/>
  <path d="M16 20 H48" stroke="#D9822A" stroke-width="2.2"/>
  <path d="M32 22 V31" stroke="#D9822A" stroke-width="2" stroke-linecap="round"/>
</g></svg>`,
  t1_cap: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M14 35 C14 21 23 12 32 12 C41 12 50 21 50 35 Z" fill="#FFF0D6" stroke="#D9A95B" stroke-width="1.9"/>
  <path d="M27 15 C26 22 26 28 27 34 M37 15 C38 22 38 28 37 34" fill="none" stroke="#D9A95B" stroke-width="1.5" opacity=".8"/>
  <path d="M10 36 C28 29 46 31 60 43 C46 47 22 46 10 36 Z" fill="#FFD27D" stroke="#D9A95B" stroke-width="1.9"/>
  <circle cx="32" cy="12" r="3.4" fill="#E85D4A" stroke="#B23A2E" stroke-width="1.4"/>
</g></svg>`,
  t1_sunglasses: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M6 26 L14 26 M50 26 L58 26" stroke="#1E2B3C" stroke-width="4"/>
  <rect x="8" y="22" width="21" height="15" rx="7" fill="#3B4B63" stroke="#1E2B3C" stroke-width="2"/>
  <rect x="35" y="22" width="21" height="15" rx="7" fill="#3B4B63" stroke="#1E2B3C" stroke-width="2"/>
  <path d="M29 27 C31 24 33 24 35 27" fill="none" stroke="#1E2B3C" stroke-width="2.4"/>
  <path d="M12 27 C14 25 18 25 21 27" fill="none" stroke="#9AD3F0" stroke-width="2.2" opacity=".85"/>
  <path d="M39 27 C41 25 45 25 48 27" fill="none" stroke="#9AD3F0" stroke-width="2.2" opacity=".85"/>
</g></svg>`,
  t1_coat: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M24 9 L10 21 L14 40 L20 38 L18 58 H46 L44 38 L50 40 L54 21 L40 9 L32 18 Z" fill="#B9895E" stroke="#7E5734" stroke-width="1.9"/>
  <path d="M24 9 L32 22 L40 9 M32 22 V56" fill="none" stroke="#7E5734" stroke-width="1.8"/>
  <circle cx="36" cy="30" r="1.6" fill="#F2D7B0"/><circle cx="36" cy="38" r="1.6" fill="#F2D7B0"/><circle cx="36" cy="46" r="1.6" fill="#F2D7B0"/>
  <path d="M12 26 L19 37 M52 26 L45 37" stroke="#7E5734" stroke-width="1.6" fill="none"/>
</g></svg>`,
  t1_scarf: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M36 28 L48 26 L47 55 C43 58 37 55 37 50 Z" fill="#E85D4A" stroke="#B23A2E" stroke-width="1.9"/>
  <path d="M12 18 C22 11 40 11 52 18 L47 31 C38 26 26 26 17 31 Z" fill="#F27463" stroke="#B23A2E" stroke-width="1.9"/>
  <path d="M20 22 L24 28 M30 20 L32 27 M40 20 L42 27" stroke="#FFD9D0" stroke-width="2.4" fill="none"/>
  <path d="M38 38 H47 M38 44 H47 M38 50 H47" stroke="#FFD9D0" stroke-width="2.2"/>
</g></svg>`,
  t1_gloves: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <g transform="rotate(-12 22 32)">
    <path d="M12 22 C12 16 15 14 17 16 L18 26 L19 12 C19 9 23 9 23 12 L23 25 L24 11 C24 8 28 8 28 11 L28 25 L29 14 C29 11 33 11 33 14 L33 28 C33 40 30 50 26 54 H16 C13 48 12 36 12 22 Z" fill="#7A9BE0" stroke="#4E6CB8" stroke-width="1.8"/>
    <rect x="14" y="46" width="14" height="8" rx="3" fill="#BFD0F5" stroke="#4E6CB8" stroke-width="1.4"/>
  </g>
  <g transform="rotate(14 44 32)">
    <path d="M34 24 C34 18 37 16 39 18 L40 28 L41 14 C41 11 45 11 45 14 L45 27 L46 13 C46 10 50 10 50 13 L50 27 L51 16 C51 13 55 13 55 16 L55 30 C55 42 52 52 48 56 H38 C35 50 34 38 34 24 Z" fill="#FF9FB0" stroke="#D96B80" stroke-width="1.8"/>
    <rect x="36" y="48" width="14" height="8" rx="3" fill="#FFD3DC" stroke="#D96B80" stroke-width="1.4"/>
  </g>
</g></svg>`,
  t1_beanie: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <circle cx="32" cy="8" r="6" fill="#FFF0D6" stroke="#D9A95B" stroke-width="1.7"/>
  <path d="M12 42 C12 23 22 13 32 13 C42 13 52 23 52 42 Z" fill="#58B368" stroke="#2C7A3E" stroke-width="1.9"/>
  <path d="M24 15 C23 24 23 32 24 40 M40 15 C41 24 41 32 40 40" fill="none" stroke="#2C7A3E" stroke-width="1.5" opacity=".6"/>
  <rect x="9" y="40" width="46" height="12" rx="6" fill="#8FD69C" stroke="#2C7A3E" stroke-width="1.9"/>
  <path d="M18 42 V50 M26 42 V50 M34 42 V50 M42 42 V50 M48 42 V50" stroke="#2C7A3E" stroke-width="1.6" opacity=".6"/>
</g></svg>`,
  t1_passport: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="14" y="8" width="36" height="48" rx="5" fill="#2E5C9A" stroke="#1D3B66" stroke-width="2"/>
  <path d="M20 8 V56" stroke="#1D3B66" stroke-width="1.8" opacity=".7"/>
  <circle cx="35" cy="27" r="9" fill="none" stroke="#F2C14E" stroke-width="2"/>
  <ellipse cx="35" cy="27" rx="4" ry="9" fill="none" stroke="#F2C14E" stroke-width="1.5"/>
  <path d="M26 27 H44 M27.5 22 H42.5 M27.5 32 H42.5" stroke="#F2C14E" stroke-width="1.4" fill="none"/>
  <path d="M28 42 H42 M28 47 H38" stroke="#F2C14E" stroke-width="2.2"/>
</g></svg>`,
  t1_charger: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="16" y="12" width="22" height="19" rx="5" fill="#FFFFFF" stroke="#8FA2B3" stroke-width="1.9"/>
  <rect x="21" y="6" width="4" height="8" rx="1.5" fill="#8FA2B3"/><rect x="29" y="6" width="4" height="8" rx="1.5" fill="#8FA2B3"/>
  <path d="M27 31 C27 40 36 40 36 46 C36 50 42 52 46 50" fill="none" stroke="#5A6B7A" stroke-width="3.4"/>
  <rect x="44" y="44" width="12" height="12" rx="4" fill="#8FA2B3" stroke="#5A6B7A" stroke-width="1.6"/>
  <path d="M49 47 V53" stroke="#FFFFFF" stroke-width="2"/>
</g></svg>`,
  t1_toothbrush: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(-28 32 32)" stroke-linejoin="round" stroke-linecap="round">
  <rect x="20" y="28" width="42" height="8" rx="4" fill="#6DB6E8" stroke="#4E86BE" stroke-width="1.8"/>
  <rect x="4" y="25" width="20" height="14" rx="6" fill="#FFFFFF" stroke="#4E86BE" stroke-width="1.8"/>
  <path d="M8 22 V25 M13 22 V25 M18 22 V25 M8 39 V42 M13 39 V42 M18 39 V42" stroke="#4E86BE" stroke-width="2.2"/>
  <path d="M28 28 C30 23 36 22 40 25 C37 28 33 30 28 28 Z" fill="#8FD69C" stroke="#4E9A5B" stroke-width="1.4"/>
</g></svg>`,
  t1_umbrella: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M32 6 V10" stroke="#7A5C3E" stroke-width="3"/>
  <path d="M7 35 C7 16 20 8 32 8 C44 8 57 16 57 35 C52 30 46 30 42 35 C39 30 25 30 22 35 C18 30 12 30 7 35 Z" fill="#E85D4A" stroke="#B23A2E" stroke-width="1.9"/>
  <path d="M32 10 C25 18 22 26 22 35 M32 10 C39 18 42 26 42 35 M32 10 V35" fill="none" stroke="#B23A2E" stroke-width="1.5" opacity=".7"/>
  <path d="M32 35 V53 C32 60 23 60 23 54" fill="none" stroke="#7A5C3E" stroke-width="3.2"/>
</g></svg>`,

  // ---------- 🧳 여행 가방 · 2세트 ----------
  t2_swimsuit: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M22 10 C26 14 38 14 42 10 C47 17 46 25 41 29 C44 37 44 47 40 56 C36 59 28 59 24 56 C20 47 20 37 23 29 C18 25 17 17 22 10 Z" fill="#4BA3D3" stroke="#1F6690" stroke-width="1.9"/>
  <path d="M25 29 C29 32 35 32 39 29" fill="none" stroke="#BFE6F7" stroke-width="2.4"/>
  <path d="M24 44 C29 48 35 48 40 44" fill="none" stroke="#BFE6F7" stroke-width="2.4"/>
  <circle cx="32" cy="37" r="2.4" fill="#FFD34D"/>
</g></svg>`,
  t2_sandals: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <g transform="rotate(-16 24 34)">
    <ellipse cx="24" cy="36" rx="12" ry="22" fill="#F2C14E" stroke="#C69324" stroke-width="1.9"/>
    <path d="M15 28 C20 25 28 25 33 28 M14 38 C20 35 28 35 34 38 M22 14 V58" fill="none" stroke="#C69324" stroke-width="2.2"/>
  </g>
  <g transform="rotate(14 42 34)">
    <ellipse cx="42" cy="36" rx="12" ry="22" fill="#FF9FB0" stroke="#D96B80" stroke-width="1.9"/>
    <path d="M33 28 C38 25 46 25 51 28 M32 38 C38 35 46 35 52 38 M40 14 V58" fill="none" stroke="#D96B80" stroke-width="2.2"/>
  </g>
</g></svg>`,
  t2_tanktop: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M22 10 L15 16 C13 22 13 28 15 33 L19 33 V56 H45 V33 L49 33 C51 28 51 22 49 16 L42 10 C40 16 36 20 32 20 C28 20 24 16 22 10 Z" fill="#FF9FB0" stroke="#D96B80" stroke-width="1.9"/>
  <path d="M20 42 H44" stroke="#FFD3DC" stroke-width="2.6"/>
</g></svg>`,
  t2_linen: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M22 12 L11 22 L15 34 L20 31 V56 H44 V31 L49 34 L53 22 L42 12 L32 20 Z" fill="#F4EBD3" stroke="#C9B98A" stroke-width="1.9"/>
  <path d="M22 12 L32 20 L42 12" fill="none" stroke="#C9B98A" stroke-width="2"/>
  <path d="M32 20 V56" stroke="#C9B98A" stroke-width="1.6"/>
  <circle cx="32" cy="28" r="1.5" fill="#C9B98A"/><circle cx="32" cy="36" r="1.5" fill="#C9B98A"/><circle cx="32" cy="44" r="1.5" fill="#C9B98A"/>
  <rect x="36" y="26" width="7" height="8" rx="1.5" fill="none" stroke="#C9B98A" stroke-width="1.4"/>
</g></svg>`,
  t2_padded: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M24 9 L9 21 L13 42 L19 40 L17 58 H47 L45 40 L51 42 L55 21 L40 9 L32 18 Z" fill="#3F6FB5" stroke="#26497C" stroke-width="1.9"/>
  <path d="M24 9 L32 20 L40 9 M32 20 V56" fill="none" stroke="#26497C" stroke-width="1.8"/>
  <path d="M11 26 H54 M12 34 H53 M12 42 H53 M14 50 H50" stroke="#8FB3E6" stroke-width="1.8" fill="none" opacity=".8"/>
</g></svg>`,
  t2_sweater: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M22 11 L8 23 L12 45 L18 43 V56 H46 V43 L52 45 L56 23 L42 11 C40 17 36 20 32 20 C28 20 24 17 22 11 Z" fill="#D99A5B" stroke="#A66F38" stroke-width="1.9"/>
  <path d="M18 36 L22 32 L26 36 L30 32 L34 36 L38 32 L42 36 L46 32" fill="none" stroke="#FFE0BD" stroke-width="2.2"/>
  <path d="M20 44 L24 40 L28 44 L32 40 L36 44 L40 40 L44 44" fill="none" stroke="#FFE0BD" stroke-width="2" opacity=".8"/>
  <path d="M22 11 C24 17 28 20 32 20 C36 20 40 17 42 11" fill="none" stroke="#A66F38" stroke-width="2.2"/>
</g></svg>`,
  t2_earmuffs: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M10 42 C10 18 54 18 54 42" fill="none" stroke="#7A9BE0" stroke-width="6.5"/>
  <circle cx="11" cy="43" r="10" fill="#FF9FB0" stroke="#D96B80" stroke-width="1.9"/>
  <circle cx="53" cy="43" r="10" fill="#FF9FB0" stroke="#D96B80" stroke-width="1.9"/>
  <circle cx="11" cy="43" r="4.5" fill="#FFD3DC"/><circle cx="53" cy="43" r="4.5" fill="#FFD3DC"/>
</g></svg>`,
  t2_thermalsocks: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M14 10 H28 V38 C28 44 44 44 46 50 C46 56 38 56 32 54 C22 52 14 48 14 38 Z" fill="#F2953A" stroke="#C46A18" stroke-width="1.9"/>
  <path d="M14 16 H28 M14 22 H28" stroke="#FFF3E0" stroke-width="2.6"/>
  <path d="M38 10 H52 V38 C52 44 60 46 60 52 C60 58 54 58 50 56" fill="#FFC07E" stroke="#C46A18" stroke-width="1.7" opacity=".9" transform="translate(-2 2)"/>
  <path d="M24 36 C28 42 36 44 42 46" fill="none" stroke="#FFD9B5" stroke-width="2.4"/>
</g></svg>`,
  t2_powerbank: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="18" y="10" width="28" height="44" rx="7" fill="#4B5563" stroke="#2A313B" stroke-width="2"/>
  <rect x="24" y="26" width="16" height="16" rx="3" fill="#FDE68A" stroke="#D9A021" stroke-width="1.4"/>
  <path d="M33 28 L29.5 35 H32.5 L31 41 L35 33.5 H32 Z" fill="#E8794B"/>
  <circle cx="25" cy="18" r="2" fill="#9AE6A8"/><circle cx="31" cy="18" r="2" fill="#9AE6A8"/><circle cx="37" cy="18" r="2" fill="#6B7684"/>
  <rect x="28" y="54" width="8" height="4" rx="2" fill="#2A313B"/>
</g></svg>`,
  t2_ticket: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="6" y="18" width="52" height="28" rx="5" fill="#FFFFFF" stroke="#6DB6E8" stroke-width="2"/>
  <path d="M22 18 V46" stroke="#BFDCF2" stroke-width="2" stroke-dasharray="4 4"/>
  <circle cx="14" cy="32" r="5" fill="#FFD34D" stroke="#D9A021" stroke-width="1.4"/>
  <path d="M28 27 H50 M28 33 H44 M28 39 H38" stroke="#BFDCF2" stroke-width="2.4"/>
  <path d="M40 22 l9 -2 l1 3 l-3 0.6 l-0.4 2.6 l-1.6 -2 l-5 1 Z" fill="#5C7FA8" transform="translate(2 14)"/>
</g></svg>`,
  t2_camera: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="24" y="14" width="16" height="9" rx="3" fill="#4B5563" stroke="#2A313B" stroke-width="1.8"/>
  <rect x="8" y="21" width="48" height="30" rx="7" fill="#4B5563" stroke="#2A313B" stroke-width="2"/>
  <circle cx="32" cy="36" r="11" fill="#8FA2B3" stroke="#2A313B" stroke-width="1.8"/>
  <circle cx="32" cy="36" r="6.5" fill="#2A313B"/>
  <circle cx="29" cy="33" r="2" fill="#DCE5ED" opacity=".85"/>
  <circle cx="47" cy="28" r="2.4" fill="#FFD34D"/>
  <rect x="12" y="26" width="6" height="4" rx="1.5" fill="#9FB0BF"/>
</g></svg>`,
  t2_neckpillow: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round" fill="none">
  <path d="M30 52 C18 52 10 44 10 34 C10 21 20 12 32 12 C44 12 54 21 54 34 C54 44 46 52 34 52" stroke="#6FA8DC" stroke-width="13"/>
  <path d="M30 52 C18 52 10 44 10 34 C10 21 20 12 32 12 C44 12 54 21 54 34 C54 44 46 52 34 52" stroke="#A9D3F5" stroke-width="6"/>
  <circle cx="30" cy="52" r="6.5" fill="#6FA8DC"/><circle cx="34" cy="52" r="6.5" fill="#6FA8DC"/>
  <circle cx="30" cy="52" r="6.5" fill="#A9D3F5"/><circle cx="34" cy="52" r="6.5" fill="#A9D3F5"/>
</g></svg>`,

  // ---------- ⏰ 동사 시제 카드 아이콘 15개 ----------
  v_go: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <g fill="#7FB8E8" stroke="#4E86BE" stroke-width="1.8">
    <ellipse cx="31" cy="39" rx="11" ry="15"/>
    <circle cx="21" cy="19" r="4"/><circle cx="28" cy="15" r="4"/><circle cx="35" cy="14" r="3.8"/><circle cx="41" cy="16" r="3.4"/><circle cx="46" cy="20" r="3"/>
  </g>
  <path d="M6 30 H13 M4 38 H11 M6 46 H13" stroke="#9CC7EA" stroke-width="2.6" fill="none"/>
</g></svg>`,
  v_eat: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <ellipse cx="32" cy="28" rx="16" ry="7" fill="#FFFDF5" stroke="#C9B98A" stroke-width="1.8"/>
  <path d="M8 31 H56 C56 46 46 57 32 57 C18 57 8 46 8 31 Z" fill="#FF9F68" stroke="#C96A2E" stroke-width="1.9"/>
  <ellipse cx="32" cy="31" rx="24" ry="5" fill="#FFE0C2" stroke="#C96A2E" stroke-width="1.6"/>
  <path d="M24 10 C22 7 25 5 23 2 M40 10 C38 7 41 5 39 2" fill="none" stroke="#C5D0DA" stroke-width="2.4"/>
  <path d="M44 20 L54 8" stroke="#C98A4B" stroke-width="3.4"/>
</g></svg>`,
  v_see: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M5 32 C15 15 49 15 59 32 C49 49 15 49 5 32 Z" fill="#FFFFFF" stroke="#3A4A5C" stroke-width="2.2"/>
  <circle cx="32" cy="32" r="11.5" fill="#4BA3D3" stroke="#1F6690" stroke-width="1.8"/>
  <circle cx="32" cy="32" r="5.4" fill="#1E2B3C"/>
  <circle cx="28" cy="28" r="2.4" fill="#FFFFFF" opacity=".9"/>
  <path d="M10 18 L7 13 M20 12 L18 6 M44 12 L46 6 M54 18 L57 13" stroke="#3A4A5C" stroke-width="2.2" fill="none"/>
</g></svg>`,
  v_sleep: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M38 8 C24 12 14 25 19 40 C23 52 36 58 48 53 C37 48 32 36 35 23 C36 17 38 12 38 8 Z" fill="#FFD34D" stroke="#D9A021" stroke-width="1.9"/>
  <path d="M44 14 h9 l-9 9 h9 M54 28 h7 l-7 7 h7" fill="none" stroke="#4BA3D3" stroke-width="2.6" stroke-linejoin="round"/>
  <circle cx="46" cy="46" r="2" fill="#FFE79A"/><circle cx="54" cy="20" r="1.6" fill="#FFE79A"/>
</g></svg>`,
  v_study: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M8 18 C18 14 26 16 32 21 C38 16 46 14 56 18 V50 C46 46 38 48 32 53 C26 48 18 46 8 50 Z" fill="#FFFDF5" stroke="#8FA2B3" stroke-width="1.9"/>
  <path d="M32 21 V53" stroke="#8FA2B3" stroke-width="1.8"/>
  <path d="M14 26 C20 24 25 25 28 27 M14 33 C20 31 25 32 28 34 M36 27 C40 25 44 24 50 26 M36 34 C40 32 44 31 50 33" fill="none" stroke="#C5D0DA" stroke-width="2"/>
  <rect x="38" y="4" width="8" height="22" rx="2" fill="#FFC93C" stroke="#D9A021" stroke-width="1.6" transform="rotate(28 42 15)"/>
  <path d="M52 34 l6 4 l-6 4 Z" fill="#E85D4A" stroke="#B23A2E" stroke-width="1.4" transform="rotate(28 42 15)"/>
</g></svg>`,
  v_buy: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M24 24 C24 9 40 9 40 24" fill="none" stroke="#D96B80" stroke-width="3.6"/>
  <path d="M13 24 H51 L47 56 H17 Z" fill="#FF9FB0" stroke="#D96B80" stroke-width="1.9"/>
  <path d="M32 32 C30 35 27 37 28.5 39.5 C29.5 41 31 41 32 40 C33 41 34.5 41 35.5 39.5 C37 37 34 35 32 32 Z" fill="#FFFFFF" opacity=".9"/>
</g></svg>`,
  v_meet: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M8 56 C8 41 15 35 22 35 C29 35 35 41 35 56 Z" fill="#7FB8E8" stroke="#4E86BE" stroke-width="1.9"/>
  <path d="M29 56 C29 41 36 35 43 35 C50 35 56 41 56 56 Z" fill="#FFB25B" stroke="#D9822A" stroke-width="1.9"/>
  <circle cx="22" cy="23" r="9" fill="#FFD1A6" stroke="#C98A5B" stroke-width="1.9"/>
  <circle cx="43" cy="23" r="9" fill="#FFE0C2" stroke="#C98A5B" stroke-width="1.9"/>
  <circle cx="19" cy="23" r="1.4" fill="#4A3220"/><circle cx="25" cy="23" r="1.4" fill="#4A3220"/>
  <circle cx="40" cy="23" r="1.4" fill="#4A3220"/><circle cx="46" cy="23" r="1.4" fill="#4A3220"/>
  <path d="M19 27 C21 29 24 29 26 27 M40 27 C42 29 45 29 47 27" fill="none" stroke="#C98A5B" stroke-width="1.6"/>
  <path d="M31 46 L34 42 L37 46 L34 50 Z" fill="#E85D4A"/>
</g></svg>`,
  v_read: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M8 16 C18 12 26 14 32 20 C38 14 46 12 56 16 V50 C46 46 38 48 32 53 C26 48 18 46 8 50 Z" fill="#E4F5E7" stroke="#4E9A5B" stroke-width="1.9"/>
  <path d="M32 20 V53" stroke="#4E9A5B" stroke-width="1.8"/>
  <path d="M14 25 C20 23 25 24 28 26 M14 32 C20 30 25 31 28 33 M14 39 C20 37 25 38 28 40" fill="none" stroke="#9BD0A6" stroke-width="2"/>
  <path d="M40 16 V36 L44 32 L48 36 V15 Z" fill="#E85D4A" stroke="#B23A2E" stroke-width="1.4"/>
</g></svg>`,
  v_drink: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M14 18 H50 L45 56 L19 56 Z" fill="#EAF6FC" stroke="#6FB3DC" stroke-width="1.9"/>
  <path d="M17 28 H47 L45 56 L19 56 Z" fill="#9AD3F0"/>
  <path d="M38 6 L32 26" stroke="#E85D4A" stroke-width="3.4"/>
  <ellipse cx="32" cy="18" rx="18" ry="4.4" fill="#F7FCFF" stroke="#6FB3DC" stroke-width="1.8"/>
  <circle cx="26" cy="40" r="2.4" fill="#FFFFFF" opacity=".85"/><circle cx="36" cy="46" r="2" fill="#FFFFFF" opacity=".85"/>
</g></svg>`,
  v_make: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M40 16 L54 6" stroke="#C98A4B" stroke-width="4"/>
  <path d="M10 32 H54 C54 46 44 56 32 56 C20 56 10 46 10 32 Z" fill="#FFD27D" stroke="#C69324" stroke-width="1.9"/>
  <ellipse cx="32" cy="32" rx="22" ry="5" fill="#FFF3D6" stroke="#C69324" stroke-width="1.7"/>
  <path d="M22 42 C26 48 32 51 38 50" fill="none" stroke="#FFF3D6" stroke-width="2.4"/>
  <path d="M50 18 l3 6 l6 2 l-6 2 l-3 6 l-3 -6 l-6 -2 l6 -2 Z" fill="#FFC93C" stroke="#E2A60E" stroke-width="1.3"/>
</g></svg>`,
  v_listen: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M22 54 C12 46 12 32 18 22 C24 11 40 8 47 17 C53 25 50 34 43 39 C38 42 37 46 37 54" fill="none" stroke="#C98A5B" stroke-width="6"/>
  <path d="M22 54 C12 46 12 32 18 22 C24 11 40 8 47 17 C53 25 50 34 43 39 C38 42 37 46 37 54" fill="none" stroke="#FFD1A6" stroke-width="2.4"/>
  <path d="M30 26 C30 20 38 19 39 25 C40 30 33 31 33 38" fill="none" stroke="#C98A5B" stroke-width="3.4"/>
  <path d="M50 28 C54 32 54 40 50 44 M55 22 C62 29 62 43 55 50" fill="none" stroke="#4BA3D3" stroke-width="2.6"/>
</g></svg>`,
  v_write: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="8" y="10" width="34" height="44" rx="5" fill="#FFFFFF" stroke="#8FA2B3" stroke-width="1.9"/>
  <path d="M14 20 H34 M14 27 H34 M14 34 H28" stroke="#C5D0DA" stroke-width="2.2"/>
  <g transform="rotate(38 40 36)">
    <rect x="35" y="10" width="9" height="32" rx="2" fill="#FFC93C" stroke="#D9A021" stroke-width="1.6"/>
    <rect x="35" y="6" width="9" height="6" rx="2" fill="#E85D4A" stroke="#B23A2E" stroke-width="1.4"/>
    <path d="M35 42 L39.5 52 L44 42 Z" fill="#F2D7B0" stroke="#A66F38" stroke-width="1.4"/>
    <path d="M37.8 48 L39.5 52 L41.2 48 Z" fill="#4A3220"/>
  </g>
</g></svg>`,
  v_take: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="7" y="14" width="50" height="32" rx="8" fill="#FFC93C" stroke="#C69324" stroke-width="1.9"/>
  <rect x="12" y="19" width="18" height="12" rx="3" fill="#CDEBFB" stroke="#6FA8C9" stroke-width="1.4"/>
  <rect x="34" y="19" width="18" height="12" rx="3" fill="#CDEBFB" stroke="#6FA8C9" stroke-width="1.4"/>
  <circle cx="20" cy="49" r="6.5" fill="#4B5563" stroke="#2A313B" stroke-width="1.6"/><circle cx="20" cy="49" r="2.4" fill="#DCE5ED"/>
  <circle cx="44" cy="49" r="6.5" fill="#4B5563" stroke="#2A313B" stroke-width="1.6"/><circle cx="44" cy="49" r="2.4" fill="#DCE5ED"/>
  <circle cx="52" cy="36" r="2.4" fill="#FFF3D6"/><circle cx="12" cy="36" r="2.4" fill="#E8794B"/>
  <path d="M26 38 H38" stroke="#C69324" stroke-width="2.4"/>
</g></svg>`,
  v_speak: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M10 10 H50 C53 10 55 12 55 15 V38 C55 41 53 43 50 43 H31 L19 55 V43 H10 C7 43 5 41 5 38 V15 C5 12 7 10 10 10 Z" fill="#9AD3F0" stroke="#4789B8" stroke-width="1.9"/>
  <path d="M16 20 H42 M16 27 H38 M16 34 H32" stroke="#FFFFFF" stroke-width="3" opacity=".9"/>
  <path d="M59 22 C62 26 62 32 59 36" fill="none" stroke="#4789B8" stroke-width="2.4"/>
</g></svg>`,
  v_run: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M6 28 H18 M4 38 H16 M8 48 H18" stroke="#FFC7A6" stroke-width="2.8"/>
  <path d="M16 46 C16 37 21 34 27 33 C31 26 39 23 45 27 C51 31 56 34 60 40 L60 46 Z" fill="#FF9F68" stroke="#C96A2E" stroke-width="1.9"/>
  <path d="M14 46 H60 V52 H14 C12 52 12 46 16 46 Z" fill="#FFFFFF" stroke="#C96A2E" stroke-width="1.6"/>
  <path d="M30 31 L35 35 M36 28 L41 32 M42 28 L47 32" stroke="#FFFFFF" stroke-width="2.4"/>
</g></svg>`,

  // ---------- 🏫 학교·교실 · 물건 24 ----------
  sc1_pencil: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(35 32 32)" stroke-linejoin="round" stroke-linecap="round"><rect x="24" y="10" width="16" height="36" rx="2" fill="#FFC93C" stroke="#D9A021" stroke-width="1.8"/><rect x="24" y="6" width="16" height="7" rx="2.5" fill="#F28B82" stroke="#C9604F" stroke-width="1.6"/><path d="M24 46 L32 60 L40 46 Z" fill="#F2D7B0" stroke="#A66F38" stroke-width="1.8"/><path d="M29 54 L32 60 L35 54 Z" fill="#4A3220"/><path d="M28 18 V44 M36 18 V44" stroke="#E5B21F" stroke-width="1.4"/></g></svg>`,
  sc1_desk: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><rect x="6" y="20" width="52" height="9" rx="3" fill="#E8B472" stroke="#B17A3C" stroke-width="1.8"/><rect x="10" y="29" width="44" height="14" rx="2" fill="#C98A4B" stroke="#8B5A2B" stroke-width="1.8"/><path d="M14 35 H28 M36 35 H50" stroke="#8B5A2B" stroke-width="2"/><circle cx="32" cy="36" r="2.4" fill="#FFE08A" stroke="#8B5A2B" stroke-width="1.2"/><path d="M14 43 V58 M50 43 V58" stroke="#8B5A2B" stroke-width="4"/><path d="M14 54 H50" stroke="#8B5A2B" stroke-width="3"/></g></svg>`,
  sc1_notebook: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><rect x="14" y="8" width="38" height="48" rx="5" fill="#9AD3F0" stroke="#4789B8" stroke-width="1.9"/><rect x="22" y="8" width="30" height="48" rx="5" fill="#FFFDF5" stroke="#8FA2B3" stroke-width="1.7"/><path d="M28 24 H46 M28 32 H46 M28 40 H40" stroke="#C5D0DA" stroke-width="2.2"/><g fill="#8FA2B3"><circle cx="18" cy="16" r="2.4"/><circle cx="18" cy="26" r="2.4"/><circle cx="18" cy="36" r="2.4"/><circle cx="18" cy="46" r="2.4"/></g><path d="M20 16 H24 M20 26 H24 M20 36 H24 M20 46 H24" stroke="#6F8496" stroke-width="1.8"/></g></svg>`,
  sc1_highlighter: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(-35 32 32)" stroke-linejoin="round" stroke-linecap="round"><rect x="22" y="14" width="20" height="34" rx="4" fill="#FFE04D" stroke="#D9A021" stroke-width="1.9"/><rect x="22" y="5" width="20" height="11" rx="4" fill="#FF8F6B" stroke="#C9604F" stroke-width="1.7"/><path d="M22 46 L26 58 H38 L42 46 Z" fill="#FFF0A8" stroke="#D9A021" stroke-width="1.8"/><path d="M16 56 H46" stroke="#FFC93C" stroke-width="5" opacity=".6"/></g></svg>`,
  sc1_chalkboard: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><rect x="5" y="9" width="54" height="38" rx="4" fill="#8B5A2B" stroke="#6B4220" stroke-width="1.8"/><rect x="9" y="13" width="46" height="28" rx="2" fill="#3F8E63" stroke="#2E6E4A" stroke-width="1.6"/><path d="M15 21 H32 M15 28 H46 M15 35 H38" stroke="#EAF6EE" stroke-width="2.4"/><rect x="8" y="47" width="48" height="5" rx="2" fill="#A66F38" stroke="#6B4220" stroke-width="1.4"/><rect x="42" y="45" width="8" height="3" rx="1.5" fill="#FFFFFF" stroke="#D8DEE3" stroke-width="1"/><rect x="20" y="45" width="9" height="3" rx="1.5" fill="#FFE27A" stroke="#D9A021" stroke-width="1"/></g></svg>`,
  sc1_eraser: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(-18 32 32)" stroke-linejoin="round" stroke-linecap="round"><rect x="10" y="24" width="44" height="20" rx="5" fill="#FFC4D0" stroke="#D9708A" stroke-width="1.9"/><rect x="36" y="24" width="18" height="20" rx="5" fill="#9AD3F0" stroke="#4789B8" stroke-width="1.8"/><path d="M16 30 H30" stroke="#FFFFFF" stroke-width="2.2" opacity=".8"/><path d="M14 50 H28 M36 50 H48" stroke="#D9708A" stroke-width="2" opacity=".45"/></g></svg>`,
  sc1_textbook: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><rect x="12" y="8" width="40" height="48" rx="5" fill="#F2953A" stroke="#A55A10" stroke-width="1.9"/><rect x="12" y="8" width="9" height="48" rx="4" fill="#C96A1E" stroke="#A55A10" stroke-width="1.5"/><rect x="25" y="16" width="16" height="9" rx="2" fill="#FFF3DC"/><path d="M28 20.5 H38" stroke="#A55A10" stroke-width="2"/><path d="M27 34 H46 M27 40 H46 M27 46 H39" stroke="#FFE0BC" stroke-width="2.2"/><path d="M44 8 V24 L48 20.5 L52 24 V8 Z" fill="#E85D4A" stroke="#B23A2E" stroke-width="1.4"/></g></svg>`,
  sc1_ballpointpen: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(38 32 32)" stroke-linejoin="round" stroke-linecap="round"><rect x="25" y="14" width="14" height="34" rx="3" fill="#4BA3D3" stroke="#1F6690" stroke-width="1.8"/><path d="M25 48 L32 60 L39 48 Z" fill="#DCE9F2" stroke="#1F6690" stroke-width="1.6"/><path d="M31.5 56 V60" stroke="#1E2B3C" stroke-width="2.4"/><rect x="25" y="6" width="14" height="9" rx="2.5" fill="#1F6690" stroke="#154A6B" stroke-width="1.5"/><path d="M39 10 C49 10 49 22 40 25" fill="none" stroke="#1F6690" stroke-width="3"/><path d="M28 22 V42" stroke="#BFE3F4" stroke-width="2"/></g></svg>`,
  sc1_clock: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><circle cx="32" cy="34" r="24" fill="#58B368" stroke="#2C7A3E" stroke-width="2.2"/><circle cx="32" cy="34" r="18" fill="#FFFDF5" stroke="#2C7A3E" stroke-width="1.5"/><path d="M32 34 V22 M32 34 L41 38" stroke="#3A2A1E" stroke-width="3"/><circle cx="32" cy="34" r="2.6" fill="#E85D4A"/><path d="M32 15 V17 M51 34 H49 M32 53 V51 M13 34 H15" stroke="#2C7A3E" stroke-width="2.2"/></g></svg>`,
  sc1_dictionary: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><rect x="11" y="8" width="42" height="48" rx="5" fill="#5B8DEF" stroke="#2F55A8" stroke-width="1.9"/><rect x="11" y="8" width="10" height="48" rx="4" fill="#3E6BCB" stroke="#2F55A8" stroke-width="1.5"/><rect x="26" y="15" width="22" height="14" rx="2.5" fill="#FFFDF5"/><text x="37" y="26" text-anchor="middle" font-size="11" font-weight="900" fill="#2F55A8" font-family="Arial, Helvetica, sans-serif">A-Z</text><path d="M26 37 H47 M26 43 H47 M26 49 H40" stroke="#C9DCFF" stroke-width="2.2"/><rect x="8" y="54" width="48" height="4" rx="2" fill="#FFFDF5" stroke="#8FA2B3" stroke-width="1.2"/></g></svg>`,
  sc1_workbook: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><rect x="12" y="8" width="38" height="48" rx="5" fill="#E4F5E7" stroke="#4E9A5B" stroke-width="1.9"/><rect x="12" y="8" width="9" height="48" rx="4" fill="#9BD0A6" stroke="#4E9A5B" stroke-width="1.4"/><path d="M26 22 H44 M26 30 H40 M26 44 H36" stroke="#4E9A5B" stroke-width="2.2"/><path d="M38 40 L42 45 L51 33" fill="none" stroke="#E85D4A" stroke-width="3.2"/></g></svg>`,
  sc1_chair: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><rect x="16" y="6" width="32" height="22" rx="6" fill="#7FB8E8" stroke="#4E86BE" stroke-width="1.9"/><rect x="10" y="30" width="44" height="9" rx="4" fill="#9AD3F0" stroke="#4E86BE" stroke-width="1.8"/><path d="M16 9 V32 M48 9 V32" stroke="#C98A4B" stroke-width="3.6"/><path d="M16 39 V58 M48 39 V58" stroke="#C98A4B" stroke-width="4"/><path d="M16 50 H48" stroke="#C98A4B" stroke-width="3"/></g></svg>`,

  // ---------- 🏫 학교·교실 2세트 ----------
  sc2_ruler: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(-20 32 32)" stroke-linejoin="round" stroke-linecap="round"><rect x="5" y="22" width="54" height="20" rx="4" fill="#FFE04D" stroke="#D9A021" stroke-width="1.9"/><path d="M13 22 V30 M21 22 V34 M29 22 V30 M37 22 V34 M45 22 V30 M53 22 V34" stroke="#A57A12" stroke-width="2"/><circle cx="9" cy="37" r="1.6" fill="#A57A12"/></g></svg>`,
  sc2_backpack: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><path d="M22 20 C22 8 42 8 42 20" fill="none" stroke="#C96A1E" stroke-width="4.4"/><rect x="13" y="18" width="38" height="40" rx="12" fill="#FF9F68" stroke="#C96A2E" stroke-width="1.9"/><rect x="19" y="36" width="26" height="16" rx="5" fill="#FFD9B8" stroke="#C96A2E" stroke-width="1.7"/><path d="M19 41 H45" stroke="#C96A2E" stroke-width="2"/><path d="M24 24 H40" stroke="#C96A2E" stroke-width="2.2"/><circle cx="32" cy="32" r="2.6" fill="#E85D4A"/></g></svg>`,
  sc2_diary: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><rect x="13" y="8" width="38" height="48" rx="6" fill="#FF9FB0" stroke="#D96B80" stroke-width="1.9"/><rect x="13" y="8" width="8" height="48" rx="4" fill="#D96B80" stroke="#B24A5E" stroke-width="1.4"/><path d="M32 38 C29 34 24 31 26 27 C27.5 24.5 30.5 25 32 27.5 C33.5 25 36.5 24.5 38 27 C40 31 35 34 32 38 Z" fill="#FFFFFF" opacity=".92"/><path d="M27 16 H42 M27 21 H39" stroke="#FFE0E6" stroke-width="2.2"/><path d="M44 8 V22 L48 18.5 L52 22 V8 Z" fill="#FFC93C" stroke="#D9A021" stroke-width="1.3"/></g></svg>`,
  sc2_crayon: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(-30 32 32)" stroke-linejoin="round" stroke-linecap="round"><rect x="22" y="10" width="20" height="38" rx="3" fill="#E85D4A" stroke="#B23A2E" stroke-width="1.9"/><path d="M22 48 L28 60 H36 L42 48 Z" fill="#F28B82" stroke="#B23A2E" stroke-width="1.8"/><rect x="22" y="18" width="20" height="12" fill="#FFE0DC" opacity=".85"/><path d="M28 24 H36" stroke="#B23A2E" stroke-width="2.4"/><path d="M28 48 V58 M36 48 V58" stroke="#C9604F" stroke-width="1.6"/></g></svg>`,
  sc2_globe: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><circle cx="32" cy="28" r="19" fill="#8FD6F5" stroke="#3E86B8" stroke-width="1.9"/><path d="M18 20 C24 16 28 22 34 19 C40 17 42 24 47 24 C44 32 40 30 35 35 C30 39 24 34 20 36 C15 33 14 26 18 20 Z" fill="#7CCB7B" stroke="#4E9A5B" stroke-width="1.4"/><path d="M14 29 C22 25 28 32 36 29 C42 27 46 30 50 28" fill="none" stroke="#BFEAFF" stroke-width="1.6" opacity=".8"/><path d="M32 47 V54" stroke="#8B5A2B" stroke-width="4"/><ellipse cx="32" cy="56" rx="13" ry="4" fill="#C98A4B" stroke="#8B5A2B" stroke-width="1.7"/><path d="M14 15 C20 8 30 5 39 8" fill="none" stroke="#6B6B6B" stroke-width="3"/></g></svg>`,
  sc2_gluestick: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><rect x="24" y="8" width="16" height="34" rx="5" fill="#FFFDF5" stroke="#8FA2B3" stroke-width="1.8"/><path d="M24 16 H40" stroke="#9B6BD6" stroke-width="2.4"/><rect x="19" y="34" width="26" height="24" rx="6" fill="#9B6BD6" stroke="#5E3A96" stroke-width="1.9"/><circle cx="32" cy="50" r="5" fill="#E7DCF7" stroke="#5E3A96" stroke-width="1.4"/><path d="M32 36 V44" stroke="#5E3A96" stroke-width="2.4"/></g></svg>`,
  sc2_comic: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><rect x="10" y="8" width="38" height="48" rx="5" fill="#FFD34D" stroke="#D9A021" stroke-width="1.9"/><rect x="10" y="8" width="8" height="48" rx="4" fill="#F2953A" stroke="#C96A1E" stroke-width="1.4"/><rect x="22" y="14" width="22" height="14" rx="2" fill="#FFFDF5" stroke="#D9A021" stroke-width="1.4"/><path d="M24 34 H42 M24 41 H42 M24 48 H36" stroke="#D9A021" stroke-width="2.2"/><path d="M50 24 C58 24 58 36 50 36 H46 L41 43 V36 C37 34 37 24 45 24 Z" fill="#FFFFFF" stroke="#3A4A5C" stroke-width="1.6"/></g></svg>`,
  sc2_marker: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(35 32 32)" stroke-linejoin="round" stroke-linecap="round"><rect x="23" y="16" width="18" height="36" rx="4" fill="#F4F6F8" stroke="#6B7A88" stroke-width="1.9"/><rect x="23" y="4" width="18" height="14" rx="4" fill="#4A5663" stroke="#2C3540" stroke-width="1.8"/><path d="M23 52 L27 60 H37 L41 52 Z" fill="#FFE27A" stroke="#D9A021" stroke-width="1.6"/><rect x="23" y="28" width="18" height="8" fill="#4A5663" opacity=".85"/><path d="M28 40 H36" stroke="#6B7A88" stroke-width="2"/></g></svg>`,
  sc2_locker: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><rect x="12" y="8" width="40" height="48" rx="4" fill="#7CCB9B" stroke="#3E8E64" stroke-width="1.9"/><path d="M32 8 V56" stroke="#3E8E64" stroke-width="2"/><path d="M17 15 H27 M17 20 H27 M37 15 H47 M37 20 H47" stroke="#3E8E64" stroke-width="2"/><path d="M27 34 V42 M37 34 V42" stroke="#2C6647" stroke-width="3"/><rect x="10" y="54" width="44" height="4" rx="2" fill="#3E8E64"/></g></svg>`,
  sc2_map: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><path d="M8 16 L23 11 L41 17 L56 12 V48 L41 53 L23 47 L8 52 Z" fill="#EAF6E4" stroke="#6FA85B" stroke-width="1.9"/><path d="M23 11 V47 M41 17 V53" stroke="#B6D8A6" stroke-width="1.6"/><path d="M13 24 C20 20 26 26 34 22 M14 40 C22 36 30 42 40 38 C44 36 48 38 52 34" fill="none" stroke="#8FBF7A" stroke-width="2"/><path d="M36 30 C36 25 43 25 43 30 C43 34 39.5 37 39.5 37 C39.5 37 36 30 36 30 Z" fill="#E85D4A" stroke="#B23A2E" stroke-width="1.4"/><circle cx="39.5" cy="30" r="1.8" fill="#fff"/></g></svg>`,
  sc2_newspaper: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><rect x="8" y="14" width="48" height="38" rx="3" fill="#FFFDF5" stroke="#8FA2B3" stroke-width="1.9"/><path d="M14 20 H34" stroke="#3A4A5C" stroke-width="3.4"/><path d="M14 25 H34" stroke="#C5D0DA" stroke-width="1.6"/><rect x="14" y="30" width="20" height="14" rx="2" fill="#CDEBFB" stroke="#6FA8C9" stroke-width="1.3"/><path d="M39 21 H50 M39 26 H50 M39 31 H50 M39 36 H50 M39 41 H46" stroke="#C5D0DA" stroke-width="1.8"/><path d="M14 48 H50" stroke="#C5D0DA" stroke-width="1.6"/></g></svg>`,
  sc2_projector: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><path d="M12 22 L30 26 V44 L12 48 Z" fill="#FFE9A8" opacity=".8"/><rect x="26" y="24" width="32" height="22" rx="6" fill="#D8DEE5" stroke="#6B7A88" stroke-width="1.9"/><circle cx="34" cy="35" r="6.5" fill="#4A5663" stroke="#2C3540" stroke-width="1.6"/><circle cx="34" cy="35" r="3" fill="#9AD3F0"/><circle cx="49" cy="31" r="1.8" fill="#E85D4A"/><path d="M40 46 V52 M46 46 V52" stroke="#6B7A88" stroke-width="3.4"/><path d="M14 20 L8 14 M18 18 L16 10 M24 20 L27 12" stroke="#E2A60E" stroke-width="2"/></g></svg>`,

  // ---------- 🛒 마트 장보기 · 물건 12 ----------
  mk1_apple: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><path d="M32 20 C22 14 12 22 14 36 C15 48 23 56 32 52 C41 56 49 48 50 36 C52 22 42 14 32 20 Z" fill="#F2554B" stroke="#C2302A" stroke-width="2"/><path d="M32 20 C32 14 34 10 38 8" stroke="#8B5A2B" stroke-width="3" fill="none"/><path d="M35 14 C40 7 50 8 51 9 C49 17 42 21 35 17 Z" fill="#66AE5D" stroke="#3E8647" stroke-width="1.6"/><ellipse cx="22" cy="30" rx="3.5" ry="6" fill="#fff" opacity=".35" transform="rotate(20 22 30)"/></g></svg>`,
  mk1_beef: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><path d="M12 20 C22 8 46 10 52 22 C58 34 50 50 34 54 C18 56 8 44 8 34 C8 28 10 24 12 20 Z" fill="#E8605A" stroke="#A8322E" stroke-width="2"/><path d="M14 22 C24 12 44 14 50 24" fill="none" stroke="#FFD9CE" stroke-width="4"/><path d="M20 30 C26 24 34 32 42 26 M18 40 C26 34 34 44 46 36 M26 48 C30 44 38 46 42 44" fill="none" stroke="#FFD9CE" stroke-width="2.6"/></g></svg>`,
  mk1_soysauce: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><rect x="26" y="6" width="12" height="8" rx="2.5" fill="#E85D4A" stroke="#B23A2E" stroke-width="1.7"/><path d="M27 14 H37 L42 24 V54 C42 56 40 58 38 58 H26 C24 58 22 56 22 54 V24 Z" fill="#5B3524" stroke="#2E1A10" stroke-width="2"/><rect x="26" y="32" width="12" height="14" rx="2" fill="#FFF3DC" stroke="#2E1A10" stroke-width="1.3"/><path d="M29 37 H35 M29 41 H35" stroke="#B84A2E" stroke-width="2"/><path d="M28 21 C28 19 30 18 31 18" stroke="#A9826B" stroke-width="2" fill="none"/></g></svg>`,
  mk1_salt: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><path d="M18 26 C18 14 46 14 46 26 Z" fill="#BFE3F4" stroke="#4B8FB5" stroke-width="1.9"/><rect x="14" y="26" width="36" height="30" rx="8" fill="#F7FCFF" stroke="#4B8FB5" stroke-width="2"/><circle cx="26" cy="20" r="1.6" fill="#4B8FB5"/><circle cx="32" cy="18" r="1.6" fill="#4B8FB5"/><circle cx="38" cy="20" r="1.6" fill="#4B8FB5"/><path d="M24 40 H40 M24 46 H36" stroke="#BFE3F4" stroke-width="2.6"/><circle cx="44" cy="12" r="1.6" fill="#FFFFFF" stroke="#BFE3F4"/><circle cx="50" cy="16" r="1.4" fill="#FFFFFF" stroke="#BFE3F4"/></g></svg>`,
  mk1_banana: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><path d="M14 14 C18 34 30 50 50 52 C52 46 48 42 44 42 C32 42 24 30 22 14 Z" fill="#FFD94F" stroke="#D9A300" stroke-width="1.9"/><path d="M24 14 C28 34 38 46 56 46 C57 40 53 36 49 36 C38 36 32 26 30 14 Z" fill="#FFE37A" stroke="#D9A300" stroke-width="1.9"/><rect x="12" y="8" width="22" height="8" rx="4" fill="#8B5A2B"/><path d="M46 52 C48 50 50 50 52 50" stroke="#C89000" stroke-width="2" fill="none"/></g></svg>`,
  mk1_shrimp: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><path d="M46 18 C30 10 12 20 12 36 C12 48 24 56 36 52 C28 46 24 38 28 30 C32 22 40 20 46 18 Z" fill="#FF9F68" stroke="#C96A2E" stroke-width="2"/><path d="M20 24 L26 28 M16 32 L23 34 M18 42 L25 40 M24 50 L28 44" stroke="#FFD1A6" stroke-width="2.4"/><path d="M46 18 L56 10 M46 18 L58 18 M46 18 L54 26" stroke="#C96A2E" stroke-width="2"/><circle cx="40" cy="24" r="2.4" fill="#3A2A1E"/><path d="M44 32 C48 36 48 42 44 46" fill="none" stroke="#C96A2E" stroke-width="2"/></g></svg>`,
  mk1_carrot: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(35 32 32)" stroke-linejoin="round" stroke-linecap="round"><path d="M24 22 H40 L35 58 C34 60 30 60 29 58 Z" fill="#FF8A3D" stroke="#C9601E" stroke-width="2"/><path d="M26 32 H38 M27 40 H37 M29 48 H35" stroke="#E06A1E" stroke-width="2"/><path d="M32 22 C26 20 22 14 22 8 C28 10 31 14 32 18 C33 12 36 8 42 6 C42 14 38 20 32 22 Z" fill="#66AE5D" stroke="#3E8647" stroke-width="1.6"/></g></svg>`,
  mk1_ketchup: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><rect x="27" y="4" width="10" height="9" rx="3" fill="#FFC93C" stroke="#D9A021" stroke-width="1.7"/><path d="M26 13 H38 L44 24 V52 C44 55 42 58 38 58 H26 C22 58 20 55 20 52 V24 Z" fill="#E8433A" stroke="#A8241E" stroke-width="2"/><path d="M28 32 H36 L38 46 L32 50 L26 46 Z" fill="#FFF3DC" stroke="#A8241E" stroke-width="1.2"/><path d="M24 24 H40" stroke="#A8241E" stroke-width="1.6" opacity=".5"/></g></svg>`,
  mk1_pork: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><path d="M8 24 C14 14 28 12 40 16 C50 12 58 18 56 28 C58 40 48 48 36 46 C26 52 12 48 10 38 C8 33 7 28 8 24 Z" fill="#F59AA3" stroke="#C9606E" stroke-width="2"/><path d="M12 26 C22 20 36 24 46 20 M10 36 C22 30 36 38 52 30 M18 44 C28 40 38 46 48 40" fill="none" stroke="#FFE0E4" stroke-width="3.4"/><path d="M20 22 C30 18 44 20 54 26" fill="none" stroke="#FFF3F4" stroke-width="3"/></g></svg>`,
  mk1_sugar: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><path d="M18 14 H46 L50 20 V56 C50 57 49 58 48 58 H16 C15 58 14 57 14 56 V20 Z" fill="#F4F8FC" stroke="#8FA2B3" stroke-width="2"/><path d="M18 14 H46 L42 20 H22 Z" fill="#DCE9F2" stroke="#8FA2B3" stroke-width="1.4"/><rect x="22" y="30" width="8" height="8" rx="1.5" fill="#FFFFFF" stroke="#8FA2B3" stroke-width="1.4"/><rect x="34" y="30" width="8" height="8" rx="1.5" fill="#FFFFFF" stroke="#8FA2B3" stroke-width="1.4"/><rect x="28" y="40" width="8" height="8" rx="1.5" fill="#FFFFFF" stroke="#8FA2B3" stroke-width="1.4"/><circle cx="44" cy="24" r="1.4" fill="#BFE3F4"/><circle cx="20" cy="24" r="1.2" fill="#BFE3F4"/></g></svg>`,
  mk1_onion: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><path d="M32 14 C16 18 10 32 14 44 C18 56 46 58 52 44 C56 32 48 18 32 14 Z" fill="#E8B871" stroke="#B17A3C" stroke-width="2"/><path d="M32 14 C26 24 24 38 28 54 M32 14 C38 24 40 38 36 54 M22 20 C16 30 16 42 20 50 M42 20 C48 30 48 42 44 50" fill="none" stroke="#FBE0A8" stroke-width="2"/><path d="M32 14 C32 9 34 6 37 4 M32 14 C30 9 27 6 24 5" fill="none" stroke="#8B9A4B" stroke-width="2.4"/></g></svg>`,
  mk1_salmon: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><path d="M10 42 C18 20 40 10 56 14 C58 28 48 46 28 54 C20 57 12 50 10 42 Z" fill="#FF9F68" stroke="#C96A2E" stroke-width="2"/><path d="M20 36 C22 28 28 22 36 18 M26 40 C28 32 34 26 42 22 M32 44 C34 36 40 30 48 26 M38 46 C40 40 44 36 52 32" fill="none" stroke="#FFE0C2" stroke-width="2.8"/><path d="M10 42 C14 48 20 52 28 54" fill="none" stroke="#FFD1A6" stroke-width="3.4"/></g></svg>`,

  // ---------- 🛒 마트 장보기 2세트 ----------
  mk2_strawberry: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><path d="M32 18 C20 16 12 24 14 36 C16 48 28 58 32 58 C36 58 48 48 50 36 C52 24 44 16 32 18 Z" fill="#F2554B" stroke="#C2302A" stroke-width="2"/><path d="M32 18 C26 14 22 10 22 6 C27 6 31 10 32 14 C33 10 37 6 42 6 C42 10 38 14 32 18 Z" fill="#66AE5D" stroke="#3E8647" stroke-width="1.6"/><g fill="#FFE27A"><circle cx="24" cy="28" r="1.5"/><circle cx="34" cy="26" r="1.5"/><circle cx="42" cy="30" r="1.5"/><circle cx="22" cy="38" r="1.5"/><circle cx="32" cy="36" r="1.5"/><circle cx="40" cy="42" r="1.5"/><circle cx="28" cy="46" r="1.5"/><circle cx="34" cy="52" r="1.5"/><circle cx="44" cy="36" r="1.3"/><circle cx="20" cy="32" r="1.3"/></g></g></svg>`,
  mk2_chicken: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(35 32 32)" stroke-linejoin="round" stroke-linecap="round"><path d="M22 8 C16 8 10 14 12 22 C13 26 16 28 18 30 C20 36 22 42 26 46 C36 50 46 42 44 30 C42 22 32 22 30 16 C28 10 26 8 22 8 Z" fill="#D9873E" stroke="#8B5A2B" stroke-width="2"/><path d="M26 46 L22 58" stroke="#FFF3DC" stroke-width="6"/><path d="M26 46 L22 58" stroke="#C98A4B" stroke-width="1.4" fill="none" opacity=".5"/><path d="M20 16 C24 14 28 16 30 20" fill="none" stroke="#F5C48B" stroke-width="2.4"/></g></svg>`,
  mk2_vinegar: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><rect x="26" y="5" width="12" height="8" rx="2.5" fill="#B8963E" stroke="#7A621E" stroke-width="1.7"/><path d="M27 13 H37 L42 24 V54 C42 56 40 58 38 58 H26 C24 58 22 56 22 54 V24 Z" fill="#D9B64E" stroke="#7A621E" stroke-width="2"/><rect x="25" y="32" width="14" height="16" rx="2" fill="#FFFDF5" stroke="#7A621E" stroke-width="1.3"/><path d="M28 38 H36 M28 43 H34" stroke="#7A621E" stroke-width="2"/><path d="M29 21 C29 19 31 18 32 18" stroke="#FFF3C4" stroke-width="2" fill="none"/></g></svg>`,
  mk2_pepper: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><path d="M18 26 C18 14 46 14 46 26 Z" fill="#8A8F96" stroke="#4A5058" stroke-width="1.9"/><rect x="14" y="26" width="36" height="30" rx="8" fill="#5B616A" stroke="#2C3138" stroke-width="2"/><circle cx="26" cy="20" r="1.6" fill="#2C3138"/><circle cx="32" cy="18" r="1.6" fill="#2C3138"/><circle cx="38" cy="20" r="1.6" fill="#2C3138"/><path d="M24 40 H40 M24 46 H36" stroke="#8A8F96" stroke-width="2.6"/><g fill="#3A3F45"><circle cx="46" cy="12" r="1.6"/><circle cx="52" cy="16" r="1.4"/><circle cx="50" cy="8" r="1.2"/></g></g></svg>`,
  mk2_grape: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><circle cx="22" cy="24" r="8" fill="#9B6BD6" stroke="#5E3A96" stroke-width="1.8"/><circle cx="32" cy="20" r="8" fill="#A87FDF" stroke="#5E3A96" stroke-width="1.8"/><circle cx="42" cy="24" r="8" fill="#9B6BD6" stroke="#5E3A96" stroke-width="1.8"/><circle cx="18" cy="36" r="8" fill="#A87FDF" stroke="#5E3A96" stroke-width="1.8"/><circle cx="28" cy="34" r="8" fill="#9B6BD6" stroke="#5E3A96" stroke-width="1.8"/><circle cx="38" cy="36" r="8" fill="#A87FDF" stroke="#5E3A96" stroke-width="1.8"/><circle cx="46" cy="36" r="7" fill="#9B6BD6" stroke="#5E3A96" stroke-width="1.8"/><circle cx="24" cy="46" r="8" fill="#9B6BD6" stroke="#5E3A96" stroke-width="1.8"/><circle cx="34" cy="46" r="8" fill="#A87FDF" stroke="#5E3A96" stroke-width="1.8"/><circle cx="29" cy="56" r="7" fill="#9B6BD6" stroke="#5E3A96" stroke-width="1.8"/><path d="M32 10 C32 6 34 4 37 2" stroke="#8B5A2B" stroke-width="3" fill="none"/><path d="M34 10 C40 4 48 6 50 8 C46 14 38 14 34 10 Z" fill="#66AE5D" stroke="#3E8647" stroke-width="1.5"/><circle cx="29" cy="17" r="2" fill="#D9C7F2" opacity=".8"/><circle cx="25" cy="43" r="2" fill="#D9C7F2" opacity=".8"/></g></svg>`,
  mk2_squid: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><path d="M32 6 C20 14 18 30 24 40 H40 C46 30 44 14 32 6 Z" fill="#F2A7C3" stroke="#B8577F" stroke-width="2"/><path d="M22 22 C20 12 26 8 32 6 C38 8 44 12 42 22 C40 16 36 13 32 12 C28 13 24 16 22 22 Z" fill="#F7C4D8" stroke="#B8577F" stroke-width="1.5"/><circle cx="27" cy="30" r="2.4" fill="#3A2A1E"/><circle cx="37" cy="30" r="2.4" fill="#3A2A1E"/><path d="M26 40 C24 48 20 52 16 56 M30 40 C29 50 27 54 26 58 M34 40 C35 50 37 54 38 58 M38 40 C40 48 44 52 48 56 M23 42 C20 48 14 50 10 52 M41 42 C44 48 50 50 54 52" fill="none" stroke="#B8577F" stroke-width="3"/></g></svg>`,
  mk2_broccoli: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><circle cx="20" cy="24" r="10" fill="#5FAE5A" stroke="#357A36" stroke-width="1.9"/><circle cx="32" cy="18" r="11" fill="#6FBF62" stroke="#357A36" stroke-width="1.9"/><circle cx="44" cy="24" r="10" fill="#5FAE5A" stroke="#357A36" stroke-width="1.9"/><circle cx="26" cy="32" r="9" fill="#6FBF62" stroke="#357A36" stroke-width="1.9"/><circle cx="38" cy="32" r="9" fill="#5FAE5A" stroke="#357A36" stroke-width="1.9"/><path d="M26 38 L24 56 C24 58 28 58 29 56 L32 42 L35 56 C36 58 40 58 40 56 L38 38 Z" fill="#9BD68F" stroke="#357A36" stroke-width="1.9"/><path d="M27 20 C29 18 32 18 34 20 M38 22 C40 22 42 24 42 26" fill="none" stroke="#A9E29E" stroke-width="2"/></g></svg>`,
  mk2_honey: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><rect x="14" y="20" width="36" height="36" rx="8" fill="#FFC93C" stroke="#C98A1E" stroke-width="2"/><rect x="12" y="14" width="40" height="9" rx="4" fill="#E8B56B" stroke="#A66F38" stroke-width="1.8"/><rect x="22" y="32" width="20" height="14" rx="3" fill="#FFF3DC" stroke="#C98A1E" stroke-width="1.4"/><path d="M26 39 H36 L32 43 Z" fill="#FFC93C" stroke="#C98A1E" stroke-width="1.2"/><path d="M44 6 V22" stroke="#C98A4B" stroke-width="3.6"/><path d="M40 22 H48 M41 26 H47 M42 30 H46" stroke="#C98A4B" stroke-width="2.4"/><path d="M20 26 C22 24 24 26 24 28" fill="none" stroke="#FFE69A" stroke-width="2"/></g></svg>`,
  mk2_sausage: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(-25 32 32)" stroke-linejoin="round" stroke-linecap="round"><rect x="18" y="10" width="12" height="44" rx="6" fill="#C9604F" stroke="#8B3A2E" stroke-width="1.9"/><rect x="32" y="10" width="12" height="44" rx="6" fill="#D97564" stroke="#8B3A2E" stroke-width="1.9"/><path d="M22 20 L26 26 M22 34 L26 40 M22 46 L26 50 M37 18 L41 24 M37 32 L41 38 M37 46 L41 50" stroke="#F2B5A8" stroke-width="2" opacity=".8"/><path d="M16 14 H46" stroke="#8B3A2E" stroke-width="2.6"/><path d="M16 52 H46" stroke="#8B3A2E" stroke-width="2.6"/></g></svg>`,
  mk2_mustard: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><rect x="28" y="4" width="8" height="9" rx="3" fill="#E85D4A" stroke="#B23A2E" stroke-width="1.7"/><path d="M26 13 H38 L43 24 V52 C43 55 41 58 38 58 H26 C23 58 21 55 21 52 V24 Z" fill="#FFD84A" stroke="#C99A1E" stroke-width="2"/><path d="M26 34 H38 L36 46 H28 Z" fill="#FFFDF5" stroke="#C99A1E" stroke-width="1.2"/><path d="M29 40 H35" stroke="#C99A1E" stroke-width="2"/></g></svg>`,
  mk2_potato: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><path d="M10 32 C8 18 22 10 36 14 C50 12 58 24 54 38 C50 52 34 56 22 50 C14 46 11 40 10 32 Z" fill="#D9A66B" stroke="#9C6B32" stroke-width="2"/><ellipse cx="22" cy="26" rx="3" ry="2" fill="#B98549"/><ellipse cx="40" cy="22" rx="2.6" ry="1.8" fill="#B98549"/><ellipse cx="46" cy="40" rx="3" ry="2" fill="#B98549"/><ellipse cx="28" cy="42" rx="2.6" ry="1.8" fill="#B98549"/><ellipse cx="34" cy="32" rx="2" ry="1.4" fill="#B98549"/><path d="M16 34 C20 30 26 30 30 32" fill="none" stroke="#F0CFA0" stroke-width="2.4"/></g></svg>`,
  mk2_crab: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><ellipse cx="32" cy="36" rx="16" ry="12" fill="#F2554B" stroke="#B23A2E" stroke-width="2"/><path d="M14 30 C8 26 6 18 12 12 C20 14 22 22 20 28 M50 30 C56 26 58 18 52 12 C44 14 42 22 44 28" fill="#F2554B" stroke="#B23A2E" stroke-width="2"/><path d="M18 44 L10 50 L6 46 M46 44 L54 50 L58 46 M20 46 L16 56 M24 48 L22 58 M40 46 L44 56 M44 44 L48 56" fill="none" stroke="#B23A2E" stroke-width="2.6"/><circle cx="26" cy="30" r="2.6" fill="#FFFFFF"/><circle cx="38" cy="30" r="2.6" fill="#FFFFFF"/><circle cx="26" cy="30" r="1.2" fill="#3A2A1E"/><circle cx="38" cy="30" r="1.2" fill="#3A2A1E"/><path d="M26 40 C30 44 34 44 38 40" fill="none" stroke="#FFD1C8" stroke-width="2.4"/></g></svg>`,

  // ---------- 🏥 병원·약국 · 물건 12 ----------
  hp1_fever: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><circle cx="32" cy="34" r="20" fill="#FF8A6B" stroke="#C9503A" stroke-width="2"/><path d="M22 30 L28 34 M42 30 L36 34" stroke="#5A2A1E" stroke-width="2.6"/><path d="M24 44 C28 40 36 40 40 44" fill="none" stroke="#5A2A1E" stroke-width="2.6"/><path d="M10 12 C8 8 12 6 10 2 M54 12 C52 8 56 6 54 2" fill="none" stroke="#E85D4A" stroke-width="2.4"/><path d="M46 20 C44 24 44 26 46 28 C48 26 48 24 46 20 Z" fill="#9AD3F0" stroke="#4789B8" stroke-width="1.2"/></g></svg>`,
  hp1_thermometer: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(35 32 32)" stroke-linejoin="round" stroke-linecap="round"><rect x="24" y="6" width="16" height="40" rx="8" fill="#FFFFFF" stroke="#8FA2B3" stroke-width="2"/><circle cx="32" cy="48" r="9" fill="#FFFFFF" stroke="#8FA2B3" stroke-width="2"/><circle cx="32" cy="48" r="5.5" fill="#4BA3D3" stroke="#1F6690" stroke-width="1.4"/><path d="M32 22 V46" stroke="#4BA3D3" stroke-width="3.4"/><path d="M36 16 H39 M36 22 H39 M36 28 H39 M36 34 H39" stroke="#8FA2B3" stroke-width="1.8"/></g></svg>`,
  hp1_pill: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(-35 32 32)" stroke-linejoin="round" stroke-linecap="round"><rect x="8" y="21" width="48" height="22" rx="11" fill="#FFFDF5" stroke="#8FA2B3" stroke-width="2"/><path d="M32 21 H45 C51 21 56 25.9 56 32 C56 38.1 51 43 45 43 H32 Z" fill="#E85D4A" stroke="#B23A2E" stroke-width="1.9"/><path d="M15 28 C15 26 17 25 19 25" stroke="#C5D0DA" stroke-width="2.2" fill="none"/><path d="M45 29 C48 29 50 30 51 32" stroke="#FF9F8A" stroke-width="2" fill="none" opacity=".8"/></g></svg>`,
  hp1_cough: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><circle cx="26" cy="32" r="19" fill="#FFD1A6" stroke="#C98A5B" stroke-width="2"/><path d="M17 27 L22 30 M35 27 L30 30" stroke="#4A3220" stroke-width="2.4"/><ellipse cx="27" cy="42" rx="6" ry="4.5" fill="#8B3A2E" stroke="#5A2A1E" stroke-width="1.5"/><path d="M48 34 C52 30 58 32 56 38 M50 42 C54 40 58 42 58 46" fill="none" stroke="#7FB8E8" stroke-width="2.6"/><path d="M44 26 C46 24 48 24 50 26" fill="none" stroke="#7FB8E8" stroke-width="2.2"/></g></svg>`,
  hp1_stethoscope: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><path d="M14 8 V24 C14 34 20 40 28 40 C36 40 42 34 42 24 V8" fill="none" stroke="#4BA3D3" stroke-width="4.4"/><circle cx="14" cy="7" r="3.4" fill="#4BA3D3"/><circle cx="42" cy="7" r="3.4" fill="#4BA3D3"/><path d="M28 40 V46 C28 52 34 56 40 54" fill="none" stroke="#4BA3D3" stroke-width="4.4"/><circle cx="44" cy="52" r="9" fill="#E3F3FB" stroke="#1F6690" stroke-width="2.4"/><circle cx="44" cy="52" r="4.4" fill="#9AD3F0" stroke="#1F6690" stroke-width="1.4"/></g></svg>`,
  hp1_syrup: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><rect x="26" y="5" width="12" height="8" rx="2.5" fill="#E85D4A" stroke="#B23A2E" stroke-width="1.7"/><path d="M26 13 H38 L42 24 V54 C42 56 40 58 38 58 H26 C24 58 22 56 22 54 V24 Z" fill="#FFB25B" stroke="#C96A2E" stroke-width="2"/><rect x="25" y="32" width="14" height="14" rx="2" fill="#FFFDF5" stroke="#C96A2E" stroke-width="1.3"/><path d="M28 37 H36 M28 41 H34" stroke="#B23A2E" stroke-width="2"/><path d="M48 30 H60 L58 42 H50 Z" fill="#E3F3FB" stroke="#4789B8" stroke-width="1.7"/><path d="M49 34 H59" stroke="#9AD3F0" stroke-width="2"/><path d="M16 24 L14 30 M12 22 L8 26" stroke="#C96A2E" stroke-width="2"/></g></svg>`,
  hp1_headache: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><circle cx="32" cy="34" r="18" fill="#FFD1A6" stroke="#C98A5B" stroke-width="2"/><path d="M23 38 L29 34 M41 38 L35 34" stroke="#4A3220" stroke-width="2.4"/><path d="M25 45 C29 42 35 42 39 45" fill="none" stroke="#4A3220" stroke-width="2.4"/><path d="M14 12 L20 18 L14 24 L22 26 M50 12 L44 18 L50 24 L42 26 M32 6 L28 14 L34 18" fill="none" stroke="#E85D4A" stroke-width="2.8"/></g></svg>`,
  hp1_bloodtest: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(-20 32 32)" stroke-linejoin="round" stroke-linecap="round"><rect x="22" y="6" width="20" height="10" rx="3" fill="#9AD3F0" stroke="#4789B8" stroke-width="1.8"/><path d="M24 16 H40 V48 C40 54 36 58 32 58 C28 58 24 54 24 48 Z" fill="#F7FCFF" stroke="#4789B8" stroke-width="2"/><path d="M25 34 H39 V48 C39 53 36 57 32 57 C28 57 25 53 25 48 Z" fill="#E85D4A"/><path d="M28 22 H36 M28 28 H36" stroke="#C5D0DA" stroke-width="1.8"/><circle cx="52" cy="44" r="5" fill="#E85D4A" stroke="#B23A2E" stroke-width="1.5"/><path d="M52 36 L52 40" stroke="#B23A2E" stroke-width="2"/></g></svg>`,
  hp1_bandage: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(-30 32 32)" stroke-linejoin="round" stroke-linecap="round"><rect x="8" y="22" width="48" height="20" rx="10" fill="#F2D0A0" stroke="#C98A4B" stroke-width="2"/><rect x="22" y="22" width="20" height="20" fill="#FFF3DC" stroke="#C98A4B" stroke-width="1.5"/><g fill="#C98A4B"><circle cx="28" cy="28" r="1.4"/><circle cx="36" cy="28" r="1.4"/><circle cx="28" cy="36" r="1.4"/><circle cx="36" cy="36" r="1.4"/><circle cx="32" cy="32" r="1.4"/></g><path d="M14 28 H18 M14 36 H18 M46 28 H50 M46 36 H50" stroke="#E0B680" stroke-width="2"/></g></svg>`,
  hp1_stomachache: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><path d="M22 8 C10 12 8 24 14 30 C8 38 10 52 22 56 H42 C54 52 56 38 50 30 C56 24 54 12 42 8 Z" fill="#FFD1A6" stroke="#C98A5B" stroke-width="2"/><circle cx="32" cy="34" r="11" fill="#FFB59A" stroke="#C96A4B" stroke-width="1.8"/><path d="M25 32 C28 28 32 32 35 29 C37 27 39 30 39 34 M26 38 C29 35 33 39 36 36" fill="none" stroke="#E85D4A" stroke-width="2.4"/><path d="M44 18 L48 12 M50 24 L56 20 M14 18 L10 12 M8 24 L2 20" stroke="#E85D4A" stroke-width="2.2"/></g></svg>`,
  hp1_xray: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><rect x="12" y="6" width="40" height="52" rx="4" fill="#1F3B4D" stroke="#0F2431" stroke-width="2"/><rect x="16" y="10" width="32" height="44" rx="2" fill="#16303F" stroke="#3E86B8" stroke-width="1.2"/><path d="M24 18 V28 C24 32 28 34 32 34 C36 34 40 32 40 28 V18" fill="none" stroke="#DCE9F2" stroke-width="3" opacity=".9"/><path d="M20 40 C26 38 26 44 32 42 C38 40 38 46 44 44 M20 48 C26 46 26 50 32 48 C38 46 38 50 44 48" fill="none" stroke="#DCE9F2" stroke-width="2.6" opacity=".85"/><rect x="26" y="8" width="12" height="4" rx="2" fill="#DCE9F2" opacity=".8"/></g></svg>`,
  hp1_ointment: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(-30 32 32)" stroke-linejoin="round" stroke-linecap="round"><rect x="25" y="18" width="14" height="26" rx="3" fill="#FFFFFF" stroke="#8FA2B3" stroke-width="1.9"/><rect x="25" y="18" width="14" height="9" rx="3" fill="#58B368" stroke="#2C7A3E" stroke-width="1.6"/><path d="M27 44 H37 L38 56 H26 Z" fill="#DCE9F2" stroke="#8FA2B3" stroke-width="1.7"/><rect x="28" y="54" width="8" height="6" rx="2" fill="#58B368" stroke="#2C7A3E" stroke-width="1.5"/><path d="M29 31 H35" stroke="#8FA2B3" stroke-width="2"/><path d="M13 50 C17 46 17 42 15 38 M10 54 C16 48 16 42 13 36" fill="none" stroke="#58B368" stroke-width="2"/></g></svg>`,

  // ---------- 🏥 병원·약국 2세트 ----------
  hp2_sneeze: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><circle cx="28" cy="32" r="18" fill="#FFD1A6" stroke="#C98A5B" stroke-width="2"/><path d="M19 28 L25 26 M37 28 L31 26" stroke="#4A3220" stroke-width="2.4"/><path d="M24 40 C26 38 30 38 33 40 C33 46 29 50 26 50 C23 50 21 46 24 40 Z" fill="#FFFFFF" stroke="#8FA2B3" stroke-width="1.6"/><path d="M46 38 L56 34 M48 44 L58 44 M46 50 L56 54" stroke="#7FB8E8" stroke-width="2.6"/><path d="M10 14 L14 20 M18 10 L20 16" stroke="#7FB8E8" stroke-width="2.2"/></g></svg>`,
  hp2_bp: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><rect x="8" y="30" width="26" height="26" rx="5" fill="#FF9F68" stroke="#C96A2E" stroke-width="1.9"/><path d="M8 40 H34 M8 46 H34" stroke="#FFD1A6" stroke-width="2.2"/><rect x="30" y="10" width="26" height="22" rx="5" fill="#F4F8FC" stroke="#4B8FB5" stroke-width="1.9"/><rect x="34" y="14" width="18" height="10" rx="2" fill="#CDEBFB" stroke="#4B8FB5" stroke-width="1.2"/><text x="43" y="22" text-anchor="middle" font-size="8" font-weight="900" fill="#1F6690" font-family="Arial, Helvetica, sans-serif">120</text><circle cx="39" cy="28" r="1.6" fill="#E85D4A"/><circle cx="47" cy="28" r="1.6" fill="#58B368"/><path d="M34 32 C34 40 30 42 28 44" fill="none" stroke="#4B8FB5" stroke-width="2.6"/></g></svg>`,
  hp2_eyedrops: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><rect x="25" y="4" width="14" height="11" rx="3" fill="#4BA3D3" stroke="#1F6690" stroke-width="1.8"/><path d="M22 15 H42 L46 26 V52 C46 55 43 58 40 58 H24 C21 58 18 55 18 52 V26 Z" fill="#BFE6F7" stroke="#4789B8" stroke-width="2"/><rect x="23" y="32" width="14" height="12" rx="2" fill="#FFFFFF" stroke="#4789B8" stroke-width="1.3"/><path d="M27 38 H33" stroke="#1F6690" stroke-width="2"/><path d="M52 16 C49 21 48 24 50 27 C53 29 56 26 55 23 C54 20 53 18 52 16 Z" fill="#7FC8EA" stroke="#4789B8" stroke-width="1.5"/><path d="M52 34 C50 38 50 40 52 42 C54 40 54 38 52 34 Z" fill="#7FC8EA" stroke="#4789B8" stroke-width="1.3"/></g></svg>`,
  hp2_runny: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><path d="M24 8 C20 18 18 26 14 34 C10 42 14 48 22 48 C30 48 32 42 30 36 C28 30 28 20 28 8 Z" fill="#FFD1A6" stroke="#C98A5B" stroke-width="2"/><path d="M22 46 C22 52 24 56 27 58 C30 56 31 52 31 46 Z" fill="#9AD3F0" stroke="#4789B8" stroke-width="1.7"/><path d="M24 52 C24 55 25 56 27 57" fill="none" stroke="#E3F3FB" stroke-width="1.6"/><path d="M42 14 H58 V50 H42 Z" fill="#FFFDF5" stroke="#8FA2B3" stroke-width="1.9"/><path d="M42 26 H58 M46 38 H54 M48 42 H52" stroke="#C5D0DA" stroke-width="1.8"/><path d="M50 6 C48 12 48 16 50 19 C52 16 52 12 50 6 Z" fill="#9AD3F0" stroke="#4789B8" stroke-width="1.4"/></g></svg>`,
  hp2_injection: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(-40 32 32)" stroke-linejoin="round" stroke-linecap="round"><rect x="24" y="14" width="16" height="32" rx="3" fill="#F7FCFF" stroke="#4789B8" stroke-width="1.9"/><rect x="26" y="24" width="12" height="20" fill="#9AD3F0"/><rect x="22" y="10" width="20" height="6" rx="2" fill="#DCE9F2" stroke="#4789B8" stroke-width="1.6"/><rect x="29" y="2" width="6" height="8" rx="2" fill="#DCE9F2" stroke="#4789B8" stroke-width="1.6"/><rect x="20" y="4" width="24" height="4" rx="2" fill="#9AD3F0" stroke="#4789B8" stroke-width="1.4"/><path d="M32 46 V60" stroke="#6B7A88" stroke-width="3"/><path d="M27 22 H36 M27 28 H36 M27 34 H36 M27 40 H36" stroke="#C5D0DA" stroke-width="1.6"/></g></svg>`,
  hp2_icepack: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><rect x="14" y="12" width="36" height="44" rx="9" fill="#CDEBFB" stroke="#4789B8" stroke-width="2"/><rect x="22" y="6" width="20" height="10" rx="4" fill="#7FC8EA" stroke="#4789B8" stroke-width="1.8"/><path d="M32 26 V48 M22 32 L42 42 M42 32 L22 42" stroke="#FFFFFF" stroke-width="3"/><path d="M32 26 L29 29 M32 26 L35 29 M32 48 L29 45 M32 48 L35 45 M22 32 L26 32 M22 32 L24 36 M42 42 L38 42 M42 42 L40 38 M42 32 L38 32 M42 32 L40 28 M22 42 L26 42 M22 42 L24 38" stroke="#FFFFFF" stroke-width="2.2"/><path d="M18 16 C18 16 22 14 24 14" stroke="#FFFFFF" stroke-width="2.4" opacity=".8" fill="none"/></g></svg>`,
  hp2_dizzy: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><circle cx="32" cy="34" r="19" fill="#FFE0C2" stroke="#C98A5B" stroke-width="2"/><path d="M16 28 C16 22 26 22 25 28 C24 32 19 32 18 29 M37 28 C37 22 47 22 46 28 C45 32 40 32 39 29" fill="none" stroke="#4A3220" stroke-width="2.4"/><path d="M24 44 C28 41 36 41 40 44" fill="none" stroke="#4A3220" stroke-width="2.4"/><path d="M6 14 C10 10 14 14 10 18 M54 10 C58 14 54 18 50 14 M48 4 L52 8" fill="none" stroke="#E2A60E" stroke-width="2.2"/></g></svg>`,
  hp2_checkup: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><rect x="13" y="10" width="38" height="48" rx="5" fill="#FFFDF5" stroke="#8FA2B3" stroke-width="1.9"/><rect x="23" y="5" width="18" height="10" rx="3" fill="#9AD3F0" stroke="#4789B8" stroke-width="1.8"/><path d="M20 26 L23 29 L28 22 M20 38 L23 41 L28 34 M20 50 L23 53 L28 46" fill="none" stroke="#58B368" stroke-width="2.8"/><path d="M33 25 H45 M33 37 H45 M33 49 H41" stroke="#C5D0DA" stroke-width="2.2"/></g></svg>`,
  hp2_vitamin: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><rect x="18" y="12" width="28" height="10" rx="3" fill="#FFB25B" stroke="#C96A2E" stroke-width="1.8"/><rect x="16" y="22" width="32" height="34" rx="6" fill="#FFE7A8" stroke="#C99A1E" stroke-width="2"/><rect x="21" y="30" width="22" height="16" rx="3" fill="#FFFDF5" stroke="#C99A1E" stroke-width="1.3"/><text x="32" y="42" text-anchor="middle" font-size="10" font-weight="900" fill="#C96A2E" font-family="Arial, Helvetica, sans-serif">C</text><circle cx="52" cy="52" r="6" fill="#FFC93C" stroke="#C99A1E" stroke-width="1.6"/><path d="M50 52 H54" stroke="#FFF3DC" stroke-width="2"/><circle cx="50" cy="16" r="4.4" fill="#FF9F68" stroke="#C96A2E" stroke-width="1.4"/></g></svg>`,
  hp2_toothache: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><path d="M32 12 C24 6 12 10 14 24 C15 32 18 36 20 46 C21 54 25 56 27 48 C28 42 30 38 32 38 C34 38 36 42 37 48 C39 56 43 54 44 46 C46 36 49 32 50 24 C52 10 40 6 32 12 Z" fill="#FFFFFF" stroke="#8FA2B3" stroke-width="2"/><path d="M46 8 L50 14 L46 20 L52 26" fill="none" stroke="#E85D4A" stroke-width="2.8"/><path d="M12 30 L8 34 M10 22 L4 22" stroke="#E85D4A" stroke-width="2.2"/></g></svg>`,
  hp2_mask: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><path d="M18 22 C10 20 6 24 6 32 C6 40 10 44 18 42" fill="none" stroke="#8FA2B3" stroke-width="2.6"/><path d="M46 22 C54 20 58 24 58 32 C58 40 54 44 46 42" fill="none" stroke="#8FA2B3" stroke-width="2.6"/><path d="M18 18 C26 14 38 14 46 18 V42 C38 48 26 48 18 42 Z" fill="#9AD3F0" stroke="#4789B8" stroke-width="2"/><path d="M22 26 H42 M22 32 H42 M22 38 H42" stroke="#E3F3FB" stroke-width="2"/></g></svg>`,
  hp2_cast: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><path d="M22 6 H38 V30 C38 36 42 40 48 44 C54 48 52 58 44 58 H28 C22 58 22 50 26 46 C30 42 32 38 30 34 V30" fill="#FFFDF5" stroke="#8FA2B3" stroke-width="2"/><path d="M22 12 C27 14 33 14 38 12 M22 20 C27 22 33 22 38 20 M23 28 C27 30 33 30 37 28 M26 46 C30 44 38 44 44 48 M28 52 C32 50 40 50 46 52" fill="none" stroke="#C5D0DA" stroke-width="2"/><path d="M38 34 C44 36 48 40 48 46" fill="none" stroke="#39A9B8" stroke-width="2.4" opacity=".7"/></g></svg>`,

  // ---------- ⏰ 동사 시제 4~6세트 · 새 동사 12 ----------
  v_walk: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><circle cx="34" cy="10" r="6" fill="#FFD1A6" stroke="#C98A5B" stroke-width="1.8"/><path d="M32 18 C28 24 26 30 24 36 C22 40 18 40 16 38 M32 18 C36 22 40 26 44 30 M30 26 L24 46 L18 58 M32 30 L38 46 L48 56" fill="none" stroke="#4B8FB5" stroke-width="4.6"/><path d="M16 36 L12 40 L16 42 M18 58 H12 M48 56 H54" stroke="#4B8FB5" stroke-width="4" fill="none"/><path d="M6 50 H14 M4 42 H11" stroke="#C5D0DA" stroke-width="2.4"/></g></svg>`,
  v_jump: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><path d="M10 58 C16 48 26 48 32 56 C38 48 48 48 54 58" fill="none" stroke="#C5D0DA" stroke-width="2.6" stroke-dasharray="4 4"/><circle cx="32" cy="12" r="6" fill="#FFD1A6" stroke="#C98A5B" stroke-width="1.8"/><path d="M32 18 V34 M32 24 L20 16 M32 24 L44 16 M32 34 L22 48 M32 34 L42 48" fill="none" stroke="#FF9F68" stroke-width="4.6"/><path d="M22 48 H16 M42 48 H48" stroke="#FF9F68" stroke-width="4"/><path d="M8 22 L12 26 M56 22 L52 26 M20 6 L22 10 M44 6 L42 10" stroke="#FFC93C" stroke-width="2.4"/></g></svg>`,
  v_laugh: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><circle cx="32" cy="32" r="20" fill="#FFD34D" stroke="#D9A021" stroke-width="2"/><path d="M20 26 C22 22 27 22 29 26 M35 26 C37 22 42 22 44 26" fill="none" stroke="#4A3220" stroke-width="2.6"/><path d="M20 34 C25 44 39 44 44 34 Z" fill="#E85D4A" stroke="#4A3220" stroke-width="2"/><path d="M24 37 C29 40 35 40 40 37" fill="none" stroke="#FFD9D0" stroke-width="2.4"/><path d="M12 30 C8 34 8 38 11 38 C14 38 14 34 12 30 Z" fill="#7FC8EA" stroke="#4789B8" stroke-width="1.3"/><path d="M52 30 C48 34 48 38 51 38 C54 38 54 34 52 30 Z" fill="#7FC8EA" stroke="#4789B8" stroke-width="1.3"/></g></svg>`,
  v_cry: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><circle cx="32" cy="30" r="19" fill="#FFD1A6" stroke="#C98A5B" stroke-width="2"/><path d="M20 24 C22 21 27 21 29 24 M35 24 C37 21 42 21 44 24" fill="none" stroke="#4A3220" stroke-width="2.6"/><path d="M23 40 C27 36 37 36 41 40" fill="none" stroke="#4A3220" stroke-width="2.6"/><path d="M22 30 C20 36 20 44 22 52 C24 48 25 40 24 32 Z" fill="#7FC8EA" stroke="#4789B8" stroke-width="1.3"/><path d="M42 30 C44 36 44 44 42 52 C40 48 39 40 40 32 Z" fill="#7FC8EA" stroke="#4789B8" stroke-width="1.3"/></g></svg>`,
  v_learn: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><path d="M32 12 L58 24 L32 36 L6 24 Z" fill="#5B8DEF" stroke="#2F55A8" stroke-width="2"/><path d="M18 30 V44 C24 50 40 50 46 44 V30 L32 37 Z" fill="#7FA6F2" stroke="#2F55A8" stroke-width="2"/><path d="M54 26 V42" stroke="#FFC93C" stroke-width="3"/><circle cx="54" cy="44" r="3.4" fill="#FFC93C" stroke="#D9A021" stroke-width="1.3"/><path d="M26 16 L32 19 L38 16" fill="none" stroke="#BFD4FF" stroke-width="1.6"/></g></svg>`,
  v_teach: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><rect x="6" y="8" width="42" height="28" rx="4" fill="#8B5A2B" stroke="#6B4220" stroke-width="1.8"/><rect x="9" y="11" width="36" height="22" rx="2" fill="#3F8E63" stroke="#2E6E4A" stroke-width="1.4"/><path d="M14 18 H32 M14 24 H28" stroke="#EAF6EE" stroke-width="2.2"/><circle cx="46" cy="26" r="5.4" fill="#FFD1A6" stroke="#C98A5B" stroke-width="1.7"/><path d="M46 32 C40 38 38 46 38 56 H54 C54 46 52 38 46 32 Z" fill="#FF9F68" stroke="#C96A2E" stroke-width="1.8"/><path d="M40 40 L26 30" stroke="#C98A4B" stroke-width="3"/><path d="M38 8 H56" stroke="#C98A4B" stroke-width="2.4"/></g></svg>`,
  v_open: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><rect x="12" y="8" width="24" height="46" rx="3" fill="#B17A3C" stroke="#6B4220" stroke-width="2"/><rect x="16" y="12" width="16" height="38" rx="2" fill="#FBE4BC" stroke="#6B4220" stroke-width="1.4"/><circle cx="28" cy="32" r="2.2" fill="#6B4220"/><path d="M38 32 H58 M50 24 L58 32 L50 40" fill="none" stroke="#58B368" stroke-width="3.6"/><path d="M8 56 H40" stroke="#6B4220" stroke-width="3"/></g></svg>`,
  v_close: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><rect x="16" y="6" width="32" height="48" rx="3" fill="#C98A4B" stroke="#6B4220" stroke-width="2"/><rect x="21" y="11" width="22" height="18" rx="2" fill="#FBE4BC" stroke="#6B4220" stroke-width="1.4"/><rect x="21" y="33" width="22" height="16" rx="2" fill="#E8B472" stroke="#6B4220" stroke-width="1.4"/><circle cx="42" cy="31" r="2.4" fill="#6B4220"/><path d="M12 56 H52" stroke="#6B4220" stroke-width="3"/><circle cx="32" cy="40" r="4" fill="#E85D4A" stroke="#B23A2E" stroke-width="1.3"/><path d="M32 43 V48" stroke="#B23A2E" stroke-width="2"/></g></svg>`,
  v_find: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><circle cx="26" cy="26" r="16" fill="#E3F7FF" stroke="#4B8FB5" stroke-width="3.4"/><path d="M38 38 L54 54" stroke="#8B5A2B" stroke-width="6"/><path d="M17 24 C16 18 20 14 26 14" fill="none" stroke="#FFFFFF" stroke-width="2.6"/><circle cx="22" cy="28" r="4" fill="none" stroke="#FFC93C" stroke-width="2.6"/><path d="M26 28 H34 M30 28 V32 M33 28 V31" stroke="#FFC93C" stroke-width="2.4"/></g></svg>`,
  v_wash: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><path d="M14 36 C14 30 18 28 22 30 L26 32 L24 26 C23 22 28 20 30 24 L34 32 C36 28 42 30 40 36 L38 46 C36 52 30 56 24 54 C18 52 14 46 14 40 Z" fill="#FFD1A6" stroke="#C98A5B" stroke-width="1.9"/><path d="M20 18 C18 22 18 24 20 26 C22 24 22 22 20 18 Z" fill="#7FC8EA" stroke="#4789B8" stroke-width="1.3"/><path d="M34 10 C32 14 32 16 34 18 C36 16 36 14 34 10 Z" fill="#7FC8EA" stroke="#4789B8" stroke-width="1.3"/><path d="M46 18 C44 22 44 24 46 26 C48 24 48 22 46 18 Z" fill="#7FC8EA" stroke="#4789B8" stroke-width="1.3"/><circle cx="48" cy="40" r="5" fill="#FFFFFF" stroke="#7FC8EA" stroke-width="1.8"/><circle cx="54" cy="30" r="3" fill="#FFFFFF" stroke="#7FC8EA" stroke-width="1.5"/><circle cx="44" cy="52" r="3.4" fill="#FFFFFF" stroke="#7FC8EA" stroke-width="1.5"/><path d="M18 40 C20 44 24 46 28 46" fill="none" stroke="#F2B88A" stroke-width="2"/></g></svg>`,
  v_cook: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><path d="M20 22 C20 16 44 16 44 22 L42 44 C42 52 22 52 22 44 Z" fill="#4A5663" stroke="#2C3540" stroke-width="2"/><ellipse cx="32" cy="24" rx="14" ry="6" fill="#6B7A88" stroke="#2C3540" stroke-width="1.6"/><ellipse cx="32" cy="24" rx="9" ry="3.8" fill="#FFFFFF"/><circle cx="32" cy="24" r="3" fill="#FFC93C"/><path d="M44 30 L58 24" stroke="#8B5A2B" stroke-width="5"/><path d="M22 14 C24 9 28 9 26 4 M32 13 C34 8 38 8 36 3 M40 14 C42 10 46 10 44 6" fill="none" stroke="#C5D0DA" stroke-width="2.2"/><path d="M26 46 C30 49 34 49 38 46" fill="none" stroke="#8A98A6" stroke-width="2"/></g></svg>`,
  v_clean: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><path d="M44 6 L30 30" stroke="#C98A4B" stroke-width="4.4"/><path d="M20 28 L36 36 L42 58 C42 60 40 60 39 59 L24 54 L10 58 C9 58 8 57 9 55 Z" fill="#FFD34D" stroke="#D9A021" stroke-width="1.9"/><path d="M22 38 L14 52 M28 40 L22 56 M34 42 L34 56" stroke="#D9A021" stroke-width="1.8"/><path d="M50 30 L52 36 L58 38 L52 40 L50 46 L48 40 L42 38 L48 36 Z" fill="#7FC8EA" stroke="#4789B8" stroke-width="1.2"/><circle cx="54" cy="16" r="2" fill="#7FC8EA"/></g></svg>`,
  // ---------- 🏠 집·생활 · 물건 12 (1세트) ----------
  hm1_sofa: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="8" y="14" width="48" height="24" rx="9" fill="#9AD3F0" stroke="#3E78AE" stroke-width="1.9"/>
  <rect x="4" y="28" width="12" height="22" rx="5" fill="#7FB8E8" stroke="#3E78AE" stroke-width="1.9"/>
  <rect x="48" y="28" width="12" height="22" rx="5" fill="#7FB8E8" stroke="#3E78AE" stroke-width="1.9"/>
  <rect x="12" y="34" width="40" height="18" rx="5" fill="#BFE3F8" stroke="#3E78AE" stroke-width="1.9"/>
  <path d="M32 35 V51" stroke="#3E78AE" stroke-width="1.6"/>
  <rect x="15" y="20" width="14" height="12" rx="4" fill="#FFD34D" stroke="#C9961F" stroke-width="1.4" transform="rotate(-10 22 26)"/>
  <path d="M14 52 V58 M50 52 V58" stroke="#8B5A2B" stroke-width="4.4"/>
</g></svg>`,
  hm1_towel: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="14" y="6" width="36" height="10" rx="5" fill="#C98A4B" stroke="#8B5A2B" stroke-width="1.7"/>
  <rect x="15" y="14" width="34" height="40" rx="5" fill="#FF9FB0" stroke="#C9607A" stroke-width="1.9"/>
  <rect x="15" y="26" width="34" height="7" fill="#FFFFFF" opacity=".9"/>
  <rect x="15" y="41" width="34" height="4" fill="#FFD34D" opacity=".95"/>
  <path d="M19 54 V59 M25 54 V59 M31 54 V59 M37 54 V59 M43 54 V59" stroke="#C9607A" stroke-width="2"/>
</g></svg>`,
  hm1_broom: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M48 5 L28 38" stroke="#C98A4B" stroke-width="5"/>
  <path d="M27 34 C18 40 12 48 10 58 C18 58 26 55 34 51 C38 48 40 42 38 36 Z" fill="#FFD98A" stroke="#B98A3C" stroke-width="1.9"/>
  <path d="M16 53 L24 40 M22 56 L28 41 M29 54 L32 42" stroke="#C9961F" stroke-width="1.8"/>
  <rect x="26" y="30" width="14" height="6" rx="3" fill="#E85D4A" stroke="#9E2F22" stroke-width="1.4" transform="rotate(-28 33 33)"/>
</g></svg>`,
  hm1_tv: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="5" y="12" width="54" height="34" rx="6" fill="#3F5D7A" stroke="#243B52" stroke-width="2"/>
  <rect x="9" y="16" width="46" height="26" rx="3" fill="#8FD3F4"/>
  <path d="M27 22 L39 29 L27 36 Z" fill="#FFFFFF" opacity=".92"/>
  <path d="M22 48 V53 M42 48 V53" stroke="#5B6B7C" stroke-width="3.4"/>
  <rect x="14" y="53" width="36" height="5" rx="2.5" fill="#5B6B7C" stroke="#3A4654" stroke-width="1.4"/>
</g></svg>`,
  hm1_shampoo: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="21" y="20" width="24" height="37" rx="8" fill="#8FD69C" stroke="#3F8E5A" stroke-width="1.9"/>
  <rect x="28" y="12" width="9" height="9" fill="#B5DDBB" stroke="#3F8E5A" stroke-width="1.6"/>
  <path d="M36 14 H47 V19 H41" fill="none" stroke="#3F8E5A" stroke-width="3.4"/>
  <rect x="25" y="30" width="16" height="15" rx="3" fill="#FFF7E6" stroke="#3F8E5A" stroke-width="1.3"/>
  <path d="M27 38 C30 34 32 41 35 37 C36 36 37 36 39 37" fill="none" stroke="#4BA3D3" stroke-width="1.8"/>
</g></svg>`,
  hm1_vacuum: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M30 28 C36 16 48 12 52 24" fill="none" stroke="#6B7A88" stroke-width="5"/>
  <path d="M52 24 L58 40 L48 44" fill="none" stroke="#6B7A88" stroke-width="5"/>
  <circle cx="24" cy="42" r="16" fill="#E85D4A" stroke="#9E2F22" stroke-width="1.9"/>
  <circle cx="24" cy="42" r="8" fill="#FFD5CE" stroke="#9E2F22" stroke-width="1.5"/>
  <path d="M8 24 H44" stroke="#6B7A88" stroke-width="4.4"/>
  <circle cx="10" cy="24" r="4.4" fill="#6B7A88"/>
  <circle cx="18" cy="57" r="2.6" fill="#3A4654"/><circle cx="32" cy="57" r="2.6" fill="#3A4654"/>
</g></svg>`,
  hm1_remote: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <g transform="rotate(-18 32 32)">
    <rect x="21" y="7" width="22" height="50" rx="8" fill="#4D5566" stroke="#2C3340" stroke-width="1.9"/>
    <circle cx="32" cy="16" r="4.4" fill="#E85D4A" stroke="#9E2F22" stroke-width="1.3"/>
    <circle cx="27" cy="27" r="2.2" fill="#FFF7E6"/><circle cx="37" cy="27" r="2.2" fill="#FFF7E6"/>
    <circle cx="27" cy="36" r="2.2" fill="#FFF7E6"/><circle cx="37" cy="36" r="2.2" fill="#FFF7E6"/>
    <rect x="28" y="43" width="8" height="4" rx="2" fill="#FFC93C"/>
    <circle cx="27" cy="51" r="2" fill="#8FA2B3"/><circle cx="37" cy="51" r="2" fill="#8FA2B3"/>
  </g>
</g></svg>`,
  hm1_soap: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="13" y="26" width="38" height="24" rx="11" fill="#A7D8F2" stroke="#4B93BE" stroke-width="1.9"/>
  <ellipse cx="32" cy="33" rx="12" ry="4.4" fill="#DDF2FC" opacity=".9"/>
  <circle cx="20" cy="16" r="5" fill="#FFFFFF" stroke="#7FB8E8" stroke-width="1.5"/>
  <circle cx="32" cy="10" r="3.6" fill="#FFFFFF" stroke="#7FB8E8" stroke-width="1.5"/>
  <circle cx="43" cy="16" r="4.2" fill="#FFFFFF" stroke="#7FB8E8" stroke-width="1.5"/>
  <circle cx="24" cy="9" r="1.8" fill="#FFFFFF" stroke="#7FB8E8" stroke-width="1.2"/>
</g></svg>`,
  hm1_sponge: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="10" y="28" width="44" height="22" rx="8" fill="#FFD34D" stroke="#C9961F" stroke-width="1.9"/>
  <rect x="10" y="28" width="44" height="11" rx="6" fill="#8FD69C" stroke="#3F8E5A" stroke-width="1.8"/>
  <circle cx="18" cy="19" r="4.6" fill="#FFFFFF" stroke="#7FB8E8" stroke-width="1.5"/>
  <circle cx="30" cy="12" r="3.6" fill="#FFFFFF" stroke="#7FB8E8" stroke-width="1.5"/>
  <circle cx="42" cy="18" r="4" fill="#FFFFFF" stroke="#7FB8E8" stroke-width="1.5"/>
  <path d="M18 40 H44 M18 45 H36" stroke="#E8B84A" stroke-width="2"/>
</g></svg>`,
  hm1_cushion: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="9" y="15" width="46" height="36" rx="15" fill="#FFB36B" stroke="#C97A2E" stroke-width="1.9"/>
  <path d="M18 19 C22 24 22 42 18 47 M46 19 C42 24 42 42 46 47" fill="none" stroke="#E89A52" stroke-width="1.6"/>
  <circle cx="32" cy="33" r="5" fill="#FFF0D4" stroke="#C97A2E" stroke-width="1.4"/>
  <path d="M29 33 H35 M32 30 V36" stroke="#C97A2E" stroke-width="1.4"/>
</g></svg>`,
  hm1_mirror: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="29" y="40" width="6" height="12" fill="#C98A4B" stroke="#8B5A2B" stroke-width="1.5"/>
  <ellipse cx="32" cy="56" rx="15" ry="4.4" fill="#C98A4B" stroke="#8B5A2B" stroke-width="1.6"/>
  <ellipse cx="32" cy="26" rx="19" ry="21" fill="#C98A4B" stroke="#8B5A2B" stroke-width="2"/>
  <ellipse cx="32" cy="26" rx="13.5" ry="15.5" fill="#DDF3FF" stroke="#8FB9D4" stroke-width="1.5"/>
  <path d="M25 20 L28 17 M24 27 L29 22" stroke="#FFFFFF" stroke-width="2.4"/>
</g></svg>`,
  hm1_dustpan: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M44 8 L54 16" stroke="#3E78AE" stroke-width="5.4"/>
  <path d="M10 22 H46 L40 50 C39 53 36 55 33 55 H17 C14 55 12 53 12 50 Z" fill="#7FB8E8" stroke="#3E78AE" stroke-width="1.9"/>
  <path d="M12 28 H44" stroke="#BFE3F8" stroke-width="2.4"/>
  <circle cx="22" cy="38" r="2.6" fill="#C98A4B"/><circle cx="31" cy="44" r="2.2" fill="#A56F2E"/><circle cx="29" cy="33" r="1.8" fill="#E85D4A"/>
</g></svg>`,

  // ---------- 🏠 집·생활 2세트 ----------
  hm2_bed: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="6" y="12" width="11" height="38" rx="4" fill="#C98A4B" stroke="#8B5A2B" stroke-width="1.8"/>
  <rect x="12" y="30" width="46" height="15" rx="4" fill="#FFF4E3" stroke="#B98A3C" stroke-width="1.8"/>
  <rect x="26" y="31" width="32" height="13" rx="4" fill="#7FB8E8" stroke="#3E78AE" stroke-width="1.6"/>
  <rect x="16" y="21" width="15" height="10" rx="4" fill="#FFFFFF" stroke="#B98A3C" stroke-width="1.5"/>
  <path d="M10 50 V56 M54 50 V56" stroke="#8B5A2B" stroke-width="4.4"/>
</g></svg>`,
  hm2_toothpaste: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <g transform="rotate(-14 32 32)">
    <path d="M46 22 H54 C57 22 59 25 59 28 V36 C59 39 57 42 54 42 H46 Z" fill="#E85D4A" stroke="#9E2F22" stroke-width="1.8"/>
    <path d="M6 24 C2 26 2 38 6 40 H46 V24 Z" fill="#7FB8E8" stroke="#3E78AE" stroke-width="1.9"/>
    <path d="M10 28 H40 M10 36 H32" stroke="#DDF2FC" stroke-width="2.4"/>
    <path d="M14 24 C17 20 21 20 24 24" fill="none" stroke="#FFFFFF" stroke-width="3.4"/>
  </g>
</g></svg>`,
  hm2_bucket: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M15 22 H49 L44 55 C43.6 57 42 58 40 58 H24 C22 58 20.4 57 20 55 Z" fill="#7FB8E8" stroke="#3E78AE" stroke-width="1.9"/>
  <ellipse cx="32" cy="22" rx="17" ry="5.4" fill="#DDF2FC" stroke="#3E78AE" stroke-width="1.8"/>
  <path d="M13 20 C13 8 51 8 51 20" fill="none" stroke="#3E78AE" stroke-width="3.2"/>
  <path d="M25 38 H39 M24 46 H40" stroke="#DDF2FC" stroke-width="2.2"/>
</g></svg>`,
  hm2_pillow: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="7" y="17" width="50" height="32" rx="15" fill="#FFF4E3" stroke="#C9A26B" stroke-width="1.9"/>
  <path d="M15 24 C21 29 21 37 15 42 M49 24 C43 29 43 37 49 42" fill="none" stroke="#E8D2AC" stroke-width="1.6"/>
  <path d="M23 27 C26 24 29 28 32 25 C35 28 38 24 41 27" fill="none" stroke="#FFB36B" stroke-width="2.2"/>
  <circle cx="32" cy="35" r="2.2" fill="#E8D2AC"/>
</g></svg>`,
  hm2_comb: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <g transform="rotate(-18 32 32)">
    <rect x="6" y="10" width="52" height="12" rx="6" fill="#FF9FB0" stroke="#C9607A" stroke-width="1.9"/>
    <path d="M11 22 V46 M17 22 V46 M23 22 V46 M29 22 V46 M35 22 V46 M41 22 V46 M47 22 V46 M53 22 V46" stroke="#C9607A" stroke-width="2.6"/>
    <path d="M11 40 H53" stroke="#FF9FB0" stroke-width="3"/>
  </g>
</g></svg>`,
  hm2_laundrybasket: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M18 20 C15 12 21 8 26 12 C30 7 38 8 39 14 C45 10 50 15 46 20 Z" fill="#FF9FB0" stroke="#C9607A" stroke-width="1.7"/>
  <path d="M11 22 H53 L47 55 C46.6 57 45 58 43 58 H21 C19 58 17.4 57 17 55 Z" fill="#E8B472" stroke="#A56F2E" stroke-width="1.9"/>
  <path d="M14 32 H50 M15 42 H49 M22 22 L26 56 M32 22 V58 M42 22 L38 56" stroke="#A56F2E" stroke-width="1.8" opacity=".65"/>
  <rect x="20" y="22" width="10" height="8" rx="3" fill="#7FB8E8" stroke="#3E78AE" stroke-width="1.3"/>
</g></svg>`,
  hm2_blanket: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="8" y="34" width="48" height="16" rx="6" fill="#E85D4A" stroke="#9E2F22" stroke-width="1.8"/>
  <rect x="11" y="18" width="42" height="18" rx="6" fill="#FF9F68" stroke="#B9612E" stroke-width="1.9"/>
  <path d="M18 19 V35 M27 19 V35 M36 19 V35 M45 19 V35" stroke="#FFD9C2" stroke-width="2.6" opacity=".85"/>
  <path d="M8 39 H56" stroke="#FFD5CE" stroke-width="2"/>
  <path d="M8 50 V56 M16 50 V56 M24 50 V56 M32 50 V56 M40 50 V56 M48 50 V56 M56 50 V56" stroke="#E85D4A" stroke-width="2"/>
</g></svg>`,
  hm2_dryer: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="6" y="18" width="34" height="20" rx="9" fill="#FF9F68" stroke="#B9612E" stroke-width="1.9"/>
  <path d="M40 18 H54 L58 24 V32 L54 38 H40 Z" fill="#FFD34D" stroke="#B9612E" stroke-width="1.8"/>
  <rect x="12" y="36" width="12" height="22" rx="5" fill="#E85D4A" stroke="#9E2F22" stroke-width="1.8"/>
  <path d="M59 22 H62 M59 34 H62 M56 28 H63" stroke="#7FB8E8" stroke-width="2.2"/>
  <circle cx="15" cy="27" r="3.4" fill="#FFF0D4"/>
</g></svg>`,
  hm2_rag: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M14 20 C18 8 46 8 50 20 L54 50 C46 56 40 50 32 54 C24 58 18 52 10 54 Z" fill="#FFD34D" stroke="#C9961F" stroke-width="1.9"/>
  <path d="M22 22 C26 18 38 18 42 22" fill="none" stroke="#FFF0A8" stroke-width="2.6"/>
  <path d="M18 32 C26 36 38 30 46 34 M16 44 C26 48 40 42 50 46" fill="none" stroke="#E8B84A" stroke-width="2"/>
</g></svg>`,
  hm2_wardrobe: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="9" y="7" width="46" height="49" rx="4" fill="#C98A4B" stroke="#8B5A2B" stroke-width="1.9"/>
  <rect x="13" y="11" width="17" height="41" rx="2" fill="#E0A967" stroke="#8B5A2B" stroke-width="1.4"/>
  <rect x="34" y="11" width="17" height="41" rx="2" fill="#E0A967" stroke="#8B5A2B" stroke-width="1.4"/>
  <path d="M29 11 V52 M35 11 V52" stroke="#8B5A2B" stroke-width="1.6"/>
  <circle cx="26" cy="32" r="2.2" fill="#5C3A1A"/><circle cx="38" cy="32" r="2.2" fill="#5C3A1A"/>
  <path d="M12 56 V60 M52 56 V60" stroke="#8B5A2B" stroke-width="4.4"/>
</g></svg>`,
  hm2_bathtub: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M8 26 V40 C8 50 18 56 32 56 C46 56 56 50 56 40 V26 Z" fill="#EAF6FF" stroke="#4BA3D3" stroke-width="1.9"/>
  <rect x="5" y="21" width="54" height="7" rx="3.5" fill="#BFE3F8" stroke="#4BA3D3" stroke-width="1.8"/>
  <path d="M10 18 V8 C10 5 13 4 15 5" fill="none" stroke="#4BA3D3" stroke-width="3.2"/>
  <circle cx="20" cy="15" r="4" fill="#FFFFFF" stroke="#7FB8E8" stroke-width="1.5"/>
  <circle cx="30" cy="10" r="3" fill="#FFFFFF" stroke="#7FB8E8" stroke-width="1.4"/>
  <circle cx="40" cy="15" r="3.6" fill="#FFFFFF" stroke="#7FB8E8" stroke-width="1.5"/>
  <path d="M12 56 V60 M52 56 V60" stroke="#4BA3D3" stroke-width="4"/>
</g></svg>`,
  hm2_iron: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M10 42 C14 28 24 22 38 22 H52 C55 22 57 25 57 28 V42 Z" fill="#FF9F68" stroke="#B9612E" stroke-width="1.9"/>
  <path d="M22 22 C26 10 44 10 48 22" fill="none" stroke="#E85D4A" stroke-width="4.4"/>
  <path d="M8 42 H58 C59 42 60 43 60 44 V49 H9 Z" fill="#B9C4CE" stroke="#7A8794" stroke-width="1.6"/>
  <path d="M50 12 C48 8 51 6 54 7 M58 10 C56 6 60 4 62 6" fill="none" stroke="#9AD3F0" stroke-width="2.2"/>
  <circle cx="40" cy="32" r="3" fill="#FFD34D"/>
</g></svg>`,

  // ---------- ☕ 카페·식당 · 물건 12 (1세트) ----------
  cf1_americano: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M17 22 H47 L43 56 C42.7 58 41 59 39 59 H25 C23 59 21.3 58 21 56 Z" fill="#FFF7EC" stroke="#B98A4C" stroke-width="1.9"/>
  <path d="M16 14 H48 L46 22 H18 Z" fill="#5A3A22" stroke="#3A2412" stroke-width="1.8"/>
  <path d="M18 35 H46 L44 47 H20 Z" fill="#C98A4B" stroke="#8B5A2B" stroke-width="1.7"/>
  <path d="M27 41 C29 37 35 37 37 41 C35 45 29 45 27 41 Z" fill="#FFF7EC" stroke="#8B5A2B" stroke-width="1.2"/>
</g></svg>`,
  cf1_donut: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <circle cx="32" cy="34" r="22" fill="#E0A05B" stroke="#9E6427" stroke-width="1.9"/>
  <path d="M11 30 C12 20 20 12 32 12 C44 12 52 20 53 30 C48 34 46 26 40 30 C34 34 30 26 24 30 C19 33 15 30 11 30 Z" fill="#FF9FB0" stroke="#C9607A" stroke-width="1.6"/>
  <circle cx="32" cy="34" r="7" fill="#FFF7EC" stroke="#9E6427" stroke-width="1.8"/>
  <path d="M20 42 L22 46 M30 44 L32 48 M40 40 L43 44" stroke="#FFFFFF" stroke-width="2.4"/>
  <circle cx="24" cy="24" r="1.6" fill="#FFE04D"/><circle cx="38" cy="22" r="1.6" fill="#7FB8E8"/><circle cx="45" cy="32" r="1.6" fill="#8FD69C"/>
</g></svg>`,
  cf1_pasta: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <ellipse cx="32" cy="42" rx="26" ry="13" fill="#FFFFFF" stroke="#8FA2B3" stroke-width="1.9"/>
  <ellipse cx="32" cy="40" rx="19" ry="9" fill="#FFF3DC" stroke="#C9A26B" stroke-width="1.4"/>
  <path d="M18 38 C22 30 42 30 46 38 C48 44 42 48 32 48 C22 48 16 44 18 38 Z" fill="#FFE08A" stroke="#C98A1E" stroke-width="1.6"/>
  <path d="M22 40 C26 34 38 34 42 40 M24 43 C28 39 36 39 40 43" fill="none" stroke="#E8B84A" stroke-width="2"/>
  <circle cx="32" cy="38" r="5" fill="#E85D4A" stroke="#9E2F22" stroke-width="1.4"/>
  <circle cx="36" cy="35" r="1.6" fill="#3F8E5A"/><circle cx="28" cy="35" r="1.6" fill="#3F8E5A"/>
</g></svg>`,
  cf1_latte: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M51 26 C59 26 59 44 49 44" fill="none" stroke="#B98A4C" stroke-width="4.4"/>
  <path d="M15 14 H49 L45 55 C44.7 57 43 58 41 58 H23 C21 58 19.3 57 19 55 Z" fill="#FFF1DE" stroke="#B98A4C" stroke-width="1.9"/>
  <path d="M17 36 H47 L45 55 C44.7 57 43 58 41 58 H23 C21 58 19.3 57 19 55 Z" fill="#FFFDF8"/>
  <path d="M16 26 H48 L47 36 H17 Z" fill="#C98A4B"/>
  <path d="M18 18 H46" stroke="#FFFFFF" stroke-width="3.6"/>
  <ellipse cx="32" cy="21" rx="10" ry="3" fill="#FFFFFF"/>
</g></svg>`,
  cf1_cake: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M8 52 H56 V34 L10 40 Z" fill="#FFE6B8" stroke="#B98A4C" stroke-width="1.8"/>
  <path d="M9 41 L12 44 L15 40 L19 43 L23 39 L27 42 L31 38 L35 41 L39 37 L43 40 L47 36 L51 39 L55 35 V34 L10 40 Z" fill="#FF9FB0" stroke="#C9607A" stroke-width="1.4"/>
  <path d="M8 52 H56 V47 H9 Z" fill="#D98A4B" opacity=".45"/>
  <circle cx="42" cy="24" r="7" fill="#E85D4A" stroke="#9E2F22" stroke-width="1.6"/>
  <path d="M42 18 C42 14 45 13 47 12" fill="none" stroke="#3F8E5A" stroke-width="2.6"/>
  <circle cx="22" cy="30" r="3.4" fill="#FFFFFF" opacity=".9"/>
</g></svg>`,
  cf1_burger: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M10 26 C10 10 54 10 54 26 Z" fill="#E8B472" stroke="#A56F2E" stroke-width="1.9"/>
  <path d="M16 16 C20 13 24 13 27 14" fill="none" stroke="#FFF0D4" stroke-width="2.2"/>
  <circle cx="26" cy="18" r="1.2" fill="#FFF7E6"/><circle cx="36" cy="16" r="1.2" fill="#FFF7E6"/><circle cx="44" cy="20" r="1.2" fill="#FFF7E6"/>
  <path d="M8 28 C14 24 18 30 24 28 C30 26 34 30 40 28 C46 26 50 30 56 28 V33 H8 Z" fill="#8FD69C" stroke="#3F8E5A" stroke-width="1.6"/>
  <rect x="10" y="33" width="44" height="9" rx="4" fill="#A5562E" stroke="#6B3216" stroke-width="1.7"/>
  <path d="M12 40 H22 L26 46 H30 L34 40 H52 V42 C52 44 50 45 48 45 H16 C14 45 12 44 12 42 Z" fill="#FFD34D" stroke="#C99A1E" stroke-width="1.4"/>
  <path d="M10 45 H54 C54 53 48 56 40 56 H24 C16 56 10 53 10 45 Z" fill="#E8B472" stroke="#A56F2E" stroke-width="1.9"/>
</g></svg>`,
  cf1_lemonade: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M36 6 L30 22" stroke="#E85D4A" stroke-width="4"/>
  <path d="M17 22 H47 L44 56 C43.7 58 42 59 40 59 H24 C22 59 20.3 58 20 56 Z" fill="#FFF0A0" stroke="#C9A21E" stroke-width="1.9"/>
  <path d="M20 34 H44" stroke="#FFFFFF" stroke-width="3" opacity=".8"/>
  <rect x="24" y="38" width="8" height="8" rx="2" fill="#FFFFFF" opacity=".55"/><rect x="34" y="44" width="7" height="7" rx="2" fill="#FFFFFF" opacity=".55"/>
  <circle cx="48" cy="30" r="8" fill="#FFE04D" stroke="#C9A21E" stroke-width="1.8"/>
  <path d="M48 22 V38 M40 30 H56 M42 24 L54 36 M54 24 L42 36" stroke="#E8B84A" stroke-width="1.2"/>
</g></svg>`,
  cf1_macaron: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M12 30 C12 16 52 16 52 30 Z" fill="#FF9FB0" stroke="#C9607A" stroke-width="1.8"/>
  <rect x="11" y="29" width="42" height="8" rx="4" fill="#FFF4DC" stroke="#C9A26B" stroke-width="1.6"/>
  <path d="M12 36 C12 48 52 48 52 36 Z" fill="#FFB8C6" stroke="#C9607A" stroke-width="1.8"/>
  <path d="M20 22 C25 19 31 19 35 20" fill="none" stroke="#FFFFFF" stroke-width="2.4"/>
  <path d="M18 42 C24 44 40 44 46 42" fill="none" stroke="#FFFFFF" stroke-width="1.8" opacity=".8"/>
</g></svg>`,
  cf1_pizza: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M32 6 L58 52 C44 58 20 58 6 52 Z" fill="#FFD34D" stroke="#C99A1E" stroke-width="1.9"/>
  <path d="M32 6 L58 52 C54 53.5 50 54.6 46 55.4 L32 26 Z" fill="#F2B450" opacity=".6"/>
  <circle cx="32" cy="28" r="4" fill="#E85D4A" stroke="#9E2F22" stroke-width="1.4"/>
  <circle cx="22" cy="44" r="4" fill="#E85D4A" stroke="#9E2F22" stroke-width="1.4"/>
  <circle cx="43" cy="45" r="4" fill="#E85D4A" stroke="#9E2F22" stroke-width="1.4"/>
  <circle cx="33" cy="48" r="2" fill="#3F8E5A"/><circle cx="40" cy="34" r="2" fill="#3F8E5A"/><circle cx="25" cy="35" r="2" fill="#3F8E5A"/>
</g></svg>`,
  cf1_icedtea: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M38 6 L34 22" stroke="#4BA3D3" stroke-width="4"/>
  <path d="M17 22 H47 L43 56 C42.7 58 41 59 39 59 H25 C23 59 21.3 58 21 56 Z" fill="#E8A55B" stroke="#8B5A2B" stroke-width="1.9"/>
  <path d="M20 30 H44 L42 54 H22 Z" fill="#C97A3B" opacity=".55"/>
  <rect x="23" y="32" width="9" height="9" rx="2.4" fill="#FFF7E6" opacity=".85"/><rect x="33" y="42" width="8" height="8" rx="2.4" fill="#FFF7E6" opacity=".75"/>
  <circle cx="47" cy="30" r="7.4" fill="#FFE04D" stroke="#C9A21E" stroke-width="1.6"/>
</g></svg>`,
  cf1_waffle: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="10" y="14" width="44" height="40" rx="9" fill="#FFC96B" stroke="#C98A1E" stroke-width="1.9"/>
  <path d="M22 15 V53 M32 15 V53 M42 15 V53 M11 25 H53 M11 35 H53 M11 45 H53" stroke="#D99A3B" stroke-width="2.2"/>
  <rect x="13" y="17" width="20" height="16" rx="3" fill="#FFF7E6" stroke="#C98A1E" stroke-width="1.3" transform="rotate(-8 23 25)"/>
  <rect x="25" y="21" width="9" height="9" rx="2" fill="#FFE04D" stroke="#D9A021" stroke-width="1.3"/>
</g></svg>`,
  cf1_salad: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M24 22 C20 12 32 8 36 16 C40 8 50 14 44 24 Z" fill="#8FD69C" stroke="#3F8E5A" stroke-width="1.7"/>
  <circle cx="20" cy="26" r="6" fill="#FF9FB0" stroke="#C9607A" stroke-width="1.5"/>
  <circle cx="44" cy="25" r="6.4" fill="#8FD69C" stroke="#3F8E5A" stroke-width="1.5"/>
  <circle cx="32" cy="22" r="5.4" fill="#E85D4A" stroke="#9E2F22" stroke-width="1.5"/>
  <path d="M8 28 H56 C56 44 46 56 32 56 C18 56 8 44 8 28 Z" fill="#FFF7EC" stroke="#4BA3D3" stroke-width="1.9"/>
  <path d="M15 35 C20 45 26 49 32 50" fill="none" stroke="#BFE3F8" stroke-width="2.4"/>
</g></svg>`,

  // ---------- ☕ 카페·식당 2세트 ----------
  cf2_smoothie: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M41 6 L33 24" stroke="#3F8E5A" stroke-width="4.4"/>
  <path d="M16 22 H48 L44 56 C43.7 58 42 59 40 59 H24 C22 59 20.3 58 20 56 Z" fill="#FF9FB0" stroke="#C9607A" stroke-width="1.9"/>
  <path d="M17 34 H47 L45 54 H19 Z" fill="#FF7F98" opacity=".5"/>
  <path d="M14 22 C14 10 50 10 50 22 Z" fill="#FFFFFF" opacity=".6" stroke="#C9607A" stroke-width="1.6"/>
  <circle cx="46" cy="32" r="7" fill="#E85D4A" stroke="#9E2F22" stroke-width="1.5"/>
  <path d="M46 25 C47 22 50 21 52 21" fill="none" stroke="#3F8E5A" stroke-width="2.4"/>
</g></svg>`,
  cf2_pudding: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <ellipse cx="32" cy="54" rx="24" ry="6" fill="#EAF1F7" stroke="#6B7A88" stroke-width="1.8"/>
  <path d="M14 48 C12 30 22 18 32 18 C42 18 52 30 50 48 Z" fill="#FFE08A" stroke="#C99A1E" stroke-width="1.9"/>
  <path d="M16 30 C20 22 28 18 32 18 C36 18 44 22 48 30 C44 34 40 26 36 31 C32 35 28 28 24 32 C21 35 18 33 16 30 Z" fill="#B8722E" stroke="#7A4A14" stroke-width="1.5"/>
  <path d="M14 48 H50" stroke="#C99A1E" stroke-width="1.6"/>
  <path d="M24 42 C26 39 30 38 34 39" fill="none" stroke="#FFFFFF" stroke-width="2.2" opacity=".8"/>
</g></svg>`,
  cf2_bibimbap: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M8 28 H56 C56 44 46 56 32 56 C18 56 8 44 8 28 Z" fill="#4A5663" stroke="#2C3540" stroke-width="1.9"/>
  <ellipse cx="32" cy="28" rx="24" ry="7" fill="#FFF7E6" stroke="#2C3540" stroke-width="1.8"/>
  <path d="M14 26 C18 20 24 22 26 26 Z" fill="#FF9F68" stroke="#C96A2E" stroke-width="1.4"/>
  <path d="M28 24 C32 18 40 18 42 24 Z" fill="#8FD69C" stroke="#3F8E5A" stroke-width="1.4"/>
  <circle cx="32" cy="27" r="5" fill="#FFE04D" stroke="#D9A021" stroke-width="1.4"/>
  <circle cx="44" cy="27" r="4" fill="#E85D4A" stroke="#9E2F22" stroke-width="1.3"/>
  <circle cx="20" cy="28" r="3.6" fill="#8B5A2B"/>
  <path d="M40 6 L34 20" stroke="#C98A4B" stroke-width="3.6"/>
</g></svg>`,
  cf2_milktea: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M37 6 L33 22" stroke="#E85D4A" stroke-width="4.6"/>
  <path d="M16 20 H48 L44 56 C43.7 58 42 59 40 59 H24 C22 59 20.3 58 20 56 Z" fill="#E8C08A" stroke="#9E7A3C" stroke-width="1.9"/>
  <path d="M17 30 H47 L45 54 H19 Z" fill="#D9A86B" opacity=".7"/>
  <circle cx="25" cy="52" r="3" fill="#5A3A22"/><circle cx="33" cy="53" r="3" fill="#5A3A22"/><circle cx="40" cy="51" r="3" fill="#5A3A22"/><circle cx="29" cy="46" r="2.6" fill="#5A3A22"/><circle cx="37" cy="46" r="2.6" fill="#5A3A22"/>
  <rect x="14" y="14" width="36" height="7" rx="3.5" fill="#FFFFFF" stroke="#9E7A3C" stroke-width="1.7"/>
</g></svg>`,
  cf2_tiramisu: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M10 24 L32 16 L54 24 V48 L32 56 L10 48 Z" fill="#FFF4E3" stroke="#B98A4C" stroke-width="1.8"/>
  <path d="M10 24 L32 32 V56 L10 48 Z" fill="#E8C89B" stroke="#B98A4C" stroke-width="1.5"/>
  <path d="M32 32 L54 24 V48 L32 56 Z" fill="#FFF9EF" stroke="#B98A4C" stroke-width="1.5"/>
  <path d="M10 32 L32 40 V46 L10 38 Z" fill="#C98A4B" opacity=".7"/>
  <path d="M32 40 L54 32 V38 L32 46 Z" fill="#C98A4B" opacity=".55"/>
  <path d="M13 24 L32 17 L51 24 L32 31 Z" fill="#6B4226" stroke="#3E2512" stroke-width="1.5"/>
  <circle cx="38" cy="21" r="1.6" fill="#FFF7E6"/><circle cx="28" cy="23" r="1.6" fill="#FFF7E6"/><circle cx="44" cy="25" r="1.4" fill="#FFF7E6"/>
</g></svg>`,
  cf2_steak: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M8 36 C8 22 24 14 40 16 C54 18 58 28 54 40 C50 52 34 56 20 52 C12 50 8 44 8 36 Z" fill="#C9604A" stroke="#7A2C1E" stroke-width="1.9"/>
  <path d="M16 30 C22 24 34 22 44 24" fill="none" stroke="#E8937B" stroke-width="2.6"/>
  <path d="M19 38 L45 32 M21 45 L48 39" stroke="#7A2C1E" stroke-width="2.4" opacity=".6"/>
  <path d="M48 22 C54 18 60 18 62 22" fill="none" stroke="#FFF7E6" stroke-width="4"/>
  <circle cx="36" cy="46" r="3" fill="#3F8E5A"/><circle cx="28" cy="46" r="2.4" fill="#8FD69C"/>
</g></svg>`,
  cf2_espresso: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M50 28 C58 28 58 42 48 42" fill="none" stroke="#8FA2B3" stroke-width="4.2"/>
  <path d="M14 24 H50 L46 46 C45 50 41 52 37 52 H27 C23 52 19 50 18 46 Z" fill="#FFFFFF" stroke="#6B7A88" stroke-width="1.9"/>
  <ellipse cx="32" cy="24" rx="18" ry="5" fill="#7A4A2B" stroke="#4A2A14" stroke-width="1.8"/>
  <path d="M20 34 H44" stroke="#E85D4A" stroke-width="3.4"/>
  <ellipse cx="32" cy="56" rx="24" ry="5" fill="#EAF1F7" stroke="#6B7A88" stroke-width="1.7"/>
  <path d="M24 16 C22 12 26 11 25 8 M36 16 C34 12 38 11 37 8" fill="none" stroke="#C5D0DA" stroke-width="2"/>
</g></svg>`,
  cf2_brownie: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="10" y="20" width="44" height="34" rx="6" fill="#6B4226" stroke="#3E2512" stroke-width="1.9"/>
  <path d="M10 26 L24 14 L54 14 L54 20 Z" fill="#8B5A35" stroke="#3E2512" stroke-width="1.6"/>
  <path d="M24 14 V48" stroke="#4A2C15" stroke-width="1.6"/>
  <rect x="18" y="28" width="8" height="7" rx="2" fill="#4A2C15"/><rect x="34" y="30" width="8" height="7" rx="2" fill="#4A2C15"/><rect x="24" y="40" width="8" height="6" rx="2" fill="#4A2C15"/>
  <path d="M42 42 C44 39 48 39 50 42" fill="none" stroke="#A56F3C" stroke-width="2"/>
</g></svg>`,
  cf2_cutlet: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M8 36 C10 24 24 18 38 20 C52 22 58 30 54 42 C50 52 34 54 20 50 C12 48 8 44 8 36 Z" fill="#FFC96B" stroke="#B9872E" stroke-width="1.9"/>
  <path d="M14 36 C22 32 36 36 48 34 M16 43 C26 40 38 44 48 42" fill="none" stroke="#E8A23C" stroke-width="2"/>
  <path d="M18 28 L22 32 M28 25 L32 29 M40 27 L44 31 M22 46 L26 49 M36 47 L40 50" stroke="#D9A03C" stroke-width="2"/>
  <path d="M14 32 C22 34 30 30 38 32" fill="none" stroke="#8B3A1E" stroke-width="3.4" opacity=".8"/>
  <circle cx="46" cy="22" r="5" fill="#8FD69C" stroke="#3F8E5A" stroke-width="1.4"/>
</g></svg>`,
  cf2_hotchoco: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M52 24 C60 24 60 42 48 42" fill="none" stroke="#E85D4A" stroke-width="4.4"/>
  <path d="M12 20 H48 V42 C48 51 41 56 32 56 H28 C19 56 12 51 12 42 Z" fill="#E85D4A" stroke="#9E2F22" stroke-width="1.9"/>
  <ellipse cx="30" cy="20" rx="18" ry="5" fill="#7A4A2B" stroke="#4A2A14" stroke-width="1.8"/>
  <rect x="20" y="16" width="8" height="7" rx="2" fill="#FFFFFF"/><rect x="31" y="15" width="8" height="7" rx="2" fill="#FFF7E6"/>
  <path d="M20 12 C18 8 22 7 21 4 M32 12 C30 8 34 7 33 4" fill="none" stroke="#C5D0DA" stroke-width="2"/>
  <path d="M18 34 H42" stroke="#FFD5CE" stroke-width="2.4"/>
</g></svg>`,
  cf2_croissant: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M10 44 C6 26 22 12 32 14 C42 12 58 26 54 44 C48 38 42 38 32 42 C22 38 16 38 10 44 Z" fill="#F2B450" stroke="#A56A1E" stroke-width="1.9"/>
  <path d="M20 22 C24 28 24 36 22 40 M32 15 C32 24 32 34 32 42 M44 22 C40 28 40 36 42 40" fill="none" stroke="#C98A2E" stroke-width="2"/>
  <path d="M14 34 C18 31 22 32 24 34" fill="none" stroke="#FFE0A8" stroke-width="2.2"/>
</g></svg>`,
  cf2_udon: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M14 16 C20 8 30 8 34 12 C40 8 50 12 50 20" fill="none" stroke="#C5D0DA" stroke-width="2.4"/>
  <path d="M8 26 H56 C56 44 46 56 32 56 C18 56 8 44 8 26 Z" fill="#E85D4A" stroke="#9E2F22" stroke-width="1.9"/>
  <ellipse cx="32" cy="26" rx="24" ry="7" fill="#F2C86B" stroke="#9E2F22" stroke-width="1.8"/>
  <path d="M14 26 C18 20 26 24 30 20 C34 24 42 20 48 26" fill="none" stroke="#FFF0C2" stroke-width="2.8"/>
  <circle cx="24" cy="26" r="2.4" fill="#3F8E5A"/><circle cx="38" cy="24" r="2.4" fill="#3F8E5A"/>
  <rect x="28" y="20" width="10" height="4" rx="1.6" fill="#FFFFFF" stroke="#C9607A" stroke-width="1.2"/>
</g></svg>`,

  // ---------- 🚌 교통·길찾기 · 물건 12 (1세트) ----------
  tr1_bus: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="8" y="12" width="48" height="36" rx="8" fill="#4BA3D3" stroke="#1F6690" stroke-width="1.9"/>
  <rect x="13" y="18" width="18" height="14" rx="3" fill="#DDF2FC" stroke="#1F6690" stroke-width="1.4"/>
  <rect x="35" y="18" width="16" height="14" rx="3" fill="#DDF2FC" stroke="#1F6690" stroke-width="1.4"/>
  <rect x="12" y="36" width="40" height="6" rx="3" fill="#FFFFFF" opacity=".9"/>
  <circle cx="20" cy="49" r="6" fill="#3A4654" stroke="#1E262E" stroke-width="1.6"/><circle cx="20" cy="49" r="2.2" fill="#C5D0DA"/>
  <circle cx="44" cy="49" r="6" fill="#3A4654" stroke="#1E262E" stroke-width="1.6"/><circle cx="44" cy="49" r="2.2" fill="#C5D0DA"/>
  <circle cx="48" cy="39" r="2" fill="#FFE04D"/>
</g></svg>`,
  tr1_crosswalk: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M10 58 L22 14 H42 L54 58 Z" fill="#5B6B7C" stroke="#3A4654" stroke-width="1.9"/>
  <path d="M22 22 H42 M20 30 H44 M18 38 H46 M15 46 H49 M12 54 H52" stroke="#FFFFFF" stroke-width="4.4"/>
</g></svg>`,
  tr1_left: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <circle cx="32" cy="32" r="25" fill="#4BA3D3" stroke="#1F6690" stroke-width="2.4"/>
  <path d="M40 18 L24 32 L40 46 V38 H46 V26 H40 Z" fill="#FFFFFF" stroke="#1F6690" stroke-width="1.8"/>
</g></svg>`,
  tr1_subway: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M14 10 H50 C54 10 56 13 56 17 V42 C56 46 53 48 49 48 H15 C11 48 8 46 8 42 V17 C8 13 10 10 14 10 Z" fill="#5B8DEF" stroke="#2F55A8" stroke-width="1.9"/>
  <rect x="14" y="16" width="36" height="16" rx="4" fill="#DDEBFF" stroke="#2F55A8" stroke-width="1.4"/>
  <circle cx="19" cy="39" r="3.4" fill="#FFE04D"/><circle cx="45" cy="39" r="3.4" fill="#FFE04D"/>
  <path d="M8 48 H56 M14 52 L8 58 M50 52 L56 58 M24 56 H40" stroke="#3A4654" stroke-width="3"/>
  <path d="M22 24 H42" stroke="#8FA2B3" stroke-width="2.4"/>
</g></svg>`,
  tr1_trafficlight: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="20" y="4" width="24" height="46" rx="8" fill="#3A4654" stroke="#1E262E" stroke-width="1.9"/>
  <circle cx="32" cy="15" r="6" fill="#E85D4A" stroke="#9E2F22" stroke-width="1.4"/>
  <circle cx="32" cy="27" r="6" fill="#FFC93C" stroke="#C99A1E" stroke-width="1.4"/>
  <circle cx="32" cy="39" r="6" fill="#58B368" stroke="#2C7A3E" stroke-width="1.4"/>
  <path d="M32 50 V58 M22 58 H42" stroke="#5B6B7C" stroke-width="4.4"/>
  <path d="M14 15 H17 M14 27 H17 M47 39 H50" stroke="#FFE04D" stroke-width="2.4"/>
</g></svg>`,
  tr1_right: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <circle cx="32" cy="32" r="25" fill="#4BA3D3" stroke="#1F6690" stroke-width="2.4"/>
  <path d="M24 18 L40 32 L24 46 V38 H18 V26 H24 Z" fill="#FFFFFF" stroke="#1F6690" stroke-width="1.8"/>
</g></svg>`,
  tr1_taxi: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="20" y="8" width="24" height="9" rx="3" fill="#FFF7E6" stroke="#C99A1E" stroke-width="1.6"/>
  <text x="32" y="15.4" text-anchor="middle" font-size="7" font-weight="900" fill="#3A2A1E" font-family="Arial, Helvetica, sans-serif">TAXI</text>
  <path d="M8 34 L14 22 H50 L56 34 V46 H8 Z" fill="#FFC93C" stroke="#C99A1E" stroke-width="1.9"/>
  <path d="M17 24 H47 L51 33 H13 Z" fill="#DDF2FC" stroke="#C99A1E" stroke-width="1.5"/>
  <circle cx="19" cy="46" r="6" fill="#3A4654" stroke="#1E262E" stroke-width="1.6"/><circle cx="19" cy="46" r="2.2" fill="#C5D0DA"/>
  <circle cx="45" cy="46" r="6" fill="#3A4654" stroke="#1E262E" stroke-width="1.6"/><circle cx="45" cy="46" r="2.2" fill="#C5D0DA"/>
  <path d="M8 38 H56" stroke="#3A2A1E" stroke-width="2.4" opacity=".5" stroke-dasharray="4 4"/>
</g></svg>`,
  tr1_streetlamp: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M32 58 V22" stroke="#5B6B7C" stroke-width="4.4"/>
  <path d="M24 58 H40" stroke="#3A4654" stroke-width="4.4"/>
  <path d="M32 22 C32 12 44 10 48 16" fill="none" stroke="#5B6B7C" stroke-width="4"/>
  <path d="M40 16 H56 L53 26 H43 Z" fill="#FFD34D" stroke="#C99A1E" stroke-width="1.9"/>
  <path d="M46 27 L44 36 M50 27 L52 36 M48 28 V37" stroke="#FFE27A" stroke-width="2.6"/>
  <circle cx="48" cy="21" r="3.6" fill="#FFFFFF" opacity=".9"/>
</g></svg>`,
  tr1_straight: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <circle cx="32" cy="32" r="25" fill="#58B368" stroke="#2C7A3E" stroke-width="2.4"/>
  <path d="M32 16 L44 30 H37 V46 H27 V30 H20 Z" fill="#FFFFFF" stroke="#2C7A3E" stroke-width="1.8"/>
</g></svg>`,
  tr1_train: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="10" y="20" width="44" height="26" rx="6" fill="#E85D4A" stroke="#9E2F22" stroke-width="1.9"/>
  <rect x="14" y="14" width="12" height="10" rx="3" fill="#C98A4B" stroke="#8B5A2B" stroke-width="1.6"/>
  <circle cx="20" cy="10" r="3.4" fill="#FFFFFF" opacity=".85"/><circle cx="27" cy="7" r="2.4" fill="#FFFFFF" opacity=".7"/>
  <rect x="30" y="25" width="18" height="11" rx="3" fill="#DDF2FC" stroke="#9E2F22" stroke-width="1.4"/>
  <circle cx="20" cy="48" r="6" fill="#3A4654" stroke="#1E262E" stroke-width="1.6"/><circle cx="44" cy="48" r="6" fill="#3A4654" stroke="#1E262E" stroke-width="1.6"/>
  <path d="M6 56 H58 M16 52 L12 56 M48 52 L52 56" stroke="#8B5A2B" stroke-width="3"/>
  <rect x="12" y="30" width="8" height="5" rx="2" fill="#FFE04D"/>
</g></svg>`,
  tr1_overpass: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="6" y="22" width="52" height="8" rx="3" fill="#9FB6CE" stroke="#5B6B7C" stroke-width="1.8"/>
  <path d="M10 22 V13 H54 V22 M18 22 V13 M26 22 V13 M34 22 V13 M42 22 V13" fill="none" stroke="#5B6B7C" stroke-width="2.4"/>
  <path d="M12 30 V58 M20 34 L20 44 L16 44 L16 54 L12 54" fill="none" stroke="#5B6B7C" stroke-width="3"/>
  <path d="M52 30 V58 M44 34 L44 44 L48 44 L48 54 L52 54" fill="none" stroke="#5B6B7C" stroke-width="3"/>
  <path d="M24 46 H40 V54 H24 Z" fill="#5B6B7C"/>
  <path d="M27 50 H37" stroke="#FFFFFF" stroke-width="2.4" stroke-dasharray="4 3"/>
</g></svg>`,
  tr1_uturn: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <circle cx="32" cy="32" r="25" fill="#F2953A" stroke="#A55A10" stroke-width="2.4"/>
  <path d="M40 46 V26 C40 19 24 19 24 26 V34" fill="none" stroke="#FFFFFF" stroke-width="6"/>
  <path d="M15 32 L24 47 L33 32 Z" fill="#FFFFFF"/>
</g></svg>`,

  // ---------- 🚌 교통·길찾기 2세트 ----------
  tr2_bicycle: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <circle cx="16" cy="44" r="11" fill="none" stroke="#3A4654" stroke-width="3.4"/>
  <circle cx="48" cy="44" r="11" fill="none" stroke="#3A4654" stroke-width="3.4"/>
  <path d="M16 44 L26 24 H40 L48 44 M26 24 L32 44 H16 M40 24 L32 44 M40 24 L44 16 H50" fill="none" stroke="#E85D4A" stroke-width="3.6"/>
  <path d="M22 20 H30" stroke="#3A4654" stroke-width="4"/>
</g></svg>`,
  tr2_underpass: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M6 58 L6 20 C6 12 14 8 22 8 H38 C46 8 54 12 54 20 V58" fill="#9FB6CE" stroke="#5B6B7C" stroke-width="1.9"/>
  <path d="M16 58 V24 C16 18 20 16 24 16 H36 C40 16 44 18 44 24 V58 Z" fill="#5B6B7C"/>
  <path d="M30 24 V42 M30 42 L24 36 M30 42 L36 36" fill="none" stroke="#FFFFFF" stroke-width="3.6"/>
  <path d="M12 16 H52" stroke="#5B6B7C" stroke-width="3"/>
</g></svg>`,
  tr2_exit: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="6" y="8" width="52" height="48" rx="8" fill="#3F9E62" stroke="#256B40" stroke-width="2"/>
  <path d="M16 20 H34 V44 H16 Z" fill="#FFFFFF" opacity=".28"/>
  <path d="M20 24 H30 V40 H20 Z" fill="#FFFFFF"/>
  <path d="M30 32 H52 M52 32 L43 23 M52 32 L43 41" fill="none" stroke="#FFFFFF" stroke-width="4"/>
</g></svg>`,
  tr2_airplane: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <g transform="rotate(-28 32 32)">
    <path d="M32 4 C36 4 38 8 38 12 V24 L58 36 V42 L38 36 V48 L46 54 V58 L32 54 L18 58 V54 L26 48 V36 L6 42 V36 L26 24 V12 C26 8 28 4 32 4 Z" fill="#9AD3F0" stroke="#4789B8" stroke-width="1.9"/>
    <circle cx="32" cy="18" r="2.6" fill="#FFFFFF"/>
    <path d="M28 30 H36" stroke="#4789B8" stroke-width="3"/>
  </g>
</g></svg>`,
  tr2_intersection: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="24" y="4" width="16" height="56" fill="#5B6B7C" stroke="#3A4654" stroke-width="1.6"/>
  <rect x="4" y="24" width="56" height="16" fill="#5B6B7C" stroke="#3A4654" stroke-width="1.6"/>
  <path d="M32 8 V22 M32 42 V56 M8 32 H22 M42 32 H56" stroke="#FFFFFF" stroke-width="3" stroke-dasharray="5 4"/>
  <rect x="26" y="26" width="12" height="12" fill="#5B6B7C"/>
</g></svg>`,
  tr2_entrance: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="6" y="8" width="52" height="48" rx="8" fill="#4B7BD3" stroke="#2A4E9E" stroke-width="2"/>
  <path d="M30 20 H48 V44 H30 Z" fill="#FFFFFF" opacity=".28"/>
  <path d="M34 24 H44 V40 H34 Z" fill="#FFFFFF"/>
  <path d="M12 32 H34 M34 32 L25 23 M34 32 L25 41" fill="none" stroke="#FFFFFF" stroke-width="4"/>
</g></svg>`,
  tr2_boat: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="18" y="20" width="26" height="18" rx="4" fill="#FFF7E6" stroke="#8B5A2B" stroke-width="1.7"/>
  <rect x="23" y="24" width="8" height="7" rx="2" fill="#9AD3F0"/><rect x="33" y="24" width="8" height="7" rx="2" fill="#9AD3F0"/>
  <path d="M14 16 H44 V20 H14 Z" fill="#E85D4A" stroke="#9E2F22" stroke-width="1.5"/>
  <path d="M6 42 H58 L50 56 H18 Z" fill="#C98A4B" stroke="#8B5A2B" stroke-width="1.9"/>
  <path d="M6 56 C12 52 18 60 24 56 C30 52 36 60 42 56 C48 52 52 58 58 56" fill="none" stroke="#4BA3D3" stroke-width="3.4"/>
</g></svg>`,
  tr2_tunnel: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M4 58 V34 C4 16 18 6 32 6 C46 6 60 16 60 34 V58 Z" fill="#8FD69C" stroke="#3F8E5A" stroke-width="1.9"/>
  <path d="M14 58 V38 C14 24 22 18 32 18 C42 18 50 24 50 38 V58 Z" fill="#3A4654"/>
  <path d="M32 58 L32 30 M24 58 L27 30 M40 58 L37 30" stroke="#C5D0DA" stroke-width="2.2" opacity=".7"/>
  <circle cx="32" cy="26" r="3" fill="#FFE04D"/>
</g></svg>`,
  tr2_stairs: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M6 58 H20 V48 H32 V38 H44 V28 H58 V16" fill="none" stroke="#5B6B7C" stroke-width="11"/>
  <path d="M6 58 H20 V48 H32 V38 H44 V28 H58 V16" fill="none" stroke="#C5D0DA" stroke-width="6"/>
  <path d="M10 44 H22 V34 H34 V24 H46 V14 H58" fill="none" stroke="#8FA2B3" stroke-width="2.4"/>
  <path d="M52 20 L60 14 M60 14 H53 M60 14 V21" fill="none" stroke="#E85D4A" stroke-width="3.4"/>
</g></svg>`,
  tr2_motorcycle: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <circle cx="14" cy="46" r="9" fill="none" stroke="#3A4654" stroke-width="4"/>
  <circle cx="50" cy="46" r="9" fill="none" stroke="#3A4654" stroke-width="4"/>
  <path d="M14 46 L24 30 H44 L50 46 M24 30 L30 20 H40 L44 30 M24 34 H44" fill="none" stroke="#E85D4A" stroke-width="4.4"/>
  <path d="M42 18 H52" stroke="#3A4654" stroke-width="4"/>
  <rect x="24" y="24" width="16" height="7" rx="3.5" fill="#3A4654"/>
</g></svg>`,
  tr2_sidewalk: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M4 58 V34 L26 26 H60 V58 Z" fill="#9FB6CE" stroke="#5B6B7C" stroke-width="1.8"/>
  <path d="M26 26 H60 V58 H26 Z" fill="#E8C48E" stroke="#A56F2E" stroke-width="1.8"/>
  <path d="M40 26 V58 M26 38 H60 M26 49 H60" stroke="#C99A5E" stroke-width="1.8"/>
  <path d="M4 34 L26 26 V58 H4 Z" fill="#5B6B7C"/>
  <path d="M4 46 H26" stroke="#FFFFFF" stroke-width="2.4" stroke-dasharray="5 4"/>
  <circle cx="42" cy="18" r="6" fill="#3F8E5A"/><circle cx="48" cy="20" r="4.4" fill="#58B368"/>
</g></svg>`,
  tr2_across: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="4" y="26" width="56" height="12" fill="#5B6B7C" stroke="#3A4654" stroke-width="1.6"/>
  <path d="M8 32 H56" stroke="#FFFFFF" stroke-width="2.6" stroke-dasharray="5 4"/>
  <path d="M10 15 H44 M44 15 L36 9 M44 15 L36 21" fill="none" stroke="#4BA3D3" stroke-width="4"/>
  <path d="M54 50 H20 M20 50 L28 44 M20 50 L28 56" fill="none" stroke="#F2953A" stroke-width="4"/>
</g></svg>`,

  // ---------- 🌈 감정·날씨 · 물건 12 (1세트) ----------
  fe1_joy: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <circle cx="32" cy="34" r="22" fill="#FFD84A" stroke="#D9A021" stroke-width="1.9"/>
  <path d="M21 30 C23 27 27 27 29 30 M35 30 C37 27 41 27 43 30" fill="none" stroke="#5A3A14" stroke-width="2.6"/>
  <path d="M20 39 C24 49 40 49 44 39 Z" fill="#FFFFFF" stroke="#5A3A14" stroke-width="1.9"/>
  <circle cx="16" cy="38" r="4" fill="#FF9FB0" opacity=".75"/><circle cx="48" cy="38" r="4" fill="#FF9FB0" opacity=".75"/>
  <path d="M52 8 L53.5 13 L58 14.5 L53.5 16 L52 21 L50.5 16 L46 14.5 L50.5 13 Z" fill="#FFE04D" stroke="#D9A021" stroke-width="1.2"/>
  <path d="M10 12 L11 15 L14 16 L11 17 L10 20 L9 17 L6 16 L9 15 Z" fill="#FFE04D" stroke="#D9A021" stroke-width="1.1"/>
</g></svg>`,
  fe1_smile: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <circle cx="32" cy="32" r="22" fill="#FFD84A" stroke="#D9A021" stroke-width="1.9"/>
  <path d="M22 28 C24 24 28 24 30 27 M34 27 C36 24 40 24 42 28" fill="none" stroke="#5A3A14" stroke-width="2.6"/>
  <path d="M20 36 C24 47 40 47 44 36" fill="none" stroke="#5A3A14" stroke-width="2.8"/>
  <circle cx="19" cy="36" r="3.6" fill="#FF9FB0" opacity=".7"/><circle cx="45" cy="36" r="3.6" fill="#FF9FB0" opacity=".7"/>
</g></svg>`,
  fe1_spring: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M32 54 V36" stroke="#3F8E5A" stroke-width="3.6"/>
  <path d="M32 46 C24 42 18 44 16 48 C22 50 28 50 32 46 Z" fill="#8FD69C" stroke="#3F8E5A" stroke-width="1.5"/>
  <circle cx="32" cy="14" r="8" fill="#FF9FB0" stroke="#C9607A" stroke-width="1.6"/>
  <circle cx="22" cy="21" r="8" fill="#FF9FB0" stroke="#C9607A" stroke-width="1.6"/>
  <circle cx="42" cy="21" r="8" fill="#FF9FB0" stroke="#C9607A" stroke-width="1.6"/>
  <circle cx="25" cy="32" r="8" fill="#FF9FB0" stroke="#C9607A" stroke-width="1.6"/>
  <circle cx="39" cy="32" r="8" fill="#FF9FB0" stroke="#C9607A" stroke-width="1.6"/>
  <circle cx="32" cy="25" r="6" fill="#FFE04D" stroke="#C99A1E" stroke-width="1.5"/>
</g></svg>`,
  fe1_sadness: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <circle cx="32" cy="32" r="22" fill="#9AD3F0" stroke="#4789B8" stroke-width="1.9"/>
  <path d="M21 31 C23 28 27 28 29 31 M35 31 C37 28 41 28 43 31" fill="none" stroke="#1E4A6B" stroke-width="2.6"/>
  <path d="M23 45 C27 38 37 38 41 45" fill="none" stroke="#1E4A6B" stroke-width="2.8"/>
  <path d="M23 15 C21 20 21 22 23 24 C25 22 25 20 23 15 Z" fill="#4BA3D3" stroke="#1F6690" stroke-width="1.2"/>
  <path d="M45 22 C43.4 26 43.4 27.6 45 29.2 C46.6 27.6 46.6 26 45 22 Z" fill="#4BA3D3" stroke="#1F6690" stroke-width="1.2"/>
</g></svg>`,
  fe1_tears: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M22 12 C12 26 10 34 14 40 C18 46 28 46 31 39 C34 32 30 24 22 12 Z" fill="#7FC8EA" stroke="#3E78AE" stroke-width="1.9"/>
  <path d="M16 32 C15 36 17 39 20 40" fill="none" stroke="#FFFFFF" stroke-width="2.6"/>
  <path d="M44 22 C36 33 35 40 38 44 C41 48 50 48 52 43 C54 38 50 32 44 22 Z" fill="#A6DBF5" stroke="#3E78AE" stroke-width="1.9"/>
  <path d="M42 39 C42 42 44 44 46 44" fill="none" stroke="#FFFFFF" stroke-width="2.2"/>
</g></svg>`,
  fe1_summer: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <circle cx="32" cy="32" r="16" fill="#FFD84A" stroke="#D9A021" stroke-width="1.9"/>
  <path d="M32 4 V11 M32 53 V60 M4 32 H11 M53 32 H60 M12 12 L17 17 M47 47 L52 52 M52 12 L47 17 M17 47 L12 52" stroke="#F2953A" stroke-width="3.2"/>
  <path d="M15 27 H28 V33 H15 Z M36 27 H49 V33 H36 Z M28 29 H36" fill="#3A4654" stroke="#1E262E" stroke-width="1.4"/>
  <path d="M25 42 C29 46 36 46 40 42" fill="none" stroke="#5A3A14" stroke-width="2.4"/>
</g></svg>`,
  fe1_worry: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <circle cx="32" cy="32" r="22" fill="#FFC98A" stroke="#C98A3C" stroke-width="1.9"/>
  <path d="M20 26 C23 24 27 25 29 27 M35 27 C37 25 41 24 44 26" fill="none" stroke="#5A3A14" stroke-width="2.4"/>
  <path d="M22 44 C26 40 30 46 34 42 C37 40 40 43 42 44" fill="none" stroke="#5A3A14" stroke-width="2.8"/>
  <path d="M52 14 C48 20 46 24 48 27 C50 29 54 28 54 25 C54 22 52 18 52 14 Z" fill="#7FB8E8" stroke="#3E78AE" stroke-width="1.3"/>
  <path d="M16 52 C14 48 18 46 21 49" fill="none" stroke="#C98A3C" stroke-width="2"/>
</g></svg>`,
  fe1_laughter: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <circle cx="32" cy="32" r="22" fill="#FFD84A" stroke="#D9A021" stroke-width="1.9"/>
  <path d="M20 27 C22 23 27 23 29 27 M35 27 C37 23 42 23 44 27" fill="none" stroke="#5A3A14" stroke-width="2.8"/>
  <path d="M20 36 C24 49 40 49 44 36 Z" fill="#FFFFFF" stroke="#5A3A14" stroke-width="1.9"/>
  <path d="M26 44 C29 41 35 41 38 44" fill="none" stroke="#E85D4A" stroke-width="2.4"/>
  <path d="M12 14 L15 18 M52 14 L49 18 M8 32 H12 M56 32 H52" stroke="#E8A23C" stroke-width="2.6"/>
</g></svg>`,
  fe1_autumn: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M32 8 C30 16 20 14 16 22 C22 23 24 26 24 30 C30 28 32 32 32 38 C32 32 34 28 40 30 C40 26 42 23 48 22 C44 14 34 16 32 8 Z" fill="#F2953A" stroke="#A55A10" stroke-width="1.9"/>
  <path d="M32 22 V34 M26 26 L32 30 M38 26 L32 30" fill="none" stroke="#A55A10" stroke-width="1.6"/>
  <path d="M32 38 C32 46 30 52 26 58" fill="none" stroke="#8B5A2B" stroke-width="3.2"/>
  <path d="M32 8 L32 2" stroke="#8B5A2B" stroke-width="3"/>
</g></svg>`,
  fe1_surprise: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <circle cx="32" cy="36" r="21" fill="#FFE08A" stroke="#C99A1E" stroke-width="1.9"/>
  <path d="M20 30 C22 25 27 25 29 30 M35 30 C37 25 42 25 44 30" fill="none" stroke="#5A3A14" stroke-width="2.6"/>
  <ellipse cx="32" cy="46" rx="7" ry="6" fill="#7A3A1E" stroke="#5A3A14" stroke-width="1.6"/>
  <path d="M32 6 V14 M12 12 L18 18 M52 12 L46 18" stroke="#E85D4A" stroke-width="3.4"/>
</g></svg>`,
  fe1_sigh: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M8 34 C8 26 16 22 22 24 C24 16 38 14 42 24 C50 22 56 28 54 36 C52 42 46 44 42 42 H18 C12 42 8 40 8 34 Z" fill="#C5D6E3" stroke="#6B879B" stroke-width="1.9"/>
  <path d="M16 30 C20 27 26 27 30 30 M36 30 C39 28 43 27 46 30" fill="none" stroke="#4A6274" stroke-width="2.2"/>
  <path d="M22 38 C26 36 30 40 34 37" fill="none" stroke="#4A6274" stroke-width="2.2"/>
  <path d="M58 32 C60 29 60 24 57 20 M58 40 C62 37 62 31 59 27" fill="none" stroke="#9AD3F0" stroke-width="2.6"/>
  <path d="M6 51 C10 48 14 52 18 49 C22 46 26 51 30 48 C34 46 38 51 42 49" fill="none" stroke="#B5C6D4" stroke-width="2.4"/>
</g></svg>`,
  fe1_winter: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <circle cx="32" cy="20" r="11" fill="#FFFFFF" stroke="#8FB2CC" stroke-width="1.9"/>
  <circle cx="32" cy="42" r="15" fill="#FFFFFF" stroke="#8FB2CC" stroke-width="1.9"/>
  <circle cx="28" cy="18" r="1.8" fill="#3A4654"/><circle cx="36" cy="18" r="1.8" fill="#3A4654"/>
  <path d="M32 21 L35 23 L32 25 Z" fill="#F2953A"/>
  <path d="M22 26 H42 L40 31 H24 Z" fill="#E85D4A" stroke="#9E2F22" stroke-width="1.5"/>
  <path d="M29 31 L28 40 M36 31 L37 40" stroke="#E85D4A" stroke-width="4"/>
  <circle cx="32" cy="40" r="2" fill="#3A4654"/><circle cx="32" cy="46" r="2" fill="#3A4654"/>
  <path d="M6 14 H12 M8 11 V17 M54 16 H60 M57 13 V19 M52 48 H57 M54.5 45.5 V50.5" stroke="#7FB8E8" stroke-width="2.2"/>
</g></svg>`,

  // ---------- 🌈 감정·날씨 2세트 ----------
  fe2_shyness: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <circle cx="34" cy="32" r="21" fill="#FFD1A6" stroke="#C98A5B" stroke-width="1.9"/>
  <path d="M24 30 C26 28 29 28 31 30 M38 30 C40 28 43 28 45 30" fill="none" stroke="#7A4A2B" stroke-width="2.4"/>
  <circle cx="23" cy="37" r="5" fill="#FF9FB0" opacity=".8"/><circle cx="45" cy="37" r="5" fill="#FF9FB0" opacity=".8"/>
  <path d="M30 41 C32 43 36 43 38 41" fill="none" stroke="#7A4A2B" stroke-width="2.2"/>
  <path d="M8 34 C4 30 4 24 8 20 M12 36 C8 32 8 26 12 22" fill="none" stroke="#C98A5B" stroke-width="2.4"/>
</g></svg>`,
  fe2_greeting: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M20 30 C18 22 21 14 24 12 C27 10 29 14 29 20 L29 30 C29 20 32 12 35 12 C38 12 39 18 38 24 C42 16 47 14 49 17 C51 20 47 26 45 30 C50 26 55 26 56 30 C57 34 50 42 44 46 C38 50 28 50 24 44 Z" fill="#FFD1A6" stroke="#C98A5B" stroke-width="1.9"/>
  <path d="M6 22 C4 28 4 36 8 42 M12 24 C10 29 10 35 13 40" fill="none" stroke="#4BA3D3" stroke-width="3"/>
</g></svg>`,
  fe2_rain: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M10 30 C10 20 20 16 26 20 C28 10 46 8 50 22 C56 20 60 26 58 32 C56 38 50 38 46 36 H18 C12 36 10 34 10 30 Z" fill="#C5D6E3" stroke="#6B879B" stroke-width="1.9"/>
  <path d="M18 44 L15 54 M30 44 L27 56 M42 44 L39 54 M52 42 L50 50" stroke="#4BA3D3" stroke-width="3.6"/>
  <path d="M14 58 C17 55 20 60 23 58" fill="none" stroke="#9AD3F0" stroke-width="2.4"/>
</g></svg>`,
  fe2_tiredness: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <circle cx="28" cy="36" r="20" fill="#C9D6F2" stroke="#6B7FA8" stroke-width="1.9"/>
  <path d="M18 34 C20 37 24 37 26 34 M31 34 C33 37 37 37 39 34" fill="none" stroke="#3A4A6B" stroke-width="2.4"/>
  <ellipse cx="28" cy="45" rx="4" ry="2.6" fill="#6B7FA8"/>
  <path d="M44 12 H52 L44 20 H52 M46 24 H56 L46 34 H56" fill="none" stroke="#4BA3D3" stroke-width="3"/>
</g></svg>`,
  fe2_handshake: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M4 22 L16 18 L28 28 L24 38 L12 34 L4 36 Z" fill="#7FB8E8" stroke="#3E78AE" stroke-width="1.8"/>
  <path d="M60 22 L48 18 L36 28 L40 38 L52 34 L60 36 Z" fill="#8FD69C" stroke="#3F8E5A" stroke-width="1.8"/>
  <path d="M24 28 C26 24 31 23 34 26 L44 34 C47 36 46 41 42 41 L34 41 C29 44 24 42 22 38 Z" fill="#FFD1A6" stroke="#C98A5B" stroke-width="1.8"/>
  <path d="M34 33 L40 37 M30 36 L37 40 M27 39 L32 41" fill="none" stroke="#C98A5B" stroke-width="1.6"/>
</g></svg>`,
  fe2_snow: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M32 6 V58 M10 19 L54 45 M54 19 L10 45" stroke="#7FC8EA" stroke-width="4"/>
  <path d="M26 12 L32 6 L38 12 M26 52 L32 58 L38 52 M13 24 L10 19 L16 16 M50 48 L54 45 L48 42 M48 16 L54 19 L50 24 M16 42 L10 45 L13 48" fill="none" stroke="#7FC8EA" stroke-width="3.4"/>
  <circle cx="32" cy="32" r="4" fill="#FFFFFF" stroke="#4BA3D3" stroke-width="1.6"/>
</g></svg>`,
  fe2_excitement: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <circle cx="32" cy="34" r="20" fill="#FFD84A" stroke="#D9A021" stroke-width="1.9"/>
  <path d="M21 31 L24 26 L27 31 M37 31 L40 26 L43 31" fill="none" stroke="#5A3A14" stroke-width="2.4"/>
  <path d="M22 39 C26 48 38 48 42 39 Z" fill="#FFFFFF" stroke="#5A3A14" stroke-width="1.8"/>
  <path d="M10 10 L13 13 M54 10 L51 13 M32 4 V8" stroke="#E85D4A" stroke-width="3"/>
  <path d="M12 50 C10 48 10 45 13 44 C13 41 18 41 18 44 C21 45 21 48 19 50 Z" fill="#FF9FB0"/>
  <path d="M50 52 C48 50 48 47 51 46 C51 43 56 43 56 46 C59 47 59 50 57 52 Z" fill="#FF9FB0"/>
</g></svg>`,
  fe2_hug: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M32 54 C14 42 8 32 8 24 C8 16 15 11 22 11 C26 11 30 13 32 17 C34 13 38 11 42 11 C49 11 56 16 56 24 C56 32 50 42 32 54 Z" fill="#FF9FB0" stroke="#C9607A" stroke-width="1.9"/>
  <path d="M6 30 C14 24 22 26 26 32 M58 30 C50 24 42 26 38 32" fill="none" stroke="#FFD1A6" stroke-width="6"/>
  <path d="M6 30 C14 24 22 26 26 32 M58 30 C50 24 42 26 38 32" fill="none" stroke="#C98A5B" stroke-width="1.6"/>
  <path d="M24 22 C26 19 30 19 32 22" fill="none" stroke="#FFFFFF" stroke-width="2.4"/>
</g></svg>`,
  fe2_wind: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M6 22 H38 C46 22 46 12 39 12 C35 12 33 15 34 18 M6 34 H50 C58 34 58 46 49 46 C45 46 42 43 43 39 M10 46 H28 C34 46 34 54 29 54" fill="none" stroke="#7FB8E8" stroke-width="3.8"/>
  <path d="M44 24 C48 20 54 22 56 26 C52 28 46 28 44 24 Z" fill="#8FD69C" stroke="#3F8E5A" stroke-width="1.5"/>
</g></svg>`,
  fe2_fear: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M32 4 C44 4 54 14 54 30 C54 46 44 58 32 58 C20 58 10 46 10 30 C10 14 20 4 32 4 Z" fill="#B5C6F0" stroke="#5B6BA8" stroke-width="1.9"/>
  <ellipse cx="23" cy="28" rx="5" ry="6.4" fill="#FFFFFF" stroke="#3A4A6B" stroke-width="1.6"/><circle cx="23" cy="29" r="2" fill="#3A4A6B"/>
  <ellipse cx="41" cy="28" rx="5" ry="6.4" fill="#FFFFFF" stroke="#3A4A6B" stroke-width="1.6"/><circle cx="41" cy="29" r="2" fill="#3A4A6B"/>
  <path d="M20 45 L24 41 L28 45 L32 41 L36 45 L40 41 L44 45" fill="none" stroke="#3A4A6B" stroke-width="2.4"/>
</g></svg>`,
  fe2_applause: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M24 52 L12 30 C10 26 14 23 17 26 L24 34 L20 16 C19 12 24 11 25 15 L29 30 L28 12 C28 8 33 8 33 12 L34 30 L38 16 C39 12 44 13 43 18 L40 36 L46 36 C51 36 52 42 47 46 L38 54 C33 58 27 57 24 52 Z" fill="#FFD1A6" stroke="#C98A5B" stroke-width="1.9"/>
  <path d="M8 14 L11 18 M54 14 L51 18 M10 44 L14 42 M54 44 L50 42" stroke="#FFC93C" stroke-width="2.6"/>
  <path d="M32 2 L32 6 M26 4 L28 7 M38 4 L36 7" stroke="#E85D4A" stroke-width="2.4"/>
</g></svg>`,
  fe2_cloud: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M10 38 C6 30 12 22 20 24 C22 12 40 10 44 22 C52 18 60 24 58 32 C60 38 54 44 46 42 H16 C12 42 10 40 10 38 Z" fill="#FFFFFF" stroke="#8FB2CC" stroke-width="1.9"/>
  <path d="M22 32 C24 28 30 28 32 32 C34 28 40 28 42 32" fill="none" stroke="#C5D6E3" stroke-width="2.4"/>
  <path d="M16 52 H22 M30 52 H44 M50 52 H54" stroke="#9AD3F0" stroke-width="3"/>
</g></svg>`,

  // ---------- ⏰ 동사 시제 7~10세트 · 새 동사 16 ----------
  v_getup: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <circle cx="28" cy="38" r="18" fill="#FFD84A" stroke="#D9A021" stroke-width="2"/>
  <path d="M28 38 V28 M28 38 L36 42" stroke="#5A3A14" stroke-width="2.8"/>
  <path d="M14 16 L20 22 M42 16 L36 22" fill="none" stroke="#D9A021" stroke-width="3.6"/>
  <path d="M52 46 V14 M52 14 L44 22 M52 14 L60 22" fill="none" stroke="#E85D4A" stroke-width="4"/>
</g></svg>`,
  v_brush: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M14 14 C14 10 20 8 26 10 C30 8 40 8 44 12 C46 18 44 28 40 32 C38 36 38 44 38 52 H16 C16 44 16 36 14 30 C12 26 10 20 14 14 Z" fill="#FFFFFF" stroke="#8FA2B3" stroke-width="1.9"/>
  <path d="M24 44 V52 M32 44 V52" stroke="#C5D0DA" stroke-width="2"/>
  <g transform="rotate(-35 44 40)">
    <rect x="38" y="22" width="12" height="34" rx="4" fill="#4BA3D3" stroke="#1F6690" stroke-width="1.7"/>
    <path d="M40 18 H48 V24 H40 Z" fill="#8FD69C" stroke="#3F8E5A" stroke-width="1.4"/>
    <path d="M42 10 V18 M46 8 V18" stroke="#FFFFFF" stroke-width="3"/>
  </g>
</g></svg>`,
  v_wear: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M32 14 V8 C32 4 37 4 38 7" fill="none" stroke="#8B5A2B" stroke-width="3.2"/>
  <path d="M18 14 L32 20 L46 14 L60 24 L54 34 L48 30 V56 H16 V30 L10 34 L4 24 Z" fill="#7FB8E8" stroke="#3E78AE" stroke-width="1.9"/>
  <path d="M26 18 C28 24 36 24 38 18" fill="none" stroke="#3E78AE" stroke-width="1.8"/>
  <circle cx="32" cy="38" r="6" fill="#FFD34D" stroke="#C99A1E" stroke-width="1.4"/>
</g></svg>`,
  v_takeoff: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M10 20 H24 V40 L46 44 C50 45 52 48 50 52 H10 Z" fill="#C98A4B" stroke="#8B5A2B" stroke-width="1.9"/>
  <path d="M10 46 H50" stroke="#8B5A2B" stroke-width="2.2"/>
  <path d="M18 26 H24 M18 32 H24" stroke="#FFF0D4" stroke-width="2.2"/>
  <path d="M40 16 H58 M58 16 L50 8 M58 16 L50 24" fill="none" stroke="#E85D4A" stroke-width="4"/>
</g></svg>`,
  v_tidy: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="12" y="30" width="40" height="24" rx="5" fill="#FFC96B" stroke="#C98A1E" stroke-width="1.9"/>
  <path d="M12 38 H52" stroke="#C98A1E" stroke-width="1.8"/>
  <circle cx="20" cy="20" r="6" fill="#7FB8E8" stroke="#3E78AE" stroke-width="1.6"/>
  <rect x="34" y="14" width="12" height="12" rx="3" fill="#FF9FB0" stroke="#C9607A" stroke-width="1.6" transform="rotate(12 40 20)"/>
  <path d="M32 4 V26 M32 26 L25 19 M32 26 L39 19" fill="none" stroke="#3F8E5A" stroke-width="3.8"/>
</g></svg>`,
  v_wipe: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="8" y="42" width="48" height="8" rx="4" fill="#E8C48E" stroke="#A56F2E" stroke-width="1.8"/>
  <path d="M20 22 C24 14 42 14 46 22 L48 40 H18 Z" fill="#FFD34D" stroke="#C9961F" stroke-width="1.9"/>
  <path d="M26 24 C30 20 36 20 40 24" fill="none" stroke="#FFF0A8" stroke-width="2.4"/>
  <path d="M6 24 L14 28 M50 26 L58 22 M10 34 L16 36" stroke="#7FB8E8" stroke-width="2.6"/>
  <path d="M48 8 L50 12 L54 14 L50 16 L48 20 L46 16 L42 14 L46 12 Z" fill="#FFE04D" stroke="#D9A021" stroke-width="1.2"/>
</g></svg>`,
  v_laundry: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="10" y="6" width="44" height="52" rx="7" fill="#FFFFFF" stroke="#8FA2B3" stroke-width="1.9"/>
  <rect x="14" y="10" width="36" height="9" rx="3" fill="#EAF1F7" stroke="#C5D0DA" stroke-width="1.4"/>
  <circle cx="40" cy="14.5" r="2.4" fill="#58B368"/><circle cx="20" cy="14.5" r="2.4" fill="#4BA3D3"/>
  <circle cx="32" cy="36" r="15" fill="#BFE3F8" stroke="#4BA3D3" stroke-width="2"/>
  <path d="M20 38 C24 32 30 42 34 36 C38 30 42 38 44 36" fill="none" stroke="#4BA3D3" stroke-width="2.6"/>
  <circle cx="26" cy="28" r="3.4" fill="#FFFFFF" stroke="#7FB8E8" stroke-width="1.4"/><circle cx="37" cy="26" r="2.6" fill="#FFFFFF" stroke="#7FB8E8" stroke-width="1.4"/>
</g></svg>`,
  v_dishes: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <circle cx="30" cy="34" r="20" fill="#FFFFFF" stroke="#8FA2B3" stroke-width="1.9"/>
  <circle cx="30" cy="34" r="13" fill="#F2F9FF" stroke="#C5D0DA" stroke-width="1.6"/>
  <path d="M20 32 C24 26 36 26 40 32" fill="none" stroke="#C5D0DA" stroke-width="2"/>
  <path d="M48 40 H58 L56 56 H46 Z" fill="#FFD34D" stroke="#C9961F" stroke-width="1.6"/>
  <circle cx="48" cy="14" r="4.4" fill="#DDF2FC" stroke="#4BA3D3" stroke-width="1.5"/>
  <circle cx="38" cy="10" r="3" fill="#DDF2FC" stroke="#4BA3D3" stroke-width="1.4"/>
  <circle cx="57" cy="22" r="2.6" fill="#DDF2FC" stroke="#4BA3D3" stroke-width="1.4"/>
</g></svg>`,
  v_send: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <path d="M6 30 L58 8 L42 56 L30 38 Z" fill="#7FB8E8" stroke="#3E78AE" stroke-width="1.9"/>
  <path d="M30 38 L58 8" fill="none" stroke="#3E78AE" stroke-width="1.7"/>
  <path d="M30 38 L28 50 L36 44" fill="#BFE3F8" stroke="#3E78AE" stroke-width="1.6"/>
  <path d="M4 46 H16 M8 54 H20 M2 38 H10" stroke="#9AD3F0" stroke-width="2.6"/>
</g></svg>`,
  v_receive: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="10" y="36" width="44" height="20" rx="5" fill="#FFC96B" stroke="#C98A1E" stroke-width="1.9"/>
  <rect x="14" y="6" width="36" height="22" rx="4" fill="#FFFFFF" stroke="#8FA2B3" stroke-width="1.8"/>
  <path d="M14 8 L32 19 L50 8" fill="none" stroke="#8FA2B3" stroke-width="1.7"/>
  <path d="M32 26 V46 M32 46 L25 39 M32 46 L39 39" fill="none" stroke="#3F8E5A" stroke-width="3.8"/>
</g></svg>`,
  v_take: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="6" y="18" width="52" height="36" rx="7" fill="#4D5566" stroke="#2C3340" stroke-width="1.9"/>
  <path d="M22 18 L26 10 H38 L42 18 Z" fill="#4D5566" stroke="#2C3340" stroke-width="1.8"/>
  <circle cx="32" cy="36" r="12" fill="#DDF2FC" stroke="#1F6690" stroke-width="2"/>
  <circle cx="32" cy="36" r="6" fill="#4BA3D3" stroke="#1F6690" stroke-width="1.6"/>
  <circle cx="29" cy="33" r="2" fill="#FFFFFF"/>
  <circle cx="48" cy="24" r="2.6" fill="#FFE04D"/>
</g></svg>`,
  v_press: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="16" y="38" width="32" height="14" rx="7" fill="#E85D4A" stroke="#9E2F22" stroke-width="1.9"/>
  <ellipse cx="32" cy="38" rx="16" ry="6" fill="#FF9F8A" stroke="#9E2F22" stroke-width="1.7"/>
  <path d="M30 8 C25 8 23 12 23 18 V30 C23 34 26 36 30 36 H36 C40 36 43 34 43 30 V16 C43 11 39 8 35 8 Z" fill="#FFD1A6" stroke="#C98A5B" stroke-width="1.9"/>
  <path d="M30 20 H42 M29 26 H43" stroke="#C98A5B" stroke-width="1.7"/>
  <path d="M8 32 L14 34 M50 32 L56 34 M8 44 L14 42 M50 44 L56 42" stroke="#FFC93C" stroke-width="2.4"/>
</g></svg>`,
  v_wait: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="16" y="6" width="32" height="5" rx="2.5" fill="#C98A4B" stroke="#8B5A2B" stroke-width="1.5"/>
  <rect x="16" y="53" width="32" height="5" rx="2.5" fill="#C98A4B" stroke="#8B5A2B" stroke-width="1.5"/>
  <path d="M20 11 V20 L32 32 L44 20 V11 Z" fill="#DDF2FC" stroke="#4BA3D3" stroke-width="1.8"/>
  <path d="M20 53 V44 L32 32 L44 44 V53 Z" fill="#FFE04D" stroke="#C99A1E" stroke-width="1.8"/>
  <path d="M22 48 C26 44 30 46 32 44 C34 46 38 44 42 48 Z" fill="#E8B84A"/>
  <path d="M32 32 V40" stroke="#E8B84A" stroke-width="2.2"/>
</g></svg>`,
  v_ride: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <circle cx="16" cy="44" r="11" fill="none" stroke="#3A4654" stroke-width="3.4"/>
  <circle cx="48" cy="44" r="11" fill="none" stroke="#3A4654" stroke-width="3.4"/>
  <path d="M16 44 L26 24 H40 L48 44 M26 24 L32 44 H16 M40 24 L32 44 M40 24 L44 16 H50" fill="none" stroke="#3F8E5A" stroke-width="3.6"/>
  <path d="M22 20 H30" stroke="#3A4654" stroke-width="4"/>
</g></svg>`,
  v_getoff: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <rect x="8" y="8" width="30" height="48" rx="5" fill="#4BA3D3" stroke="#1F6690" stroke-width="1.9"/>
  <rect x="13" y="14" width="20" height="30" rx="3" fill="#DDF2FC" stroke="#1F6690" stroke-width="1.5"/>
  <path d="M13 24 H33 M23 14 V44" stroke="#1F6690" stroke-width="1.6"/>
  <path d="M38 32 H58 M58 32 L50 24 M58 32 L50 40" fill="none" stroke="#E85D4A" stroke-width="4"/>
  <path d="M12 52 H56" stroke="#3A4654" stroke-width="3.4"/>
</g></svg>`,
  v_exercise: `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">
  <g transform="rotate(-25 32 32)">
    <rect x="24" y="27" width="16" height="10" rx="3" fill="#8FA2B3" stroke="#5B6B7C" stroke-width="1.7"/>
    <rect x="12" y="18" width="10" height="28" rx="4" fill="#3A4654" stroke="#1E262E" stroke-width="1.7"/>
    <rect x="42" y="18" width="10" height="28" rx="4" fill="#3A4654" stroke="#1E262E" stroke-width="1.7"/>
    <rect x="5" y="22" width="7" height="20" rx="3" fill="#5B6B7C" stroke="#1E262E" stroke-width="1.5"/>
    <rect x="52" y="22" width="7" height="20" rx="3" fill="#5B6B7C" stroke="#1E262E" stroke-width="1.5"/>
  </g>
  <path d="M8 52 L14 56 M50 8 L56 12" stroke="#FFC93C" stroke-width="2.8"/>
</g></svg>`,
  spark: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 2 C17.5 10 20 13 30 16 C20 19 17.5 22 16 30 C14.5 22 12 19 2 16 C12 13 14.5 10 16 2 Z" fill="#FFC93C" stroke="#E2A60E" stroke-width="1.4"/></svg>`,
};
