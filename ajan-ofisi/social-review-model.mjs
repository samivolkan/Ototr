export const storageKey='ototr.social-review.w01.v1';
export function effective(post,history){const last=history.filter(e=>e.id===post.id).at(-1);return last?.version===post.version&&['approved','revision','pending'].includes(last.status)?last.status:'pending';}
export function decide(post,status,note,confirmed,at=new Date().toISOString()){
 if(!['approved','revision','pending'].includes(status))throw Error('Geçersiz karar.');
 if(status==='approved'&&!confirmed)throw Error('Metni, medyayı ve hedefi incelediğini işaretle.');
 if(status==='revision'&&!note.trim())throw Error('Düzeltme isteğini yaz.');
 if(note.length>2000)throw Error('Not en fazla 2000 karakter olabilir.');
 return {id:post.id,version:post.version,status,note:note.trim(),at,authority:'local-review-only',publicationAuthorized:false};
}
