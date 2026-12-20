// Alt 2 preserves the published reference; it always runs as an isolated demo.
const referenceUrl=new URL(location.href);
referenceUrl.searchParams.set('demo','task');
const pair=referenceUrl.hash.match(/^#pair=([A-Za-z0-9_-]{43})$/);
if(pair){sessionStorage.setItem('ototr.alt2.feffb11.pending-pair',pair[1]);referenceUrl.hash='#home';}
if(!referenceUrl.hash)referenceUrl.hash='#projects';
history.replaceState(null,'',referenceUrl);
