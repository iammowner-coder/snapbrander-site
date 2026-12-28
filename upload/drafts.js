const Drafts = {
  open(test) {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open((test ? "tobebrander-drafts-test" : "tobebrander-drafts") + (window.SBAuth?.space() || ""), 2);
      let blocked = false;
      request.onupgradeneeded = () => {
        const d = request.result; // 1: 신청 의류, 2: 내 옷장(이미 가진 누끼)
        if (!d.objectStoreNames.contains("garments")) d.createObjectStore("garments", { keyPath: "id" });
        if (!d.objectStoreNames.contains("closet")) d.createObjectStore("closet", { keyPath: "id" });
      };
      request.onerror = () => reject(request.error);
      request.onblocked = () => { blocked = true; reject(new Error("IndexedDB is blocked")); };
      request.onsuccess = () => {
        const db = request.result;
        if (blocked) db.close();
        else {
          db.onversionchange = () => db.close();
          resolve(db);
        }
      };
    });
  },
  run(db, mode, action, store = "garments") {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, mode);
      const request = action(tx.objectStore(store));
      tx.oncomplete = () => resolve(request?.result);
      tx.onabort = () => reject(tx.error);
    });
  },
};
