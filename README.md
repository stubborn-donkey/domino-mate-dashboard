# 도미노 메이트 플레이 기록 대시보드

게임 [Domino Mate](https://github.com/stubborn-donkey/DominoMate)가 Firebase로 보낸 플레이 기록을 차트로 보고, 기록을 골라 맵과 놓은 도미노를 다시 그려 보는 웹 페이지예요.

- 주소: https://stubborn-donkey.github.io/domino-mate-dashboard/
- 가짜 기록으로 둘러보기: https://stubborn-donkey.github.io/domino-mate-dashboard/#sample

## 어떻게 움직이나

```
게임 ──기록──▶ Firestore(구글의 데이터 창고) ──구글 로그인──▶ 이 페이지
```

페이지 주소는 누구나 열 수 있지만, 기록은 주인 계정으로 로그인해야 읽을 수 있어요. 이걸 정하는 게 Firestore **규칙**이에요. 이 저장소에는 비밀 키가 없고, 넣어서도 안 돼요. `js/data.js` 에 있는 `apiKey` 는 게임에도 들어 있는 공개용 값이에요.

## 처음 한 번 설정하기

1. [Firebase 콘솔 > Authentication](https://console.firebase.google.com/project/domino-mate/authentication/providers)에서 **시작하기**를 누르고 **Google** 로그인을 켜기
2. 같은 화면의 **설정 > 승인된 도메인**에 `stubborn-donkey.github.io` 추가하기
3. 대시보드에서 구글로 로그인하기. 화면에 나온 규칙을 복사해서 [Firestore 규칙](https://console.firebase.google.com/project/domino-mate/firestore/rules)에 붙여 넣고 **게시**하기

## 파일 안내

| 파일 | 하는 일 |
| --- | --- |
| `index.html`, `style.css` | 화면 뼈대와 색 |
| `js/app.js` | 화면 전체. 탭과 버튼을 누르면 할 일 |
| `js/data.js` | 로그인하고 기록 받기 |
| `js/stats.js` | 실패율, 중앙값 같은 숫자 계산 |
| `js/charts.js` | 숫자를 차트로 그리기 |
| `js/errors.js` | 오류 탭 (멈춤, 그래픽 연결 손실, 메모리 오류) |
| `js/copy.js` | 화면이나 기록 하나를 글로 바꿔 복사하기 (Claude에게 붙여 넣는 용도) |
| `js/board.js` | 맵과 도미노 그리기 |
| `js/variant.js` | 압축된 도전 맵 풀기 |
| `js/ui.js` | 화면 조각을 만드는 도우미 |
| `maps/` | 게임 버전별 스테이지 맵 |
| `sample/` | 가짜 기록 |
| `art/`, `fonts/` | 게임에서 가져온 그림과 갈무리 글꼴(SIL OFL 1.1, 자주 쓰는 글자만 추림) |
| `vendor/` | Firebase 공식 도구 13.5.1 을 한 파일로 묶은 것. 고치지 않아요 |

## 게임의 스테이지 맵이 바뀌면

기록에는 판 이름(`pond_3`)만 있어서, 맵을 바꾼 버전마다 맵 파일이 하나씩 있어야 옛 기록도 그때 맵으로 보여요.

1. 게임 저장소 폴더에서 `godot --headless --script <이 폴더>/tools/export_maps.gd -- <저장할 폴더>` 실행
2. 나온 `stages.json` 을 `maps/0.1.<새 버전>.json` 으로 저장
3. `maps/index.json` 목록 맨 뒤에 그 버전 추가

## 내 컴퓨터에서 보기와 검사

```
python3 -m http.server 8000     # http://localhost:8000/#sample 열기
node tests/run.mjs              # 숫자 계산과 맵 풀기 검사
```

숫자의 뜻은 게임 저장소의 [BOARD_TELEMETRY.md](https://github.com/stubborn-donkey/DominoMate/blob/main/firebase/BOARD_TELEMETRY.md)를 따라요.
