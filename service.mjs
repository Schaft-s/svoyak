import fs from 'node:fs';import path from 'node:path';import {spawn} from 'node:child_process';import {fileURLToPath} from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url)),data=path.join(root,'data');fs.mkdirSync(data,{recursive:true,mode:0o700});
const pidfile=path.join(data,'service.pid');const cmd=process.argv[2]||'start';
function running(){try{const pid=Number(fs.readFileSync(pidfile));process.kill(pid,0);return pid}catch{return null}}
if(cmd==='status'){const pid=running();console.log(pid?'Running PID '+pid:'Stopped');process.exit(pid?0:1)}
if(cmd==='stop'||cmd==='restart'){const pid=running();if(pid){process.kill(pid,'SIGTERM');for(let i=0;i<50;i++){await new Promise(r=>setTimeout(r,100));try{process.kill(pid,0)}catch{break}}}if(cmd==='stop'){console.log('Stopped');process.exit(0)}}
if(running()&&cmd!=='restart'){console.log('Already running PID '+running());process.exit(0)}
const log=fs.openSync(path.join(data,'server.log'),'a',0o600);const child=spawn(process.execPath,[path.join(root,'supervisor.mjs')],{cwd:root,env:{...process.env,PORT:process.env.PORT||'18773',BIND:process.env.BIND||'0.0.0.0'},detached:true,stdio:['ignore',log,log]});fs.writeFileSync(pidfile,String(child.pid),{mode:0o600});child.unref();fs.closeSync(log);console.log('Started PID '+child.pid);
