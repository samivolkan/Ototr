const identityFields=['id','name','email','role','status'];
const canonical=members=>(members||[]).map(p=>identityFields.map(k=>p[k]??'')).sort((a,b)=>String(a[0]).localeCompare(String(b[0])));
export function assertAccountDirectoryEdits(before,after){
 if(JSON.stringify(canonical(before))!==JSON.stringify(canonical(after)))throw Error('Kişi, hesap ve yetki değişikliklerini İK hesap yönetiminden yapın. Görev Takip kişi kaydı oluşturmaz.');
}
