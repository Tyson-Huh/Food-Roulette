// Food-Roulette 건의/신고 API (Cloudflare Worker)
//  GET  /overrides  -> { "<place key>": { p: 중간값 가격|null, c: 폐업신고수, x: 삭제여부, l: 하트수, m: 내하트여부 } }
//  POST /report     -> {type:'price'|'closed'|'like'|'suggest', ...}
// 가격/폐업 데이터는 GitHub 저장소의 DATA_BRANCH 브랜치 overrides.json 에 커밋되고,
// 기타 건의사항은 GitHub Issue(라벨: 건의사항)로 수집됩니다.
// 필요한 Secret: GITHUB_TOKEN (대상 저장소 Contents + Issues 읽기/쓰기), 선택: SALT
const CLOSE_THRESHOLD = 3, MAX_PRICES = 20, FILE = 'overrides.json';

const cors = (env, req) => ({
  'access-control-allow-origin': (req.headers.get('origin') === (env.ALLOWED_ORIGIN || 'https://tyson-huh.github.io')) ? req.headers.get('origin') : (env.ALLOWED_ORIGIN || 'https://tyson-huh.github.io'),
  'access-control-allow-methods': 'GET,POST,OPTIONS',
  'access-control-allow-headers': 'content-type',
  'vary': 'origin',
});
const json = (env, req, obj, code = 200, extra = {}) => new Response(JSON.stringify(obj), { status: code, headers: { 'content-type': 'application/json; charset=utf-8', ...cors(env, req), ...extra } });

async function gh(env, path, init = {}) {
  return fetch('https://api.github.com/repos/' + (env.GITHUB_REPO || 'Tyson-Huh/Food-Roulette') + path, {
    ...init,
    headers: { authorization: 'Bearer ' + env.GITHUB_TOKEN, accept: 'application/vnd.github+json', 'user-agent': 'food-roulette-api', 'x-github-api-version': '2022-11-28', ...(init.headers || {}) },
  });
}
const b64dec = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\n/g, '')), c => c.charCodeAt(0)));
function b64enc(str) { const u = new TextEncoder().encode(str); let bin = ''; for (let i = 0; i < u.length; i += 8192) bin += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(bin); }
const branch = env => env.DATA_BRANCH || 'data';

async function ensureBranch(env) {
  const b = branch(env);
  if ((await gh(env, '/git/ref/heads/' + b)).ok) return;
  const repo = await (await gh(env, '')).json();
  const base = await (await gh(env, '/git/ref/heads/' + repo.default_branch)).json();
  const r = await gh(env, '/git/refs', { method: 'POST', body: JSON.stringify({ ref: 'refs/heads/' + b, sha: base.object.sha }) });
  if (!r.ok && r.status !== 422) throw Error('branch create failed ' + r.status);
}
async function readData(env) {
  const r = await gh(env, `/contents/${FILE}?ref=${branch(env)}`);
  if (r.status === 404) return { data: {}, sha: null };
  if (!r.ok) throw Error('read failed ' + r.status);
  const j = await r.json();
  return { data: JSON.parse(b64dec(j.content) || '{}'), sha: j.sha };
}
async function mutate(env, fn, message) {
  for (let i = 0; i < 5; i++) {
    let { data, sha } = await readData(env);
    if (sha === null) await ensureBranch(env);
    const result = fn(data);
    const r = await gh(env, `/contents/${FILE}`, { method: 'PUT', body: JSON.stringify({ message, content: b64enc(JSON.stringify(data)), branch: branch(env), ...(sha ? { sha } : {}) }) });
    if (r.ok) return result;
    if (r.status !== 409 && r.status !== 422) throw Error('write failed ' + r.status);
    await new Promise(s => setTimeout(s, 150 * (i + 1)));
  }
  throw Error('busy');
}
const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };
const view = (e, id = '') => ({ p: e.p?.length ? median(e.p.map(x => x.v)) : null, c: (e.x || []).length, x: (e.x || []).length >= CLOSE_THRESHOLD, l: (e.l || []).length, m: !!(id && (e.l || []).includes(id)) });
async function who(env, req) {
  const ip = req.headers.get('cf-connecting-ip') || 'unknown';
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode((env.SALT || 'food-roulette') + ip));
  return [...new Uint8Array(d)].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('');
}
const clean = (s, n) => String(s || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(env, req) });
    if (!env.GITHUB_TOKEN) return json(env, req, { error: '서버에 GITHUB_TOKEN이 설정되지 않았습니다.' }, 503);
    try {
      if (url.pathname === '/overrides' && req.method === 'GET') {
        const { data } = await readData(env);
        const id = await who(env, req);
        const out = {};
        for (const [k, e] of Object.entries(data)) out[k] = view(e, id);
        return json(env, req, out, 200, { 'cache-control': 'no-store' });
      }
      if (url.pathname === '/report' && req.method === 'POST') {
        const b = await req.json().catch(() => null);
        if (!b) return json(env, req, { error: '잘못된 요청입니다.' }, 400);
        const id = await who(env, req);
        if (b.type === 'suggest') {
          const text = clean(b.text, 500);
          if (!text) return json(env, req, { error: '내용을 입력해 주세요.' }, 400);
          const r = await gh(env, '/issues', { method: 'POST', body: JSON.stringify({ title: '[건의] ' + text.slice(0, 40).replace(/@/g, '@\u200b'), body: text.replace(/@/g, '@\u200b') + '\n\n---\n접수: ' + new Date().toISOString() + ' · 작성자 식별: ' + id, labels: ['건의사항'] }) });
          if (!r.ok) return json(env, req, { error: '건의사항 저장 실패 (' + r.status + ')' }, 502);
          return json(env, req, { ok: true });
        }
        const key = clean(b.key, 200), name = clean(b.name, 100);
        if (!key || !name || !key.startsWith(name + '|')) return json(env, req, { error: '잘못된 음식점 정보입니다.' }, 400);
        if (b.type === 'price') {
          const v = Number(b.price);
          if (!Number.isInteger(v) || v < 1000 || v > 300000) return json(env, req, { error: '가격은 1,000~300,000원 사이여야 합니다.' }, 400);
          const e = await mutate(env, d => {
            const o = d[key] ||= { n: name, a: clean(b.address, 120) };
            o.p = (o.p || []).filter(x => x.i !== id); o.p.push({ i: id, v, t: Date.now() }); o.p = o.p.slice(-MAX_PRICES);
            return view(o, id);
          }, `가격 입력: ${name} ${v}원`);
          return json(env, req, { ok: true, entry: e });
        }
        if (b.type === 'closed') {
          const e = await mutate(env, d => {
            const o = d[key] ||= { n: name, a: clean(b.address, 120) };
            o.x = o.x || []; if (!o.x.includes(id)) o.x.push(id);
            return view(o, id);
          }, `폐업 신고: ${name}`);
          return json(env, req, { ok: true, entry: e });
        }
        if (b.type === 'like') {
          const e = await mutate(env, d => {
            const o = d[key] ||= { n: name, a: clean(b.address, 120) };
            o.l = o.l || [];
            const idx = o.l.indexOf(id);
            if (idx >= 0) o.l.splice(idx, 1); else o.l.push(id);
            return view(o, id);
          }, `하트: ${name}`);
          return json(env, req, { ok: true, entry: e });
        }
      }
      return json(env, req, { error: 'not found' }, 404);
    } catch (e) {
      return json(env, req, { error: '서버 오류: ' + e.message }, 500);
    }
  },
};
