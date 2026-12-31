# 사장컴퍼니 온라인 사옥 설계서 (작업자용)

팬이 만드는 비공식 사이트. 사원이 자기 캐릭터(기본 캐릭터 꾸미기 또는 동작별 그림)로 3D 사옥을 돌아다니며
접속한 다른 사원을 실시간으로 만난다. 명함을 교환하고, 출입증·근무일지·사옥 사진을 이미지로 뽑아 X(트위터)에 올린다.

Cloudflare Workers 무료 플랜 + 정적 자산 + SQLite Durable Object **하나**(`Office`, 이름 `hq`). 빌드 단계와 서버 의존성 없음.
양쪽이 함께 쓰는 상수는 `public/js/shared.js`에 있다(서버는 `../public/js/shared.js`로 import).

## 파일
- 서버: `src/worker.js`(경로 나누기), `src/office.js`(전부), `wrangler.jsonc`, `test/smoke.mjs`(`npm test`, 3분쯤. 8799 포트가 차 있으면 `SMOKE_PORT`), `test/load.mjs`(`npm run load`, 부하 재기, 6분쯤), `test/dev.mjs`(두 시험이 쓰는 로컬 서버)
- 관리자 화면: `public/admin.html`
- 화면: 나머지 `public/`
- 시크릿: `ADMIN_KEY`(없으면 관리자 기능 전체 503), `STAFF_CODE`(없으면 코드 없이 정식 사원 가입). 로컬은 `.dev.vars`

## 프로필
`{id, name, handle, dept, gen, rank, motto, no, look, things, sp}`
- `id` 랜덤 10자. `rank` `'staff'` | `'trainee'`(예비사원, 1F만). `handle` '@' 뺀 X 아이디, 대소문자 무시하고 중복 불가, 빈 값 허용.
- `look` 기본 캐릭터 꾸미기 값. 평평한 객체, 키 `[a-zA-Z]{1,12}` 최대 24개, 값은 0~99 정수 또는 `#rrggbb`. 없으면 `{}`.
- `no` 사번. `NO_RE`에 맞고 `LIMITS.no`자 이하이거나 `''`. 대문자로 바꿔 저장한다. 겹쳐도 된다.
- `things` 올린 물건 설명 `{thing1:{n:이름, k:'thing'|'drink'|'food'}, …}`. `THINGS` 키만. 이름이 비면 `물건`. 가려졌거나 차단이면 `{}`.
  그림보다 먼저 저장해도 되지만, `sp`에 그 자리의 그림이 있어야 들 수 있다.
- `sp` 올린 그림 `{상태: 버전}`. 예 `{idle:1, photo:1, thing1:2}`. 상태는 `SPRITES`(동작), `PAPERS`(증명사진, 사원증), `THINGS`(물건) 키만. 가려졌거나 차단이면 `{}`.
  버전은 올릴 때마다 늘고, 지웠다 다시 올려도 이어진다.
- 토큰은 랜덤 32바이트 hex. DB에는 SHA-256만 저장한다.
- 문자열은 제어문자와 글자 방향 문자를 지우고 `LIMITS` 글자 수로 자른다.

## HTTP
응답은 JSON. 실패는 4xx/5xx + `{error:'코드', message:'사용자에게 보일 한국어 한 문장'}`.
인증은 `Authorization: Bearer <token>`.

| 요청 | 내용 |
|---|---|
| `GET /api/config` | `{needCode, online}` |
| `POST /api/join` | multipart: name, handle, dept, gen, rank, motto, code, no(선택), look, things(JSON 문자열, 선택) → `{token, profile}`. IP당 시간당 20회(틀린 코드 포함) |
| `GET /api/me` | `{profile}` |
| `PUT /api/me` | join과 같은 필드, 전부 선택 → `{profile}`, 접속자에게 방송. 분당 30회 |
| `DELETE /api/me` | 퇴사. 그림, 공유, 기록까지 모두 삭제 |
| `PUT /api/sprite/:state` | 본문이 그림(png/webp/jpeg, `LIMITS.spriteBytes` 이하) → `{profile}`, 방송. 삭제와 합쳐 분당 40회. 동작, 서류, 물건 모두 같은 규칙 |
| `DELETE /api/sprite/:state` | `{profile}`, 방송. 없는 그림이어도 200 |
| `GET /api/sprite/:id/:state?v=N` | 그림. `v`가 현재 버전이면 7일 캐시, 아니면 no-cache. 가려졌거나 없으면 404 |
| `GET /api/pack/:id?v=<packKey(sp)>` | 걷는 데 쓰는 그림(`SPRITES`)을 한 번에. `application/octet-stream` = 4바이트 LE 길이 + JSON 머리 `[[상태, mime, 길이], …]`(`SPRITES` 순서) + 그림들. `v`가 맞으면 7일 캐시, 아니면 no-cache. 가려졌거나 차단됐거나 그림이 없으면 404 |
| `POST /api/report` | `{id, reason, board}`. 같은 사람은 1건. `board`(화이트보드 id)가 있으면 사유 앞에 어느 판인지 적고, 이미 신고한 사원이면 앞의 사유 뒤에 붙인다. 서로 다른 3명이면 자동 가림(`sp:{}`, `things:{}`로 방송). 분당 10회 |
| `POST /api/share?kind=pass\|log\|photo` | 본문 image/jpeg 또는 png(`LIMITS.shareBytes` 이하) → `{url:'/s/<sid>'}`. 사람당 최근 10개 보관, 분당 20회 |
| `GET /s/:sid` | 트위터 카드가 있는 HTML. 제목 "○○ 님의 출입증 / 근무일지 / 사옥 사진" |
| `GET /api/share/:sid.jpg` | 공유 그림 |

- 그림 형식은 `content-type`이 아니라 매직 바이트로 정한다(공유는 둘이 같아야 한다). 그림 응답에는 nosniff와 `default-src 'none'` CSP를 붙인다.
- 자동 가림은 신고한 사람 수가 아니라 서로 다른 IP 수로 센다(IP는 소금을 섞은 해시만 저장). `STAFF_CODE`가 있으면 정식 사원의 신고만 센다. 차단된 사람의 신고는 세지 않는다. 세지 않은 신고도 관리자 화면에는 보인다.
- 물건 그림을 바꾸거나 지우면, 또 주인이 가려지거나 차단되거나 퇴사하면 그 그림으로 된 물건이 바닥과 모두의 손에서 사라진다(`gone`, `hold` 방송). 퇴사하면 그 사람이 내려놓은 것도 지운다.
- 그림 올리기와 지우기는 한 사람 하루 400회까지.
- 그림이 가려진 사람이 새로 올린 그림도 관리자가 복구할 때까지 보이지 않는다.
- 저장소가 900MB를 넘으면(무료 플랜은 객체 하나에 1GB) 그림과 공유를 받지 않는다(507 `storage`).
- 오류 코드: bad_request, name, handle, handle_taken, dept, gen, rank, look, no, things, code, image, too_large, storage, rate, budget, auth, banned, not_found, admin_off, admin_key, origin, full, server

### 관리자 (헤더 `x-admin-key`, 틀린 시도는 IP당 분당 10회)
- `GET /api/admin/list?filter=reported|all` → `{users:[{...프로필, sprites:[상태…], hidden, banned, reports:[{reason, at}], created}]}`. `sprites`와 `things`는 가려져도 전부.
- `GET /api/admin/sprite/:id/:state` 가려져도 보인다. `GET /api/admin/notes` → `{list}`
- `GET /api/admin/usage` → `{online, written, read, stored}` 오늘(UTC) 쓰고 읽은 행 수와 저장소 바이트
- `POST /api/admin/action {id, action}` restore(신고 초기화, 가림·차단 해제) | hide | ban(접속 끊기, 같은 handle 재가입 금지) | delete
- `GET /api/admin/boards` → `{boards:[{id, f, name, W, who:[[사원 id, 이름]…], l:[선…]}]}` 그림이 있는 화이트보드만. 선은 아래 `wb` 와 같다
- `POST /api/admin/clear-board {id}` 한 판 비우기, `id`가 없으면 전부. `POST /api/admin/strip-board {user, id}` 한 사원의 그림만 빼기
- `POST /api/admin/delete-note {id}`

## WebSocket `/ws`
같은 출처만. 한 메시지 = JSON 하나, 4KB까지. 문자열 `ping`에는 `pong` 자동응답. 모르는 메시지와 깨진 JSON은 무시.
첫 메시지는 `hello`이고 10초(붐비면 20초) 안에 없으면 끊는다. 최대 500명, 넘으면 `error` `full` 뒤 끊는다.

좌표: `x`,`y` 0~8000 정수(cm). `z` 높이 -400~800 정수(cm, 없으면 0). `h` 방향 0~359 정수(벗어나면 360으로 나눈 나머지, 없으면 이전 값).

물건 값 `i`: `ITEM` 키 문자열, 올린 물건이면 `{o:주인 id, s:'thing1', v:그림 버전, n:이름, k:종류}`, 빈손이면 null. 화면은 `itemOf(i)`로 읽는다.
`u`는 남은 횟수: 들 때 `USES[종류]`(마실 것 4, 먹을 것 3), 나머지는 0.

### 클라 → 서버
| 메시지 | 내용 | 제한 |
|---|---|---|
| `{t:'hello', token, f, x, y, z, h, b}` | z, h 선택. 못 가는 층이면 1F. `b:1`이면 여러 메시지를 배열 하나로 받는다(아래) | 분당 20회 |
| `{t:'move', x, y, z, h, a}` | `a`는 `MOVES` 키(숫자 0~3), 틀리면 0. 1~3이면 자세가 풀린다. 화면은 방향이나 속도가 바뀔 때와 걷는 동안 0.45초마다만 보낸다 | 12/초 |
| `{t:'pose', a, s}` | `POSES` 키 또는 null. `s`는 앉은 의자 번호(0~299, 선택). 같은 층에서 남이 앉은 의자면 `error` `seat`이고 자세는 그대로다. 앉은 채 표정을 바꿀 때도 `s`를 같이 보내야 자리가 유지된다 | 4/초 |
| `{t:'lift', c, f}` | 엘리베이터 c호기(0, 1)에서 f층 버튼. 못 가는 층이면 무시 | 3/초 |
| `{t:'floor', f, x, y, z, h}` | 층 이동. 자세는 풀린다. 못 가는 층이면 `error` `floor` | 5/초 |
| `{t:'chat', m}` | | 5/10초, 넘으면 `error` `chat_rate` 1회 |
| `{t:'emote', e}` | `EMOTES` 키 | 3/초 |
| `{t:'hold', i}` | `ITEM` 키, 내 물건 `'thing1'`~`'thing4'`(서버가 객체로 바꾼다. 그림이 없거나 가려졌으면 무시), null. 들고 있던 것은 없어진다 | 5/초 |
| `{t:'use'}` | 한 모금, 한 입. `u`가 0이 되면 `LEFTOVER[종류]`를 들게 된다 | 5/초 |
| `{t:'drop', x, y, z, h}` | 내려놓기. 서버가 아는 내 위치에서 3m(평면)와 높이 3m 이내. z, h 없으면 내 값. 멀면 무시 | 5/초, 분당 20, 하루 200 |
| `{t:'pick', d}` | 물건 번호. 같은 층, 3m 이내, 빈손일 때만. 먼저 온 사람만 | 5/초 |
| `{t:'offer', to, kind:'card'\|'item'}` | 건네기 제안. 같은 층 사람에게만. item은 든 것이 있어야 한다. 새로 하면 앞의 것은 취소 | 4/5초 |
| `{t:'answer', from, kind, ok}` | 제안에 답하기. `ok`는 true만 수락 | 5/초 |
| `{t:'do', k, n}` | 물건 다루기 연출. `k` `[a-z]{1,10}`, `n` 0~999 정수(없으면 0) | 5/초 |
| `{t:'cheer', to, k:'toast'\|'five'}` | 건배, 하이파이브. 같은 층, 4m 이내 | 2/초 |
| `{t:'sw', n, on}` | 지금 층의 전등 스위치. n 0~39, on 0\|1 | 3/초 |
| `{t:'notes'}` | 3F 기록 목록(최근 100개) | 3/10초 |
| `{t:'note', m}` | 3F에서만 | 30초에 1개, 넘으면 `error` `note_rate` |
| `{t:'wb'}` | 지금 층 화이트보드들의 그림을 달라. 층을 옮기거나 다시 이어질 때마다 보낸다 | 4/10초 |
| `{t:'wbat', b}` | 화이트보드 `b` 앞에 서서 펜을 쥔다. null이면 물러난다. 4m 안이어야 하고, 가려진 사원은 안 된다 | 5/초 |
| `{t:'wbs', n, b, c, w, p}` | 새 선. `n`은 화면이 붙인 번호, `c` 잉크 0~4와 지우개 5, `w` 굵기 0~4, `p` `[x, y, dx, dy, …]` 정수 160개까지. 좌표는 0~`BOARDS[b].W` × 0~1200이고 넘치면 가장자리로 당긴다 | 40/3초, 새 선은 분당 240 |
| `{t:'wbs', n, p}` | 긋던 선 잇기. 여기서도 첫 점은 절대 좌표라 앞의 묶음이 빠져도 어긋나지 않는다. 선 하나는 숫자 1600개까지 | 위와 함께 |
| `{t:'wbu'}` | 내가 이 판에 마지막으로 그은 선 하나를 뺀다 | 6/초 |
| `{t:'wbw'}` | 이 판을 전부 지우자. 내 그림뿐이면 바로, 남의 그림이 있으면 옆 사원에게 묻는다 | 3/10초 |
| `{t:'wby', from, b, ok}` | `from`의 전부 지우자는 말에 답한다. 먼저 온 답 하나로 끝난다 | 5/5초 |
| `{t:'board'}` `{t:'draw', c, w, p}` | 예전 화면용(2F 크리에이티브팀 판만, 1000×600). 새 화면은 쓰지 않는다 | 3/10초, 15/초 |

넘친 메시지는 조용히 버린다. 종류와 상관없이 5초에 250개, 하루 15만 개를 넘으면 `error` `rate` 뒤 끊는다. 인증 전 접속은 IP당 10개까지.

### 서버 → 클라
- `hello`에 `b:1`을 보낸 화면은 한 프레임에 메시지 하나(객체) 또는 여러 개(배열)를 받는다. 배열이면 순서대로 처리한다. 방송은 120ms 동안 모으고, 나에게만 오는 것은 모아 둔 방송과 함께 바로 온다. `b`가 없으면 늘 하나씩 바로 온다. 서버가 쓰는 CPU는 거의 보내는 횟수에 달려 있어서, `b` 없이 400명이 한 층에 모이면 서버가 멈춘다.
- `{t:'welcome', id, me, people:[사람…], drops:[d…], off:{층:[n…]}}` 본인 제외. `drops`는 모든 층의 내려놓은 물건, `off`는 꺼진 스위치(없는 층은 모두 켜짐)
- 사람 = `{...프로필, f, x, y, z, h, a, i, u}`. **여기와 `floor`의 `a`는 자세(`POSES` 키 또는 null), `moves`의 `a`는 움직임(0~3)이다.**
- `{t:'join', p:사람}` `{t:'leave', id}` `{t:'floor', id, f, x, y, z, h, a}`
- `{t:'moves', l:[[id, x, y, z, h, a], …]}` 층마다 120ms 동안 움직인 사람만, 사람마다 마지막 값. 본인 것도 들어 있으니 화면이 건너뛴다. (예전 `move` 방송은 없앴다)
- `{t:'pose', id, a}` `{t:'lift', id, c, f}`
- 앉은 사람은 위치 정보(`place`)와 `pose`에 `s`(의자 번호)가 붙는다
- `{t:'chat', id, m}` `{t:'emote', id, e}` `{t:'hold', id, i, u}` `{t:'use', id, u}`
- `{t:'put', d}` d = `{id:번호, f, x, y, z, h, i, u, by:내려놓은 사람 id, at}`. `{t:'gone', d:번호, id}` `id`는 집은 사람, 그냥 사라졌으면 없다.
- `{t:'offer', from, kind, i}` card면 `i`는 null. `{t:'refused', id:거절한 사람, kind}` `{t:'gave', from, to, kind, i}`
- `{t:'give', from, kind:'card', p:보낸 사람 프로필}` `{t:'do', id, k, n}` `{t:'cheer', id, to, k}` `{t:'sw', f, n, on}`
- `{t:'notes', list:[{id, name, dept, gen, m, at}]}` `{t:'note', n}`
- `{t:'wb', b, who:[[사원 id, 이름]…], l:[[s, who의 자리, c, w, 때, …p]]}` 판마다 하나. `s`는 서버가 붙인 선 번호, 때는 1시간 단위 시각
- `{t:'wbs', b, s, id, c, w, p}` 새 선, `{t:'wbs', b, s, p}` 이어진 만큼. 그은 사람에게는 `{t:'wbk', b, n, s}`(받았다) 또는 `{t:'wbx', n}`(거절. 화면은 그 선을 지우고 `wb`를 다시 부른다)
- `{t:'wbd', b, s:[번호…], old}` 빠진 선. `old`는 자리가 모자라 덜어 냈다는 뜻. `{t:'wbc', b, id, by}` 판을 비움(`id` 지우자고 한 사원, `by` 좋다고 한 사원)
- `{t:'wbat', id, b}` 펜을 쥐거나 놓음. 본인에게 `b:null`이 오면 그리는 화면을 닫는다(`no`: far 멀다, hidden 가려졌다). 이미 쥐고 있는 사람은 위치 정보(`place`)에 `d`(판)가 붙는다
- `{t:'wbq', b, id}` 전부 지워도 되는지 묻기(물어본 사람에게는 `n`명에게 물었다고), `{t:'wbn', b, id, by}` 그대로 두기
- `{t:'profile', p}` `{t:'error', code, message}` `{t:'kick', message}`

방송 범위
- moves: 본인 포함 같은 층
- pose, lift, chat, emote, do: 같은 층의 다른 사람
- use, cheer: 본인 포함 같은 층
- wbs, wbat: 같은 층의 다른 사람. wbd, wbc, wbn: 본인 포함 같은 층. wbq: 같은 층에서 판 12m 안에 있거나 그 판에 그린 사원
- floor: 다른 사람 전원. 옮긴 사람은 새 층에 있던 사람마다 `floor` 하나씩을 받아 위치와 자세를 맞춘다.
- join, leave: 다른 사람 전원
- hold, put, gone, sw, note, profile: 본인 포함 전원
- offer, give: 받는 사람. refused: 준 사람. gave: 둘 다

규칙
- `move`의 `a`가 1~3이면 서버가 자세와 의자를 비우고, 취한 자세가 있었으면 `pose {id, a:null}`을 따로 보낸다. 묶음에는 마지막 값만 남아 걸었다 멈춘 것을 못 볼 수 있기 때문이다.
- 층을 옮기거나 나간 사람의 아직 안 보낸 움직임은 버린다. `floor`나 `leave` 뒤에 앞 층의 위치가 오지 않는다. 자세를 바꾸면 그 앞의 움직임부터 보낸다.
- 의자는 먼저 앉은 한 사람만. 일어나거나, 걷거나, 층을 옮기거나, 나가거나, 다시 접속하면 빈다. 지정석은 없다.
- 예비사원으로 바뀐 사람이 다른 층에 있으면 1F로 옮기고 본인 포함 전원에게 `floor`를 보낸다.
- 같은 사람이 다시 접속하면 앞 접속에 `kick`을 보내고 끊는다. 이때 `leave`는 방송하지 않는다.
- 다시 접속하면 빈손이다. 화면은 `welcome` 때 손을 비우고, 기본 물건이나 내 물건이면 `hold`를 다시 보내면 된다. 남이 준 물건은 되살릴 수 없다.
- 손에 든 것은 `setHand()`로만 바꾼다. 물건이 바뀌면(내려놓기, 다시 들기, 다 마심, 주기) 걸어 둔 물건 제안도 취소되므로 물건이 둘로 늘지 않는다.
- 제안은 `OFFER_MS` 동안 유효하고, 준 사람이 층을 옮기거나 나가거나 다시 접속하면 취소된다. 끝난 제안을 수락하면 `error` `offer`, 거절은 무시. 받는 사람 손이 차 있으면 `error` `hand`이고 제안은 남아 있어 손을 비우고 다시 받을 수 있다.
- 내려놓은 물건은 `DROPS`를 따른다: 내 것 5개, 한 층 40개를 넘으면 오래된 것부터, 30분이 지난 것은 누가 들어오거나 내려놓을 때 지운다. 이것 때문에 서버를 깨우지 않는다.
- 전등 상태는 메모리에만 있어 서버가 잠들면 모두 켜진 것으로 돌아간다. 화면과 어긋날 수 있어 값이 그대로인 `sw`도 방송한다.
- 화이트보드의 목록과 자리는 도면(`world/layout.js`에서 `id`가 붙은 `whiteboardStand`)에서 나오고, 규칙은 서버와 화면이 `boardcore.js`를 함께 쓴다.
- 지우개는 그은 사원 자신의 선만 지운다. 선의 하나로 저장하므로 되돌리면 지운 것이 돌아온다.
- 전부 지우기: 남의 그림이 있으면 묻고 20초 안에 한 명이 좋다고 해야 한다. 물을 사람이 없으면 남의 그림이 모두 24시간 지났을 때만 된다.
- 한 판은 숫자 2만 개, 선 800개까지. 넘으면 가장 많이 그린 사원의 가장 오래된 선부터 뺀다.
- 4m 넘게 걸어 나가거나 층을 옮기면 펜을 놓는다. 가려지거나 차단되거나 나간(퇴사) 사원의 선은 모두 빠진다.
- 문의 상태는 서버가 모른다.

## 저장
- 접속 상태(id, 층, 위치, 방향, 자세, 의자, 든 물건과 남은 횟수, 걸어 둔 건네기)는 `serializeAttachment`에 두어 잠들었다 깨도 남는다. 깨어 있는 동안은 메모리 사본(`online`)을 읽는다. 고칠 때는 `save()`를 쓴다.
  그리고 있는 판(`d`)과 물어본 전부 지우기(`w`)도 여기에 있다.
  위치만은 `dirty`에 표시해 두고 5초마다 적는다. 속도 제한 횟수는 메모리에만 둔다.
- 타이머는 둘뿐이고 보낼 것이나 적을 것이 있을 때만 건다: 120ms(`tickLater`, 움직임과 방송 묶음), 5초(`tidyLater`, 위치, 화이트보드, 쓴 행 수). 타이머가 있는 동안은 잠들지 않으므로 잃는 것이 없고, 갑자기 꺼지면 마지막 5초를 잃는다.
- 나머지는 SQLite. 그림은 `sprites(user_id, state, ver, mime, img)`에 있고, 지우면 `img`만 NULL로 바꿔 버전을 잇는다.
  프로필의 `sp`는 `users.sp`에 적어 둔 사본이며 `refreshSprites()`만 고친다.
- 프로필, 내려놓은 물건, 기록, 화이트보드는 처음 쓸 때 읽어 메모리에 둔다. `users`를 고친 다음에는 반드시 `publishProfile()`을 부른다.
- 화이트보드는 판마다 `boards` 한 행이다. 바뀐 판만 5초에 한 번 통째로 다시 쓴다(가득 차면 70KB쯤). 판이 하나이던 때의 `board`, `strokes` 표는 켜질 때 크리에이티브팀 판으로 옮기고 지운다. 내려놓은 물건은 `drops`에 한 행씩 쓰고 번호는 다시 쓰지 않는다.
- 나중에 생긴 열(`users.no`, `users.things`, `reports.ip`)은 켜질 때 없으면 붙인다.
- 분당, 하루 제한은 메모리에만 있어 서버가 잠들면 초기화된다.
- SQL은 모두 `rows()`를 지나며 쓴 행을 센다(`meta`의 `spent`). 하루 5만 행이면 화이트보드, 기록, 내려놓기를, 7만 행이면 가입, 프로필, 그림, 공유, 신고도 `budget`으로 거절한다. 무료 한도 10만 행을 넘으면 서버가 아예 켜지지 않기 때문이다.

## 무료 플랜 (2026-12-30 문서 기준)
한도는 계정 전체가 나눠 쓰고 한국 시각 오전 9시(00:00 UTC)에 돌아온다. 정적 파일은 무제한.

| 한도(하루) | 쓰는 것 |
|---|---|
| Durable Object 요청 10만 | HTTP, 접속, 알람은 1, 받은 메시지는 20개에 1. 보내는 것은 무료. **가장 먼저 닿는다** |
| Worker 요청 10만 | `/api`, `/ws`, `/s` 요청. 메시지는 세지 않는다 |
| 행 읽기 500만, 쓰기 10만 | 접속 읽기 3, 그림 묶음 읽기 18, 가입 쓰기 5, 그림 한 장 쓰기 3, 내려놓기 쓰기 2~3 |
| 실행 시간 13,000GB초 | 객체 하나가 24시간 깨어 있어도 11,059 |

- 잰 값: 한 사람이 초당 1.5개(걷는 사람 60%, 걷는 동안 초당 2.2개) → 한 사람 한 시간에 요청 275 → 하루 약 360인시. 220명이면 1시간은 되고 3시간(18만)은 안 된다. 1시간 30분쯤까지다.
- 첫날에는 서로의 그림 묶음(220×219 = 48,180)이 두 요청 한도를 각각 절반쯤 쓴다. 그날은 220명이 45분쯤이다.
- 20개에 1로 치는 것이 무료 한도에도 적용되는지는 문서에 적혀 있지 않다. 배포한 첫날 대시보드에서 확인한다. 적용되지 않으면 하루 18인시뿐이다.
- 넘으면 새 접속과 API가 오류가 되고, 화면은 뜨지만 혼자 다니게 된다.
- 출처: developers.cloudflare.com 의 `/durable-objects/platform/pricing/`, `/durable-objects/platform/limits/`, `/workers/platform/limits/`, `/workers/static-assets/billing-and-limitations/`
