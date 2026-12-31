// 펼쳐 읽는 책과 잡지의 이름. 서버와 화면이 함께 쓴다. 글은 public/read/<이름>.txt, 표지와 소개는 catalog.js
// 한 권을 더하려면: 여기에 한 줄, catalog.js 에 한 줄, 글 파일 하나, 그리고 spots.js 에서 꽂을 자리를 정한다.
export const READS = {
  r_mag1: '월간 사장컴퍼니 창간호', r_mag2: '월간 사장컴퍼니 겨울호', r_pot: '한 솥', r_zine: '형',
  r_desk: '안내데스크 표준 응대집', r_broom: '빗자루의 이해', r_ten: '십 분만 앉았다 가기', r_ghost: '사내 괴담집', r_visit: '방문록',
  r_rules: '사내 규정집 발췌본', r_reject: '반려 사유 모음', r_minutes: '회의록 철', r_meet: '회의를 반으로 줄이는 법', r_ideas: '폐기 아이디어 보관함',
  r_board: '화이트보드 고고학', r_salt: '소금 관리 대장', r_copier: '공용 복합기 사용 설명서', r_lyrics: '마감 전야',
  r_lost: '분실물 대장', r_case: '현장 보고서 철', r_drawer: '서랍', r_record: '기록 작성법', r_loan: '대출 대장', r_lift: '엘리베이터 점검 일지',
  r_newbie: '신입 사원 안내서', r_garden: '옥상 식물 관찰 일지', r_patrol: '야간 순찰 일지',
};
// 오늘의 업무에서는 어느 책이든 '책'으로 친다
export const jobKey = (i) => (READS[i] ? 'book' : i);
