import assert from 'node:assert/strict';
import { test } from 'node:test';
import { documentError } from './application-documents.js';

test('practice uploads accept the supported formats and reject invalid files', () => {
  assert.equal(documentError(new File(['test'],'plan.pdf',{type:'application/pdf'})),'');
  assert.equal(documentError(new File(['test'],'IMAGE.PNG',{type:'image/png'})),'');
  assert.match(documentError(new File([],'empty.pdf')),/Choose a document/);
  assert.match(documentError(new File(['test'],'script.html',{type:'text/html'})),/PDF, PNG/);
  assert.match(documentError(new File(['test'],'misnamed.pdf',{type:'text/html'})),/PDF, PNG/);
  assert.match(documentError({name:'large.pdf',type:'application/pdf',size:5*1024*1024+1}),/5 MB/);
});
