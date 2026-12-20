// One content build, two visual treatments. Both previews stay out of the production sitemap.
const arrow='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19 19 5M6 5h13v13"/></svg>';
const footer=`<label class="appearance">Tasarım ve renk
 <select id="appearance">
  <optgroup label="Kıyı"><option value="kiyi">Kıyı</option><option value="bulut">Mavi saat</option><option value="cam">Çam</option><option value="aksam">Gün batımı</option></optgroup>
  <optgroup label="Klasik"><option value="klasik">Klasik</option><option value="gumus">Gümüş</option><option value="buz">Buz mavisi</option><option value="ada">Adaçayı</option><option value="mercan">Mercan</option></optgroup>
 </select></label>`;

// Each path remains a complete document. Only the default preference and asset roots differ.
export function variants(page,base,route,revision){
 const build=scenic=>{
  const files=scenic?base+'../':base;
  let html=page.replace('data-tone="gumus"',scenic?
     'data-tone="kiyi" data-design="kiyi" data-palette="kiyi" data-scheme="dark"':
     'data-tone="klasik" data-design="kiyi" data-palette="kiyi" data-scheme="light"')
   .replace('data-root="','data-files="'+files+'" data-root="')
   .replace(/(href|src)="((?:\.\.?\/)+)(assets\/|design\.css|portal\.css|ui\.js|config\.js|support\.js|support\.css)/g,(_,key,path,item)=>key+'="'+files+item)
   .replace('</head>',`<link id="coast-style" rel="stylesheet" href="${files}kiyi.css${revision}" media="all">
<link rel="stylesheet" href="${files}inner.css${revision}"><script src="${files}theme.js${revision}"></script></head>`)
   .replace('<div class="legal">','<div class="legal">'+footer)
   .replace(/<img [^>]*src="[^"]*assets\/ototr-logo\.svg"[^>]*>/,img=>img.replace('<img ','<img class="classic-only" ')+img.replace('<img ','<img class="coast-only" ').replace('ototr-logo.svg','ototr-logo-beyaz.svg').replace('alt="OtoTR Ekspertiz"','alt=""'));
  const studio=`<div class="tones studio-palette" role="group" aria-label="Klasik renkler">
    ${[['gumus','Gümüş'],['buz','Buz mavisi'],['ada','Adaçayı'],['mercan','Mercan']].map(([tone,label])=>`<button type="button" data-tone="${tone}" title="${label}" aria-label="${label}" aria-pressed="${tone==='gumus'}"></button>`).join('')}
    <button type="button" data-switch="kiyi" class="tone-switch" title="Kıyı">Kıyı</button>
   </div>`;
  const tint=`<div class="tones shore-palette" role="group" aria-label="Renk ve tasarım seçimi">
    <button data-tone="kiyi" title="Kıyı" aria-label="Kıyı" aria-pressed="${scenic}"></button>
    <button data-tone="bulut" title="Mavi saat" aria-label="Mavi saat" aria-pressed="false"></button>
    <button data-tone="cam" title="Çam" aria-label="Çam" aria-pressed="false"></button>
    <button data-tone="aksam" title="Gün batımı" aria-label="Gün batımı" aria-pressed="false"></button>
    <button data-tone="klasik" class="tone-switch" title="Klasik" aria-label="Klasik" aria-pressed="${!scenic}">Klasik</button>
   </div>`;
  const headerTheme=`<div class="header-theme" id="header-theme">
    <button type="button" class="theme-trigger" id="theme-trigger" aria-label="Renk ve tasarım seçimi" aria-controls="header-theme-options" aria-expanded="false" title="Renk ve tasarım seçimi"><span aria-hidden="true"></span></button>
    <div id="header-theme-options" class="header-theme-options">${studio}${tint}</div>
   </div>`;
  html=html.replace('<button class="menu-button"',headerTheme+'<button class="menu-button"');
  if(route)return html;


  const gateways=`<div class="wrap gateways" aria-label="Hızlı erişim">
      <a class="gateway" href="#paketler">
       <img src="${files}assets/c1.webp" width="1600" height="900" alt="" loading="lazy" decoding="async">
       <div><i data-i="compare"></i><h2>Ekspertiz Paketleri</h2><span>Kapsamı ve fiyatları incele ${arrow}</span></div>
      </a>
      <a class="gateway" href="#subeler">
       <img src="${files}assets/nilufer.webp" width="1600" height="900" alt="" loading="lazy" decoding="async">
       <div><i data-i="pin"></i><h2>En yakın şube</h2><span>Şubeleri keşfet ${arrow}</span></div>
      </a>
      <a class="gateway join" href="${base}franchise/">
       <img src="${files}assets/franchise.webp" width="1586" height="992" alt="" loading="lazy" decoding="async">
       <div><i data-i="store"></i><h2>Franchise</h2><span>İş ortağımız olun ${arrow}</span></div>
      </a>
     </div>`;
  return html
   .replace(/<div class="tones"[\s\S]*?<\/div>/,classic=>classic.replace('class="tones"','class="tones studio-palette"').replace('</div>','<button data-switch="kiyi" class="tone-switch" title="Kıyı">Kıyı</button></div>')+tint)
   .replace('<div class="studio">','<div class="horizon coast-only"></div><div class="studio">')
   .replace(/<img [^>]*src="[^"]*assets\/hero\.webp"[^>]*>/,img=>{
     const shore=img.replace('<img ','<img class="coast-only" ').replace('hero.webp','kiyi.webp').replace('Stüdyoda gümüş renkli spor otomobil','Dağların önünde, göl kıyısında gümüş renkli otomobil');
     const responsive=(img,name)=>img.replace('src="'+files+'assets/'+name+'.webp"','src="'+files+'assets/'+name+'.webp" srcset="'+files+'assets/'+name+'-768.webp 768w, '+files+'assets/'+name+'-1200.webp 1200w, '+files+'assets/'+name+'.webp 1536w" sizes="(max-width: 760px) 100vw, 70vw"');
     return responsive(shore,'kiyi');
   })
   .replace('<span class="stripes" aria-hidden="true"></span>Bağımsız Oto Ekspertiz','<span class="stripes classic-only" aria-hidden="true"></span><span class="coast-only"><i data-i="shield"></i></span>Bağımsız Oto Ekspertiz')
   .replace(/<p>Kaportadan motora,(.*?)<\/p>/,'<p>Aracın kaportasını, motorunu ve mekanik aksamını inceliyor, bulguları fotoğraflarla raporluyoruz.</p>')
   .replace('<section class="wrap block" id="paketler">',gateways+'<section class="wrap block" id="paketler">');
 };
 return {classic:build(false),coast:build(true)};
}
