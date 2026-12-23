// Lưu bản đã mã hóa vào IndexedDB. Mỗi lần ghi có mã phiên bản (rev) để hai tab không đè nhau.
let dbPromise;

function db() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('pass', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('kv');
    req.onsuccess = () => {
      req.result.onversionchange = () => { req.result.close(); dbPromise = undefined; };
      req.result.onclose = () => { dbPromise = undefined; };
      resolve(req.result);
    };
    req.onerror = () => { dbPromise = undefined; reject(req.error); };
  });
  return dbPromise;
}

async function run(mode, work) {
  const tx = (await db()).transaction('kv', mode, { durability: 'strict' });
  let result;
  work(tx.objectStore('kv'), (value) => { result = value; });
  await new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = tx.onabort = () => reject(tx.error ?? new Error('Không ghi được dữ liệu'));
  });
  return result;
}

const get = (key) => run('readonly', (s, done) => {
  const req = s.get(key);
  req.onsuccess = () => done(req.result ?? null);
});
export const load = () => get('vault');

// Dữ liệu mở khóa Face ID/vân tay: chỉ thuộc máy này, không nằm trong file sao lưu.
export const loadQuick = () => get('quick');
export const saveQuick = (quick) => run('readwrite', (s) => { s.put(quick, 'quick'); });
export const eraseQuick = () => run('readwrite', (s) => { s.delete('quick'); });

// Trả về {rev} nếu ghi được, {conflict} nếu nơi khác đã ghi trước.
export const save = (envelope, expectedRev) => run('readwrite', (s, done) => {
  const req = s.get('vault');
  req.onsuccess = () => {
    const current = req.result ?? null;
    if ((current?.rev ?? null) !== expectedRev) return done({ conflict: current });
    const rev = crypto.randomUUID();
    s.put({ rev, envelope }, 'vault');
    done({ rev });
  };
});

export const erase = () => run('readwrite', (s) => { s.delete('vault'); s.delete('quick'); });
