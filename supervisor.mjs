import {spawn} from 'node:child_process';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url));let child,stopping=false;
function run(){if(stopping)return;child=spawn(process.execPath,[path.join(root,'server.mjs')],{cwd:root,env:process.env,stdio:'inherit'});child.on('exit',(code,signal)=>{if(stopping)process.exit(0);console.error(new Date().toISOString(),'Server stopped; restarting in 2 seconds',code,signal);setTimeout(run,2000)})}
function stop(){stopping=true;if(child)child.kill('SIGTERM');else process.exit(0);setTimeout(()=>process.exit(0),5000).unref()}
process.on('SIGTERM',stop);process.on('SIGINT',stop);run();
