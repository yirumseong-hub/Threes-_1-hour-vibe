# THREES 클론 — Claude Code 개발 지시서

## 기술 스택
- Vite + TypeScript + Phaser 3 (latest)
- 단일 HTML 파일로 배포 가능한 구조
- localStorage로 최고점수 저장

---

## 프로젝트 구조

```
src/
  main.ts
  scenes/
    GameScene.ts
    MenuScene.ts
  systems/
    Board.ts
    TileMergeRules.ts
    ScoreManager.ts
  ui/
    BoardRenderer.ts
    NextTileUI.ts
  utils/
    SaveManager.ts
```

---

## 절대 원칙

- 합치기 규칙은 `TileMergeRules.ts` 하나에서만 처리
- `Board.ts`는 순수 상태만 관리 (렌더링 로직 없음)
- 타일 이동은 항상 전체 그리드를 동시에 처리

---

## 핵심 데이터 구조

```ts
interface Tile {
  value: number;
  id: string;        // 애니메이션 추적용 고유 ID
}

type Grid = (Tile | null)[][];  // 4×4

interface GameState {
  grid: Grid;
  nextTile: number;
  score: number;
  highScore: number;
  isGameOver: boolean;
}
```

---

## 합치기 규칙 (`TileMergeRules.ts`)

```ts
canMerge(a: number, b: number): boolean {
  if (a === 1 && b === 2) return true;
  if (a === 2 && b === 1) return true;
  if (a === b && a >= 3) return true;
  return false;
}

mergeResult(a: number, b: number): number {
  return a + b;
}
```

> ⚠️ 1+1, 2+2는 합치기 불가. THREES 핵심 규칙.

---

## 이동 처리 (`Board.ts`)

### 방향별 처리 순서

| 방향  | 처리 순서         |
|-------|------------------|
| LEFT  | 각 행 왼쪽부터   |
| RIGHT | 각 행 오른쪽부터 |
| UP    | 각 열 위쪽부터   |
| DOWN  | 각 열 아래쪽부터 |

### 한 줄 처리 로직

1. 해당 행/열에서 타일 배열 추출
2. 앞에서부터 순회하며 인접 타일과 `canMerge()` 체크
3. 합칠 수 있으면 합치기 — 합쳐진 타일은 그 턴에 재합치 금지 (`merged` 플래그)
4. 나머지 칸은 `null`로 채우기
5. 이동 전후 그리드가 달라진 경우에만 새 타일 추가

### 새 타일 추가 위치 (이동 방향 반대쪽 가장자리)

| 이동 방향 | 새 타일 추가 위치              |
|-----------|-------------------------------|
| LEFT      | 오른쪽 가장자리 빈 칸 중 랜덤 |
| RIGHT     | 왼쪽 가장자리 빈 칸 중 랜덤  |
| UP        | 아래쪽 가장자리 빈 칸 중 랜덤 |
| DOWN      | 위쪽 가장자리 빈 칸 중 랜덤  |

---

## 다음 타일 생성 규칙

- 기본: 1, 2, 3 중 랜덤 (동일 확률)
- 보너스 타일: **미구현 (추후 추가)**

---

## 점수 계산 (`ScoreManager.ts`)

합쳐진 결과 타일이 3 이상일 때 3의 거듭제곱으로 부여:

| 결과 타일 | 점수 |
|-----------|------|
| 3         | 3    |
| 6         | 9    |
| 12        | 27   |
| 24        | 81   |
| 48        | 243  |
| ...       | 3ⁿ   |

> 1, 2는 점수 없음.

---

## UI 구성

- 그리드: 화면 중앙, 4×4
- 타일 크기: 100px × 100px, 간격 10px
- 타일: 흰색 배경 `#FFFFFF`, 테두리 연한 회색 0.5px, 숫자 검정 텍스트
- 빈 칸: 연한 회색 `#E0E0E0`
- 다음 타일 예고: 그리드 상단 중앙 — "NEXT" 레이블 + 흰색 타일 미리보기
- 점수: 우측 상단
- 최고점수: 점수 아래

---

## 애니메이션

| 대상        | 내용                              | 시간  |
|-------------|-----------------------------------|-------|
| 타일 이동   | 슬라이드 (Phaser tween)           | 100ms |
| 타일 합치기 | 스케일 팝 1.0 → 1.2 → 1.0        | 150ms |
| 새 타일 등장 | 페이드인 + 스케일 0.5 → 1.0      | 100ms |
| 게임 오버   | 그리드 페이드 다운 → 결과 화면   | -     |

> ⚠️ 애니메이션 중 입력 무시 — `isAnimating` 플래그로 처리

---

## 입력

- 키보드: 방향키 (←→↑↓) + WASD
- 터치/스와이프: 모바일 대응

---

## 게임 오버 조건

매 이동 후 체크 (두 조건 모두 만족해야 게임 오버):

1. 그리드에 빈 칸이 없음
2. 4방향 모두 이동 시 합치기 가능한 인접 타일이 없음

---

## 구현 단계

단계가 끝날 때마다 확인 후 다음 단계 진행.

---

### PHASE 1 — 핵심 로직 (렌더링 없음)

**파일:** `TileMergeRules.ts`, `Board.ts`, `ScoreManager.ts`

#### 작업 목록

1. **`TileMergeRules.ts`** 구현
   - `canMerge(a, b)` — 합치기 가능 여부
   - `mergeResult(a, b)` — 합친 결과값

2. **`Board.ts`** 구현
   - 4×4 그리드 초기화 (랜덤 위치에 1, 1, 2 배치로 시작)
   - `slide(direction)` — 4방향 슬라이드 처리
     - 한 줄 처리: 타일 추출 → 순회 → 합치기 (`merged` 플래그) → null 패딩
     - 이동 발생 여부 감지 (전후 그리드 비교)
     - 이동 발생 시에만 새 타일 추가 (반대쪽 가장자리)
   - `isGameOver()` — 게임 오버 체크
   - `getEmptyCells()` — 빈 칸 목록

3. **`ScoreManager.ts`** 구현
   - `calcMergeScore(resultValue)` — 합치기 점수 계산
   - 누적 점수 관리

#### 검증

`Board.ts` 완성 후 `console.log`로 4방향 각각 테스트:
- 합치기 발생 케이스
- 합치기 미발생 시 새 타일 추가 안 됨 확인
- `1+2 → 3`, `2+1 → 3`, `3+3 → 6` 정상 동작 확인
- `1+1`, `2+2` 합치기 불가 확인

---

### PHASE 2 — Phaser 프로젝트 셋업 + 기본 렌더링

**파일:** `main.ts`, `GameScene.ts`, `BoardRenderer.ts`

#### 작업 목록

1. **Vite + TypeScript + Phaser 3 (latest)** 프로젝트 생성
   - `npm create vite` 또는 직접 설정
   - `npm install phaser`

2. **`main.ts`** — Phaser 게임 인스턴스 생성
   - 캔버스 크기 설정 (모바일/데스크탑 대응)
   - Scene 등록

3. **`BoardRenderer.ts`** 구현
   - 4×4 그리드 배경 렌더링 (빈 칸 `#E0E0E0`)
   - 타일 렌더링 (흰색 `#FFFFFF`, 숫자 검정)
   - `render(grid)` — 현재 그리드 상태를 받아 전체 재렌더링

4. **`GameScene.ts`** — Board + BoardRenderer 연결
   - `create()` 에서 Board 초기화 + 초기 렌더링
   - 키보드 입력 연결 (방향키 + WASD)
   - `slide()` 호출 → `render()` 갱신

#### 검증

- 화면에 그리드가 보이는지 확인
- 방향키 입력 시 타일이 이동하는지 확인 (애니메이션 없이 즉시 갱신)

---

### PHASE 3 — UI 요소

**파일:** `NextTileUI.ts`, `GameScene.ts` 수정

#### 작업 목록

1. **`NextTileUI.ts`** 구현
   - 그리드 상단 중앙 배치
   - "NEXT" 레이블 + 다음 타일 숫자 표시

2. **`GameScene.ts`** 에 점수 UI 추가
   - 우측 상단: 현재 점수
   - 점수 아래: 최고점수

3. **`SaveManager.ts`** 구현
   - `loadHighScore()` / `saveHighScore(score)` — localStorage 연동

#### 검증

- NEXT 타일 표시 정상 동작 확인
- 합치기 발생 시 점수 증가 확인
- 새로고침 후 최고점수 유지 확인

---

### PHASE 4 — 애니메이션

**파일:** `BoardRenderer.ts` 수정, `GameScene.ts` 수정

#### 작업 목록

1. **타일 이동 애니메이션** (100ms 슬라이드)
   - Phaser Tween으로 각 타일 오브젝트를 목표 위치로 이동
   - `isAnimating` 플래그 ON → 모든 애니메이션 완료 후 OFF

2. **타일 합치기 애니메이션** (150ms 스케일 팝)
   - 합쳐진 타일: 1.0 → 1.2 → 1.0 스케일 트윈

3. **새 타일 등장 애니메이션** (100ms 페이드인 + 스케일)
   - alpha 0 → 1, scale 0.5 → 1.0

4. **입력 차단**
   - 애니메이션 진행 중 `isAnimating === true` 이면 입력 무시

#### 검증

- 이동/합치기/등장 애니메이션 자연스러운지 확인
- 빠른 연속 입력 시 꼬임 없는지 확인

---

### PHASE 5 — 게임 오버 + 메뉴

**파일:** `MenuScene.ts`, `GameScene.ts` 수정

#### 작업 목록

1. **게임 오버 처리** (`GameScene.ts`)
   - 매 이동 후 `isGameOver()` 체크
   - 게임 오버 시: 그리드 페이드 다운 → 결과 화면 표시
   - 결과 화면: 최종 점수 + 최고점수 + "다시 시작" 버튼

2. **`MenuScene.ts`** 구현
   - 타이틀 + 최고점수 표시
   - "게임 시작" 버튼 → `GameScene`으로 전환

3. **터치/스와이프 입력** 추가
   - `pointerdown` / `pointerup` 이벤트로 스와이프 방향 감지
   - 최소 스와이프 거리 임계값 설정

#### 검증

- 게임 오버 조건 정상 동작 확인
- 재시작 시 그리드 초기화 확인
- 모바일 스와이프 동작 확인

---

## 단계별 완료 체크리스트

- [ ] PHASE 1 — 핵심 로직 (`console.log` 테스트 통과)
- [ ] PHASE 2 — 기본 렌더링 + 입력 동작
- [ ] PHASE 3 — UI 요소 + 점수 저장
- [ ] PHASE 4 — 애니메이션
- [ ] PHASE 5 — 게임 오버 + 메뉴 + 모바일

---

## 미구현 (추후)

- 보너스 타일 시스템 (최고 타일값 기반 고값 타일 등장)
