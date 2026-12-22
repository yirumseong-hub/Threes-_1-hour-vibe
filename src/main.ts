import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { MenuScene } from './scenes/MenuScene';
import { GameScene } from './scenes/GameScene';
import { ScoreRevealScene } from './scenes/ScoreRevealScene';
import { RankingScene } from './scenes/RankingScene';
import { VIEW_W, VIEW_H, RENDER_SCALE } from './ui/Theme';
import { CRTPipeline } from './fx/Shaders';
import { RankManager } from './utils/RankManager';

RankManager.migrateToRaw();

// 2배 해상도 캔버스에서도 글자가 선명하도록 모든 텍스트를 고해상도로 굽는다
const origText = Phaser.GameObjects.GameObjectFactory.prototype.text;
Phaser.GameObjects.GameObjectFactory.prototype.text = function (this: Phaser.GameObjects.GameObjectFactory, ...args: Parameters<typeof origText>) {
  const t = origText.apply(this, args);
  // Canvas 렌더러에서는 해상도 배율이 글자 크기를 키워버리므로 WebGL에서만 적용
  if (this.scene.sys.game.renderer.type === Phaser.WEBGL) t.setResolution(Math.min(3, (window.devicePixelRatio || 1) * 1.5));
  return t;
};

async function loadFonts(): Promise<void> {
  if (!document.fonts) return;
  const timeout = new Promise<void>(r => setTimeout(r, 2500));
  const load = Promise.all([
    document.fonts.load('24px "Galmuri11"', 'THREES 가나다 0123'),
    document.fonts.load('36px "Galmuri11C"', '0123'),
    document.fonts.load('24px "GalmuriMono"', '0123 가'),
  ]).then(() => undefined).catch(() => undefined);
  await Promise.race([load, timeout]);
}

loadFonts().then(() => {
  document.getElementById('boot')?.remove();
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    width: VIEW_W * RENDER_SCALE,
    height: VIEW_H * RENDER_SCALE,
    backgroundColor: '#0b0718',
    scene: [BootScene, MenuScene, GameScene, ScoreRevealScene, RankingScene],
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    parent: document.body,
    render: { antialias: true, roundPixels: false },
    pipeline: { CRTPipeline } as unknown as Phaser.Types.Core.PipelineConfig,
    input: { activePointers: 2 },
  });
  if (new URLSearchParams(location.search).has('debug')) (window as unknown as Record<string, unknown>).__G = game;
});
