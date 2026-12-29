const t = (s) => s;
// Small hand-drawn SVG icons for the HUD and menu. Piece icons take the
// player's colour (roofs, kerbs, flags) so the HUD always matches whose turn it is.

const shade = (hex, f) => {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(v * f))));
  return `rgb(${c.join(',')})`;
};

/** A dirt road. */
export function roadIcon() {
  return `<svg viewBox="0 0 64 64" class="icon"><g transform="rotate(-25 32 32)">
    <path d="M5 25 Q18 21 32 24 T59 23 V40 Q46 43 32 40 T5 41 Z" fill="#b98a58" stroke="#6d4a2a" stroke-width="2" stroke-linejoin="round"/>
    <path d="M6 29 Q20 26 33 29 T58 28 M6 36 Q20 34 33 36 T58 35" fill="none" stroke="#8f6539" stroke-width="2.5"/>
    <circle cx="16" cy="32.5" r="1.6" fill="#d8b183"/><circle cx="40" cy="32" r="1.6" fill="#d8b183"/><circle cx="50" cy="38" r="1.3" fill="#d8b183"/>
  </g></svg>`;
}
/** A road of cobblestones. */
export function stoneRoadIcon() {
  return `<svg viewBox="0 0 64 64" class="icon"><g transform="rotate(-25 32 32)">
    <rect x="6" y="21" width="52" height="22" rx="4" fill="#8f877a" stroke="#4a443b" stroke-width="2"/>
    ${[10, 20, 30, 40, 50].map((x) => `<ellipse cx="${x + 1}" cy="26.5" rx="4.2" ry="2.8" fill="#c4bbaa"/><ellipse cx="${x + 4}" cy="32.5" rx="4.2" ry="2.8" fill="#b0a694"/><ellipse cx="${x + 1}" cy="38.5" rx="4.2" ry="2.8" fill="#bdb3a1"/>`).join('')}
  </g></svg>`;
}

export function townIcon(color) {
  const roof = color, dark = shade(color, 0.65);
  return `<svg viewBox="0 0 64 64" class="icon">
    <path d="M6 50 Q32 40 58 50 L58 54 Q32 46 6 54 Z" fill="#8a6440"/>
    <rect x="10" y="32" width="20" height="17" fill="#f3ead8" stroke="#3b2a1c" stroke-width="2"/>
    <path d="M10 40 H30 M20 32 V49" stroke="#3b2a1c" stroke-width="2"/>
    <path d="M7 33 L20 20 L33 33 Z" fill="${roof}" stroke="${dark}" stroke-width="2" stroke-linejoin="round"/>
    <rect x="32" y="28" width="22" height="21" fill="#f3ead8" stroke="#3b2a1c" stroke-width="2"/>
    <path d="M32 38 H54 M43 28 V49" stroke="#3b2a1c" stroke-width="2"/>
    <path d="M29 29 L43 14 L57 29 Z" fill="${roof}" stroke="${dark}" stroke-width="2" stroke-linejoin="round"/>
    <rect x="40" y="41" width="6" height="8" fill="#5a4130"/>
    <path d="M24 12 V24" stroke="#3d2c1e" stroke-width="2"/><path d="M24 12 L33 15 L24 18 Z" fill="${color}" stroke="${dark}"/>
  </svg>`;
}

export function cityIcon(color) {
  const roof = color, dark = shade(color, 0.65);
  return `<svg viewBox="0 0 64 64" class="icon">
    <rect x="12" y="30" width="40" height="22" fill="#d9d2c2" stroke="#5f584c" stroke-width="2"/>
    ${[14, 22, 30, 38, 46].map((x) => `<rect x="${x}" y="26" width="4" height="5" fill="#d9d2c2" stroke="#5f584c" stroke-width="1.5"/>`).join('')}
    <rect x="25" y="16" width="14" height="36" fill="#e6dfcf" stroke="#5f584c" stroke-width="2"/>
    <rect x="28" y="40" width="8" height="12" rx="4" fill="#2a211a"/>
    <rect x="6" y="26" width="10" height="26" fill="#e6dfcf" stroke="#5f584c" stroke-width="2"/>
    <rect x="48" y="26" width="10" height="26" fill="#e6dfcf" stroke="#5f584c" stroke-width="2"/>
    <path d="M4 27 L11 14 L18 27 Z M46 27 L53 14 L60 27 Z" fill="${roof}" stroke="${dark}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M23 17 L32 5 L41 17 Z" fill="${roof}" stroke="${dark}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M32 5 V0" stroke="#3d2c1e" stroke-width="1.5"/>
  </svg>`;
}

export function diceIcon() {
  return `<svg viewBox="0 0 64 64" class="icon">
    <rect x="6" y="18" width="30" height="30" rx="7" fill="#fffaf0" stroke="#5b4636" stroke-width="2.5" transform="rotate(-12 21 33)"/>
    <g transform="rotate(-12 21 33)" fill="#5b4636"><circle cx="14" cy="26" r="2.8"/><circle cx="21" cy="33" r="2.8"/><circle cx="28" cy="40" r="2.8"/></g>
    <rect x="30" y="14" width="28" height="28" rx="7" fill="#fffaf0" stroke="#5b4636" stroke-width="2.5" transform="rotate(14 44 28)"/>
    <g transform="rotate(14 44 28)" fill="#c0392b"><circle cx="38" cy="22" r="2.8"/><circle cx="50" cy="34" r="2.8"/><circle cx="38" cy="34" r="2.8"/><circle cx="50" cy="22" r="2.8"/></g>
  </svg>`;
}

/** Little cog with a sail in the player's colour. */
export function shipIcon(color) {
  return `<svg viewBox="0 0 64 64" class="icon"><path d="M31 8 V44" stroke="#5a3d24" stroke-width="3"/>
    <path d="M33 10 C48 16 50 30 46 40 H33 Z" fill="${color}" stroke="#4a3628" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M29 14 C20 22 19 32 22 40 H29 Z" fill="#fff6e4" stroke="#4a3628" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M8 44 H56 L48 56 H16 Z" fill="#8a5a32" stroke="#4a3628" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M12 47 H52" stroke="${color}" stroke-width="3"/></svg>`;
}

/** A jetty with a crane, a crate and a flag in the player's colour. */
export function harborIcon(color) {
  return `<svg viewBox="0 0 64 64" class="icon"><path d="M2 50 q7 -6 15 0 t15 0 t15 0 t15 0 V60 H2 Z" fill="#6fb7d6" stroke="#2f6d8c" stroke-width="2" stroke-linejoin="round"/>
    <g stroke="#4a3628" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"><path d="M12 40 V54 M28 40 V54 M44 40 V54" stroke-width="5"/><path d="M4 34 H54 V41 H4 Z" fill="#b97a45"/>
    <path d="M16 34 V8 H44" fill="none" stroke-width="5"/><path d="M16 20 L28 8" fill="none" stroke-width="3"/><path d="M42 9 V18" stroke-width="2"/><rect x="35" y="18" width="14" height="11" fill="#e2b270"/>
    <path d="M16 8 V1 L4 5 L16 9" fill="${color}" stroke-width="2"/></g></svg>`;
}

/** A striped lighthouse with its light on. */
export function lighthouseIcon(color) {
  return `<svg viewBox="0 0 64 64" class="icon"><path d="M36 13 L60 5 V23 Z M28 13 L4 5 V23 Z" fill="#ffe08a" opacity="0.85"/><g stroke="#4a3628" stroke-width="2.5" stroke-linejoin="round"><path d="M10 58 q8 -9 22 -9 t22 9 Z" fill="#a9a39a"/>
    <path d="M24 22 H40 L44 52 H20 Z" fill="#fffaf0"/><path d="M23.2 28 H40.8 L41.8 36 H22.2 Z M21.4 43 H42.6 L43.6 50 H20.4 Z" fill="${color}"/><path d="M26 9 H38 V21 H26 Z" fill="#ffd23c"/><path d="M22 21 H42" stroke-width="4"/><path d="M24 10 L32 2 L40 10 Z" fill="${color}"/></g></svg>`;
}
/** A ship's bell. */
export const bellIcon = () => `<svg viewBox="0 0 64 64" class="icon"><g stroke="#4a3628" stroke-width="3" stroke-linejoin="round"><path d="M32 6 V13" stroke-width="6" stroke-linecap="round"/><circle cx="32" cy="52" r="6" fill="#8a5a32"/><path d="M32 11 C19 11 18 24 17 34 C16 41 11 43 10 48 H54 C53 43 48 41 47 34 C46 24 45 11 32 11 Z" fill="#ffc83c"/></g></svg>`;

/** Pirate skull over crossed sabres (rob a ship). */
export function pirateIcon() {
  return `<svg viewBox="0 0 64 64" class="icon">
    <g stroke="#4a3628" stroke-width="3" stroke-linecap="round"><path d="M10 54 L50 14" /><path d="M54 54 L14 14" /></g>
    <g stroke="#cfd6de" stroke-width="2" stroke-linecap="round"><path d="M12 52 L49 15" /><path d="M52 52 L15 15" /></g>
    <path d="M8 50 l6 6 M56 50 l-6 6" stroke="#8a5a32" stroke-width="5" stroke-linecap="round"/>
    <path d="M32 12 C19 12 14 21 15 30 C16 36 20 38 21 42 L21 48 H43 L43 42 C44 38 48 36 49 30 C50 21 45 12 32 12 Z" fill="#fffaf0" stroke="#4a3628" stroke-width="2.5" stroke-linejoin="round"/>
    <circle cx="25" cy="30" r="5" fill="#2b2622"/><circle cx="39" cy="30" r="5" fill="#2b2622"/>
    <path d="M32 35 l-3 5 h6 z" fill="#2b2622"/><path d="M26 48 V44 M32 48 V44 M38 48 V44" stroke="#4a3628" stroke-width="2"/>
    <path d="M14 20 C22 6 42 6 50 20 C42 16 22 16 14 20 Z" fill="#c8372d" stroke="#4a3628" stroke-width="2" stroke-linejoin="round"/></svg>`;
}

/** Wrapped present (trade offers). */
export function giftIcon() {
  return `<svg viewBox="0 0 64 64" class="icon"><rect x="10" y="26" width="44" height="30" rx="4" fill="#ff9d7a" stroke="#4a3628" stroke-width="2.5"/>
    <rect x="6" y="18" width="52" height="10" rx="3" fill="#ffc94d" stroke="#4a3628" stroke-width="2.5"/>
    <path d="M32 18 V56" stroke="#4a3628" stroke-width="7"/><path d="M32 18 V56" stroke="#ffe08a" stroke-width="3"/>
    <path d="M32 18 C22 4 10 10 18 18 Z M32 18 C42 4 54 10 46 18 Z" fill="#ffe08a" stroke="#4a3628" stroke-width="2.5" stroke-linejoin="round"/></svg>`;
}

/** A worker in the colours of their empire. */
export function workerIcon(color) {
  return `<svg viewBox="0 0 64 64" class="icon"><g stroke="#4a3628" stroke-width="2.5" stroke-linejoin="round">
    <path d="M12 58 C12 42 20 36 32 36 C44 36 52 42 52 58 Z" fill="${color}"/>
    <path d="M24 38 V58 H40 V38 C35 41 29 41 24 38 Z" fill="#c89a63"/>
    <circle cx="32" cy="25" r="12" fill="#f6cfa4"/>
    <path d="M12 22 C20 26 44 26 52 22 C46 19 44 18 43 15 C40 5 24 5 21 15 C20 18 18 19 12 22 Z" fill="#f0c65a"/></g>
    <circle cx="28" cy="28" r="1.8" fill="#4a3628"/><circle cx="36" cy="28" r="1.8" fill="#4a3628"/></svg>`;
}

/** Food basket. */
export function basketIcon() {
  return `<svg viewBox="0 0 64 64" class="icon"><g stroke="#4a3628" stroke-width="2.5" stroke-linejoin="round">
    <path d="M14 32 C14 2 50 2 50 32" fill="none" stroke="#4a3628" stroke-width="7"/><path d="M14 32 C14 2 50 2 50 32" fill="none" stroke="#c98f4e" stroke-width="3"/>
    <path d="M16 32 C14 20 28 18 32 26 V32 Z" fill="#c9803a"/><path d="M32 32 L48 19 V32 Z" fill="#f7c33c"/>
    <path d="M6 31 H58 L51 58 H13 Z" fill="#d9a45f"/></g>
    <path d="M9 40 H55 M11 49 H53 M20 32 L23 57 M32 32 V57 M44 32 L41 57" stroke="#8a5f34" stroke-width="2.5"/></svg>`;
}

/** Happiness: a face that smiles, looks calm (0) or is sad (below 0). */
export const faceIcon = (n) => `<svg viewBox="0 0 64 64" class="icon"><circle cx="32" cy="32" r="26" fill="${n < 0 ? '#f0a27e' : '#ffd04a'}" stroke="#4a3628" stroke-width="3"/><g fill="#4a3628"><ellipse cx="23" cy="26" rx="3.6" ry="5"/><ellipse cx="41" cy="26" rx="3.6" ry="5"/></g><path d="${n > 0 ? 'M18 37 Q32 54 46 37' : n < 0 ? 'M20 47 Q32 35 44 47' : 'M21 42 H43'}" fill="none" stroke="#4a3628" stroke-width="4" stroke-linecap="round"/></svg>`;
/** Offense: a sword. */
export const swordIcon = () => `<svg viewBox="0 0 64 64" class="icon"><g stroke="#4a3628" stroke-width="3" stroke-linejoin="round"><path d="M58 6 L56 19 L28 47 L17 36 L45 8 Z" fill="#dfe6ea"/><path d="M10 34 L15 29 L35 49 L30 54 Z" fill="#ffd166"/><path d="M16 42 L22 48 L12 58 L6 52 Z" fill="#a8683a"/></g><path d="M52 12 L25 39" stroke="#9aa6ad" stroke-width="2.5" stroke-linecap="round"/></svg>`;
/** Defense: a shield. */
export const shieldIcon = () => `<svg viewBox="0 0 64 64" class="icon"><path d="M32 4 C40 10 49 12 57 12 C58 36 50 52 32 60 C14 52 6 36 7 12 C15 12 24 10 32 4 Z" fill="#5b9fc4" stroke="#4a3628" stroke-width="3.5" stroke-linejoin="round"/><path d="M32 11 V53 C19 46 13 34 13 18 C20 18 26 15 32 11 Z" fill="#9fd0e8"/></svg>`;

/** Loyalty chest. */
export function chestIcon() {
  return `<svg viewBox="0 0 64 64" class="icon"><g stroke="#4a3628" stroke-width="2.5" stroke-linejoin="round">
    <path d="M20 24 L26 10 L33 22 L40 8 L46 24 Z" fill="#8fdcf2" stroke="#2b6f92"/>
    <path d="M6 32 C6 18 58 18 58 32 Z" fill="#a8683a"/><rect x="6" y="32" width="52" height="25" rx="3" fill="#b97a45"/></g>
    <path d="M16 25 V57 M48 25 V57" stroke="#ffd166" stroke-width="5"/>
    <path d="M32 50 C22 43 25 35 32 39 C39 35 42 43 32 50 Z" fill="#ff7f66" stroke="#4a3628" stroke-width="2"/></svg>`;
}

// The goods (keys: see RESOURCES in constants.js): raw ones from the land, refined ones from the towns
export const RESOURCE_INFO = {
  wood: { label: t('Wood'), svg: `<svg viewBox="0 0 64 64" class="icon"><g stroke="#4e3018" stroke-width="2.5" stroke-linejoin="round">${[[18, 8], [6, 32], [30, 32]].map(([x, y]) => `<path d="M${x + 11} ${y} h14 a11 11 0 0 1 0 22 h-14 z" fill="#8a5a32"/><circle cx="${x + 11}" cy="${y + 11}" r="11" fill="#e8bd84"/><circle cx="${x + 11}" cy="${y + 11}" r="5.5" fill="none" stroke="#b57f42" stroke-width="2"/>`).join('')}</g></svg>` },
  brick: { label: t('Bricks'), svg: `<svg viewBox="0 0 64 64" class="icon"><g stroke="#7d2f1c" stroke-width="2.5" stroke-linejoin="round">${[[18, 12], [4, 34], [33, 34]].map(([x, y]) => `<path d="M${x} ${y + 6} l5 -6 h22 l-5 6 z" fill="#e8866a"/><path d="M${x} ${y + 6} h22 v13 h-22 z" fill="#c9553a"/><path d="M${x + 22} ${y + 6} l5 -6 v13 l-5 6 z" fill="#a23f28"/>`).join('')}</g></svg>` },
  wool: { label: t('Milk'), svg: `<svg viewBox="0 0 64 64" class="icon"><g stroke="#56616b" stroke-width="2.5" stroke-linejoin="round"><path d="M18 24 C6 24 8 40 16 40 M46 24 C58 24 56 40 48 40" fill="none" stroke-width="4"/><path d="M25 14 H39 V20 C48 24 49 30 49 34 V56 C49 59 47 60 44 60 H20 C17 60 15 59 15 56 V34 C15 30 16 24 25 20 Z" fill="#d5dde3"/><rect x="21" y="5" width="22" height="9" rx="3" fill="#eef3f6"/></g><path d="M16 38 H47 V50 H16 Z" fill="#fff"/><path d="M22 41 c4 -3 8 1 6 5 c-3 4 -8 0 -6 -5 z M36 43 c4 -2 7 1 5 4 c-3 2 -7 -1 -5 -4 z" fill="#4a3628"/></svg>` },
  grain: { label: t('Corn'), svg: `<svg viewBox="0 0 64 64" class="icon"><g stroke="#8a6410" stroke-width="2.5" stroke-linejoin="round"><path d="M32 3 C43 8 45 28 41 46 H23 C19 28 21 8 32 3 Z" fill="#ffd23f"/></g><path d="M27 10 V44 M32 5 V46 M37 10 V44 M23 17 H41 M22 25 H42 M22 33 H42 M23 41 H41" stroke="#d99a1e" stroke-width="1.8"/><g stroke="#3f6b22" stroke-width="2.5" stroke-linejoin="round"><path d="M32 61 C14 58 9 40 12 24 C22 32 28 44 32 61 Z" fill="#86b84a"/><path d="M32 61 C50 58 55 40 52 24 C42 32 36 44 32 61 Z" fill="#6da338"/></g></svg>` },
  ore: { label: t('Stone'), svg: `<svg viewBox="0 0 64 64" class="icon"><g stroke="#4d5358" stroke-width="2.5" stroke-linejoin="round"><path d="M20 28 L30 10 L46 13 L52 32 L38 40 Z" fill="#b9c0c4"/><path d="M4 54 L8 38 L22 32 L34 42 L32 56 Z" fill="#a1a9ae"/><path d="M32 56 L36 40 L50 34 L61 44 L58 56 Z" fill="#8c959b"/></g><path d="M30 10 L33 24 L20 28 M33 24 L52 32 M22 32 L20 44 L4 54 M20 44 L32 56 M50 34 L47 46 L32 56" fill="none" stroke="#4d5358" stroke-width="1.6"/></svg>` },
  timber: { label: t('Timber'), svg: `<svg viewBox="0 0 64 64" class="icon"><g stroke="#6b4423" stroke-width="2.5" stroke-linejoin="round">
    ${[[6, 40], [10, 27], [6, 14]].map(([x, y], i) => `<path d="M${x} ${y} l8 -6 h40 l-8 6 z" fill="#f0cd92"/><path d="M${x} ${y} h40 v9 h-40 z" fill="${['#d9a45f', '#e2b270', '#d9a45f'][i]}"/><path d="M${x + 40} ${y} l8 -6 v9 l-8 6 z" fill="#b57f42"/><path d="M${x + 6} ${y + 4.5} h13 M${x + 24} ${y + 4.5} h9" stroke="#b57f42" stroke-width="2" stroke-linecap="round"/>`).join('')}</g></svg>` },
  firewood: { label: t('Firewood'), svg: `<svg viewBox="0 0 64 64" class="icon"><path d="M33 3 C36 14 49 19 48 33 C47 43 40 48 32 48 C24 48 16 43 16 33 C16 26 21 23 22 15 C27 18 29 21 29 24 C33 19 35 11 33 3 Z" fill="#f2703a" stroke="#8c3413" stroke-width="2.5" stroke-linejoin="round"/><path d="M33 24 C34 30 41 32 40 39 C39 44 36 46 32 46 C28 46 24 43 25 38 C26 33 32 31 33 24 Z" fill="#ffd166"/><g stroke="#4e3018" stroke-width="2.5" stroke-linejoin="round"><path d="M8 41 L54 53 L52 62 L6 50 Z" fill="#a4703c"/><path d="M56 41 L10 53 L12 62 L58 50 Z" fill="#8a5a32"/><ellipse cx="57" cy="45.5" rx="4" ry="5" fill="#e8bd84"/><ellipse cx="7" cy="45.5" rx="4" ry="5" fill="#e8bd84"/></g></svg>` },
  pottery: { label: t('Pottery'), svg: `<svg viewBox="0 0 64 64" class="icon"><g stroke="#7d3520" stroke-width="2.5" stroke-linejoin="round"><path d="M19 22 C4 20 6 38 15 38 M45 22 C60 20 58 38 49 38" fill="none" stroke="#7d3520" stroke-width="7"/><path d="M19 22 C4 20 6 38 15 38 M45 22 C60 20 58 38 49 38" fill="none" stroke="#d4774a" stroke-width="3"/>
    <path d="M23 7 H41 L38 17 C52 23 54 41 41 56 H23 C10 41 12 23 26 17 Z" fill="#cf6d42"/><path d="M14.5 30 H49.5 L49.6 38 H14.4 Z" fill="#f3dcb4" stroke-width="1.5"/><path d="M16 36 l4 -4 l4 4 l4 -4 l4 4 l4 -4 l4 4 l4 -4 l4 4" fill="none" stroke="#3f8f9a"/><rect x="20" y="5" width="24" height="5" rx="2.5" fill="#e08a5c"/></g></svg>` },
  cheese: { label: t('Cheese'), svg: `<svg viewBox="0 0 64 64" class="icon"><g stroke="#9a6a12" stroke-width="2.5" stroke-linejoin="round"><path d="M5 34 L40 12 C52 14 59 24 59 34 Z" fill="#ffe08a"/><path d="M5 34 H59 V53 H5 Z" fill="#f7c33c"/></g><g fill="#d99a1e"><circle cx="18" cy="44" r="4.5"/><circle cx="35" cy="41" r="3.2"/><circle cx="47" cy="46" r="4.8"/><ellipse cx="40" cy="25" rx="5" ry="3"/><circle cx="29" cy="49" r="2"/></g></svg>` },
  bread: { label: t('Bread'), svg: `<svg viewBox="0 0 64 64" class="icon"><path d="M6 38 C4 22 18 14 32 14 C46 14 60 22 58 38 C58 48 52 51 46 51 H18 C12 51 6 48 6 38 Z" fill="#c9803a" stroke="#6b3d14" stroke-width="2.5" stroke-linejoin="round"/><path d="M10 34 C11 23 21 18 32 18 C43 18 53 23 54 34" fill="none" stroke="#e5a75c" stroke-width="4" stroke-linecap="round"/><g stroke="#f7dca6" stroke-width="5" stroke-linecap="round"><path d="M18 38 L25 25 M30 40 L37 24 M42 39 L48 28"/></g></svg>` },
  fish: { label: t('Fish'), svg: `<svg viewBox="0 0 64 64" class="icon"><g stroke="#2c5a75" stroke-width="2.5" stroke-linejoin="round"><path d="M44 32 L60 18 V46 Z" fill="#5b9fc4"/><path d="M4 33 C12 14 36 12 48 32 C36 52 12 51 4 33 Z" fill="#7cc0e0"/><path d="M22 18 C28 8 36 12 36 20" fill="#5b9fc4"/><path d="M8 38 C18 48 34 46 44 35 C32 40 18 42 8 38 Z" fill="#e6f5fb" stroke="none"/><path d="M22 23 C27 29 27 37 22 43" fill="none"/></g><circle cx="14" cy="30" r="2.8" fill="#23303a"/></svg>` },
  smokedfish: { label: t('Smoked fish'), svg: `<svg viewBox="0 0 64 64" class="icon"><path d="M22 14 q-5 -5 0 -11 M34 13 q-5 -5 0 -11" fill="none" stroke="#9aa3a8" stroke-width="3.5" stroke-linecap="round"/><g stroke="#6b3a14" stroke-width="2.5" stroke-linejoin="round"><path d="M44 36 L60 23 V49 Z" fill="#b8692a"/><path d="M4 37 C12 18 36 17 48 36 C36 55 12 55 4 37 Z" fill="#dc9040"/><path d="M22 27 C27 33 27 41 22 47" fill="none"/><path d="M31 25 L37 32 M31 35 L38 42" fill="none" stroke-width="3"/></g><circle cx="14" cy="34" r="2.8" fill="#3a2210"/></svg>` },
  crystal: { label: t('Crystal'), svg: `<svg viewBox="0 0 64 64" class="icon"><g stroke="#2b6f92" stroke-width="2.5" stroke-linejoin="round"><path d="M9 30 L17 22 L25 30 L23 56 H13 Z" fill="#b9a6f2"/><path d="M41 34 L49 25 L57 33 L53 56 H43 Z" fill="#a4ecf7"/><path d="M20 18 L32 4 L44 18 L41 57 H23 Z" fill="#74d3ec"/></g><path d="M32 4 L32 57 L41 57 L44 18 Z" fill="#4db3d6" opacity="0.55"/><path d="M20 18 L32 23 L44 18 M32 23 V57" fill="none" stroke="#2b6f92" stroke-width="1.8"/><path d="M26 25 V44" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity="0.8"/></svg>` },
};

// tabs of the start menu
export const screenIcon = () => `<svg viewBox="0 0 64 64" class="icon"><rect x="7" y="11" width="50" height="34" rx="6" fill="#fff8ec" stroke="#4a3628" stroke-width="3.5"/><path d="M14 38 q11-15 21-5 q7-9 15 5 z" fill="#94c45a" stroke="#4a3628" stroke-width="2.5" stroke-linejoin="round"/><circle cx="45" cy="21" r="4" fill="#ffd166" stroke="#4a3628" stroke-width="2"/><path d="M32 46 v7 M21 54 h22" stroke="#4a3628" stroke-width="3.5" stroke-linecap="round"/></svg>`;
export const wifiIcon = () => `<svg viewBox="0 0 64 64" class="icon"><g fill="none" stroke-linecap="round"><path d="M8 27 a34 34 0 0 1 48 0 M17 37 a21 21 0 0 1 30 0" stroke="#4a3628" stroke-width="10"/><path d="M8 27 a34 34 0 0 1 48 0 M17 37 a21 21 0 0 1 30 0" stroke="#ffd166" stroke-width="4.5"/></g><circle cx="32" cy="49" r="6" fill="#ff7f66" stroke="#4a3628" stroke-width="3"/></svg>`;
export const undoIcon = () => `<svg viewBox="0 0 64 64" class="icon"><path d="M25 9 L10 23 L25 37 M12 23 H38 C49 23 55 30 55 39 C55 48 49 54 39 54 H25" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
export const dozerIcon = () => `<svg viewBox="0 0 64 64" class="icon"><g stroke="#4a3628" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"><path d="M27 31 V13 H45 V31" fill="#cfe6ee"/><path d="M24 13 H48" stroke-width="4.5"/><path d="M19 29 H56 V43 H19 Z" fill="#f2b824"/><path d="M23 29 V20" stroke-width="4"/><path d="M12 38 H22" stroke-width="4.5"/><path d="M13 25 Q5 38 5 53 H15 Q11 39 13 25 Z" fill="#b9b2a6"/><rect x="20" y="41" width="38" height="15" rx="7.5" fill="#6b5a4c"/><g fill="#d9cfc0" stroke-width="2"><circle cx="28" cy="48.5" r="3.4"/><circle cx="39" cy="48.5" r="3.4"/><circle cx="50" cy="48.5" r="3.4"/></g></g></svg>`;
// what a worker can be told to do, at the top of the worker's card
const act = (inside) => `<svg viewBox="0 0 64 64" class="icon"><g fill="none" stroke="#4a3628" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">${inside}</g></svg>`;
export const targetIcon = () => act('<circle cx="32" cy="32" r="21" fill="#fff8ec" stroke="#d8382f" stroke-width="6"/><circle cx="32" cy="32" r="7" fill="#d8382f" stroke="none"/><path d="M32 4 V17 M32 47 V60 M4 32 H17 M47 32 H60" stroke-width="5"/>');
export const chariotIcon = () => act('<path d="M36 40 H61" stroke-width="5"/><path d="M8 12 C10 30 10 34 14 42 H42 V22 C36 24 33 18 26 18 C19 18 16 12 8 12 Z" fill="#e2764f"/><path d="M17 26 C24 27 29 30 36 30" stroke="#ffd166"/><circle cx="26" cy="45" r="14" fill="#fff8ec" stroke-width="4.5"/><path d="M26 32 V58 M13 45 H39 M17 36 L35 54 M35 36 L17 54" stroke-width="2.5"/><circle cx="26" cy="45" r="3.5" fill="#ffc83c"/>');
export const pauseIcon = () => act('<rect x="14" y="10" width="13" height="44" rx="4" fill="#4b9cc8"/><rect x="37" y="10" width="13" height="44" rx="4" fill="#4b9cc8"/>');
export const playIcon = () => act('<path d="M17 9 L53 32 L17 55 Z" fill="#6fae4e"/>');
export const homeIcon = () => act('<path d="M13 30 V56 H51 V30" fill="#fff6e4"/><path d="M5 33 L32 8 L59 33 Z" fill="#d8573f"/><path d="M26 56 V41 H38 V56" fill="#b97a45"/>');
export const fieldIcon = () => act('<path d="M10 20 L46 9 L56 46 L15 54 Z" fill="#a9cf6a"/><path d="M21 17 L27 51 M33 13 L41 48" stroke="#6fae4e"/><g fill="#fff8ec"><circle cx="10" cy="20" r="5"/><circle cx="46" cy="9" r="5"/><circle cx="56" cy="46" r="5"/><circle cx="15" cy="54" r="5"/></g>');
