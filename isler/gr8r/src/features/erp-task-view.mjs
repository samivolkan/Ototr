// Presentation only. Every transition is still checked by the existing ERP RPCs.
export function erpTaskView(task,receipt,delivery,{fresh=false,writer=false,busy=false,offline=false}={}){
 const disabled=busy||offline,view={stage:({todo:'assigned',backlog:'evaluation',progress:'working',review:'review',done:'closed'})[task.status]||'unknown',actions:[],disabled,managed:task.workflowMeta?.managed===true};
 if(view.managed)return view;
 if(!fresh){view.actions=['refresh'];return view;}
 if(delivery.current){
  if(delivery.state==='rejected')view.stage='correction';
  if(['submitted','reviewed'].includes(delivery.state))view.stage='review';
  if(delivery.state==='closed')view.stage='closed';
 }
 if(task.archived||view.stage==='closed'||!writer)return view;
 const owner=delivery.is_owner===true,manager=delivery.is_manager===true;
 if(owner&&(!receipt.accepted||['todo','backlog'].includes(task.status))&&(['todo','backlog','progress'].includes(task.status)||(task.status==='review'&&!delivery.current)))view.actions=['accept'];
 else if(owner&&receipt.accepted&&['progress','review'].includes(task.status)&&(!delivery.current||['not_submitted','rejected'].includes(delivery.state)))view.actions=['submit'];
 else if(manager&&!delivery.is_producer&&delivery.current&&delivery.state==='submitted')view.actions=['approve','reject'];
 else if(manager&&delivery.current&&delivery.state==='reviewed')view.actions=['close'];
 return view;
}
export const ERP_FLOW_LABELS=Object.freeze({accept:'Görevi kabul et ve başlat',submit:'Kanıtla teslim et',approve:'Teslimi onayla',reject:'Düzeltme iste',close:'Onaylanan görevi kapat',refresh:'Sunucudan güncelle'});
export function assertErpIntent(button,delivery){
 if(!delivery||button.revision!==delivery.source_revision||Number(button.version)!==delivery.version)throw Error('Görev veya teslim değişti. Güncel kapsamı inceleyip işlemi yeniden seçin.');
}
// Workspace edits cannot claim a completed transition. The delivery RPC writes
// its acknowledged server result through refresh(), outside client mutations.
export function assertErpClientTransitions(before,after){
 const previous=new Map(before.map(t=>[t.id,t]));
 for(const t of after)if(t.status==='done'&&previous.get(t.id)?.status!=='done')throw Error('Kapanış için görev kartındaki teslim, bağımsız inceleme ve yönetici kapanışı adımlarını kullanın.');
}
