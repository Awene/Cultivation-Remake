import fs from 'node:fs'
import {GlobalFonts,createCanvas} from '@napi-rs/canvas'
import {compose} from './拼卷.mjs'
import {all} from './编籍.mjs'
GlobalFonts.registerFromPath(process.env.WINDIR + '/Fonts/simkai.ttf','Kai')
const samples=['拜日金都','穹庐金帐汗庭','锦绣城','望海京','长机坞','千萼庭','聆风斋','天玄剑宗','拜火坛','搁星船坞','候风坞','千帆港']
const w=68,h=40,z=8,W=w*z,H=h*z+49
let cv=createCanvas(W*3+48,H*4+24),a=cv.getContext('2d')
a.fillStyle='#f8f1e3';a.fillRect(0,0,cv.width,cv.height);a.fillStyle='#1c3937';a.font='24px Kai'
for(let [i,k]of samples.entries()){
 const o=all.find(o=>o.name===k),l=Math.round(o.x-w/2),t=Math.round(o.y-h/2)
 const x=12+(i%3)*(W+12),y=12+Math.floor(i/3)*H
 const c=await compose({l,t,w,h},z)
 a.drawImage(c,x,y)
 a.fillText((k==='长机坞'?'关海 · ':o.region+' · ')+k,x+6,y+H-18)
 a.fillRect(x+W-90,y+H-23,80,2)
 for(let j of [0,40,79])a.fillRect(x+W-90+j,y+H-29,1,8)
}
fs.writeFileSync('同尺对照.jpg',await cv.encode('jpeg',96))