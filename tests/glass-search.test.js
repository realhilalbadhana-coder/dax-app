const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const css=fs.readFileSync(require('path').join(__dirname,'..','public','2-style.css'),'utf8');
test('settings search and plugins search use liquid glass',()=>{
 for(const s of ['#sx-mn .cz-sb','.pg-q'])assert.ok(css.includes('html body '+s)||css.includes(s));
 assert.match(css,/#sx-mn \.cz-sb[^}]*backdrop-filter:blur\(24px\)/);
 assert.match(css,/body\.dark #sx-mn \.cz-sb/);
});
