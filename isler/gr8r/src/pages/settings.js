/* =====================================================================
   SETTINGS · AUTH · ONBOARDING · DESIGN SYSTEM · SYSTEM STATES
   ===================================================================== */
import { dOff, esc, fmtDate, parse } from '../core/utils.js';
import { ic, wsLogo } from '../core/icons.js';
import { D, S, me } from '../core/store.js';
import { av, pIcon } from '../ui/helpers.js';
import { permsTable, roleName, teamsGrid } from './members.js';
import { page404 } from './errors.js';
import { SHORTCUTS } from '../overlays/modals.js';
import { profilePhotoButton } from '../features/profile-photo.js';

export const SET_NAV = [
  [
    'Genel',
    [
      ['workspace', 'Çalışma alanı', 'building-2'],
      ['appearance', 'Görünüm', 'palette'],
      ['language', 'Dil', 'languages'],
      ['datetime', 'Tarih ve saat', 'clock'],
    ],
  ],
  [
    'Çalışma alanı',
    [
      ['members', 'Üyeler', 'users'],
      ['teams', 'Ekipler', 'users-round'],
      ['projects', 'Projeler', 'folder-kanban'],
      ['permissions', 'Yetkiler', 'shield'],
    ],
  ],
  [
    'Bildirimler',
    [
      ['notif-email', 'E-posta', 'mail'],
      ['notif-push', 'Anlık bildirimler', 'smartphone'],
      ['notif-mentions', 'Bahsetmeler', 'at-sign'],
      ['notif-assign', 'Görev atamaları', 'user-check'],
    ],
  ],
  [
    'Kişisel',
    [
      ['profile', 'Profil', 'user'],
      ['preferences', 'Tercihler', 'sliders-horizontal'],
      ['shortcuts', 'Klavye kısayolları', 'keyboard'],
    ],
  ],
  [
    'Güvenlik',
    [
      ['password', 'Parola', 'key-round'],
      ['sessions', 'Oturumlar', 'monitor-smartphone'],
      ['2fa', 'İki adımlı doğrulama', 'shield-check'],
    ],
  ],
  [
    'Faturalandırma',
    [
      ['plan', 'Abonelik planı', 'gem'],
      ['payment', 'Ödeme', 'credit-card'],
      ['invoices', 'Faturalar', 'receipt'],
    ],
  ],
];
export function srow(t, d, ctl) {
  const label = typeof t === 'string' && !t.includes('<') ? esc(t) : null;
  const control = label ? ctl.replace(/aria-label="[^"]+"/, `aria-label="${label}"`) : ctl;
  return `<div class="srow"><div><div class="t">${t}</div>${d ? `<div class="d">${d}</div>` : ''}</div><div class="row">${control}</div></div>`;
}
export const tog = (k, on, src = 'pref') =>
  `<input type="checkbox" class="toggle" data-in="${src}Toggle" data-k="${k}" ${on ? 'checked' : ''} aria-label="${k}">`;
export const sel = (k, opts, v) =>
  `<select class="select" style="width:auto;min-width:180px" data-in="prefSel" data-k="${k}" aria-label="${k}">${opts
    .map(o => {
      const [val, n] = Array.isArray(o) ? o : [o, o];
      return `<option value="${val}" ${String(v) === String(val) ? 'selected' : ''}>${n}</option>`;
    })
    .join('')}</select>`;
export function pageSettings() {
  const sec = S.ui.params.sec || S.ui.settings || 'appearance';
  const title = SET_NAV.flatMap(g => g[1]).find(x => x[0] === sec) || ['appearance', 'Görünüm'];
  return `<div class="set">
    <nav class="set-nav" aria-label="Ayarlar">${SET_NAV.map(([g, items]) => `<div class="gh">${g}</div>${items.map(([k, n, i]) => `<button class="sitem ${sec === k ? 'on' : ''}" data-a="go" data-r="settings" data-sec="${k}">${ic(i, 15)}<span>${n}</span></button>`).join('')}`).join('')}</nav>
    <div class="set-body" data-keep="set:${sec}"><div class="set-in">${settingsBody(sec, title[1])}</div></div>
  </div>`;
}
export function settingsBody(sec, title) {
  const P = S.prefs;
  const d = D();
  const np = d.notifPrefs;
  const H = lead => `<h1>${title}</h1><p class="lead">${lead}</p>`;
  const demo = new URLSearchParams(location.search).has('demo');
  if (!demo && ['password', 'sessions', '2fa'].includes(sec)) {
    return H('Oturum, parola ve doğrulama ayarları OTOTR ERP hesabınıza bağlıdır.');
  }
  if (!demo && ['plan', 'payment', 'invoices'].includes(sec)) {
    return H('Abonelik, ödeme ve fatura bilgileri için OTOTR Finans ekibine başvurun.');
  }
  switch (sec) {
    case 'workspace':
      return (
        H('Çalışma alanınızın adı, adresi ve görünümü.') +
        `
      <form data-submit="saveWorkspace">
      <div class="sblock" style="margin-top:0"><div class="row" style="gap:14px;margin-bottom:18px">${wsLogo(d.ws, 52)}<div><div class="label" style="margin-bottom:6px">Çalışma alanı simgesi</div><div class="swatches">${['#2F2E2A', '#5A67D8', '#3B82C4', '#23918A', '#C54B78', '#C48A1E'].map(c => `<button type="button" class="sw ${d.ws.c === c ? 'on' : ''}" style="--c:${c};width:22px;height:22px" data-a="wsColor" data-v="${c}" aria-label="Renk ${c}"></button>`).join('')}</div></div></div>
      <div class="col" style="gap:14px;max-width:440px"><div class="field"><label class="label" for="ws-name">Çalışma alanı adı</label><input class="input" id="ws-name" value="${esc(d.ws.name)}"></div>
<div class="field"><label class="label" for="ws-url">Çalışma alanı adresi</label><input class="input" id="ws-url" value="${esc(location.origin + location.pathname)}" readonly></div>
      <div><button class="btn btn-primary" data-a="saveWorkspace" id="ws-save">Değişiklikleri kaydet</button></div></div></div></form>
      <div class="sblock"><h2 style="color:var(--red)">Kalıcı işlemler</h2>${srow('Çalışma alanını sil', 'Çalışma alanı ve içindeki projeler, görevler ve dosyalar kalıcı olarak silinir.', `<button class="btn btn-danger-ghost" style="border:1px solid color-mix(in srgb,var(--red) 35%,transparent)" data-a="delWorkspace">Çalışma alanını sil</button>`)}</div>`
      );
    case 'appearance':
      return (
        H('Bu cihazda OTOTR Görevler’in görünümünü kişiselleştirin.') +
        `
      <div class="sblock" style="margin-top:0"><h2>Tema</h2><div class="themecards" style="margin-top:12px" role="radiogroup" aria-label="Tema">${[
        ['light', 'Açık'],
        ['dark', 'Koyu'],
        ['system', 'Sistem'],
      ]
        .map(([k, n]) => {
          const L = { bg: '#FBFAF8', s: '#F2F1EE', t: '#1D1C1A', b: '#E3E1DC', a: '#4B5BD6' },
            Dk = { bg: '#1D1D1C', s: '#151514', t: '#ECEAE5', b: '#333230', a: '#8E9AF3' };
          const pv = c =>
            `<div class="s" style="background:${c.s}"><i style="background:${c.b};width:70%"></i><i style="background:${c.a};width:55%"></i><i style="background:${c.b};width:80%"></i><i style="background:${c.b};width:60%"></i></div><div class="m" style="background:${c.bg}"><i style="background:${c.t};width:45%;height:7px"></i><i style="background:${c.b}"></i><i style="background:${c.b};width:80%"></i><i style="background:${c.a};width:30%;height:10px;margin-top:4px"></i></div>`;
          return `<button class="tcard ${P.theme === k ? 'on' : ''}" role="radio" aria-checked="${P.theme === k}" data-a="setTheme" data-v="${k}"><div class="tprev" style="${k === 'system' ? 'grid-template-columns:1fr 1fr;display:grid' : ''}">${k === 'system' ? `<div style="display:grid;grid-template-columns:30% 1fr">${pv(L)}</div><div style="display:grid;grid-template-columns:30% 1fr">${pv(Dk)}</div>` : pv(k === 'light' ? L : Dk)}</div><span class="row" style="font-weight:500;font-size:13px;gap:6px">${ic(k === 'light' ? 'sun' : k === 'dark' ? 'moon' : 'monitor', 14)}${n}${P.theme === k ? `<span class="sp"></span><span style="color:var(--accent)">${ic('circle-check', 15)}</span>` : ''}</span></button>`;
        })
        .join('')}</div></div>
      <div class="sblock"><h2>Vurgu rengi</h2>${srow(
        'Vurgu',
        'Ana düğmelerde, odak göstergelerinde ve seçili öğelerde kullanılır.',
        `<div class="swatches" role="radiogroup" aria-label="Vurgu rengi">${[
          ['indigo', '#4B5BD6', 'Çivit mavisi'],
          ['blue', '#2F6CD4', 'Mavi'],
          ['violet', '#7348CC', 'Mor'],
          ['teal', '#1A7F7A', 'Petrol yeşili'],
          ['rose', '#B93D68', 'Gül kurusu'],
          ['graphite', '#34332F', 'Grafit'],
        ]
          .map(
            ([k, c, name]) =>
              `<button class="sw ${P.accent === k ? 'on' : ''}" style="--c:${c}" role="radio" aria-checked="${P.accent === k}" data-a="setPref" data-k="accent" data-v="${k}" aria-label="${name}" data-tip="${name}">${P.accent === k ? ic('check', 13) : ''}</button>`,
          )
          .join('')}</div>`,
      )}</div>
      <div class="sblock"><h2>Görünüm yoğunluğu</h2>
        ${srow('Kenar menüsü yoğunluğu', 'Sıkışık görünüm ekrana daha fazla proje sığdırır.', `<div class="seg">${['comfortable', 'compact'].map(k => `<button class="${P.side === k ? 'on' : ''}" data-a="setPref" data-k="side" data-v="${k}">${k === 'compact' ? 'Sıkışık' : 'Rahat'}</button>`).join('')}</div>`)}
        ${srow('Görev görünümü', 'Liste satırlarının yüksekliğini ve pano kartlarının iç boşluğunu ayarlar.', `<div class="seg">${['comfortable', 'compact'].map(k => `<button class="${P.density === k ? 'on' : ''}" data-a="setPref" data-k="density" data-v="${k}">${k === 'compact' ? 'Sıkışık' : 'Rahat'}</button>`).join('')}</div>`)}
        ${srow(
          'Animasyon',
          'Panellerde, pencerelerde ve geçişlerde animasyonu azaltır.',
          sel(
            'motion',
            [
              ['system', 'Sistem ayarını kullan'],
              ['reduce', 'Animasyonu azalt'],
            ],
            P.motion,
          ),
        )}
      </div>`
      );
    case 'language':
      return (
        H('Arayüz dili ve bölgesel biçimler.') +
        srow(
          'Dil',
          'Arayüzün görüntülendiği dil.',
          '<span>Türkçe</span>',
        ) +
        srow('Yazım denetimi', 'Açıklamalarda ve yorumlarda yazımı denetler.', tog('spell', P.spell !== false))
      );
    case 'datetime': {
      const exampleDate = P.dateFmt === 'MMM d'
        ? new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short' }).format(parse(dOff(8)))
        : fmtDate(dOff(8));
      return (
        H('Çalışma alanında kullanılan tarih ve saat biçimleri.') +
        srow(
          'Saat dilimi',
          'Terminler ve hatırlatmalar için kullanılır.',
          sel('tz', [
            ['(GMT+03:00) Istanbul', '(GMT+03.00) İstanbul'],
            ['(GMT-08:00) Pacific Time', '(GMT−08.00) Pasifik'],
            ['(GMT-05:00) Eastern Time', '(GMT−05.00) Doğu Amerika'],
            ['(GMT+00:00) London', '(GMT+00.00) Londra'],
            ['(GMT+01:00) Berlin', '(GMT+01.00) Berlin'],
            ['(GMT+08:00) Singapore', '(GMT+08.00) Singapur'],
          ], P.tz),
        ) +
        srow(
          'Tarih biçimi',
          `Önizleme <b>${exampleDate}</b>`,
          sel(
            'dateFmt',
            [
              ['MMM d', '1 Eki'],
              ['d/M', '1/10'],
              ['M/d', '10/1'],
              ['yyyy-MM-dd', '2026-10-01'],
            ],
            P.dateFmt,
          ),
        ) +
        srow(
          'Haftanın ilk günü',
          'Takvimleri ve zaman çizelgesini etkiler.',
          sel(
            'weekStart',
            [
              ['1', 'Pazartesi'],
              ['0', 'Pazar'],
              ['6', 'Cumartesi'],
            ],
            P.weekStart,
          ),
        ) +
        srow(
          'Saat biçimi',
          '',
          sel(
            'timeFmt',
            [
              ['12', '12 saatlik (ÖS 2.30)'],
              ['24', '24 saatlik (14.30)'],
            ],
            P.timeFmt || '12',
          ),
        )
      );
    }
    case 'members':
      return (
        H(`${esc(d.ws.name)} çalışma alanına ${d.members.length} üye erişebiliyor.`) +
        `<div class="row" style="margin-bottom:12px"><button class="btn btn-primary" data-a="invite">${ic('user-plus', 14)}Invite member</button><button class="btn btn-secondary" data-a="go" data-r="members">Üye dizinini aç</button></div>
      <div class="panel" style="overflow:hidden">${d.members.map(m => `<div class="mini" style="min-height:52px;cursor:default" data-ctx="member" data-id="${m.id}">${av(m.id, 'md', false)}<div class="grow"><div style="font-weight:500">${esc(m.name)}</div><div class="faint" style="font-size:12px">${esc(m.email)}</div></div>${m.status === 'invited' ? '<span class="badge amber">Davet edildi</span>' : ''}${m.role === 'Owner' ? `<span class="pillbtn">${ic('crown', 13)}Sahip</span>` : `<button class="pillbtn bordered" data-a="pop" data-pop="role" data-id="${m.id}">${esc(roleName(m.role))}${ic('chevron-down', 12)}</button>`}<button class="ibtn ibtn-sm" data-a="ctxBtn" data-ctx="member" data-id="${m.id}" aria-label="Seçenekler">${ic('ellipsis', 14)}</button></div>`).join('')}</div>`
      );
    case 'teams':
      return H('Ekipler, üyeleri ve projeleri bir araya getirir.') + teamsGrid();
    case 'projects': {
      const arch = d.projects.filter(p => p.archived);
      return (
        H('Yeni projelerin varsayılanları ve arşivdeki projeler.') +
        srow(
          'Varsayılan proje görünümü',
          'Projeyi açtığınızda gösterilen sekme.',
          sel(
            'defaultTab',
            [
              ['board', 'Pano'],
              ['list', 'Liste'],
              ['table', 'Tablo'],
              ['overview', 'Genel bakış'],
              ['timeline', 'Zaman çizelgesi'],
            ],
            P.defaultTab || 'board',
          ),
        ) +
        srow('Tamamlanan görevleri panoda göster', '', tog('showDoneBoard', P.showDoneBoard !== false)) +
        `<div class="sblock"><h2>Arşivlenen projeler</h2>${arch.length ? arch.map(p => `<div class="srow"><div class="row">${pIcon(p, '', 14)}<b style="font-weight:500">${esc(p.name)}</b></div><div class="row"><button class="btn btn-secondary btn-sm" data-a="restoreProject" data-id="${p.id}">Geri yükle</button><button class="btn btn-danger-ghost btn-sm" data-a="delProject" data-id="${p.id}">Sil</button></div></div>`).join('') : `<p class="faint" style="padding:12px 0">Arşivlenen proje yok. Arşivlenen projelerin görevleri saklanır ve projeler kenar menüsünden gizlenir.</p>`}<div style="margin-top:12px"><button class="btn btn-secondary btn-sm" data-a="go" data-r="archive">${ic('archive', 13)}Open archive</button></div></div>`
      );
    }
    case 'permissions':
      return (
        H('Her rolün yapabileceği işlemleri belirleyin.') +
        srow('Üyeler proje oluşturabilir', '', tog('permCreate', P.permCreate !== false)) +
        srow('Üyeler misafir davet edebilir', 'Misafirler eklendikleri projeleri görür.', tog('permGuests', P.permGuests !== false)) +
        srow('Herkese açık paylaşım bağlantılarına izin ver', 'Bağlantıya sahip herkes projeyi görebilir.', tog('permPublic', !!P.permPublic)) +
        `<div class="sblock"><h2>Rol yetkileri</h2><div style="margin-top:12px">${permsTable()}</div></div>`
      );
    case 'notif-email':
      return (
        H('Almak istediğiniz e-posta bildirimlerini seçin.') +
        srow('Bahsetmeler', 'Biri @ işaretiyle sizden bahsettiğinde.', tog('email_mention', np.email_mention, 'np')) +
        srow('Atamalar', 'Size bir görev atandığında.', tog('email_assign', np.email_assign, 'np')) +
        srow('Yorumlar', 'Oluşturduğunuz veya size atanmış görevlerde.', tog('email_comment', np.email_comment, 'np')) +
        srow('Günlük özet', 'Değişikliklerin hafta içi her gün saat 08.00’de gönderilen özeti.', tog('email_digest', np.email_digest, 'np'))
      );
    case 'notif-push':
      return (
        H('Masaüstü ve mobil bildirimleri.') +
        srow('Bahsetmeler', '', tog('push_mention', np.push_mention, 'np')) +
        srow('Atamalar', '', tog('push_assign', np.push_assign, 'np')) +
        srow('Yorumlar', '', tog('push_comment', np.push_comment, 'np')) +
        srow('Termin hatırlatmaları', 'Görevin bitiş tarihinden bir gün önce.', tog('push_due', np.push_due, 'np'))
      );
    case 'notif-mentions':
      return (
        H('Hangi bahsetmelerden bildirim alacağınızı seçin.') +
        srow('Yorumlarda ve açıklamalarda @ ile bahsetmeler', '', tog('mention_all', np.mention_all, 'np')) +
        srow('Ekipten bahsetmeler', 'Ekibinizden bahsedildiğinde, örneğin @Ürün.', tog('mention_team', np.mention_team !== false, 'np')) +
        srow('Çalışma alanından bahsetmeler', 'Herkese yönelik duyurular.', tog('mention_ws', !!np.mention_ws, 'np'))
      );
    case 'notif-assign':
      return (
        H('Size atanan görevlerle ilgili güncellemeler.') +
        srow("Bana bir görev atandığında", '', tog('assign_self', np.assign_self, 'np')) +
        srow('Görevimin durumu değiştiğinde', '', tog('assign_status', np.assign_status !== false, 'np')) +
        srow('Görevimin süresi geçtiğinde', '', tog('assign_over', np.assign_over !== false, 'np'))
      );
    case 'profile': {
      const err = S.ui.errors.pname2;
      return (
        H(new URLSearchParams(location.search).has('demo')?'Çalışma alanında diğer üyelere nasıl göründüğünüzü düzenleyin.':'Ad, hesap ve yetki bilgileri İK merkezinden yönetilir. Profil fotoğrafınızı ve simge renginizi buradan değiştirebilirsiniz.') +
        `<form data-submit="saveProfile" class="col" style="gap:16px;max-width:440px">
      <div class="row" style="gap:14px">${av(d.me, 'xl', false)}<div><div class="label" style="margin-bottom:6px">Profil simgesi rengi</div><div class="swatches">${['#5A67D8', '#C54B78', '#3B82C4', '#23918A', '#C48A1E', '#8662C9'].map(c => `<button type="button" class="sw ${me().c === c ? 'on' : ''}" style="--c:${c};width:22px;height:22px" data-a="avColor" data-v="${c}" aria-label="Renk"></button>`).join('')}</div></div></div>
      <div>${profilePhotoButton(d.me)}</div>
      <div class="field"><label class="label" for="pf-name">Ad soyad</label><input class="input ${err ? 'is-error' : ''}" id="pf-name" value="${esc(P.name)}" ${new URLSearchParams(location.search).has('demo')?'':'readonly'}>${err ? `<span class="err">${ic('circle-alert', 12)}${err}</span>` : ''}</div>
      <div class="field"><label class="label" for="pf-title">Unvan</label><input class="input" id="pf-title" placeholder="İK’da belirtilmedi" value="${esc(new URLSearchParams(location.search).has('demo')?P.title:me().title==='OTOTR'?'':me().title||'')}" ${new URLSearchParams(location.search).has('demo')?'':'readonly'}></div>
      <div class="field"><label class="label" for="pf-email">E-posta</label><input class="input" id="pf-email" value="${esc(me().email)}" disabled><span class="hint">Giriş e-postanızı değiştirmek için çalışma alanı yöneticisine başvurun.</span></div>
      <div><button class="btn btn-primary" data-a="saveProfile" id="pf-save">${new URLSearchParams(location.search).has('demo')?'Profili kaydet':'İK hesap yönetimini aç'}</button></div></form>`
      );
    }
    case 'preferences':
      return (
        H('Kişisel çalışma tercihlerinizi belirleyin.') +
        srow(
          'Açılışta göster',
          'OTOTR Görevler açıldığında gösterilen sayfa.',
          sel(
            'home',
            [
              ['home', 'Ana sayfa'],
              ['mytasks', 'Görevlerim'],
              ['inbox', 'Gelen kutusu'],
            ],
            P.home,
          ),
        ) +
        srow(
          'Görevleri şu görünümde aç',
          'Yan panel, listedeki konumunuzu korur.',
          sel(
            'openTasks',
            [
              ['drawer', 'Yan panel'],
              ['full', 'Tam sayfa'],
            ],
            P.openTasks,
          ),
        ) +
        srow('Görevleri silmeden önce onay iste', '', tog('confirmDel', P.confirmDel !== false))
      );
    case 'shortcuts':
      return (
        H('Klavye kısayollarıyla işlemlere hızlı ulaşın.') +
        SHORTCUTS.map(
          ([g, list]) =>
            `<div class="sblock" style="margin-top:18px"><h2>${g}</h2>${list.map(([n, k]) => `<div class="srow" style="padding:9px 0"><span>${n}</span><span class="row" style="gap:4px">${k.map((x, i) => `${i && k[0] === 'G' ? '<span class="faint" style="font-size:11px">sonra</span>' : ''}<kbd>${x}</kbd>`).join('')}</span></div>`).join('')}</div>`,
        ).join('')
      );
    case 'password': {
      const e = S.ui.errors;
      const pw = S.ui.pwNew || '';
      return (
        H("Başka bir yerde kullanmadığınız uzun bir parola seçin.") +
        `${S.ui.pwDone ? `<div class="alert ok" style="margin-bottom:14px">${ic('circle-check', 15)}<span>Parola güncellendi. Diğer oturumlar açık kalır.</span></div>` : ''}<form data-submit="savePassword" class="col" style="gap:14px;max-width:400px">
      <div class="field"><label class="label" for="pw-cur">Mevcut parola</label><input type="password" class="input ${e.pwCur ? 'is-error' : ''}" id="pw-cur" autocomplete="current-password">${e.pwCur ? `<span class="err">${ic('circle-alert', 12)}${e.pwCur}</span>` : ''}</div>
      <div class="field"><label class="label" for="pw-new">Yeni parola</label><input type="password" class="input ${e.pwNew ? 'is-error' : ''}" id="pw-new" data-in="pwStrength" value="${esc(pw)}" autocomplete="new-password">${strengthMeter(pw)}${e.pwNew ? `<span class="err">${ic('circle-alert', 12)}${e.pwNew}</span>` : '<span class="hint">En az 10 karakter, bir sayı veya simge kullanın.</span>'}</div>
      <div class="field"><label class="label" for="pw-conf">Yeni parolayı doğrula</label><input type="password" class="input ${e.pwConf ? 'is-error' : ''}" id="pw-conf" autocomplete="new-password">${e.pwConf ? `<span class="err">${ic('circle-alert', 12)}${e.pwConf}</span>` : ''}</div>
      <div><button class="btn btn-primary" data-a="savePassword" id="pw-save">Parolayı güncelle</button></div></form>`
      );
    }
    case 'sessions':
      return (
        H('Hesabınızda oturumu açık olan cihazlar.') +
        d.sessions
          .map(s =>
            srow(
              `<span class="row" style="gap:8px">${ic(s.dev.includes('iPhone') ? 'smartphone' : 'monitor', 15)}${esc(s.dev)}${s.cur ? '<span class="badge green">Bu cihaz</span>' : ''}</span>`,
              `${esc(s.loc)} · ${esc(s.at)}`,
              s.cur ? '' : `<button class="btn btn-secondary btn-sm" data-a="revokeSession" data-id="${s.id}">Oturumu kapat</button>`,
            ),
          )
          .join('') +
        `<div style="margin-top:16px"><button class="btn btn-danger-ghost" data-a="revokeAll" ${d.sessions.length > 1 ? '' : 'disabled'}>Diğer tüm oturumları kapat</button></div>`
      );
    case '2fa':
      return (
        H('Girişe ikinci bir doğrulama adımı ekleyin.') +
        (d.tfa
          ? `<div class="alert ok">${ic('shield-check', 16)}<div><b>İki adımlı doğrulama açık.</b><div class="muted">Yeni bir cihazda giriş yaparken doğrulama uygulamanızdan kod girersiniz.</div></div></div><div class="sblock"><h2>Kurtarma kodları</h2><p class="muted" style="font-size:13px">Kodları güvenli bir yerde saklayın. Her kod tek kullanımlıktır.</p><div style="display:grid;grid-template-columns:repeat(2,max-content);gap:6px 28px;font-family:var(--mono);font-size:13px;padding:14px;border:1px solid var(--border);border-radius:var(--r);background:var(--sunken);user-select:all">${['7KQ2-M8PX', 'D4TN-9WRE', 'HV3C-QZ6L', 'P2YB-J7SK', 'R9FG-4NUD', 'X6MA-T3HE'].map(c => `<span>${c}</span>`).join('')}</div><div style="margin-top:14px"><button class="btn btn-danger-ghost" data-a="disable2fa">İki adımlı doğrulamayı kapat</button></div></div>`
          : S.ui.tfaSetup
            ? `<div class="panel" style="padding:18px;display:flex;gap:20px;flex-wrap:wrap"><div style="width:132px;height:132px;display:grid;grid-template-columns:repeat(11,1fr);gap:1px;padding:8px;background:#fff;border-radius:8px;border:1px solid var(--border)" aria-label="QR kodu">${Array.from(
                { length: 121 },
                (_, i) => {
                  const r = Math.floor(i / 11),
                    c = i % 11;
                  const f = (r < 3 && c < 3) || (r < 3 && c > 7) || (r > 7 && c < 3);
                  const on = f ? !((r === 1 && c === 1) || (r === 1 && c === 9) || (r === 9 && c === 1)) : (i * 7919) % 13 < 6;
                  return `<i style="background:${on ? '#1D1C1A' : '#fff'}"></i>`;
                },
              ).join('')}</div>
        <div class="grow col" style="gap:10px;min-width:220px"><div><b>1. QR kodunu tarayın</b><div class="muted" style="font-size:13px">1Password, Authy veya Google Authenticator kullanın.</div></div><div><b>2. Altı haneli kodu girin</b></div><form data-submit="verify2fa" class="row"><input class="input mono ${S.ui.errors.tfa ? 'is-error' : ''}" id="tfa-code" inputmode="numeric" maxlength="6" placeholder="000000" style="width:130px;letter-spacing:.2em;font-size:15px" autofocus><button class="btn btn-primary" data-a="verify2fa">Doğrula</button><button type="button" class="btn btn-ghost" data-a="cancel2fa">İptal</button></form>${S.ui.errors.tfa ? `<span class="err">${ic('circle-alert', 12)}${S.ui.errors.tfa}</span>` : '<span class="hint">Demo sürümünde herhangi bir altı haneli kod kabul edilir.</span>'}</div></div>`
            : `<div class="panel" style="padding:18px" ><div class="row" style="gap:14px;align-items:flex-start"><span class="ftype" style="--c:var(--amber);width:36px;height:36px">${ic('shield-alert', 18)}</span><div class="grow"><b>İki adımlı doğrulama kapalı</b><p class="muted" style="margin:4px 0 12px;font-size:13px">Parolanıza ek olarak doğrulama uygulamasından alınan kodla hesabınızı koruyun.</p><button class="btn btn-primary" data-a="setup2fa">İki adımlı doğrulamayı kur</button></div></div></div>`)
      );
    case 'plan':
      return (
        H('Aboneliğiniz ve kullanım bilgileriniz.') +
        `<div class="panel" style="padding:18px;margin-bottom:18px"><div class="row" style="flex-wrap:wrap"><div><div class="eyebrow">Mevcut plan</div><div style="font-size:20px;font-weight:600;letter-spacing:-.015em;margin-top:4px">${esc(d.plan || 'Team')} <span class="muted" style="font-size:14px;font-weight:400">· üye başına aylık 12 $</span></div><div class="muted" style="font-size:13px">Yenileme ${fmtDate(dOff(7), true)} · Aylık ödeme</div></div><span class="sp"></span><button class="btn btn-secondary" data-a="go" data-r="settings" data-sec="invoices">Faturaları görüntüle</button></div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:18px;margin-top:18px">${[
        ['Üyeler', d.members.length, 10, ''],
        ['Depolama', 12.4, 100, ' GB'],
        ['Projeler', d.projects.length, 50, ''],
      ]
        .map(
          ([n, v, m, u]) =>
            `<div><div class="row" style="font-size:12.5px;margin-bottom:6px"><span class="muted">${n}</span><span class="sp"></span><span class="num">${v}${u} / ${m}${u}</span></div><div class="meter"><i style="width:${(v / m) * 100}%;${v / m > 0.75 ? 'background:var(--amber)' : ''}"></i></div></div>`,
        )
        .join('')}</div></div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px">${[
        ['Free', '$0', ['En fazla 3 üye', 'Sınırsız görev', '5 GB depolama']],
        ['Team', '$12', ['En fazla 50 üye', 'Zaman çizelgeleri ve özel görünümler', '100 GB depolama', 'Misafir erişimi']],
        ['Business', '$24', ['Sınırsız üye', 'Gelişmiş izinler', 'SAML SSO', '1 TB depolama']],
      ]
        .map(([n, pr, fs]) => {
          const cur = (d.plan || 'Team') === n;
          return `<div class="plan ${cur ? 'cur' : ''}"><div class="row"><b>${n}</b>${cur ? '<span class="badge accent">Kullanımda</span>' : ''}</div><div class="pr">${pr}<span class="muted" style="font-size:12.5px;font-weight:400"> / üye / ay</span></div><ul>${fs.map(f => `<li>${ic('check', 13)}${f}</li>`).join('')}</ul><div style="margin-top:8px">${cur ? `<button class="btn btn-secondary btn-block" disabled>Mevcut plan</button>` : `<button class="btn ${n === 'Business' ? 'btn-primary' : 'btn-secondary'} btn-block" data-a="changePlan" data-v="${n}">${n === 'Free' ? 'Alt plana geç' : 'Üst plana geç'}</button>`}</div></div>`;
        })
        .join('')}</div>`
      );
    case 'payment':
      return (
        H('Ödeme yöntemi ve fatura bilgileri.') +
        srow(
          `<span class="row" style="gap:10px"><span class="ftype" style="--c:var(--blue)">${ic('credit-card', 15)}</span>4242 ile biten Visa</span>`,
          'Son kullanma 08/2028 · Varsayılan',
          `<button class="btn btn-secondary btn-sm" data-a="toastInfo" data-msg="Kart bilgileri güvenli ödeme ekranında güncellenir">Güncelle</button>`,
        ) +
        srow('Fatura e-postası', 'Faturalar ve makbuzlar bu adrese gönderilir.', `<span class="muted" style="user-select:all">hello@gr8rstudio.com</span>`) +
        srow(
          'Fatura adresi',
          '2150 Mission St, San Francisco, CA 94110',
          `<button class="btn btn-secondary btn-sm" data-a="toastInfo" data-msg="Adres, faturalandırma portalından düzenlenir">Düzenle</button>`,
        ) +
        srow('Vergi kimlik numarası', 'Faturalarda gösterilir', `<span class="muted">US EIN ••-•••4410</span>`)
      );
    case 'invoices':
      return (
        H('Bu çalışma alanına ait geçmiş faturalar.') +
        `<div class="panel" style="overflow-x:auto"><table class="perm-t" style="min-width:480px"><thead><tr><th style="padding-left:14px">Fatura</th><th style="text-align:left">Tarih</th><th style="text-align:left">Tutar</th><th style="text-align:left">Durum</th></tr></thead><tbody>${d.invoices.map(i => `<tr><td style="padding-left:14px" class="mono">${i.id}</td><td style="text-align:left" class="num">${fmtDate(i.date, true)}</td><td style="text-align:left" class="num">${i.amt}</td><td style="text-align:left"><span class="badge green">${ic('check', 11)}${i.st}</span></td></tr>`).join('')}</tbody></table></div>`
      );
  }
  return page404();
}
export function strengthMeter(pw) {
  let s = 0;
  if (pw.length >= 8) s++;
  if (pw.length >= 12) s++;
  if (/[0-9]/.test(pw) && /[a-zA-Z]/.test(pw)) s++;
  if (/[^a-zA-Z0-9]/.test(pw)) s++;
  const c = ['var(--red)', 'var(--red)', 'var(--amber)', 'var(--green)', 'var(--green)'][s];
  const n = ['Çok kısa', 'Zayıf', 'Orta', 'İyi', 'Güçlü'][s];
  return pw
    ? `<div class="row" style="gap:8px"><div class="strength grow" aria-hidden="true">${[0, 1, 2, 3].map(i => `<i class="${i < s ? 'on' : ''}" style="--c:${c}"></i>`).join('')}</div><span style="font-size:11.5px;color:${c};width:60px;text-align:right">${n}</span></div>`
    : '';
}
