/* The last locale entry intentionally overrides earlier fallback terminology. */
/* eslint-disable no-dupe-keys */
const words = new Map(Object.entries({
  Home:'Ana Sayfa', Inbox:'Gelen Kutusu', 'My Tasks':'Görevlerim', Favorites:'Favoriler', Notifications:'Bildirimler', Search:'Ara', Overview:'Genel Bakış', Projects:'Projeler', Tasks:'Görevler', Calendar:'Takvim', Timeline:'Zaman Çizelgesi', Members:'Üyeler', Member:'Üye', Teams:'Ekipler', Team:'Ekip', Activity:'Etkinlik', Settings:'Ayarlar', 'Design system':'Tasarım sistemi', 'System states':'Sistem durumları', Archive:'Arşiv',
  'Create task':'Görev oluştur', 'New task':'Yeni görev', 'Add task':'Görev ekle', 'Create project':'Proje oluştur', 'New project':'Yeni proje', 'New team':'Yeni ekip', 'Add member':'Üye ekle', 'Invite people':'Kişileri davet et', 'Quick add':'Hızlı ekle', 'Quick add task':'Hızlı görev ekle', 'Search tasks, projects, people…':'Görev, proje ve kişi ara…', 'Search anything…':'Her yerde ara…', 'Search…':'Ara…',
  'All tasks':'Tüm görevler', 'All projects':'Tüm projeler', 'No project':'Projesiz', 'No team':'Ekipsiz', 'No priority':'Öncelik yok', 'Not set':'Belirtilmedi', 'Due date':'Bitiş tarihi', 'Start date':'Başlangıç tarihi', Assignee:'Sorumlu', Assignees:'Sorumlular', Priority:'Öncelik', Status:'Durum', Project:'Proje', Team:'Ekip', Labels:'Etiketler', Description:'Açıklama', Comments:'Yorumlar', Activity:'Etkinlik', Subtasks:'Alt görevler', Files:'Dosyalar', Details:'Detaylar',
  Backlog:'Bekleyen', 'To Do':'Yapılacak', 'In Progress':'Devam ediyor', Review:'İncelemede', Done:'Tamamlandı', Urgent:'Acil', High:'Yüksek', Medium:'Orta', Low:'Düşük', 'At Risk':'Riskte', Planning:'Planlanıyor', Completed:'Tamamlandı', Active:'Aktif', Archived:'Arşivlendi',
  Save:'Kaydet', Cancel:'Vazgeç', Delete:'Sil', Edit:'Düzenle', Duplicate:'Kopyala', Archive:'Arşivle', Restore:'Geri yükle', Close:'Kapat', Done:'Bitti', Apply:'Uygula', Clear:'Temizle', Reset:'Sıfırla', Filter:'Filtrele', Filters:'Filtreler', Sort:'Sırala', Group:'Grupla', View:'Görünüm', 'Board view':'Pano görünümü', 'List view':'Liste görünümü', 'Table view':'Tablo görünümü', 'Calendar view':'Takvim görünümü', 'Timeline view':'Zaman çizelgesi görünümü',
  'No tasks yet':'Henüz görev yok', 'No projects yet':'Henüz proje yok', 'No results':'Sonuç bulunamadı', 'Nothing here yet':'Burada henüz bir şey yok', 'Loading…':'Yükleniyor…', 'Try again':'Yeniden dene', 'Failed to save':'Kaydedilemedi', 'Your changes couldn’t be saved.':'Değişiklikleriniz kaydedilemedi.', 'Changes saved':'Değişiklikler kaydedildi', 'Save changes':'Değişiklikleri kaydet', 'Create':'Oluştur', 'Create task…':'Görev oluştur…', 'Add a description…':'Açıklama ekle…', 'Add a comment…':'Yorum yaz…', 'Write a comment…':'Yorum yaz…', 'What needs to be done?':'Ne yapılması gerekiyor?',
  Today:'Bugün', Yesterday:'Dün', Tomorrow:'Yarın', 'This week':'Bu hafta', 'Next week':'Gelecek hafta', 'This month':'Bu ay', 'No due date':'Bitiş tarihi yok', 'No start date':'Başlangıç tarihi yok', 'Recently viewed':'Son görüntülenenler', 'Recently updated':'Son güncellenenler', 'Assigned to me':'Bana atananlar', 'Created by me':'Oluşturduklarım', 'Updated by me':'Güncellediklerim', 'Show more':'Daha fazla göster', 'Show less':'Daha az göster', 'Load more':'Daha fazla yükle',
  'Workspace settings':'Çalışma alanı ayarları', 'Personal settings':'Kişisel ayarlar', Appearance:'Görünüm', Notifications:'Bildirimler', Language:'Dil', 'Date format':'Tarih biçimi', 'Week starts on':'Haftanın başlangıcı', 'Sign out':'Çıkış yap', Logout:'Çıkış yap', 'Log out':'Çıkış yap', 'Keyboard shortcuts':'Klavye kısayolları', 'Press / to search':'Aramak için / tuşuna basın', 'Press N to create a task':'Görev oluşturmak için N tuşuna basın',
  'Task name':'Görev adı', 'Project name':'Proje adı', 'Team name':'Ekip adı', 'Add subtask':'Alt görev ekle', 'Add label':'Etiket ekle', 'Add description':'Açıklama ekle', 'No assignee':'Sorumlu yok', 'Unassigned':'Atanmamış', 'Due soon':'Yaklaşan', Overdue:'Gecikmiş', 'Mark complete':'Tamamlandı olarak işaretle', 'Mark incomplete':'Tamamlanmadı olarak işaretle', 'Select all':'Tümünü seç', 'Clear selection':'Seçimi temizle', 'Move to':'Taşı', 'Move to project':'Projeye taşı',
  'Welcome back':'Tekrar hoş geldiniz', 'Email address':'E-posta adresi', Password:'Parola', 'Forgot password?':'Parolanızı mı unuttunuz?', 'Sign in':'Giriş yap', 'Create account':'Hesap oluştur', 'Continue':'Devam et', 'Already have an account?':'Zaten hesabınız var mı?', 'Don’t have an account?':'Hesabınız yok mu?',
  'Gr8r Studio':'OTOTR Görevler', WORKSPACE:'ÇALIŞMA ALANI', 'Help & resources':'Yardım ve kaynaklar', 'New task':'Yeni görev', 'Invite member':'Üye davet et', 'Active projects':'Aktif projeler', 'at risk':'riskte', 'Open tasks':'Açık görevler', 'assigned to you':'size atanan', Completed:'Tamamlanan', 'this week':'bu hafta', 'all on track':'hepsi yolunda', 'need attention':'ilgi gerekiyor', 'My tasks':'Görevlerim', Upcoming:'Yaklaşan', 'Nothing overdue':'Gecikmiş görev yok', 'No tasks here':'Burada görev yok', 'Every task assigned to you is on schedule.':'Size atanan tüm görevler zamanında.', 'Add a task to get things moving.':'İşleri başlatmak için görev ekleyin.', 'View all':'Tümünü gör', 'Project progress':'Proje ilerlemesi', 'All projects':'Tüm projeler', 'Upcoming deadlines':'Yaklaşan tarihler', 'Recent activity':'Son etkinlikler', 'No recent activity':'Henüz etkinlik yok', 'Today':'Bugün', 'Tomorrow':'Yarın', 'This week':'Bu hafta', 'Board':'Pano', 'List':'Liste', 'Table':'Tablo', 'Files':'Dosyalar', 'Grid':'Izgara', 'Help':'Yardım', 'New':'Yeni', 'Create task':'Görev oluştur', 'No priority':'Öncelik yok', 'Due':'Bitiş', 'Start':'Başlangıç', 'Created by':'Oluşturan', 'Updated':'Güncellendi', 'Updated by':'Güncelleyen', 'Created':'Oluşturuldu', 'Sort by':'Sıralama', 'Group by':'Gruplama', 'Filters':'Filtreler', 'Add filter':'Filtre ekle', 'Clear filters':'Filtreleri temizle', 'No filters':'Filtre yok', 'No due date':'Bitiş tarihi yok', 'No start date':'Başlangıç tarihi yok', 'No assignee':'Sorumlu yok', 'Unassigned':'Atanmamış', 'No label':'Etiket yok', 'No labels':'Etiket yok', 'Repeats':'Tekrar', 'Repeat':'Tekrar', 'Never':'Asla', 'Daily':'Günlük', 'Weekly':'Haftalık', 'Monthly':'Aylık', 'Add subtask':'Alt görev ekle', 'Add a subtask and press Enter':'Alt görev yazıp Enter’a basın', 'Attachments':'Ekler', 'Attach files':'Dosya ekle', 'Attach Files':'Dosya ekle', 'Add a comment…':'Yorum yaz…', 'Write a comment…':'Yorum yaz…', 'No comments yet':'Henüz yorum yok', 'No activity yet':'Henüz etkinlik yok', 'Show more':'Daha fazlasını göster', 'Show less':'Daha az göster', 'No team':'Ekipsiz', 'New team':'Yeni ekip', Teams:'Ekipler', 'All teams':'Tüm ekipler', 'Project options':'Proje seçenekleri', 'Task options':'Görev seçenekleri', 'Move to project':'Projeye taşı', 'Move to':'Taşı', 'Mark complete':'Tamamlandı olarak işaretle', 'Mark incomplete':'Tamamlanmadı olarak işaretle', 'Delete task':'Görevi sil', 'Delete project':'Projeyi sil', 'Archive task':'Görevi arşivle', 'Archive project':'Projeyi arşivle', 'Restore task':'Görevi geri yükle', 'Restore project':'Projeyi geri yükle', 'Show archived':'Arşivlenenleri göster', 'Hide archived':'Arşivlenenleri gizle', 'Status':'Durum', 'Priority':'Öncelik', 'Assignee':'Sorumlu', 'Project':'Proje', 'Description':'Açıklama', 'Subtasks':'Alt görevler', 'Comments':'Yorumlar', 'Activity':'Etkinlik', 'Details':'Detaylar', 'Task details':'Görev ayrıntıları', 'Project details':'Proje ayrıntıları', 'Save changes':'Değişiklikleri kaydet', 'Changes saved':'Değişiklikler kaydedildi', 'Could not save':'Kaydedilemedi', 'Try again':'Yeniden dene', 'Search tasks, projects, people…':'Görev, proje veya kişi ara…', 'Search anything…':'Her yerde ara…', 'Search…':'Ara…', 'Nothing found':'Sonuç bulunamadı', 'No results':'Sonuç bulunamadı', 'No tasks found':'Görev bulunamadı', 'No projects found':'Proje bulunamadı', 'Recently viewed':'Son görüntülenenler', 'Recently updated':'Son güncellenenler', 'Keyboard shortcuts':'Klavye kısayolları', 'Press / to search':'Aramak için / tuşuna basın', 'Press N to create a task':'Görev oluşturmak için N tuşuna basın', 'Role permissions':'Rol izinleri', 'Workspace settings':'Çalışma alanı ayarları', 'Personal settings':'Kişisel ayarlar', Appearance:'Görünüm', 'Date format':'Tarih biçimi', 'Week starts on':'Haftanın başlangıcı', 'Show completed tasks on boards':'Panolarda tamamlanan görevleri göster', Assignments:'Atamalar', 'Updates about tasks assigned to you.':'Size atanan görevlerle ilgili güncellemeler.', 'No upcoming tasks':'Yaklaşan görev yok', 'No projects yet':'Henüz proje yok', 'No members yet':'Henüz üye yok', 'Invite people':'Kişileri davet et', 'Invite members':'Üyeleri davet et', 'Member permissions':'Üye izinleri', 'Team settings':'Ekip ayarları', 'Project settings':'Proje ayarları', 'Created just now':'Az önce oluşturuldu', 'just now':'az önce', 'minutes ago':'dakika önce', 'hours ago':'saat önce', 'days ago':'gün önce', 'all day':'tüm gün', 'Due today':'Bugün bitiyor', 'Due tomorrow':'Yarın bitiyor', 'Overdue by':'Gecikme süresi', 'No due date':'Bitiş tarihi yok', 'Start date':'Başlangıç tarihi', 'Due date':'Bitiş tarihi', 'Project name':'Proje adı', 'Task name':'Görev adı', 'Team name':'Ekip adı', 'New project':'Yeni proje', 'New member':'Yeni üye', 'Create project':'Proje oluştur', 'Create team':'Ekip oluştur', 'Create':'Oluştur', 'Save':'Kaydet', 'Cancel':'Vazgeç', 'Delete':'Sil', 'Edit':'Düzenle', 'Duplicate':'Kopyala', 'Archive':'Arşivle', 'Restore':'Geri yükle', 'Close':'Kapat', 'Done':'Bitti', 'Apply':'Uygula', 'Clear':'Temizle', 'Reset':'Sıfırla', 'Filter':'Filtrele', 'Sort':'Sırala', 'Group':'Grupla', 'View':'Görünüm', 'Open':'Açık', 'Closed':'Kapalı', 'In progress':'Devam ediyor', 'To do':'Yapılacak', 'Backlog':'Bekleyen', 'Review':'İncelemede', 'Urgent':'Acil', 'High':'Yüksek', 'Medium':'Orta', 'Low':'Düşük', 'At risk':'Riskte', 'On hold':'Beklemede', 'Active':'Aktif', 'Completed':'Tamamlandı', 'Archived':'Arşivlendi',
}));

for (const [en, tr] of Object.entries({ Task: 'Görev', Manual: 'Elle', 'Sort:': 'Sırala:', 'Group:': 'Grupla:', 'No tasks match these filters.': 'Bu filtrelerle eşleşen görev yok.', 'No tasks found': 'Görev bulunamadı', 'Add a task': 'Görev ekle', 'Create a task': 'Görev oluştur', 'Member since': 'Üyelik tarihi', 'Open task': 'Görevi aç', 'Task options': 'Görev seçenekleri', 'Project options': 'Proje seçenekleri', 'No status': 'Durum yok', 'No labels': 'Etiket yok', 'No comments yet': 'Henüz yorum yok', 'Start the conversation.': 'Sohbeti başlatın.', 'No activity yet': 'Henüz etkinlik yok', 'Settings saved': 'Ayarlar kaydedildi', 'Save settings': 'Ayarları kaydet', 'View all tasks': 'Tüm görevleri gör', 'New task': 'Yeni görev', 'Task details': 'Görev ayrıntıları', 'Due date': 'Bitiş tarihi', 'Created by': 'Oluşturan', 'No due date': 'Bitiş tarihi yok', 'Repeats': 'Tekrarlar', 'Does not repeat': 'Tekrarlama yok', 'Daily': 'Günlük', 'Weekly': 'Haftalık', 'Monthly': 'Aylık', 'Complete task': 'Görevi tamamla', 'Reopen task': 'Görevi yeniden aç', 'Add a subtask': 'Alt görev ekle', 'Add a comment': 'Yorum ekle', Comment: 'Yorum ekle', 'Leave a comment… type @ to mention': 'Yorum yazın… kişiden bahsetmek için @ kullanın', Upload: 'Yükle', 'Task created': 'Görev oluşturuldu', You: 'Siz', 'Search tasks…': 'Görev ara…', 'No results found': 'Sonuç bulunamadı', 'Filters cleared': 'Filtreler temizlendi', 'Blocked by': 'Engelleyen', Estimate: 'Tahmin', 'Add estimate': 'Tahmin ekle', 'Drop Files or click to attach': 'Dosyaları buraya bırakın veya eklemek için tıklayın', 'Add a description...': 'Açıklama ekleyin...', More: 'Daha fazla' })) words.set(en, tr);

// Translate complete UI phrases before the legacy single-word fallback.
// This prevents mixed sentences such as “Nothing Bitiş” or “Siz're ...”.
for (const [en, tr] of Object.entries({
  All: 'Tümü', Everyone: 'Herkes', Unread: 'Okunmamış', People: 'Kişiler',
  Owner: 'Hesap sahibi', Admin: 'Yönetici', Guest: 'İzleyici',
  'Nothing due': 'Yaklaşan son tarih yok', 'Workspace overview': 'Çalışma alanı özeti',
  'across all projects': 'Tüm projeler genelinde', 'pending invite': 'bekleyen davet',
  'Open tasks per person': 'Çalışan başına açık görevler', 'No upcoming milestones': 'Yaklaşan kilometre taşı yok',
  'Completion rate': 'Tamamlanma oranı', 'Tasks by status': 'Duruma göre görevler',
  Portfolio: 'Proje portföyü', Workload: 'İş yükü', Lead: 'Proje sorumlusu', Progress: 'İlerleme',
  'Upcoming milestones': 'Yaklaşan kilometre taşları', 'All statuses': 'Tüm durumlar',
  'Filter by status': 'Duruma göre filtrele', 'Filter by person': 'Kişiye göre filtrele',
  'No favorites yet': 'Henüz favori yok', 'No favorite projects.': 'Favori proje yok.',
  'Star a project or task to pin it here.': 'Burada görmek için bir proje veya görevi favorilere ekleyin.',
  'Browse projects': 'Projeleri incele', 'Open a task and click the star to add it here.': 'Bir görevi açıp yıldız simgesine tıklayın.',
  "Projects and tasks you've starred for quick access.": 'Hızlı erişim için favorilere eklediğiniz proje ve görevler.',
  'No archived tasks': 'Arşivlenen görev yok', 'No archived projects': 'Arşivlenen proje yok',
  'Archive finished or abandoned tasks to keep boards focused. They wait here until you restore them.': 'Tamamlanan veya bırakılan görevleri arşivleyin. Geri yükleyene kadar burada saklanırlar.',
  'Archived projects disappear from the sidebar and project lists but keep every task, file, and comment.': 'Arşivlenen projeler listelerden gizlenir. Görev, dosya ve yorumları korunur.',
  'Open archive': 'Arşivi aç', 'Delete permanently': 'Kalıcı olarak sil', 'Delete task permanently?': 'Görev kalıcı olarak silinsin mi?',
  'Select a notification': 'Bir bildirim seçin', 'Read the conversation and reply without leaving your inbox.': 'Gelen kutusundan ayrılmadan yazışmayı okuyup yanıtlayın.',
  "You're all caught up.": 'Tüm bildirimleri gördünüz.', 'No unread notifications in this category.': 'Bu kategoride okunmamış bildirim yok.',
  'New mentions, assignments, and comments will show up here.': 'Yeni bahsetmeler, atamalar ve yorumlar burada görünür.',
  "No unread notifications. We'll let you know when something needs you.": 'Okunmamış bildirim yok. İşlem gerektiren bir durum olduğunda burada görünecek.',
  'Mark all as read': 'Tümünü okundu işaretle', 'Mark as unread': 'Okunmamış işaretle', 'Mark as read': 'Okundu işaretle',
  'Toggle read': 'Okunma durumunu değiştir', 'Show all': 'Tümünü göster',
  'Updates on tasks and projects you follow.': 'Takip ettiğiniz görev ve projelerdeki güncellemeler.',
  'Notification preferences': 'Bildirim tercihleri', Mentions: 'Bahsetmeler', Updates: 'Güncellemeler',
  Back: 'Geri', Conversation: 'Yazışma', Reply: 'Yanıtla', 'Reply… use @ to mention': 'Yanıt yazın… kişiden bahsetmek için @ kullanın',
  'Open project': 'Projeyi aç', 'New comment': 'Yeni yorum',
  'Task title': 'Görev başlığı', Formatting: 'Biçimlendirme', Bold: 'Kalın', Italic: 'İtalik', Heading: 'Başlık',
  'Bulleted list': 'Madde işaretli liste', 'Numbered list': 'Numaralı liste', Link: 'Bağlantı',
  'Copy link': 'Bağlantıyı kopyala', 'Link copied': 'Bağlantı kopyalandı', 'Copied to clipboard': 'Panoya kopyalandı',
  'Copy email': 'E-postayı kopyala', 'Email copied': 'E-posta kopyalandı',
  'Side panel': 'Yan panel', 'Full page': 'Tam sayfa', 'Toggle full page': 'Tam sayfa görünümünü değiştir',
  'Close  Esc': 'Kapat  Esc', 'Add labels': 'Etiket ekle', 'Set date': 'Tarih belirle', None: 'Yok',
  'Add estimate': 'Süre tahmini ekle', 'Every 2 weeks': 'İki haftada bir', 'Add dependency': 'Bağımlılık ekle',
  'No description yet.': 'Henüz açıklama yok.', 'Edit description': 'Açıklamayı düzenle',
  'Give the task a name': 'Görev başlığı girin', 'Added to favorites': 'Favorilere eklendi', 'Removed from favorites': 'Favorilerden çıkarıldı',
  Undo: 'Geri al', Copied: 'Kopyalandı', 'No matching tasks': 'Eşleşen görev yok',
  'This week’s progress': 'Bu haftanın ilerlemesi', 'Next 7 days': 'Önümüzdeki 7 gün',
  'Nothing to show in this list.': 'Bu listede gösterilecek görev yok.', Assigned: 'Atananlar',
  'Last active': 'Son etkinlik', 'Member since': 'Üyelik tarihi', 'No projects': 'Proje yok', 'No teams yet': 'Henüz ekip yok',
  'Groups of people who work on projects together.': 'Projelerde birlikte çalışan ekipler.',
  'Invite to workspace': 'Çalışma alanına davet et', 'Edit team': 'Ekibi düzenle', 'Create team': 'Ekip oluştur',
  'Delete team': 'Ekibi sil', 'Teams group the people who work on projects together.': 'Ekipler, aynı projede çalışan kişileri bir araya getirir.',
  'Everyone belongs to one primary team. Adding someone here moves them from their current team.': 'Her çalışanın bir ana ekibi vardır. Buraya eklenen çalışan ana ekibini değiştirir.',
  'Project status': 'Proje durumu', 'Project views': 'Proje görünümleri', 'Save view': 'Görünümü kaydet',
  'Save current filters as a view': 'Geçerli filtreleri görünüm olarak kaydet', 'Saved view': 'Kayıtlı görünüm',
  'Table columns': 'Tablo sütunları', 'Weeks': 'Haftalar', 'Months': 'Aylar', 'Week': 'Hafta', 'Month': 'Ay',
  'No events': 'Etkinlik yok', 'No files yet': 'Henüz dosya yok', 'Upload files': 'Dosya yükle',
  'Drop files here': 'Dosyaları buraya bırakın', 'File name': 'Dosya adı', 'File type': 'Dosya türü',
  'Add milestone': 'Kilometre taşı ekle', 'No milestones yet': 'Henüz kilometre taşı yok', 'Project activity': 'Proje etkinliği',
  'Switch workspace': 'Çalışma alanını değiştir', 'Collapse sidebar': 'Yan menüyü daralt', 'Expand sidebar': 'Yan menüyü genişlet',
  'Skip to content': 'İçeriğe geç', 'Loading': 'Yükleniyor', Choose: 'Seçin',
  'Page not found': 'Sayfa bulunamadı', 'Go back': 'Geri dön', 'Go to Home': 'Ana sayfaya git',
  'Something went wrong.': 'Bir hata oluştu.', 'This page failed to load. Your data is safe — try again in a moment.': 'Sayfa yüklenemedi. Kısa bir süre sonra tekrar deneyin.',
  "The page you're looking for was moved, deleted, or never existed. Check the link or head back home.": 'Aradığınız sayfa bulunamadı. Bağlantıyı kontrol edin veya ana sayfaya dönün.',
  'Your changes couldn\'t be saved.': 'Değişiklikler kaydedilemedi.', 'Reconnected. All changes are synced.': 'Bağlantı kuruldu. Değişiklikler eşitlendi.',
  'Enable': 'Etkinleştir', 'Disabled': 'Devre dışı', 'Enabled': 'Etkin', 'Deactivate': 'Pasife al', 'Remove member': 'Çalışanı kaldır',
  'Private': 'Özel', 'Public': 'Genel', 'Private project': 'Özel proje', 'Public project': 'Genel proje',
  'Member permissions': 'Çalışan yetkileri', 'Role': 'Rol', 'Invited': 'Davet edildi', 'Deactivated': 'Pasif',
})) words.set(en, tr);

const replacements = [...words].sort((a,b)=>b[0].length-a[0].length);
export function translateText(value) {
  if (value.includes('OTOTR TASK')) return value;
  const text=value.trim();
  const across=text.match(/^Every task across (\d+) Projects?\.?$/i);
  if(across) return value.replace(text,`${across[1]} projedeki tüm görevler.`);
  if(words.has(text)) return value.replace(text,words.get(text));
  let result=value;
  for(const [en,tr] of replacements) {
    const escaped=en.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    result=result.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`,'giu'),tr);
  }
  return result;
}

// Vite injects styles after startup. Never translate CSS, executable text or opted-out UI.
const skipTranslation = 'style, script, [translate="no"]';
const translatedAttributes = ['placeholder', 'title', 'aria-label', 'data-ph', 'data-tip'];

function translateAttributes(el) {
  if (!el.hasAttribute || el.closest(skipTranslation)) return;
  for (const attr of translatedAttributes) {
    if (!el.hasAttribute(attr)) continue;
    const value = el.getAttribute(attr), translated = translateText(value);
    if (translated !== value) el.setAttribute(attr, translated);
  }
}

function translateNode(node) {
  if (!node.nodeValue.trim() || node.parentElement?.closest(skipTranslation)) return;
  node.nodeValue = translateText(node.nodeValue);
}

export function translateTree(root) {
  if (root.closest?.(skipTranslation)) return;
  translateAttributes(root);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) translateNode(node);
  root.querySelectorAll?.(translatedAttributes.map(attr => `[${attr}]`).join(',')).forEach(translateAttributes);
}

const observer = new MutationObserver(records => {
  for (const record of records) {
    if (record.type === 'attributes') { translateAttributes(record.target); continue; }
    for (const node of record.addedNodes) {
      if (node.nodeType === Node.TEXT_NODE) translateNode(node);
      else if (node.nodeType === Node.ELEMENT_NODE) translateTree(node);
    }
  }
});
observer.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:translatedAttributes});
document.addEventListener('DOMContentLoaded',()=>translateTree(document.body),{once:true});
