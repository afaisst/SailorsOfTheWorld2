// The page "How to play" (howto.html): puts the pictures of the game beside the text.
import * as icons from './play/icons.js';
import { learn, translatePage, languageButtons } from './text/index.js';
import { HOWTO } from './text/howto.de.js';

learn(HOWTO); translatePage(); document.querySelector('.title').prepend(languageButtons());

const RED = '#d8382f';
for (const e of document.querySelectorAll('[data-icon]')) {
  const k = e.dataset.icon; e.innerHTML = icons.RESOURCE_INFO[k]?.svg ?? icons[`${k}Icon`](k === 'face' ? 1 : RED); e.setAttribute('aria-hidden', 'true');
}
