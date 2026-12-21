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
디버그: 주소 뒤에 `?debug` → 숫자키 0~8로 합체 상황 세팅(3, 6, 12, 24, 48, 96, 192, 384, 768) 후 ←, `B` 보너스 예고, `R` 첫 도달 기록 초기화.

## 아트 디렉션: CRT 픽셀 카지노
- 소용돌이 물감 배경 셰이더 + CRT 후처리(주사선·화면 휨·색수차), 장면마다 다른 배경 색
- 모든 판·버튼·카드는 코드로 찍는 픽셀 아트(1칸 = 3px, NEAREST 확대)
- 카드형 타일(모서리 무늬 ♠♥♦♣), 48부터 금박, 192부터 홀로그램
- 버튼: 카지노 칩(PLAY·다시·메뉴), 티켓(RANKING), 키캡(상단 바)
- 전구 테두리(마키) 간판과 게임판, 점수는 슬롯머신 LED 표시창, 랭킹은 프린터에서 뽑혀 나오는 영수증

## 연출 티어
| 티어 | 값 | 추가되는 채널 |
|---|---|---|
| T0 | 3 | 스쿼시, 카드 번쩍, 픽셀 먼지, 작은 링 |
| T1 | 6 | 점수 팝, 반짝이, 미세 셰이크 |
| T2 | 12 | 히트스톱, 스파크 |
| T3 | 24 | 충격파, 화면 플래시, 줌 펀치, 색수차 펀치, 전구 질주 |
| T4 | 48–96 | 뇌절 입문: 빛기둥, 번개, 동전 분수, 배경 소용돌이 가속, 무지개 전구, 슬로모·컷인(판마다 첫 달성) |
| T5 | 192+ | 풀 뇌절: 화면 암전 + 십자 히어로 빔 + 갓레이 + 동전 비 + 화음 |

설정 버튼으로 **약하게 / 기본 / 뇌절** 전환 (뇌절은 48부터 히어로 빔). 화면 전체 플래시는 초당 3회 이하·최대 0.2초로 제한, '약하게'에서는 플래시를 끄고 CRT 효과도 약하게. `prefers-reduced-motion` 사용자는 기본값이 '약하게'.

## 에셋 출처
- 파티클: [Kenney Particle Pack](https://kenney.nl/assets/particle-pack) — CC0 (`public/assets/fx`)
- 효과음: [Kenney Interface Sounds](https://kenney.nl/assets/interface-sounds) — CC0 (`public/assets/sfx`) + Web Audio 합성음
- 폰트: [Galmuri](https://github.com/quiple/galmuri) (Galmuri11 Bold·Condensed, GalmuriMono11) — SIL OFL 1.1 (`public/fonts`, 상용 한글 2350자 + 게임 문자열로 서브셋: `scripts/subset-fonts.py`)
- 배경·CRT 셰이더, 픽셀 아트 UI는 이 저장소에서 직접 작성
