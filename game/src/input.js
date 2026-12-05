// Keyboard and mouse input for PERIHELION. WASD flies the ship, the
// mouse aims the spectrometer, left button scans, right button zooms
// out. Tab toggles the log overlay; R restarts; Space toggles the sail.

export function createInput() {
  return {
    thrust: false, // W / ArrowUp
    retro: false, // S / ArrowDown
    left: false, // A / ArrowLeft
    right: false, // D / ArrowRight
    boost: false, // Shift
    scanHeld: false, // left mouse button
    zoomHeld: false, // right mouse button
    mouseX: 0,
    mouseY: 0,
    sailTogglePressed: false,
    logTogglePressed: false,
    restartPressed: false,
    startPressed: false,
  };
}

export function bindInput(input, canvas) {
  const keyMap = {
    KeyW: 'thrust', ArrowUp: 'thrust',
    KeyS: 'retro', ArrowDown: 'retro',
    KeyA: 'left', ArrowLeft: 'left',
    KeyD: 'right', ArrowRight: 'right',
    ShiftLeft: 'boost', ShiftRight: 'boost',
  };

  window.addEventListener('keydown', (event) => {
    const mapped = keyMap[event.code];
    if (mapped) {
      input[mapped] = true;
      event.preventDefault();
      return;
    }
    if (event.code === 'Space') {
      if (!event.repeat) input.sailTogglePressed = true;
      event.preventDefault();
    }
    if (event.code === 'Tab') {
      if (!event.repeat) input.logTogglePressed = true;
      event.preventDefault();
    }
    if (event.code === 'KeyR') {
      if (!event.repeat) input.restartPressed = true;
    }
    if (event.code === 'Enter') {
      if (!event.repeat) input.startPressed = true;
    }
  });
  window.addEventListener('keyup', (event) => {
    const mapped = keyMap[event.code];
    if (mapped) input[mapped] = false;
  });
  window.addEventListener('blur', () => {
    input.thrust = input.retro = input.left = input.right = false;
    input.boost = input.scanHeld = input.zoomHeld = false;
  });

  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = event.clientX - rect.left;
    input.mouseY = event.clientY - rect.top;
  });
  canvas.addEventListener('mousedown', (event) => {
    if (event.button === 0) input.scanHeld = true;
    if (event.button === 2) input.zoomHeld = true;
    event.preventDefault();
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) input.scanHeld = false;
    if (event.button === 2) input.zoomHeld = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
}

// One-shot flags are consumed after each frame so a single press
// toggles once instead of every frame it is held.
export function consumeEdgeFlags(input) {
  const edges = {
    sailToggle: input.sailTogglePressed,
    logToggle: input.logTogglePressed,
    restart: input.restartPressed,
    start: input.startPressed,
  };
  input.sailTogglePressed = false;
  input.logTogglePressed = false;
  input.restartPressed = false;
  input.startPressed = false;
  return edges;
}
