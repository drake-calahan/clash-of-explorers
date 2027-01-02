import assert from 'node:assert/strict';
import {contactMix, GameAudio} from '../src/audio.js';

const camera={target:{x:10,z:30},yaw:0,distance:20};
const pan=(x,z)=>contactMix(camera,{x,z}).pan;
assert(pan(12,30)>0 && pan(8,30)<0);
camera.yaw=Math.PI/2;
assert(pan(10,25)>0 && pan(10,35)<0);
assert.equal(pan(10,30),0);
assert(contactMix(camera,{x:10,z:30}).level>contactMix(camera,{x:70,z:30}).level);
const audio=new GameAudio();
audio.setMuted(true);
audio.ensure=()=>assert.fail('Muted audio allocated a node');
for (const type of ['hit','swing','impact','shot']) audio.playEvent(type);
audio.setMuted(false);
audio.playEvent('hit',{level:.01});
assert.equal(audio.contacts.size,0);
console.log('Audio orientation, distance, mute and culling OK');
