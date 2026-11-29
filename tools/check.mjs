import {readdirSync} from 'node:fs';import {spawnSync} from 'node:child_process';
for(const dir of ['server','client','tests','tools'])for(const f of readdirSync(dir).filter(x=>x.endsWith('.mjs'))){const r=spawnSync(process.execPath,['--check',`${dir}/${f}`],{stdio:'inherit'});if(r.status!==0)process.exit(1);}console.log('Sintaxis JavaScript OK');
