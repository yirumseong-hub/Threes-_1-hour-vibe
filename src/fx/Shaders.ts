import Phaser from 'phaser';

// ── 소용돌이 물감 배경 (카지노 조명 아래 번지는 잉크 느낌) ──────────────
// 픽셀화 + 색 띠(포스터라이즈)로 픽셀 아트 톤에 맞춘다.
const SWIRL_FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform float time;
uniform vec2 resolution;
uniform float uSpin;
uniform float uPix;
uniform float uBands;
uniform vec3 uC1;
uniform vec3 uC2;
uniform vec3 uC3;
varying vec2 fragCoord;

void main() {
  vec2 px = floor(fragCoord / uPix) * uPix + uPix * 0.5;
  vec2 uv = (px - 0.5 * resolution) / length(resolution);
  float t = time * uSpin;
  float r = length(uv);
  float ang = atan(uv.y, uv.x) + t * 0.12 - r * (5.0 + 1.5 * sin(t * 0.07));
  vec2 p = vec2(cos(ang), sin(ang)) * r * 6.0;
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    p += vec2(sin(p.y * 1.15 + t * 0.23 + fi), cos(p.x * 1.05 - t * 0.19 - fi)) * 0.55;
  }
  float a = sin(p.x + p.y) * 0.5 + 0.5;
  float b = sin(length(p) * 1.6 - t * 0.35) * 0.5 + 0.5;
  vec3 col = mix(uC3, uC1, smoothstep(0.25, 0.85, a));
  col = mix(col, uC2, smoothstep(0.4, 1.0, b) * 0.85);
  col = floor(col * uBands + 0.5) / uBands;
  gl_FragColor = vec4(col, 1.0);
}`;

export type Vec3 = { x: number; y: number; z: number };
export function vec3(c: number): Vec3 {
  return { x: ((c >> 16) & 255) / 255, y: ((c >> 8) & 255) / 255, z: (c & 255) / 255 };
}

export function swirlShader(c1: number, c2: number, c3: number): Phaser.Display.BaseShader {
  return new Phaser.Display.BaseShader('swirl', SWIRL_FRAG, undefined, {
    uSpin: { type: '1f', value: 1 },
    uPix: { type: '1f', value: 6 },
    uBands: { type: '1f', value: 9 },
    uC1: { type: '3f', value: vec3(c1) },
    uC2: { type: '3f', value: vec3(c2) },
    uC3: { type: '3f', value: vec3(c3) },
  });
}

// ── CRT 후처리: 살짝 휜 화면, 주사선, 비네트, 색수차 ────────────────────
const CRT_FRAG = `
#define SHADER_NAME CRT_FS
precision mediump float;
uniform sampler2D uMainSampler;
uniform vec2 uRes;
uniform float uAmt;
uniform float uAberr;
varying vec2 outTexCoord;

vec2 curve(vec2 uv) {
  uv = uv * 2.0 - 1.0;
  vec2 o = abs(uv.yx) / vec2(7.0, 5.5);
  uv = uv + uv * o * o * uAmt;
  return uv * 0.5 + 0.5;
}

void main() {
  vec2 uv = curve(outTexCoord);
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  vec2 d = outTexCoord - 0.5;
  float ab = (uAberr / uRes.x) * (0.4 + length(d) * 1.6);
  vec4 c = texture2D(uMainSampler, uv);
  c.r = texture2D(uMainSampler, uv + vec2(ab, 0.0)).r;
  c.b = texture2D(uMainSampler, uv - vec2(ab, 0.0)).b;
  float scan = 0.5 + 0.5 * sin(uv.y * uRes.y * 3.14159265 / 3.0);
  c.rgb *= 1.0 - 0.13 * uAmt * scan;
  float vig = smoothstep(0.85, 0.3, length(d * vec2(1.0, 0.9)) * 1.15);
  c.rgb *= mix(1.0, 0.55 + 0.45 * vig, uAmt);
  c.rgb = mix(c.rgb, c.rgb * c.rgb * 1.25 + c.rgb * 0.1, 0.18 * uAmt);
  gl_FragColor = c;
}`;

export class CRTPipeline extends Phaser.Renderer.WebGL.Pipelines.PostFXPipeline {
  amount = 1;
  aberr = 1.5;
  private kick = 0;
  constructor(game: Phaser.Game) {
    super({ game, name: 'CRTPipeline', fragShader: CRT_FRAG });
  }
  /** 큰 합체: 색수차가 순간 벌어졌다가 돌아온다 */
  punch(px: number): void { this.kick = Math.max(this.kick, px); }
  onPreRender(): void {
    this.kick *= 0.88;
    this.set1f('uAmt', this.amount);
    this.set1f('uAberr', this.aberr + this.kick);
    this.set2f('uRes', this.renderer.width, this.renderer.height);
  }
}
