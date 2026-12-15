# OTOTR TASK · Android Chrome bildirim pilotu

Bu pilot sentetik görev numaralarıyla çalışır. ERP kaydını veya çalışan listesini kullanmaz. Sunucu sadece `127.0.0.1` adresini dinler. Bildirim anahtarı ve telefon aboneliği süreç belleğinde tutulur. Sunucu yeniden başladığında telefondan yeniden abone olun.

1. Depo kökünden `npm ci --prefix tests/task3-pilot` ve ardından `node tests/task3-pilot/server.mjs` çalıştırın.
2. Android telefonu USB ile bağlayın. USB hata ayıklama iznini telefondan onaylayın. `adb devices -l` çıktısında telefonun `device` olarak göründüğünü doğrulayın.
3. `adb reverse tcp:43829 tcp:43829` çalıştırın ve telefonda Chrome ile `http://127.0.0.1:43829/` adresini açın.
4. Chrome menüsünden OTOTR TASK’ı yükleyin. Ana ekrandan açın ve **Telefonda bildirimleri aç** düğmesine dokunup izin verin.
5. Uygulamayı kapatın. Bilgisayardaki pilot sayfasında **Örnek görev gönder** düğmesine basın.
6. Android bildirim alanındaki görev numarasını bilgisayardaki numarayla karşılaştırın. Bildirime dokunarak pilotun açıldığını doğrulayın.

Gönderimin bildirim hizmetince kabul edilmesi, cihazda görüntülendiğinin kanıtı değildir. Fiziksel telefon kabulü ve gerçek ERP göreviyle bildirim eşleştirmesi ayrı adımlardır. Bu pilot üretim ERP’sine bildirim bağlantısı eklemez.
