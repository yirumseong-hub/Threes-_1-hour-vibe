import Phaser from 'phaser';
import { MenuScene } from './scenes/MenuScene';
import { GameScene } from './scenes/GameScene';
import { ScoreRevealScene } from './scenes/ScoreRevealScene';
import { RankingScene } from './scenes/RankingScene';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  width: 540,
  height: 720,
  backgroundColor: '#ede8e0',
  scene: [MenuScene, GameScene, ScoreRevealScene, RankingScene],
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  parent: document.body,
};

new Phaser.Game(config);
