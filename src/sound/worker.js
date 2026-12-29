// Computes the sounds beside the game, so that no picture is late because of them.
import { render } from './synth.js';
onmessage = ({ data: { name, k } }) => { const a = render(name, k); postMessage({ name, k, a }, [a.buffer]); };
