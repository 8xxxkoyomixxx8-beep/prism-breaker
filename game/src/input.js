// Keyboard and mouse state for the stage. The game polls `keys` and
// `pointerX` each frame; one-shot presses (launch, pause, mute, confirm) are
// queued as named actions so the state machine can consume them exactly once.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.left = false;
    this.right = false;
    this.pointerX = null;   // stage coordinates, or null until the mouse moves
    this.pointerDown = false;
    this.actions = [];
    this._bind();
  }

  _bind() {
    window.addEventListener('keydown', (event) => {
      if (event.repeat) return;
      switch (event.code) {
        case 'ArrowLeft': case 'KeyA': this.left = true; this.actions.push('move'); break;
        case 'ArrowRight': case 'KeyD': this.right = true; this.actions.push('move'); break;
        case 'Space': case 'Enter': this.actions.push('confirm'); event.preventDefault(); break;
        case 'KeyP': this.actions.push('pause'); break;
        case 'KeyM': this.actions.push('mute'); break;
        default: break;
      }
    });
    window.addEventListener('keyup', (event) => {
      switch (event.code) {
        case 'ArrowLeft': case 'KeyA': this.left = false; break;
        case 'ArrowRight': case 'KeyD': this.right = false; break;
        default: break;
      }
    });
    this.canvas.addEventListener('pointermove', (event) => {
      const rect = this.canvas.getBoundingClientRect();
      this.pointerX = (event.clientX - rect.left) * (this.canvas.width / rect.width);
    });
    this.canvas.addEventListener('pointerdown', () => {
      this.pointerDown = true;
      this.actions.push('confirm');
    });
    window.addEventListener('pointerup', () => { this.pointerDown = false; });
  }

  // Drain the queued one-shot actions; the game calls this once per frame.
  takeActions() {
    const taken = this.actions;
    this.actions = [];
    return taken;
  }
}
