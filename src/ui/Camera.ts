import Phaser from 'phaser';
import { RENDER_SCALE, VIEW_W, VIEW_H } from './Theme';
import { CRTPipeline } from '../fx/Shaders';
import { Settings } from '../utils/SettingsManager';

/**
 * 캔버스는 2배 해상도, 논리 좌표는 540×720 그대로 쓰도록 카메라를 맞춘다.
 * WebGL이면 CRT 후처리를 건다 ('약하게'에서는 주사선·휨을 크게 줄임).
 */
export function setupCamera(scene: Phaser.Scene): void {
  const cam = scene.cameras.main;
  cam.setZoom(RENDER_SCALE);
  cam.centerOn(VIEW_W / 2, VIEW_H / 2);
  if (scene.game.renderer.type === Phaser.WEBGL) {
    cam.setPostPipeline(CRTPipeline);
    const p = cam.getPostPipeline(CRTPipeline);
    const crt = (Array.isArray(p) ? p[0] : p) as CRTPipeline | undefined;
    if (crt) {
      const low = Settings.fxLevel === 'low';
      crt.amount = low ? 0.35 : 1;
      crt.aberr = low ? 0 : 1.6;
    }
  }
}
