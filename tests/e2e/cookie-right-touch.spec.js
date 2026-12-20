const { test, expect } = require('@playwright/test')
const assert = require('node:assert/strict')
const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173'
async function state(page,selector){return page.evaluate(selector=>{
 const box=e=>{if(!e)return null;const r=e.getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom}}
 const e=document.querySelector(selector),r=box(e),h=box(document.querySelector('header')),b=box(document.querySelector('.cookie-consent-banner'))
 const at=r&&document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
 return {rect:r,header:h,banner:b,free:{width:innerWidth,height:(b?.y||innerHeight)-h.bottom,right:b?innerWidth-b.right:innerWidth},hit:!!e&&e.contains(at),blockedBy:at?.closest('.cookie-consent-banner')?'notice':at?.closest('header')?'header':at?.tagName,expanded:e?.getAttribute('aria-expanded'),scrollY,viewport:[innerWidth,innerHeight,visualViewport.scale,devicePixelRatio],notice:!!b,cookie:document.cookie,dismissed:sessionStorage.getItem('cookieNoticeDismissed'),events:window.events,overflow:document.documentElement.scrollWidth-innerWidth}
 },selector)}
async function pan(page,cdp,distance,trace,slow=false){
 const s=await state(page,'#project-boletim-ifal .project-details-toggle'),h=s.header.bottom,b=s.banner
 const right=620-(b?.right||620)>70
 const x=right?((b.right+620)/2):310
 const low=right?s.viewport[1]-12:b.y-10,high=h+10
 assert(low-high>=12,'No free band for a touch gesture')
 const capacity=low-high,travel=Math.min(Math.max(slow?24:0,Math.abs(distance)+(slow?16:0)),capacity)
 const start=distance>0?low:high,end=distance>0?start-travel:start+travel
 const blocker=await page.evaluate(({x,y})=>{const e=document.elementFromPoint(x,y);return{notice:!!e?.closest('.cookie-consent-banner'),header:!!e?.closest('header'),tag:e?.tagName}},{x,y:start})
 assert(!blocker.notice&&!blocker.header)
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y:start,id:1,radiusX:4,radiusY:4,force:1}]})
 for(let i=1;i<=8;i++){await page.waitForTimeout(slow?30:8);await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:start+(end-start)*i/8,id:1,radiusX:4,radiusY:4,force:1}]})}
 // A held final position suppresses fling in the separately labelled equivalent-position controller.
 if(slow){
  let finger=end
  for(let i=0;i<4;i++){
   await page.waitForTimeout(35)
   const current=await page.evaluate(()=>scrollY),remaining=s.scrollY+distance-current
   if(Math.abs(remaining)<=1)break
   const next=Math.max(high,Math.min(low,finger-remaining))
   if(Math.abs(next-finger)<.5)break
   finger=next
   await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:finger,id:1,radiusX:4,radiusY:4,force:1}]})
  }
  await page.waitForTimeout(120)
 }
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
 await page.waitForTimeout(slow?60:120)
 const after=await state(page,'#project-boletim-ifal .project-details-toggle')
 trace.push({from:s.scrollY,to:after.scrollY,start:{x,y:start},end:{x,y:end},slow,blocker})
 assert(after.notice&&after.cookie===''&&after.dismissed===null,'A consent choice changed during gesture')
 return after
}
async function arrive(page,cdp,selector,trace){
 for(let i=0;i<100;i++){
  const s=await state(page,selector)
  const more=selector==='.projects-more button'
  const full=s.rect&&s.rect.y>=s.header.bottom&&s.rect.bottom<=s.viewport[1]&&(!s.banner||s.rect.x>=s.banner.right||s.rect.right<=s.banner.x||s.rect.bottom<=s.banner.y||s.rect.y>=s.banner.bottom)
  if(s.rect&&s.hit&&(more||full)){
   await page.evaluate(()=>new Promise(resolve=>{let previous=scrollY,stable=0;const tick=()=>{stable=Math.abs(scrollY-previous)<.25?stable+1:0;previous=scrollY;if(stable>=4)resolve();else requestAnimationFrame(tick)};requestAnimationFrame(tick)}))
   const stopped=await state(page,selector),r=stopped.rect,b=stopped.banner
   const clear=r&&r.y>=stopped.header.bottom&&r.bottom<=stopped.viewport[1]&&(!b||r.x>=b.right||r.right<=b.x||r.bottom<=b.y||r.y>=b.bottom)
   if(stopped.hit&&(more||clear))return stopped
  }
  let distance=120
  if(s.rect&&s.rect.y+s.rect.height/2<s.header.bottom)distance=-30
  const near=s.rect&&s.rect.y<s.viewport[1]+100
  if(near&&s.rect.y+s.rect.height/2>s.header.bottom)distance=Math.max(10,s.rect.y+s.rect.height/2-(s.header.bottom+Math.max(6,s.free.height/2)))
  await pan(page,cdp,distance,trace,near)
 }
 throw Error('Natural touch arrival not reached: '+selector)
}
async function equivalent(page,cdp,goal,trace){
 for(let i=0;i<80;i++){
  const s=await state(page,'#project-boletim-ifal .project-details-toggle'),delta=goal-s.scrollY
  if(Math.abs(delta)<=2)return s
  await pan(page,cdp,delta,trace,true)
 }
 throw Error('Equivalent position not reached: '+goal)
}

for (const locale of ['pt-BR', 'en-US']) for (const height of [280, 300, 320]) {
  test(`toque lateral com aviso aberto em ${locale}, 620x${height}`, async ({ browser }, testInfo) => {
    const context = await browser.newContext({locale, viewport:{width:620,height}, hasTouch:true, serviceWorkers:'block', reducedMotion:'reduce'})
    try {
      await context.routeWebSocket('**/*', socket => socket.close())
      await context.route('**/*', route => {
        const u = new URL(route.request().url())
        if (u.hostname === 'fonts.googleapis.com') return route.fulfill({contentType:'text/css',body:''})
        return u.origin === new URL(baseURL).origin ? route.continue() : route.abort()
      })
      await context.addInitScript(() => {
        window.events={touchstart:0,touchmove:0,touchend:0,trustedTouch:0,wheel:0,keydown:0}
        for(const k of Object.keys(events)) if(k!=='trustedTouch') addEventListener(k,e=>{events[k]++;if(k==='touchstart'&&e.isTrusted)events.trustedTouch++},{passive:true})
        Object.defineProperty(navigator,'clipboard',{configurable:true,value:undefined})
      })
      const page = await context.newPage()
      await page.goto(baseURL)
      await page.locator('.cookie-consent-banner').waitFor()
      const cdp = await context.newCDPSession(page), trace=[]
      const more = await arrive(page,cdp,'.projects-more button',trace)
      await page.touchscreen.tap(more.rect.x+more.rect.width/2,more.rect.y+more.rect.height/2)
      const selector='#project-boletim-ifal .project-details-toggle'
      await page.locator(selector).waitFor()
      const first=await state(page,selector)
      const goal=first.scrollY+first.rect.y+first.rect.height/2-(height-40)
      const paired=await equivalent(page,cdp,goal,trace)
      await page.touchscreen.tap(paired.rect.x+paired.rect.width/2,paired.rect.y+paired.rect.height/2)
      const after=await state(page,selector)
      await testInfo.attach('native-touch-position',{body:JSON.stringify({goal,paired,after,trace}),contentType:'application/json'})
      expect(after.notice).toBe(true)
      expect(after.cookie).toBe('')
      expect(after.dismissed).toBeNull()
      await expect(page.locator(selector)).toHaveAttribute('aria-expanded','true')
      const closing=await arrive(page,cdp,selector,trace)
      await page.touchscreen.tap(closing.rect.x+closing.rect.width/2,closing.rect.y+closing.rect.height/2)
      await expect(page.locator(selector)).toHaveAttribute('aria-expanded','false')
      const final=await state(page,selector)
      expect(final.notice).toBe(true)
      expect(final.cookie).toBe('')
      expect(final.dismissed).toBeNull()
      expect(final.events.wheel).toBe(0)
      expect(final.events.keydown).toBe(0)
      expect(final.events.trustedTouch).toBeGreaterThan(0)
      expect(final.overflow).toBe(0)
    } finally { await context.close() }
  })
}
