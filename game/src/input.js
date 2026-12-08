// Kickoff Cup — input: keyboard state plus mouse clicks on the pitch.
// One job: tell the game which keys are down and where the mouse clicked.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set(); // edge-triggered: cleared each frame by main.js
    this.mouse = { x: 0, y: 0, clicked: false };
    this.canvas = canvas;
    this.onFirstGesture = null;
    this.onPauseKey = null;
    this.onMuteKey = null;

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      if (!e.repeat) {
        this.keys.add(e.key.toLowerCase());
        this.pressed.add(e.key.toLowerCase());
      }
      if (this.onFirstGesture) this.onFirstGesture();
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
    });
    canvas.addEventListener('mousedown', (e) => {
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      this.mouse.x = (e.clientX - rect.left) * scaleX;
      this.mouse.y = (e.clientY - rect.top) * scaleY;
      this.mouse.clicked = true;
      if (this.onFirstGesture) this.onFirstGesture();
    });
  }

  down(...names) {
    return names.some((n) => this.keys.has(n));
  }

  hit(...names) {
    return names.some((n) => this.pressed.has(n));
  }

  // Movement vector from WASD / arrows, normalised.
  moveVector() {
    let dx = 0;
    let dy = 0;
    if (this.down('a', 'arrowleft')) dx -= 1;
    if (this.down('d', 'arrowright')) dx += 1;
    if (this.down('w', 'arrowup')) dy -= 1;
    if (this.down('s', 'arrowdown')) dy += 1;
    const len = Math.hypot(dx, dy);
    if (len > 0) {
      dx /= len;
      dy /= len;
    }
    return { dx, dy };
  }

  consumeClick() {
    const c = this.mouse.clicked;
    this.mouse.clicked = false;
    return c ? { x: this.mouse.x, y: this.mouse.y } : null;
  }

  endFrame() {
    this.pressed.clear();
  }
}
