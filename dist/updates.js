export const VERSION='0.25.1';
export async function checkForUpdates(){
 if(!navigator.onLine)throw Error('Connect to the internet to check for updates.');
 const response=await fetch(new URL(`version.json?check=${Date.now()}`,location.href),{cache:'no-store',signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw Error('Could not check the published version. Try again shortly.');
 const latest=await response.json();
 if(!newerVersion(latest.version))return false;
 // Check before reloading; application records remain in IndexedDB.
 if('serviceWorker' in navigator){const registration=await navigator.serviceWorker.getRegistration();if(registration)await registration.update();}
 return true;
}
export function reloadLatest(){const url=new URL(location.href);url.searchParams.set('release',Date.now());location.replace(url.href);}
export async function registerUpdates(){
 if(!('serviceWorker' in navigator))return;
 const registration=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});
 registration.update().catch(()=>{});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&navigator.onLine)registration.update().catch(()=>{});});
}

export function newerVersion(latest,current=VERSION){if(!/^\d+\.\d+\.\d+$/.test(latest||''))return false;const a=latest.split('.').map(Number),b=current.split('.').map(Number);for(let i=0;i<3;i++){if(a[i]!==b[i])return a[i]>b[i];}return false;}
// A pending update waits for safe UI state; it never reloads an unsaved form.
export function updateMonitor({check,canPrompt,prompt,isOnline=()=>navigator.onLine,isVisible=()=>!document.hidden}){let pending=false,checking=false,shown=false;return {async tick(){if(!isOnline()||!isVisible()||shown)return;if(!pending&&!checking){checking=true;try{pending=await check();}catch{}finally{checking=false;}}if(pending&&!shown&&canPrompt()){shown=true;prompt(()=>{shown=false;});}},get pending(){return pending;}};}
export function startDriverUpdateChecks({canPrompt,prompt}){const monitor=updateMonitor({check:checkForUpdates,canPrompt,prompt});monitor.tick();const timer=setInterval(()=>monitor.tick(),60000);const resume=()=>{if(!document.hidden)monitor.tick();};document.addEventListener('visibilitychange',resume);window.addEventListener('online',resume);document.querySelector('#modal')?.addEventListener('close',()=>monitor.tick());return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',resume);window.removeEventListener('online',resume);};}
