// Keyboard and mouse. Held movement keys form a stack so the most
// recent direction wins; clicks are handed to the game as logical
// 1280x800 coordinates whatever the window size.

const KEY_DIRS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowRight: [1, 0], KeyD: [1, 0],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
};

export function attachInput(canvas, game, handlers) {
  const held = [];
  game.heldDirs = held;

  window.addEventListener('keydown', (event) => {
    if (KEY_DIRS[event.code]) {
      event.preventDefault();
      if (!held.includes(event.code)) held.push(event.code);
      handlers.onMoveKey();
      return;
    }
    if (event.repeat) return;
    handlers.onKey(event.code);
  });
  window.addEventListener('keyup', (event) => {
    const i = held.indexOf(event.code);
    if (i >= 0) held.splice(i, 1);
  });
  window.addEventListener('blur', () => { held.length = 0; });

  const toLogical = (event) => {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / 1280, rect.height / 800);
    const ox = rect.left + (rect.width - 1280 * scale) / 2;
    const oy = rect.top + (rect.height - 800 * scale) / 2;
    return {
      x: (event.clientX - ox) / scale,
      y: (event.clientY - oy) / scale,
    };
  };

  canvas.addEventListener('pointermove', (event) => {
    game.mouse = toLogical(event);
  });
  canvas.addEventListener('pointerdown', (event) => {
    game.mouse = toLogical(event);
    handlers.onClick(game.mouse.x, game.mouse.y);
  });
}

export function currentDir(held) {
  if (!held.length) return null;
  return KEY_DIRS[held[held.length - 1]];
}
