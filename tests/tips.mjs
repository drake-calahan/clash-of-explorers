import assert from 'node:assert/strict';
import {Tips} from '../src/ui/tips.js';

const storage=new Map(),outputs=[];
globalThis.localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)};
const open=()=>new Tips({message:text=>outputs.push(text)},()=>({tipsEnabled:true}));
assert(open().maybe('first','First'));
assert(!open().maybe('first','Duplicate'));
open().reset();
assert(open().maybe('first','Again'));
assert.deepEqual(outputs,['First','Again']);
console.log('Tips reset persisted across matches');
