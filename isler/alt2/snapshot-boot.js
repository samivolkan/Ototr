// Alt 2 preserves the published reference; it always runs as an isolated demo.
const referenceUrl=new URL(location.href);
referenceUrl.searchParams.set('demo','task');
if(!referenceUrl.hash)referenceUrl.hash='#projects';
history.replaceState(null,'',referenceUrl);
