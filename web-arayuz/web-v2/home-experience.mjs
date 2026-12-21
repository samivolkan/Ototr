const safe=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const journeyIcons=['compare','pin','calendar','scan','file'];
export function formatHomeInfo(html){
 const sections=html.split('<div class="imported-content">').slice(1);
 return sections.map((section,i)=>{
  // Reuse sections already present on the home page.
  let content=section.replaceAll('href="paketler/"','href="#paketler"').replaceAll('href="subeler/"','href="#subeler"');
  if(i===0){
   let step=0;
   content=content.replace("Rapordan randevuya kadar<br>tek ve anlaşılır karar akışı.","Paket seçiminden rapora,<br>tek ve anlaşılır süreç.");
   content=content.replace(/<a href="([^"]+)"><i><\/i><strong>([^<]+)<\/strong><span>([^<]+)<\/span><i>→<\/i><\/a>/g,(_,href,title,description)=>'<a class="journey-card" href="'+href+'"><span class="journey-icon"><i data-i="'+journeyIcons[step++]+'"></i></span><span class="journey-copy"><strong>'+title+'</strong><span>'+description+'</span></span><span class="journey-chevron" aria-hidden="true">›</span></a>');
  }
  if(i===1)content=content.replace(/<div><\/div>\s*<h3>/g,'<h3>');
  return '<div class="imported-content home-guide home-guide-'+i+'">'+content;
 }).join('');
}
const maps='https://maps.google.com/maps?cid=10083416683983075661';
// Google Maps public observations synchronized on 18 December 2026, API-linked.
// Only public review content, with minimized display name. No operational metadata.
const reviewRows=[
 ['Ataberk E.',5,'Gördüğüm en kaliteli ve ilgili ve güleryüzlü bir ekspertiz. Kesinlikle tavsiye ediyorum'],
 ['Doğukan U.',5,'Ekspertiz hizmetinden çok memnun kaldım herkese tavsiye ederim güvenilir bir firma'],
 ['Yunus A.',5,'Daha öncede bir araç getirmiştik cok mennun kaldık ilgi\nAlaka güzel ustaların aracı detaylı incelemeleri bizi memnun etti'],
 ['Eray T.',5,'Scirocco aracımın ekspertizi yaptırdım mor ışık vs herşeye baktılar emeklerine sağlık tüm ekibin'],
 ['Turhan K.',5,'']
];
export function customerReviews(){
 const cards=reviewRows.map(([name,rating,comment])=>'<article class="customer-review"><div class="review-person"><span class="review-avatar" aria-hidden="true">'+safe(name[0])+'</span><div><strong>'+safe(name)+'</strong><small>Bursa Nilüfer</small></div><span class="review-google" aria-label="Google"><b>G</b></span></div><div class="review-stars" aria-label="'+rating+' üzerinden 5 yıldız">★★★★★</div>'+(comment?'<blockquote>'+safe(comment)+'</blockquote>':'<p class="review-no-text">Yazılı yorum eklenmemiş.</p>')+'<a class="review-origin" href="'+maps+'" target="_blank" rel="noopener noreferrer">Google Haritalar</a></article>').join('');
 return '<section class="wrap customer-reviews" aria-labelledby="customer-review-title"><div class="reviews-heading"><div><div class="review-source-label">Google müşteri yorumları</div><h2 id="customer-review-title">Müşterilerimiz ne diyor?</h2><p>Nilüfer şubemiz için Google’da paylaşılan değerlendirmeler.</p></div><a class="btn secondary compact" href="'+maps+'" target="_blank" rel="noopener noreferrer">Tüm yorumları gör</a></div><div class="review-toolbar"><small>5 değerlendirme · 18 Aralık 2026 tarihinde alındı</small><div class="review-controls"><button type="button" data-review-pause aria-label="Otomatik geçişi duraklat" aria-pressed="false">Ⅱ</button><button type="button" data-review-prev aria-label="Önceki yorum">‹</button><button type="button" data-review-next aria-label="Sonraki yorum">›</button></div></div><div class="review-track" tabindex="0" aria-label="Müşteri yorumları, yatay kaydırılabilir">'+cards+'</div><div class="review-dots" aria-label="Yorum seçimi">'+reviewRows.map((_,i)=>'<button type="button" data-review-dot="'+i+'" aria-label="'+(i+1)+'. yorum"'+(i===0?' aria-current="true"':'')+'></button>').join('')+'</div><div class="review-branch-links"><span>Diğer şubelerimizin Google profilleri</span><a href="https://maps.app.goo.gl/T6iwzqCBJyV3W96V7" target="_blank" rel="noopener noreferrer">Bursa İnegöl</a><a href="https://maps.app.goo.gl/dEmMgHCEVCQDjEGSA" target="_blank" rel="noopener noreferrer">Kocaeli Gebze</a></div></section>';
}
