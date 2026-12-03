const maxSize = 5 * 1024 * 1024;
const allowed = {pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',txt:'text/plain'};

export function documentError(file) {
  if (!file || !file.size) return 'Choose a document to upload.';
  if (file.size > maxSize) return 'Choose a file no larger than 5 MB.';
  const extension = file.name.split('.').pop().toLowerCase();
  if (!Object.hasOwn(allowed,extension) || (file.type && file.type !== allowed[extension])) {
    return 'Choose a PDF, PNG, JPEG, or TXT file.';
  }
  return '';
}

async function withDocuments(accountId, mode, work) {
  const database = await new Promise((resolve,reject) => {
    const request = indexedDB.open('eversure-application-documents',1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore('documents',{keyPath:['accountId','id']});
      store.createIndex('account','accountId');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise((resolve,reject) => {
      const transaction = database.transaction('documents',mode);
      const store = transaction.objectStore('documents');
      let value;
      transaction.oncomplete = () => resolve(value);
      transaction.onabort = () => reject(transaction.error ?? new Error('Document update did not complete.'));
      work(store, accountId, result => { value = result; });
    });
  } finally {
    database.close();
  }
}

export function listApplicationDocuments(accountId) {
  return withDocuments(accountId,'readonly',(store,key,done) => {
    const query = store.index('account').getAll(key);
    query.onsuccess = () => done(query.result.map(({id,name,size}) => ({id,name,size})));
  });
}

export async function saveApplicationDocument(accountId,file) {
  const message = documentError(file);
  if (message) throw new Error(message);
  const outcome = await withDocuments(accountId,'readwrite',(store,key,done) => {
    const count = store.index('account').count(key);
    count.onsuccess = () => {
      if (count.result >= 10) {
        done('Remove a saved file before uploading another. You can save up to 10 files.');
        return;
      }
      store.add({id:crypto.randomUUID(),accountId:key,name:file.name,size:file.size,file});
    };
  });
  if (outcome) throw new Error(outcome);
}

export function removeApplicationDocument(accountId,id) {
  return withDocuments(accountId,'readwrite',(store,key) => store.delete([key,id]));
}
