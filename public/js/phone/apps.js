// 사내폰과 사내 컴퓨터에 들어가는 앱의 목록. 앱 하나는 파일 하나이고 처음 열 때 받아 온다. 넣는 법:
//   1. public/js/phone/이름.js 를 만들고 APPS 에 한 줄, 폰 첫 화면에 놓을 차례를 PHONE 에 적는다. 모양은 css/phone.css 의 dv* 조각을 같이 쓰고, 앱만의 것은 css 파일을 따로 둔다.
//   2. 앱은 기본 내보내기 함수 하나: (ctx, arg) => 화면. 화면은 { el, title, acts, fixed, close, back, focus, on }
//      el 보여 줄 요소  title 머리 글(없으면 앱 이름)  acts 머리 오른쪽 단추 [[아이콘, 이름, 누르면]]  fixed 화면이 스스로 스크롤한다(대화, 영상)
//      close() 떠날 때 멈출 것  back() true 를 돌려주면 뒤로를 스스로 처리했다  focus() 열린 뒤 초점  on { 이름(자료) } 은 G.phone.tell(이름, 자료) 로 온 소식
//   3. ctx { G, wide 컴퓨터인가, go(앱, arg, { replace, ret 뒤로 눌렀을 때 대신 할 일 }), back(), home(), exit() 기기 닫기, title(글), acts(목록), sfx(이름), end() 맨 아래로, on 아직 이 화면인가 }
//      같은 앱의 다른 화면은 go(앱, arg) 로 간다. 뒤로 가면 앞 화면을 그때의 arg 로 다시 만든다. 서버 소식은 앱이 아니라 앱 옆의 한 곳에서 받아 둔다(앱은 닫히면 사라진다).
// 바깥에서: G.phone.open(앱, arg)  close()  count(앱, 수) 앱 그림과 위쪽 폰 단추의 숫자  ring({ app, arg, title, text }) 위에서 내려오는 알림  on, app 지금 상태
// 컴퓨터(../pc.js): 창마다 createShell(G, { wide: true }) 을 하나씩 두고 같은 앱을 쓴다. 컴퓨터에 놓으려면 pc.js 의 WIN 에 한 줄. 컴퓨터에만 있는 앱은 ../pc/ 에 둔다.
//      창은 끌어서 크기를 바꾸므로 배치는 화면이 아니라 창의 너비로 고른다: CSS 는 @container, 코드는 ctx.mq(너비)(matchMedia 처럼 쓴다). 내리면 on.rest 가 온다.
export const APPS = {
  texts: { name: '문자', icon: 'talk', load: () => import('./texts.js') },
  camera: { name: '카메라', icon: 'camera', load: () => import('./camera.js') },
  board: { name: '사내게시판', icon: 'board', load: () => import('./board.js') },
  cctv: { name: 'CCTV', icon: 'cctv', load: () => import('./cctv.js') },
  log: { name: '근무일지', icon: 'book', load: () => import('./log.js') },
  notice: { name: '회사 공지', icon: 'all', load: () => import('./notice.js') },
  album: { name: '사진첩', icon: 'image', load: () => import('./album.js') },
  memo: { name: '메모장', icon: 'memo', load: () => import('../pc/memo.js') },
  paint: { name: '그림판', icon: 'paint', load: () => import('../pc/paint.js') },
  mail: { name: '메일함', icon: 'mail', load: () => import('../pc/mail.js') },
  tube: { name: '유튜브', icon: 'film', load: () => import('../pc/tube.js') },
  wall: { name: '배경 바꾸기', icon: 'wall', load: () => import('../pc/wall.js') },
  mines: { name: '반려 찾기', icon: 'reject', load: () => import('../pc/mines.js') },
  fortune: { name: '운세·뽑기', icon: 'fortune', load: () => import('./fortune.js') },
  arcade: { name: '오락실', icon: 'play', load: () => import('./arcade.js') },
  radar: { name: '레이더', icon: 'radar', load: () => import('./radar.js') },
  radio: { name: '라디오', icon: 'radio', load: () => import('./radio.js') },
  music: { name: '음악', icon: 'music', load: () => import('./music.js') },
  feed: { name: '사옥피드', icon: 'feed', load: () => import('./feed.js') },
  quest: { name: '퀘스트', icon: 'quest', load: () => import('./quest.js') },
};
// 폰의 첫 화면에 놓이는 차례
export const PHONE = ['texts', 'feed', 'quest', 'camera', 'album', 'music', 'board', 'mail', 'cctv', 'fortune', 'arcade', 'radar', 'radio'];
