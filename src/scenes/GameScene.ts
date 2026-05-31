import Phaser from 'phaser';
import { Board, Direction } from '../systems/Board';
import { BoardRenderer, BOARD_SIZE } from '../ui/BoardRenderer';
import { NextTileUI } from '../ui/NextTileUI';

export class GameScene extends Phaser.Scene {
  private board!: Board;
  private boardRenderer!: BoardRenderer;
  private nextTileUI!: NextTileUI;

  private isAnimating = false;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: {
    up: Phaser.Input.Keyboard.Key; down: Phaser.Input.Keyboard.Key;
    left: Phaser.Input.Keyboard.Key; right: Phaser.Input.Keyboard.Key;
  };

  private pointerIsDown = false;
  private pointerStartX = 0;
  private pointerStartY = 0;

  constructor() { super('GameScene'); }

  create(): void {
    const { width, height } = this.scale;

    this.board = new Board();

    const bx = (width - BOARD_SIZE) / 2;
    const by = (height - BOARD_SIZE) / 2 + 50;

    this.boardRenderer = new BoardRenderer(this, bx, by);
    this.boardRenderer.drawBackground();
    this.boardRenderer.render(this.board.getGrid());

    this.nextTileUI = new NextTileUI(this, width / 2, by - 100);
    this.nextTileUI.update(this.board.nextTile);

    this.cursors = this.input.keyboard!.createCursorKeys();
    this.wasd = {
      up:    this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      down:  this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      left:  this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      right: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.D),
    };
    this.input.keyboard!.resetKeys();

    this.addBackArrow();

    this.pointerIsDown = false;
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.pointerIsDown = true;
      this.pointerStartX = p.x;
      this.pointerStartY = p.y;
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (!this.pointerIsDown) return;
      this.pointerIsDown = false;
      const dx = p.x - this.pointerStartX;
      const dy = p.y - this.pointerStartY;
      if (Math.abs(dx) < 40 && Math.abs(dy) < 40) return;
      if (Math.abs(dx) > Math.abs(dy)) this.handleMove(dx > 0 ? 'right' : 'left');
      else this.handleMove(dy > 0 ? 'down' : 'up');
    });
    this.input.on('pointercancel', () => { this.pointerIsDown = false; });
  }

  update(): void {
    if (this.isAnimating) return;
    const jd = Phaser.Input.Keyboard.JustDown;
    if      (jd(this.cursors.left!)  || jd(this.wasd.left))  this.handleMove('left');
    else if (jd(this.cursors.right!) || jd(this.wasd.right)) this.handleMove('right');
    else if (jd(this.cursors.up!)    || jd(this.wasd.up))    this.handleMove('up');
    else if (jd(this.cursors.down!)  || jd(this.wasd.down))  this.handleMove('down');
  }

  private addBackArrow(): void {
    const gfx = this.add.graphics().setPosition(32, 32).setDepth(5);
    gfx.fillStyle(0xffffff, 0.88);
    gfx.fillRoundedRect(-22, -22, 44, 44, 11);

    const arrow = this.add.text(32, 32, '←', {
      fontSize: '22px', fontFamily: "'Nunito', Arial, sans-serif",
      color: '#9b8e82', fontStyle: 'bold',
    }).setOrigin(0.5).setDepth(6);

    const zone = this.add.zone(32, 32, 44, 44).setDepth(7).setInteractive({ useHandCursor: true });
    zone.on('pointerdown', () => {
      zone.disableInteractive();
      this.tweens.add({
        targets: [gfx, arrow], scaleX: 0.82, scaleY: 0.82,
        duration: 70, yoyo: true, ease: 'Sine.easeOut',
        onComplete: () => this.scene.start('MenuScene'),
      });
    });
  }

  private handleMove(dir: Direction): void {
    if (this.isAnimating) return;
    this.isAnimating = true;

    const moved = this.board.slide(dir);
    if (moved) {
      // 1단계: 타일 이동 애니메이션
      this.boardRenderer.animateSlide(this.board.getGrid(), () => {
        // 2단계: 이동 완료 후 새 타일 스폰
        this.board.spawnNextTile();
        // 3단계: 스폰 애니메이션 (새 타일만 Back.Out 팝)
        this.boardRenderer.animateSlide(this.board.getGrid(), () => {
          this.isAnimating = false;
          this.nextTileUI.update(this.board.nextTile);

          if (this.board.isGameOver()) {
            this.time.delayedCall(300, () => {
              this.scene.start('ScoreRevealScene', { grid: this.board.getGrid() });
            });
          }
        });
      });
    } else {
      this.isAnimating = false;
    }
  }
}
