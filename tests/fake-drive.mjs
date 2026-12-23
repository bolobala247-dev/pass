// Google Drive giả, đủ các lệnh mà js/drive.js dùng.
export function fakeDrive() {
  const files = new Map();
  let n = 0;
  const reply = (status, body) => ({ status, body: typeof body === 'string' ? body : JSON.stringify(body) });
  const self = {
    files, token: 'tok', corrupt: false,
    live: () => [...files.values()].filter((f) => !f.trashed && f.appProperties.pass === 'backup'),
    handle(method, href, headers, body) {
      const url = new URL(href);
      const auth = headers.Authorization ?? headers.authorization;
      if (auth !== 'Bearer ' + self.token) return reply(401, {});
      const add = (meta, content) => {
        const f = { ...meta, content, id: 'f' + ++n, createdTime: new Date(1.8e12 + n * 60000).toISOString() };
        files.set(f.id, f);
        return reply(200, { id: f.id });
      };
      if (url.pathname.startsWith('/upload/')) {
        const parts = body.split(/--pass-[0-9a-f-]+(?:--)?\r\n/).filter(Boolean).map((p) => p.slice(p.indexOf('\r\n\r\n') + 4, -2));
        return add(JSON.parse(parts[0]), parts[1] + (self.corrupt ? 'x' : ''));
      }
      const id = url.pathname.split('/files/')[1];
      if (method === 'POST') return add(JSON.parse(body), '');
      if (method === 'PATCH') { Object.assign(files.get(id), JSON.parse(body)); return reply(200, {}); }
      if (id) return reply(200, files.get(id).content);
      const kind = url.searchParams.get('q').match(/value='(\w+)'/)[1];
      return reply(200, { files: [...files.values()].filter((f) => !f.trashed && f.appProperties.pass === kind).reverse() });
    },
  };
  return self;
}
