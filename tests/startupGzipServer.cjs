// Local diagnostic fixture: serve the identical release content and gzip
// text assets as a normal web server would. No external endpoints.
const http=require("node:http"),fs=require("node:fs"),path=require("node:path"),zlib=require("node:zlib");
const root=path.resolve(process.argv[2]),port=Number(process.argv[3]||8765);
const mime={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".json":"application/json",".svg":"image/svg+xml",".woff":"font/woff",".woff2":"font/woff2",".png":"image/png",".webp":"image/webp",".ico":"image/x-icon",".wasm":"application/wasm",".txt":"text/plain"};
const files=new Map();
function scan(dir){
 for(const e of fs.readdirSync(dir,{withFileTypes:true})){
  const full=path.join(dir,e.name);
  if(e.isDirectory())scan(full);
  else{const raw=fs.readFileSync(full),ext=path.extname(full),type=mime[ext]||"application/octet-stream";
   const gzip=/\.(html|js|css|json|svg|txt)$/.test(ext)?zlib.gzipSync(raw):null;
   files.set("/"+path.relative(root,full).split(path.sep).join("/"),{raw,gzip,type});
  }
 }
}
scan(root);
const sw=files.get("/sw.js").raw.toString(),assets=JSON.parse(sw.match(/const assets = (\[.*?\]);/s)[1]),optional=JSON.parse(sw.match(/new Set\((\[.*?\])\.map/s)[1]);
const size=names=>names.reduce((sum,name)=>{const f=files.get("/"+name);return sum+(f?.raw.length||0)},0);
console.log("BUILD_SIZE "+JSON.stringify({files:files.size,precache:assets.length,precacheBytes:size(assets),optionalFonts:optional.length,optionalFontBytes:size(optional),js:[...files].filter(([n])=>/\/js\/.*\.js$/.test(n)).map(([name,f])=>({name,raw:f.raw.length,gzip:f.gzip?.length})),css:[...files].filter(([n])=>/\/css\/.*\.css$/.test(n)).map(([name,f])=>({name,raw:f.raw.length,gzip:f.gzip?.length}))}));
http.createServer((req,res)=>{
 let p=decodeURIComponent(new URL(req.url,"http://localhost").pathname);if(p==="/")p="/index.html";
 const f=files.get(p);if(!f){res.writeHead(404);res.end();return}
 const zip=f.gzip&&/gzip/.test(req.headers["accept-encoding"]||"");
 const body=zip?f.gzip:f.raw;
 res.setHeader("Content-Type",f.type);res.setHeader("Content-Length",body.length);res.setHeader("Cache-Control","no-cache");if(zip)res.setHeader("Content-Encoding","gzip");
 res.setHeader("Vary","Accept-Encoding");res.writeHead(200);
 res.end(req.method==="HEAD"?undefined:body);
}).listen(port,"127.0.0.1");
