// Keyboard + mouse steering. Held keys shape roll/pitch; the pointer adds
// a gentle steer so the game answers to mouse as well as keys.
export class FlightInput {
  constructor(canvas, hooks) {
    this.keys = new Set();
    this.pointer = null;
    this.hooks = hooks;
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!e.repeat) hooks.onKey(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    canvas.addEventListener('pointermove', (e) => {
      const rect = canvas.getBoundingClientRect();
      this.pointer = {
        x: ((e.clientX - rect.left) / rect.width) * 2 - 1,
        y: ((e.clientY - rect.top) / rect.height) * 2 - 1,
      };
    });
    canvas.addEventListener('pointerleave', () => { this.pointer = null; });
    canvas.addEventListener('pointerdown', () => hooks.onKey('Pointer'));
  }

  read() {
    const k = this.keys;
    let roll = 0;
    let pitch = 0;
    if (k.has('KeyA') || k.has('ArrowLeft')) roll -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) roll += 1;
    if (k.has('KeyW') || k.has('ArrowUp')) pitch += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) pitch -= 1;
    if (this.pointer && roll === 0 && pitch === 0) {
      roll = Math.max(-1, Math.min(1, this.pointer.x * 1.15));
      pitch = Math.max(-1, Math.min(1, -this.pointer.y * 0.9));
    }
    return {
      roll,
      pitch,
      throttleUp: k.has('ShiftLeft') || k.has('ShiftRight') || k.has('Equal'),
      throttleDown: k.has('ControlLeft') || k.has('ControlRight') || k.has('Minus'),
    };
  }
}
