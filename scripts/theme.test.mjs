import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source=readFileSync('theme.js','utf8');
function fixture({stored=null,dark=false,blocked=false}={}) {
  const dataset={}, events={}, mediaEvents={}, selectEvents={}, meta={content:''};
  const select={value:'',addEventListener:(k,fn)=>selectEvents[k]=fn};
  const control={hidden:true,querySelector:()=>select};
  const media={matches:dark,addEventListener:(k,fn)=>mediaEvents[k]=fn};
  const localStorage={
    getItem(){if(blocked)throw Error('blocked');return stored},
    setItem(k,v){if(blocked)throw Error('blocked');stored=v},
    removeItem(){if(blocked)throw Error('blocked');stored=null}
  };
  const doc={readyState:'complete',documentElement:{dataset},querySelectorAll(s){
    if(s==='meta[name="theme-color"]')return [{setAttribute:(k,v)=>meta.content=v}];
    if(s==='.theme-control select')return [select];
    if(s==='.theme-control')return [control];
    return [];
  }};
  runInNewContext(source,{window:{matchMedia:()=>media,localStorage,addEventListener:(k,fn)=>events[k]=fn},document:doc});
  return {dataset,meta,select,control,choose(v){select.value=v;selectEvents.change()},changeSystem(v){media.matches=v;mediaEvents.change()},storage(v){events.storage({key:'cfe-appearance',newValue:v})},stored:()=>stored};
}
test('defaults to system, responds live and keeps preference across navigation',()=>{
  const f=fixture({dark:true});
  assert.equal(f.dataset.theme,undefined);assert.equal(f.select.value,'system');assert.equal(f.meta.content,'#1a1719');assert.equal(f.control.hidden,false);
  f.changeSystem(false);assert.equal(f.meta.content,'#f7f0df');
  f.choose('dark');assert.equal(f.dataset.theme,'dark');assert.equal(f.stored(),'dark');
  f.changeSystem(false);assert.equal(f.meta.content,'#1a1719');
  const next=fixture({stored:f.stored(),dark:false});assert.equal(next.dataset.theme,'dark');
  next.choose('system');assert.equal(next.dataset.theme,undefined);assert.equal(next.stored(),null);assert.equal(next.meta.content,'#f7f0df');
});
test('theme changes sync across tabs and gracefully support blocked storage',()=>{
  const f=fixture({blocked:true});
  f.choose('dark');assert.equal(f.dataset.theme,'dark');
  f.storage('light');assert.equal(f.dataset.theme,'light');
  f.storage(null);assert.equal(f.dataset.theme,undefined);
  assert.equal(fixture({stored:'garbage'}).select.value,'system');
});
test('all pages load the same palette and accessible appearance picker',()=>{
  for(const p of ['index.html','qa/index.html','admin/index.html']){
    const html=readFileSync(p,'utf8');assert.match(html,/src="\/theme\.js"/);assert.match(html,/href="\/theme\.css"/);
    assert.match(html,/aria-label="Site appearance"/);
    for(const pref of ['system','light','dark'])assert.ok(html.includes('value="'+pref+'"'));
  }
  const css=readFileSync('theme.css','utf8');
  assert.match(css,/prefers-color-scheme: dark/);assert.match(css,/:root:not\(\[data-theme\]\)/);assert.match(css,/color-scheme: dark/);
});

test('dark reading text and primary buttons have accessible contrast',()=>{
  const css=readFileSync('theme.css','utf8');
  const dark=css.match(/:root\[data-theme="dark"\] \{([\s\S]*?)\n\}/)[1];
  const values=Object.fromEntries([...dark.matchAll(/--([\w-]+): (#[0-9a-f]{6});/g)].map(m=>[m[1],m[2]]));
  const lum=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4).reduce((s,x,i)=>s+x*[.2126,.7152,.0722][i],0);
  for(const [foreground,background] of [['navy','ivory'],['body','paper'],['muted','paper'],['burgundy','paper'],['placeholder','paper'],['primary-ink','primary'],['primary-ink','primary-hover'],['schedule-ink','ivory']]){
    const l=[lum(values[foreground]),lum(values[background])].sort((a,b)=>b-a);
    assert.ok((l[0]+.05)/(l[1]+.05)>=4.5,foreground+' over '+background);
  }
});
