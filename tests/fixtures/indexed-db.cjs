// Just enough IndexedDB for Node: what the hub SDK's outbox and hub-link.js ask of it. The object is one
// browser's storage, so it can outlive a page. `names()` lists the databases that were really made, and
// `connections` counts the open ones.
'use strict';

function createIndexedDb() {
  const dbs = new Map(); // name -> store name -> { keyPath, rows }
  const soon = fn => setTimeout(fn, 0), copy = value => (value === undefined ? value : JSON.parse(JSON.stringify(value)));
  function connect(stores) {
    api.connections++;
    return {
      objectStoreNames: { contains: name => stores.has(name) },
      createObjectStore: (name, { keyPath }) => { stores.set(name, { keyPath, rows: new Map() }); },
      close() { api.connections--; },
      transaction(name) {
        const store = stores.get(name), tx = {};
        if (!store) throw new Error('no store ' + name);
        let open = 0;
        const done = () => soon(() => { if (!open && tx.oncomplete) tx.oncomplete(); });
        const ask = run => {
          const request = {};
          open++;
          soon(() => { request.result = copy(run()); if (request.onsuccess) request.onsuccess(); open--; done(); });
          return request;
        };
        tx.objectStore = () => ({
          get: key => ask(() => store.rows.get(key)),
          getAll: () => ask(() => [...store.rows.values()]),
          put: row => ask(() => { store.rows.set(row[store.keyPath], copy(row)); }),
          delete: key => ask(() => { store.rows.delete(key); }),
        });
        done();
        return tx;
      },
    };
  }
  const api = {
    connections: 0,
    names: () => [...dbs.keys()],
    open(name) {
      const request = {};
      soon(() => {
        let kept = true;
        if (!dbs.has(name)) {
          const stores = new Map();
          request.result = connect(stores);
          request.transaction = { abort() { kept = false; api.connections--; } };
          if (request.onupgradeneeded) request.onupgradeneeded();
          if (kept) dbs.set(name, stores);
        }
        if (!kept) { request.error = new Error('AbortError'); if (request.onerror) request.onerror(); return; }
        request.result = request.result || connect(dbs.get(name));
        if (request.onsuccess) request.onsuccess();
      });
      return request;
    },
  };
  return api;
}

module.exports = { createIndexedDb };
