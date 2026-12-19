(function (root) {
    'use strict';
    const TD = (root.TD = root.TD || {});

    function bootstrap() {
        const canvas = document.getElementById('game-canvas');
        if (!canvas) return;

        const engine = new TD.GameEngine();
        const effects = new TD.EffectsManager();
        const sound = new TD.SoundEngine();
        const renderer = new TD.Renderer(canvas, effects);

        effects.bindEngine(engine);
        sound.bindEngine(engine);

        const ui = new TD.UIController(engine, renderer, sound);
        const input = new TD.InputController(canvas, engine, ui);

        // 暴露唯一调试句柄（干净可观测）
        TD.app = { engine, effects, sound, renderer, ui, input };

        // 初始预烘焙默认地图背景供主菜单下方隐约展示
        const defaultMap = TD.MAPS.meadow;
        const previewPaths = defaultMap.paths.map((pts) => new TD.SmoothPath(pts, defaultMap.cornerRadius));
        renderer.prepareMap(defaultMap, previewPaths);

        let lastTs = performance.now();
        function frame(ts) {
            const rawDt = Math.min(0.08, Math.max(0, (ts - lastTs) / 1000));
            lastTs = ts;

            engine.step(rawDt);

            const visualDt = engine.paused ? 0 : rawDt * Math.min(engine.gameSpeed, 2);
            effects.update(visualDt);
            renderer.render(engine, ui.state, rawDt);
            ui.updateFrame();

            root.requestAnimationFrame(frame);
        }
        root.requestAnimationFrame(frame);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bootstrap);
    } else {
        bootstrap();
    }
})(typeof globalThis !== 'undefined' ? globalThis : window);
