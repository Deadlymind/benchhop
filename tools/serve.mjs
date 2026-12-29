import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
const root = new URL('../',import.meta.url);
const types = {html:'text/html',css:'text/css',mjs:'text/javascript',js:'text/javascript',svg:'image/svg+xml',json:'application/json'};
export const server = createServer(async (req,res)=>{
  try {
    const name=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
    if (!/^(?:(?:src|data)\/)?[a-z0-9-]+\.(?:html|css|mjs|js|svg|json)$/.test(name)) throw Error();
    const data=await readFile(new URL(name,root));
    res.writeHead(200,{'Content-Type':types[name.split('.').pop()]+'; charset=utf-8','Cache-Control':'no-cache'});
    res.end(data);
  } catch {
    res.writeHead(404,{'Content-Type':'text/html; charset=utf-8'});
    res.end(await readFile(new URL('404.html',root)));
  }
});
server.listen(4409,'127.0.0.1',()=>console.log('BenchHop at http://127.0.0.1:4409/'));
