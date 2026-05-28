// mcWorker.js
// Bu dosya bir Web Worker'dır, UI thread'ini bloklamadan arkada çalışır.

self.onmessage = function (e) {
    const { numPhotons, mua, mus, g } = e.data;

    const mut = mua + mus; // Toplam etkileşim katsayısı
    const albedo = mus / mut;

    const allPaths = []; // Çizim için tüm fotonların koordinatlarını tutacak dizi

    for (let i = 0; i < numPhotons; i++) {
        // 1. Başlangıç Durumu (Pencil Beam)
        let x = 0, y = 0, z = 0;
        let ux = 0, uy = -1, uz = 0; // Aşağı doğru (y ekseninin negatif yönünde) atış
        let weight = 1.0;

        // Yolu kaydetmek için düz bir array (x1, y1, z1, x2, y2, z2 ...)
        const path = [x, y, z];
        let isAlive = true;

        while (isAlive) {
            // 2. Adım Uzunluğu Hesabı (Step Size) - Beer-Lambert Yasası
            let rnd = Math.random();
            if (rnd === 0) rnd = 1e-12; // Sıfıra bölme hatasını önle
            const step = -Math.log(rnd) / mut;

            // 3. Pozisyonu Güncelle
            x += ux * step;
            y += uy * step;
            z += uz * step;

            // Doku sınırlarını kontrol et (Kutu 40x20x40, y=0 ile y=-20 arasında)
            // Kutu dışına çıkarsa fotonu öldür (Transmission/Reflection)
            if (y > 0 || y < -20 || x < -20 || x > 20 || z < -20 || z > 20) {
                path.push(x, y, z); // Çıktığı son noktayı da ekle
                isAlive = false;
                break;
            }

            path.push(x, y, z);

            // 4. Emilim (Absorption) - Fotonun ağırlığını düşür
            weight *= albedo;

            // 5. Russian Roulette (Fotonun enerjisi çok düştüyse işlemi sonlandır)
            if (weight < 0.001) {
                if (Math.random() <= 0.1) {
                    weight /= 0.1; // %10 şansla hayatta kaldı ve ağırlığı arttı
                } else {
                    isAlive = false; // Öldü (Absorbe oldu)
                    break;
                }
            }

            // 6. Saçılma (Scattering) - Henyey-Greenstein Faz Fonksiyonu
            let costheta;
            if (g === 0) {
                costheta = 2.0 * Math.random() - 1.0; // İzotropik saçılma
            } else {
                const temp = (1.0 - g * g) / (1.0 - g + 2.0 * g * Math.random());
                costheta = (1.0 + g * g - temp * temp) / (2.0 * g);
            }

            const sintheta = Math.sqrt(1.0 - costheta * costheta);
            const phi = 2.0 * Math.PI * Math.random();
            const sinphi = Math.sin(phi);
            const cosphi = Math.cos(phi);

            // Yeni yön vektörlerini (ux, uy, uz) hesaplama (Vektör rotasyonu)
            let new_ux, new_uy, new_uz;
            if (1.0 - Math.abs(uy) <= 1e-12) { // Eğer tam dik gidiyorsa özel durum
                new_ux = sintheta * cosphi;
                new_uy = Math.sign(uy) * costheta;
                new_uz = sintheta * sinphi;
            } else {
                const temp = Math.sqrt(1.0 - uy * uy);
                new_ux = sintheta * (ux * uy * cosphi - uz * sinphi) / temp + ux * costheta;
                new_uy = -sintheta * cosphi * temp + uy * costheta;
                new_uz = sintheta * (uz * uy * cosphi + ux * sinphi) / temp + uz * costheta;
            }

            ux = new_ux;
            uy = new_uy;
            uz = new_uz;

            // Sonsuz döngüye girmemesi için bir güvenlik sınırı
            if (path.length > 5000) isAlive = false;
        }

        allPaths.push(path);
    }

    // Hesaplama bitince tüm koordinatları ana sayfaya (main.js) gönder
    self.postMessage({ paths: allPaths });
};