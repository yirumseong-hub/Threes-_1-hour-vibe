import Phaser from 'phaser';
import { RENDER_SCALE, VIEW_W, VIEW_H } from './Theme';

/** 캔버스는 2배 해상도, 논리 좌표는 540×720 그대로 쓰도록 카메라를 맞춘다 */
export function setupCamera(scene: Phaser.Scene): void {
  const cam = scene.cameras.main;
  cam.setZoom(RENDER_SCALE);
  cam.centerOn(VIEW_W / 2, VIEW_H / 2);
}
