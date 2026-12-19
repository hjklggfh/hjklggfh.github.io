import type { Vec2 } from '../types/game';

export interface InputCallbacks {
  onBasicAttack: (screenX?: number, screenY?: number) => void;
  onDash: () => void;
  onSkill: (slot: number, screenX?: number, screenY?: number) => void;
  onDomain: () => void;
  onSwordFlight: () => void;
  onQuickPill: (slot: 0 | 1) => void;
  onInteract: () => void;
  onMeditate: () => void;
  onTogglePanel: (panel: 'map' | 'bag' | 'skills' | 'alchemy' | 'sect' | 'companions') => void;
  onClosePanels: () => void;
  onTouchDetected: () => void;
}

export class InputManager {
  private keys = new Set<string>();
  public mouseX = 0;
  public mouseY = 0;
  public mouseDown = false;
  public touchMove: Vec2 = { x: 0, y: 0 };
  public touchAttackHeld = false;
  public hasModalOpen = false;
  public isTitleOpen = true;

  private canvas: HTMLCanvasElement;
  private cb: InputCallbacks;

  constructor(canvas: HTMLCanvasElement, cb: InputCallbacks) {
    this.canvas = canvas;
    this.cb = cb;
    this.bindEvents();
  }

  private bindEvents(): void {
    window.addEventListener('keydown', (e) => {
      if (this.isTitleOpen) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      const code = e.code;
      if (code === 'Escape') {
        this.cb.onClosePanels();
        return;
      }
      if (this.hasModalOpen) {
        if (code === 'KeyM') this.cb.onTogglePanel('map');
        else if (code === 'KeyB' || code === 'KeyI') this.cb.onTogglePanel('bag');
        else if (code === 'KeyK') this.cb.onTogglePanel('skills');
        else if (code === 'KeyL') this.cb.onTogglePanel('alchemy');
        else if (code === 'KeyO') this.cb.onTogglePanel('sect');
        else if (code === 'KeyP') this.cb.onTogglePanel('companions');
        return;
      }

      this.keys.add(code);

      if (code === 'Space') {
        e.preventDefault();
        this.cb.onDash();
      } else if (code === 'Digit1') this.cb.onSkill(0, this.mouseX, this.mouseY);
      else if (code === 'Digit2') this.cb.onSkill(1, this.mouseX, this.mouseY);
      else if (code === 'Digit3') this.cb.onSkill(2, this.mouseX, this.mouseY);
      else if (code === 'Digit4') this.cb.onSkill(3, this.mouseX, this.mouseY);
      else if (code === 'KeyR') this.cb.onDomain();
      else if (code === 'KeyF') this.cb.onSwordFlight();
      else if (code === 'KeyQ') this.cb.onQuickPill(0);
      else if (code === 'KeyE') this.cb.onQuickPill(1);
      else if (code === 'KeyG') this.cb.onInteract();
      else if (code === 'KeyC') this.cb.onMeditate();
      else if (code === 'KeyJ') this.cb.onBasicAttack();
      else if (code === 'KeyM') this.cb.onTogglePanel('map');
      else if (code === 'KeyB' || code === 'KeyI') this.cb.onTogglePanel('bag');
      else if (code === 'KeyK') this.cb.onTogglePanel('skills');
      else if (code === 'KeyL') this.cb.onTogglePanel('alchemy');
      else if (code === 'KeyO') this.cb.onTogglePanel('sect');
      else if (code === 'KeyP') this.cb.onTogglePanel('companions');
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouseDown = false;
      this.touchAttackHeld = false;
      this.touchMove = { x: 0, y: 0 };
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') {
        this.cb.onTouchDetected();
        return;
      }
      if (this.isTitleOpen || this.hasModalOpen) return;
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
      if (e.button === 0) {
        this.mouseDown = true;
        this.cb.onBasicAttack(e.clientX, e.clientY);
      } else if (e.button === 2) {
        this.cb.onDash();
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
    });

    window.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'touch') return;
      if (e.button === 0) this.mouseDown = false;
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  getMoveVector(): Vec2 {
    if (this.isTitleOpen || this.hasModalOpen) return { x: 0, y: 0 };
    if (Math.hypot(this.touchMove.x, this.touchMove.y) > 0.05) {
      return { x: this.touchMove.x, y: this.touchMove.y };
    }
    let x = 0;
    let y = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y };
  }
}
