// 진입점. 서버가 처리할 경로는 모두 하나뿐인 Office("hq")로 넘기고, 나머지는 정적 파일. Box 는 Office 만 부른다.
export { Box } from './box.js';
export { Office } from './office.js';

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/ws' || pathname.startsWith('/api/') || pathname.startsWith('/s/')) {
      return env.OFFICE.get(env.OFFICE.idFromName('hq')).fetch(request);
    }
    return env.ASSETS.fetch(request);
  },
};
