// Input: keyboard for thrust and actions, mouse for waypoints. A click on
// empty space sets a course (the ship steers itself there); a click near a
// world starts a scan of it. Everything the game needs is WASD + click + E.
export const ACTION_CONFIRM = 'confirm';

export function createInput(canvas, toWorld) {
  const keys = new Set();
  const input = {
    left: false, right: false, up: false, down: false, brake: false,
    waypoint: null,
    pressed: new Set(), // actions consumed once per press: confirm, scan, pause, mute
  };

  function onKey(e, down) {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (down && !keys.has(k)) {
      if (k === 'enter') input.pressed.add('confirm');
      if (k === 'e') input.pressed.add('scan');
      if (k === 'p') input.pressed.add('pause');
      if (k === 'n') input.pressed.add('mute');
    }
    if (down) keys.add(k); else keys.delete(k);
    sync();
  }

  function sync() {
    input.left = keys.has('a') || keys.has('arrowleft');
    input.right = keys.has('d') || keys.has('arrowright');
    input.up = keys.has('w') || keys.has('arrowup');
    input.down = keys.has('s') || keys.has('arrowdown');
    input.brake = keys.has(' ');
  }

  window.addEventListener('keydown', (e) => onKey(e, true));
  window.addEventListener('keyup', (e) => onKey(e, false));
  canvas.addEventListener('mousedown', (e) => {
    const rect = canvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * 1280;
    const py = ((e.clientY - rect.top) / rect.height) * 720;
    const world = toWorld(px, py);
    input.waypoint = world;
    input.pressed.add('click-scan');
    input.clickPoint = world;
  });

  return input;
}
