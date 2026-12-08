import { createCanvas } from '@napi-rs/canvas';
const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
const fs = await import('node:fs');
// build a simple pdf? use pdfjs only for text: create tiny pdf via raw
const raw = `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]/Resources<</Font<</F1 5 0 R>>>>/Contents 4 0 R>>endobj
4 0 obj<</Length 60>>stream
BT /F1 18 Tf 20 100 Td (Hello PDF World) Tj ET
endstream endobj
5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj
trailer<</Root 1 0 R>>`;
const data = new Uint8Array(Buffer.from(raw,'latin1'));
const doc = await pdfjs.getDocument({data, disableWorker:true}).promise;
console.log('pages', doc.numPages);
const page = await doc.getPage(1);
const tc = await page.getTextContent();
console.log('text:', tc.items.map(i=>i.str).join('|'));
const viewport = page.getViewport({scale:1});
const canvas = createCanvas(viewport.width, viewport.height);
const ctx = canvas.getContext('2d');
await page.render({canvasContext: ctx, viewport, canvas}).promise;
fs.writeFileSync('/tmp/page.png', canvas.toBuffer('image/png'));
console.log('rendered ok');
