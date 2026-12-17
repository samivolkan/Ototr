export const mobileQuery=()=>matchMedia('(max-width: 820px), (max-height: 520px) and (pointer: coarse)');
export const isMobileWorkspace=()=>new URLSearchParams(location.search).get('mobil')==='1'||mobileQuery().matches;
export function applyMobileMode(){const enabled=isMobileWorkspace();document.documentElement.toggleAttribute('data-mobile-task-ui',enabled);document.querySelector('meta[name="theme-color"]')?.setAttribute('content',enabled?'#131b25':'#17375c');return enabled;}
