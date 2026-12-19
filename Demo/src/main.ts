import './ui/styles.css';
import { SoundEngine } from './audio/SoundEngine';
import { GameEngine } from './engine/GameEngine';
import { InputManager } from './input/InputManager';
import { CanvasRenderer } from './render/CanvasRenderer';
import { UIManager } from './ui/UIManager';
import { angleBetween } from './utils/math';

function bootstrap(): void {
  const canvas = document.getElementById('game') as HTMLCanvasElement | null;
  const uiRoot = document.getElementById('ui-root');
  if (!canvas || !uiRoot) return;

  const sound = new SoundEngine();
  const renderer = new CanvasRenderer(canvas);
  let ui: UIManager | null = null;

  const engine = new GameEngine({
    onSound: (name) => sound.play(name),
    onToast: (msg, tone) => ui?.showToast(msg, tone),
    onBanner: (title, sub) => ui?.showBanner(title, sub),
    onOpenPanel: (panel, payload) => ui?.openPanel(panel, payload),
    onCameraSnap: () => renderer.snapCameraToPlayer(engine.player),
  });

  const getAimFromScreen = (sx?: number, sy?: number): number | undefined => {
    if (sx === undefined || sy === undefined) return undefined;
    const worldPt = renderer.screenToWorld(sx, sy);
    return angleBetween(engine.player.x, engine.player.y, worldPt.x, worldPt.y);
  };

  const input = new InputManager(canvas, {
    onBasicAttack: (sx, sy) => {
      sound.unlock();
      engine.basicAttack(getAimFromScreen(sx, sy));
    },
    onDash: () => {
      sound.unlock();
      const mv = input.getMoveVector();
      engine.dash(mv.x, mv.y);
    },
    onSkill: (slot, sx, sy) => {
      sound.unlock();
      const worldPt = sx !== undefined && sy !== undefined ? renderer.screenToWorld(sx, sy) : null;
      engine.castSkill(slot, getAimFromScreen(sx, sy), worldPt);
    },
    onDomain: () => {
      sound.unlock();
      engine.castDomain();
    },
    onSwordFlight: () => {
      sound.unlock();
      engine.toggleSwordFlight();
    },
    onQuickPill: (slot) => {
      sound.unlock();
      engine.useQuickPill(slot);
    },
    onInteract: () => {
      sound.unlock();
      engine.interactNearest();
    },
    onMeditate: () => {
      sound.unlock();
      engine.toggleMeditate();
    },
    onTogglePanel: (panel) => {
      sound.unlock();
      ui?.togglePanel(panel);
    },
    onClosePanels: () => ui?.closePanel(),
    onTouchDetected: () => ui?.setTouchMode(true),
  });

  ui = new UIManager(uiRoot, engine, input, () => {
    sound.muted = !sound.muted;
    return sound.muted;
  });

  window.addEventListener('resize', () => renderer.resize());
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      lastTime = performance.now();
      renderer.resize();
    } else if (ui && !ui.titleVisible) {
      engine.saveNow();
    }
  });
  window.addEventListener('beforeunload', () => {
    if (ui && !ui.titleVisible) engine.saveNow();
  });

  let lastTime = performance.now();
  let errorCooldown = 0;
  const loop = (now: number) => {
    // 始终先调度下一帧，确保任何单帧偶发异常都不会永久杀停游戏主循环
    requestAnimationFrame(loop);

    const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;

    try {
      if (ui && !ui.titleVisible && !ui.activePanel) {
        const move = input.getMoveVector();
        engine.update(dt, move);
        // 按住鼠标左键或移动端长按普攻键时流畅三段连击
        if (input.mouseDown) {
          engine.basicAttack(getAimFromScreen(input.mouseX, input.mouseY));
        } else if (input.touchAttackHeld) {
          engine.basicAttack();
        }
      } else if (ui?.titleVisible) {
        // 标题背景实时流动青云灵谷天气与光影
        engine.atmosphere.update(dt, 'qingyun', false);
      }

      renderer.render(engine, dt, now / 1000);
      if (ui && !ui.titleVisible) {
        ui.syncHud(engine.getSnapshot(), now);
      }
    } catch (err) {
      // 异常自愈：释放地形缓存并重整画布，绝不黑屏卡死
      if (now - errorCooldown > 2500) {
        errorCooldown = now;
        console.error('[山海问道] 运行时已自动恢复:', err);
        renderer.resetCache();
        renderer.resize();
      }
    }
  };

  requestAnimationFrame(loop);
}

bootstrap();
