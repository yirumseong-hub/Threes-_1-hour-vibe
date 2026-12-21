# THREES! (1시간 바이브 코딩)

Vite + TypeScript + Phaser 3.90 로 만든 THREES 클론.

## 규칙 (원작 기준)
- 밀면 각 줄은 **딱 한 칸만** 움직인다 (벽 끝까지 미끄러지지 않음)
- 1+2=3, 그 다음부터 같은 수(3 이상)끼리 합체: 3+3=6, 6+6=12 …
- 새 타일은 **방금 밀린 줄의 반대편 가장자리**에 1개 등장
- 다음 타일은 화면 위 **NEXT**에 미리 공개 (보너스일 땐 후보 최대 3개)
- 덱: 1·2·3 각 4장을 섞은 12장 덱 + 보드 최대값 48 이상이면 1/21 확률로 보너스(6 ~ 최대값/8)
- 점수: 보드 위 타일마다 3^n (3→3, 6→9, 12→27 …) 합계

## 개발
```bash
npm install
npm run dev          # 개발 서버
npm run build        # 배포 빌드 (dist/)
npm run test:rules   # 규칙 단위 테스트
npm run sim          # 밸런스 시뮬레이션 (docs/BALANCE.md)
```
디버그: 주소 뒤에 `?debug` → 숫자키 0~8로 티어별 합체 상황 세팅 후 ←, `B` 보너스 예고, `R` 첫 도달 기록 초기화.

## 연출 티어
| 티어 | 값 | 추가되는 채널 |
|---|---|---|
| T0 | 3 | 스쿼시, 타일 번쩍, 먼지, 작은 링 |
| T1 | 6–12 | 점수 팝, 반짝이, 미세 셰이크 |
| T2 | 24–48 | 히트스톱, 스파크 |
| T3 | 96–192 | 충격파, 화면 플래시, 줌 펀치, 색수차 잔상, 저음 |
| T4 | 384–768 | 빛기둥, 번개, 배경 물듦, 슬로모(첫 달성), 컷인 배너 |
| T5 | 1536+ | 화면 암전 + 십자 히어로 빔 + 갓레이 + 파티클 폭주 + 화음 |

설정 버튼으로 **약하게 / 기본 / 뇌절** 전환 (뇌절은 384부터 히어로 빔). 화면 전체 플래시는 초당 3회 이하·최대 0.2초로 제한, '약하게'에서는 끔. `prefers-reduced-motion` 사용자는 기본값이 '약하게'.

## 에셋 출처
- 파티클: [Kenney Particle Pack](https://kenney.nl/assets/particle-pack) — CC0 (`public/assets/fx`)
- 효과음: [Kenney Interface Sounds](https://kenney.nl/assets/interface-sounds) — CC0 (`public/assets/sfx`) + Web Audio 합성음
- 폰트: Lilita One, Jua — SIL OFL 1.1 (`public/fonts`, Jua는 상용 한글 2350자로 서브셋: `scripts/subset-fonts.py`)
