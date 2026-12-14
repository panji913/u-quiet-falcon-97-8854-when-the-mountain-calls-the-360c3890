// input.js — keyboard turns only: one key, one turn, the mountain answers.

const MOVES = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0],
  q: [-1, -1], e: [1, -1], z: [-1, 1], c: [1, 1],
};

export function bindKeys(onAction) {
  addEventListener('keydown', (ev) => {
    const key = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
    if (MOVES[key]) { ev.preventDefault(); onAction({ type: 'move', dx: MOVES[key][0], dy: MOVES[key][1] }); }
    else if (['1', '2', '3', '4'].includes(key)) onAction({ type: 'choice', n: Number(key) });
    else if (key === '.' || key === ' ') { ev.preventDefault(); onAction({ type: 'wait' }); }
    else if (key === 'f') onAction({ type: 'eat' });
    else if (key === 'r') onAction({ type: 'restart' });
  });
}
