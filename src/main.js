import GUI from 'lil-gui';
import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// 1. Sahne, Kamera ve Renderer Kurulumu
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(
  75,
  window.innerWidth / window.innerHeight,
  0.1,
  1000
);
// Kamerayı biraz yukarıya ve geriye alalım ki sahneyi görebilelim
camera.position.set(20, 20, 30);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

// 2. Kamera Kontrolleri (Fare ile döndürme/yakınlaştırma)
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; // Daha yumuşak hareket

// 3. Ortam (Tissue / Scattering Medium)
// Yarı sonsuz ortamı temsil etmesi için büyük bir kutu çiziyoruz
const tissueGeometry = new THREE.BoxGeometry(40, 20, 40);
const tissueMaterial = new THREE.MeshBasicMaterial({
  color: 0x44aaff,
  transparent: true,
  opacity: 0.15, // İçindeki fotonları görebilmek için yarı şeffaf
  wireframe: false
});
const tissueBox = new THREE.Mesh(tissueGeometry, tissueMaterial);
// Kutunun üst yüzeyini y=0 noktasına (orijine) hizalayalım
// Böylece fotonlar y=0'dan (üst yüzeyden) içeri girecek
tissueBox.position.y = -10;
scene.add(tissueBox);

// Kutunun sınırlarını belli eden çizgiler (Wireframe)
const edges = new THREE.EdgesGeometry(tissueGeometry);
const lineMaterial = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3 });
const tissueEdges = new THREE.LineSegments(edges, lineMaterial);
tissueBox.add(tissueEdges);

// 4. Referans olması için Grid (Izgara) ve Eksenler
const gridHelper = new THREE.GridHelper(40, 40, 0x888888, 0x444444);
scene.add(gridHelper);

const axesHelper = new THREE.AxesHelper(5);
scene.add(axesHelper); // Kırmızı: X, Yeşil: Y, Mavi: Z

// 5. Pencere Boyutu Değiştiğinde Kamerayı Güncelleme
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// 6. Animasyon Döngüsü
function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}

// --- MONTE CARLO SIMÜLASYONU BAŞLATMA ---

// // Worker'ı Vite'a uygun şekilde içeri aktarıyoruz
// const mcWorker = new Worker(new URL('./simulation/mcWorker.js', import.meta.url), { type: 'module' });

// // Foton yollarını çizeceğimiz materyal
// // AdditiveBlending, lazer gibi parlak bir "ışık" efekti verir
// const pathMaterial = new THREE.LineBasicMaterial({
//   color: 0xffaa00,       // Turuncu-sarı arası lazer rengi
//   transparent: true,
//   opacity: 0.4,
//   blending: THREE.AdditiveBlending
// });

// // Worker hesaplamayı bitirip bize veri gönderdiğinde çalışacak fonksiyon
// mcWorker.onmessage = function (e) {
//   const paths = e.data.paths;

//   console.log(`${paths.length} adet foton hesaplandı ve çiziliyor...`);

//   // Gelen her bir foton yolunu çizgi (Line) olarak sahneye ekle
//   paths.forEach(pathData => {
//     const points = [];
//     // Gelen data [x1, y1, z1, x2, y2, z2...] şeklinde, üçer üçer atlayarak okuyoruz
//     for (let i = 0; i < pathData.length; i += 3) {
//       points.push(new THREE.Vector3(pathData[i], pathData[i + 1], pathData[i + 2]));
//     }

//     // Noktaları Three.js geometrisine çevir
//     const geometry = new THREE.BufferGeometry().setFromPoints(points);
//     const line = new THREE.Line(geometry, pathMaterial);

//     scene.add(line);
//   });
// };

// // Simülasyon parametrelerini Worker'a gönderip hesaplamayı BAŞLAT
// const simParams = {
//   numPhotons: 500,  // Şimdilik 500 foton yollayalım
//   mua: 0.1,         // Absorpsiyon katsayısı (1/cm)
//   mus: 10.0,        // Saçılma katsayısı (1/cm)
//   g: 0.9            // Anizotropi faktörü (İleriye doğru saçılma eğilimi)
// };

// mcWorker.postMessage(simParams);


// --- MONTE CARLO SIMÜLASYONU VE ARAYÜZ (GUI) ---

const mcWorker = new Worker(new URL('./simulation/mcWorker.js', import.meta.url), { type: 'module' });

const pathMaterial = new THREE.LineBasicMaterial({
  color: 0xffaa00,
  transparent: true,
  opacity: 0.4,
  blending: THREE.AdditiveBlending
});

// Eski çizgileri takip etmek için bir dizi
let activeLines = [];

// Sahnedeki eski foton yollarını temizleyen fonksiyon
function clearPaths() {
  activeLines.forEach(line => {
    scene.remove(line);
    line.geometry.dispose(); // WebGL belleğini temizle (Çok önemli!)
  });
  activeLines = [];
}

mcWorker.onmessage = function (e) {
  clearPaths(); // Yeni çizimden önce eskileri temizle

  const paths = e.data.paths;
  console.log(`${paths.length} foton çiziliyor...`);

  paths.forEach(pathData => {
    const points = [];
    for (let i = 0; i < pathData.length; i += 3) {
      points.push(new THREE.Vector3(pathData[i], pathData[i + 1], pathData[i + 2]));
    }

    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const line = new THREE.Line(geometry, pathMaterial);

    scene.add(line);
    activeLines.push(line); // Silmek üzere listeye ekle
  });
};

// --- KULLANICI ARAYÜZÜ (GUI) AYARLARI ---

// Simülasyon parametrelerimizi tutan obje
const simParams = {
  numPhotons: 500,
  mua: 0.1,         // Absorption katsayısı (cm^-1)
  mus: 10.0,        // Scattering katsayısı (cm^-1)
  g: 0.9,           // Anisotropy faktörü
  runSim: function () {
    // Bu fonksiyon çağrıldığında Worker'a yeni verileri gönder
    console.log("Simülasyon başlatılıyor...", simParams);
    mcWorker.postMessage({
      numPhotons: simParams.numPhotons,
      mua: simParams.mua,
      mus: simParams.mus,
      g: simParams.g
    });
  }
};

const gui = new GUI({ title: 'Tissue Optical Parameters' });

// Sürgüler (Slider) eklentileri. 
// onFinishChange: Fareyle sürgüyü bırakınca simülasyonu baştan tetikler.
gui.add(simParams, 'numPhotons', 10, 5000, 10).name('Number of photons').onFinishChange(simParams.runSim);
gui.add(simParams, 'mua', 0.0, 5.0, 0.01).name('Absorption (µa)').onFinishChange(simParams.runSim);
gui.add(simParams, 'mus', 1.0, 50.0, 0.1).name('Scattering (µs)').onFinishChange(simParams.runSim);
gui.add(simParams, 'g', -1.0, 1.0, 0.01).name('Anisotropy (g)').onFinishChange(simParams.runSim);

// Manuel tetikleme butonu
gui.add(simParams, 'runSim').name('Rerun the Simulation');

// Sayfa yüklendiğinde simülasyonu ilk kez başlat
simParams.runSim();

animate();