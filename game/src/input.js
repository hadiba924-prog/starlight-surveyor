// input.js — keyboard and mouse for STARLIGHT SURVEYOR.
// Tracks held keys, the mouse position in canvas pixels, and click targets
// the game loop reads each frame. Clicking the star chart sets a nav
// target; the autopilot then flies the ship there.

export function createInput(canvas) {
  const input = {
    keys: new Set(),
    mouse: { x: 0, y: 0, inside: false },
    clicked: null, // {x, y} in canvas pixels, consumed by the loop
    pressed: new Set(), // keys pressed since last frame (edge-triggered)
  };

  const KEYMAP = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    Space: 'scan',
    KeyE: 'interact',
    KeyP: 'pause',
    KeyM: 'mute',
    KeyX: 'clearNav',
    KeyR: 'restart',
    ShiftLeft: 'brake',
    ShiftRight: 'brake',
  };

  window.addEventListener('keydown', (e) => {
    const action = KEYMAP[e.code];
    if (!action) return;
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (!input.keys.has(action)) input.pressed.add(action);
    input.keys.add(action);
  });
  window.addEventListener('keyup', (e) => {
    const action = KEYMAP[e.code];
    if (action) input.keys.delete(action);
  });
  window.addEventListener('blur', () => input.keys.clear());

  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouse.x = e.clientX - r.left;
    input.mouse.y = e.clientY - r.top;
    input.mouse.inside = true;
  });
  canvas.addEventListener('mouseleave', () => { input.mouse.inside = false; });
  canvas.addEventListener('click', (e) => {
    const r = canvas.getBoundingClientRect();
    input.clicked = { x: e.clientX - r.left, y: e.clientY - r.top };
  });

  /** Thrust direction from held keys, as a unit vector or null. */
  input.thrustDirection = function thrustDirection() {
    let dx = 0;
    let dy = 0;
    if (input.keys.has('left')) dx -= 1;
    if (input.keys.has('right')) dx += 1;
    if (input.keys.has('up')) dy -= 1;
    if (input.keys.has('down')) dy += 1;
    if (dx === 0 && dy === 0) return null;
    const len = Math.hypot(dx, dy);
    return { x: dx / len, y: dy / len };
  };

  /** True once for a key pressed since the last frame; call each frame. */
  input.wasPressed = function wasPressed(action) {
    return input.pressed.has(action);
  };

  /** Clear edge-triggered presses and the click after the loop reads them. */
  input.endFrame = function endFrame() {
    input.pressed.clear();
    input.clicked = null;
  };

  return input;
}
