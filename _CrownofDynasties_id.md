# Crown of Dynasties — Dokumen Rencana Lengkap Desain Game, Teknologi & Produksi

> **Genre:** Game Strategi 4X 3D Mobile & Hero RPG Hybrid (terinspirasi dari *Lords Mobile* & *Rise of Kingdoms*)  
> **Tech Stack:** Unity (C# / URP) + Nakama (Go / TypeScript) + PostgreSQL + Redis + Docker  
> **Target Platform:** Android dan iOS untuk v1.0. Steam dengan cross-play dan cross-save direncanakan setelah rilis.

---

## 1. Konsep & Cerita Game

### Judul Game
**Crown of Dynasties** *(sudah dicek di daftar Google Play / App Store dan belum ada game dengan nama persis ini; tetap lakukan pengecekan merek dagang resmi sebelum rilis).*

### Cerita Utama (*The Shattered Crown* / Mahkota yang Terpecah)
Berabad-abad lalu, relik suci bernama **Crown of Ages** menyatukan seluruh kerajaan dalam kedamaian. Ketika mahkota itu hancur, ruang dan waktu retak—menarik para raja, sultan, kaisar, dan panglima perang terhebat dari berbagai era sejarah ke dalam satu benua yang sama.

Pemain berperan sebagai **Pewaris (Successor)** dari negara yang dipilih. Dimulai dari benteng perbatasan yang hancur, pemain membangun kembali kerajaannya, membangkitkan hero legendaris dari sejarah bangsanya, membentuk aliansi Guild, dan berperang menuju **Central Wonder** untuk menempa kembali Mahkota tersebut.

### Dua Mode Utama yang Saling Terhubung
1. **Kampanye Single-Player (Hero Stages):** Mainkan bab sejarah negaramu (misalnya *Sumpah Palapa* untuk Indonesia, *Pertahanan Melaka* untuk Malaysia) untuk membuka dan menaikkan level hero.
2. **Peta Dunia Multiplayer (World Map):** Semua negara berada di Kingdom yang sama—Guild dari Indonesia, Malaysia, China, Jepang, Jerman, dan lainnya dapat beraliansi atau bertarung memperebutkan sumber daya, Monster Hunt, dan Central Wonder.

---

## 2. Target Roster v1.0 (25 Hero)

Agar v1.0 realistis untuk diselesaikan, rilis awal menggunakan **5 Negara × 5 Hero = 25 Hero** (**18 Gratis + 7 Premium**). Sisa hero dan negara dirilis sebagai update bulanan/musiman.

### Aturan Pemilihan Negara untuk Pasar Global
- **Terbuka untuk Semua Pemain:** Pemain dari negara mana pun bebas memilih negara apa saja (tanpa kunci wilayah/IP).
- **Guild Lintas Negara:** Pemain dengan negara berbeda dapat bergabung dalam **1 Guild yang sama** (didukung kombo *United Dynasty* & *Terjemahan Chat 1-Tap*).
- **Bisa Pindah Negara Nanti:** Pemain dapat berganti negara kapan saja memakai item **Dynasty Charter** tanpa kehilangan progres Kastil.
- **Identitas Visual:** Pemilihan negara mengubah hero awal dan identitas kastil, plus crest, motif panji header, dan hue aksen. Tata letak dan komponen tetap identik (§22.8); key art bersifat opsional.

### 1. 🇮🇩 Indonesia (Nusantara)
| Hero | Peran (Role) | Tier / Cara Dapat |
| :--- | :--- | :--- |
| **Pattimura** | Infantry / Duelist | Gratis (Starter) |
| **Raden Wijaya** | Tactician / Admin | Gratis (Campaign) |
| **Cut Nyak Dien** | Ranged / Assassin | Gratis (Campaign) |
| **Raden Patah** | Support / Healer | Gratis (Guild / Event) |
| **Gajah Mada** | Infantry / Tank | Premium (Flagship Legendary) |

### 2. 🇲🇾 Malaysia (Melaka & Kesultanan Melayu)
| Hero | Peran (Role) | Tier / Cara Dapat |
| :--- | :--- | :--- |
| **Parameswara** | Commander / Builder | Gratis (Starter) |
| **Tok Janggut** | Ranged / Marksman | Gratis (Campaign) |
| **Tun Perak** | Tactician / Admin | Gratis (Campaign) |
| **Mat Kilau** | Infantry / Ambush | Gratis (Guild / Event) |
| **Hang Tuah** | Infantry / Duelist | Premium (Flagship Legendary) |

### 3. 🇨🇳 China (Dinasti & Tiga Kerajaan)
| Hero | Peran (Role) | Tier / Cara Dapat |
| :--- | :--- | :--- |
| **Qin Shi Huang** | Commander / Builder | Gratis (Starter) |
| **Hua Mulan** | Ranged / Archer | Gratis (Campaign) |
| **Guan Yu** | Infantry / Duelist | Gratis (Campaign) |
| **Zhuge Liang** | Tactician / Mage | Premium (Starter Pack) |
| **Lu Bu** | Cavalry / Berserker | Premium (Flagship Legendary) |

### 4. 🇯🇵 Jepang (Sengoku & Samurai)
| Hero | Peran (Role) | Tier / Cara Dapat |
| :--- | :--- | :--- |
| **Toyotomi Hideyoshi** | Admin / Builder | Gratis (Starter) |
| **Tomoe Gozen** | Ranged / Archer | Gratis (Campaign) |
| **Tokugawa Ieyasu** | Infantry / Tank | Gratis (Campaign) |
| **Miyamoto Musashi** | Infantry / Duelist | Premium (Starter Pack) |
| **Oda Nobunaga** | Ranged / Matchlock | Premium (Flagship Legendary) |

### 5. 🇩🇪 Jerman (Kekaisaran Romawi Suci & Prusia)
| Hero | Peran (Role) | Tier / Cara Dapat |
| :--- | :--- | :--- |
| **Siegfried** | Infantry / Duelist | Gratis (Starter) |
| **Hildegard von Bingen** | Support / Healer | Gratis (Campaign) |
| **Otto von Bismarck** | Admin / Economy | Gratis (Campaign) |
| **Frederick Barbarossa** | Cavalry / Heavy Charge | Gratis (Guild / Event) |
| **Charlemagne** | Commander / Rally | Premium (Flagship Legendary) |

---

## 3. Backlog Ekspansi Pasca-Rilis (Total 90 Hero / 9 Negara)

### Tambahan Hero untuk 5 Negara Awal (+5 per Negara)
- **🇮🇩 Indonesia:** Hayam Wuruk, Pangeran Diponegoro, Sultan Hasanuddin, Tribhuwana Wijayatunggadewi, Ken Arok
- **🇲🇾 Malaysia:** Sultan Mansur Shah, Tun Fatimah, Hang Jebat, Laksamana Hang Nadim, Dato' Bahaman
- **🇨🇳 China:** Cao Cao, Sun Tzu, Zhao Yun, Yue Fei, Diao Chan
- **🇯🇵 Jepang:** Takeda Shingen, Uesugi Kenshin, Hattori Hanzo, Date Masamune, Sanada Yukimura
- **🇩🇪 Jerman:** Frederick the Great, Arminius (Hermann), Götz von Berlichingen, Gebhard von Blücher, Albrecht von Wallenstein

### Negara Ekspansi Baru (Masing-Masing 10 Hero)
- **🇹🇭 Thailand (Siam):** King Naresuan, King Taksin, Queen Suriyothai, Phraya Phichai, King Narai, Thao Suranari (Ya Mo), King Ramkhamhaeng, Nai Khanom Tom, Bang Rachan, Prince Damrong
- **🇻🇳 Vietnam (Dai Viet):** Tran Hung Dao, Nguyen Hue (Quang Trung), Le Loi, Lady Trieu (Ba Trieu), Trung Trac, Trung Nhi, Ngo Quyen, Ly Thuong Kiet, Nguyen Trai, Dinh Bo Linh
- **🇹🇷 Ottoman / Turki:** Sultan Mehmed II, Suleiman the Magnificent, Ertugrul Gazi, Barbarossa (Hayreddin), Alp Arslan, Osman I, Hurrem Sultan, Kilic Ali Pasha, Kara Fatma, Piri Reis
- **🇬🇧 Inggris / Britania:** King Arthur, Richard the Lionheart, Merlin, Robin Hood, Boudica, Sir Lancelot, Admiral Horatio Nelson, Duke of Wellington, Queen Elizabeth I, Queen Victoria

---

## 4. Mekanik Hero, Storytelling & Keamanan Hak Cipta

### Statistik, Skill & Power
Setiap hero memiliki:
1. **Statistik Pertarungan (Hero Stages):** HP, Attack, Defense, Crit Rate, Attack Speed, serta **1 Skill Aktif (Ultimate)**.
2. **Skill Pasif Pasukan / Kota (World Map & Turf):** Misalnya `+25% Infantry HP`, `+15% Kecepatan Konstruksi`, `+15% Rally Attack`.
3. **Perhitungan Power (Might) Dinamis:**
   `Hero Power = (Base Power + Level × Growth) × Pengali Bintang + Bonus Gear/Skill`
   Dihitung di sisi server (Nakama) untuk memperbarui Total Might Kerajaan dan Leaderboard.

### Aturan Pertarungan dan Pemulihan

- **Dynasty Siege:** Pemain memosisikan hero di titik pertahanan yang tersedia dan mengarahkan Ultimate saat cooldown selesai. Tutorial dimenangkan ketika gelombang terakhir kalah dan gerbang masih berdiri.
- **Campaign:** Susun formasi sebelum bertarung. Serangan dasar berjalan otomatis, dan pemain memilih waktu serta target Ultimate. Hadiah pembukaan stage diklaim satu kali, sementara hadiah replay mempunyai aturan tersendiri.
- **Peta Kingdom:** Target, komposisi, dan waktu tiba terlihat sebelum konfirmasi march. Server menyelesaikan pertempuran saat march tiba dan menerbitkan laporan dengan counter pasukan, buff, korban, dan jarahan.
- **Perlindungan:** Menyerang pemain lain mengakhiri perlindungan pemula. Kekalahan defensif di kastil memicu perisai sementara setelah pertempuran selesai. Tentara terluka dapat dipulihkan sampai kapasitas Hospital; sisa korban mengikuti aturan event yang terlihat di layar. Revival KvK berlaku saat mode tersebut aktif.
- **Fair play:** Berikan jalur gratis ke counter pasukan dan kemampuan yang penting untuk PvP. Uji pembelian hero, VIP, dan speedup terhadap kekuatan tempur dan kecepatan progres sebelum menjualnya. Mulai dengan kosmetik.

### Storytelling Hero (Lore 3 Bab)
Setiap hero memiliki **Gelar**, **Kutipan Terkenal**, dan **3 Bab Cerita (Lore)** yang terbuka bertahap:
- **Bab I (Level 1):** Asal-usul dan kebangkitan hero.
- **Bab II (★3):** Pertempuran besar atau titik balik hidupnya.
- **Bab III (★5):** Warisan sejarah + bonus stat/gem kecil.

### Contoh Struktur Data `heroes.json`
```json
{
  "id": "id_gajah_mada",
  "nation": "indonesia",
  "name": "Gajah Mada",
  "title": "Mahapatih of Majapahit",
  "rarity": "legendary",
  "role": "infantry_tank",
  "acquisition": "premium_pack",
  "iap_product_id": "hero_pack_gajah_mada_01",
  "base_power": 1200,
  "quote": "I will not taste palapa until the Nusantara is united.",
  "stats": {
    "hp": 4500,
    "attack": 320,
    "defense": 410,
    "crit_rate": 0.08,
    "attack_speed": 1.0
  },
  "skills": {
    "ultimate": {
      "name": "Sumpah Palapa",
      "description": "Menghantam tanah, memberi 280% AoE damage dan stun selama 2,5 detik.",
      "cooldown_sec": 12
    },
    "army_buff_1": {
      "name": "Majapahit Shieldwall",
      "type": "infantry_hp",
      "value_percent": 25
    },
    "army_buff_2": {
      "name": "Unifier's Might",
      "type": "rally_attack",
      "value_percent": 15
    }
  },
  "lore": {
    "chapter_1": "...",
    "chapter_2": "...",
    "chapter_3": "..."
  }
}
```

### Panduan Keamanan Hak Cipta (Copyright)
- Nama tokoh sejarah dan legenda kuno berada di **domain publik (public domain)**.
- **Wajib 100% orisinal:** Model 3D, potret 2D, ikon skill, dan teks cerita/deskripsi (jangan pernah menyalin aset atau teks dari game lain atau Wikipedia).
- Perlakukan pahlawan nasional dengan hormat dan hindari tokoh modern yang masih hidup.

---

## 5. Desain Visual, Gear & Branding

### Gaya Visual Hero
- **Art Style:** Stylized Semi-Realistic / Heroic-3D (siluet tegas, senjata dan pelindung bahu sedikit diperbesar, warna kontras agar jelas di layar HP).
- **Palet Warna Khas Tiap Negara:**
  - 🇮🇩 **Indonesia:** Merah Crimson & Emas/Perunggu (selendang Batik, mahkota Majapahit, Keris berlekuk, perisai Garuda)
  - 🇲🇾 **Malaysia:** Biru Royal, Teal & Emas (*Tengkolok*, busana *Songket*, *Keris Taming Sari*)
  - 🇨🇳 **China:** Hijau Giok, Merah Crimson & Emas (pelindung bahu naga, *Guan Dao*, jubah ahli strategi)
  - 🇯🇵 **Jepang:** Indigo, Merah Lacquer & Obsidian (helm *Kabuto*, zirah *O-Yoroi*, Katana)
  - 🇩🇪 **Jerman:** Perak Baja, Hitam & Emas Elang (zirah pelat Gotik, pedang *Zweihänder*)

### UI & HUD — Satu Template untuk Semua Negara
- **Aturan:** Setiap negara dan setiap layar memakai **satu kit UI/HUD** — grid tata letak, panel, tombol, tab, badge, pill resource, quest tracker, strip chat, dan dock yang sama. Tidak ada reskin UI terpisah per negara.
- **Template:** Panel navy gelap dengan bevel, bingkai emas hangat, label krem, ikon ilustratif sederhana (key art HUD City yang disetujui). Satu ketebalan garis ikon dan satu bahasa frame untuk City, World Map, Campaign, Guild, dan Shop — tidak mencampur kit emas, biru, dan ikon datar.
- **Palet brand:** Panel obsidian `#0E1116`, bingkai Royal Gold `#D4AF37`, teks krem. Warna status (badge merah = bisa diklaim/alert) dipakai konsisten di semua layar.
- **Identitas negara di UI:** Crest/lambang pada plate profil, motif panji negara pada header, dan satu varian warna trim aksen. Tidak ada perbedaan tata letak atau komponen antar-negara.
- **Diferensiasi negara:** Di luar HUD, hanya hero awal dan identitas kastil yang berbeda per negara (§22.8). Layar lain memakai kit bersama.
- **Lokalisasi & keterbacaan:** Satu sistem teks yang siap untuk 9 bahasa (EN, ID, MS, VI, TH, PH, ZH, JA, DE) dengan ukuran minimum untuk mobile; teks tidak pernah dibakar ke dalam gambar.
- **Implementasi:** Satu set prefab/tema Unity yang dipakai semua negara; ganti negara hanya menukar token tema (crest, motif panji header, warna aksen), bukan tata letak atau komponen.
- **Spesifikasi mengikat:** §22 Standar UI Kit menetapkan komponen, state, token, elemen HUD wajib, daftar layar, dan gate review.

### Contoh Progresi Visual Hang Tuah (Tanpa Gear vs. Gear Lengkap)
| Slot | Tanpa Gear (Starter / Lv 1) | Gear Lengkap (Legendary / Max) |
| :--- | :--- | :--- |
| **Kepala** | Ikat kepala kain sederhana | **Tengkolok Diraja** (biru royal dengan mahkota emas) |
| **Dada** | *Baju Melayu* katun polos | **Zirah Songket Melaka** (biru royal & emas dengan pelat perunggu/emas) |
| **Bahu** | Lengan kain biasa | **Pelindung Bahu Lamellar** (berlapis emas dengan motif ombak) |
| **Tangan & Kaki** | Balutan kain & sandal sederhana | **Gauntlet & Greaves Baja** (ukiran emas & sepatu perang) |
| **Jubah** | Tidak ada | **Jubah Laksamana** (teal gelap berpinggir emas) |
| **Senjata** | Keris kayu latihan | **Keris Taming Sari** (keris baja-emas bercahaya aura teal) |

### Referensi Visual Hero Starter

- [Pattimura — tanpa gear dan gear lengkap](Assets/pattimura-character-sheet.png)
- [Parameswara — tanpa gear dan gear lengkap](Assets/parameswara-character-sheet.png)

Kedua lembar adalah konsep visual. Bracer Perunggu adalah gear pertama yang dapat dipasang setelah Monster Hunt. Gear lengkap menjadi referensi perkembangan visual berikutnya.

### Sistem Gear Komandan / Lord
- **6–8 Slot:** Senjata, Helm, Zirah, Sepatu, Perisai/Off-Hand, 2–3 Aksesori.
- **Preset 1-Tap:** Tukar cepat antara **Set Pembangunan**, **Set Riset**, dan **Set Perang**.
- **Tingkat Kelangkaan:** Common (Putih) → Uncommon (Hijau) → Rare (Biru) → Epic (Ungu) → Legendary (Emas) → Mythic (Merah).
- **Sumber Material:** **Monster Hunt di Peta Dunia** (*Garuda, Naga, Oni, Lindworm, Nian Beast*).
- **Gear Ikonik Budaya:** *Keris Majapahit*, *Keris Taming Sari*, *Green Dragon Crescent Blade*, *Muramasa Katana*, *Zweihänder Greatsword*.

### Konsep Logo & Ikon Aplikasi
- **Simbol Utama:** **Mahkota Emas Terpecah** dengan retakan energi teal + **Keris & Pedang menyilang** di atas perisai obsidian-merah.
- **Palet Warna:** Royal Gold (`#D4AF37`), Imperial Crimson (`#8B1E1E`), Nusantara Emerald-Teal (`#145349`), Obsidian (`#0E1116`).
- **Dua Aset:**
  1. **Logo Judul (Splash Screen):** Tulisan 3D metalik emas `"CROWN OF DYNASTIES"` + emblem mahkota.
  2. **Ikon App Store / Play Store (1024×1024):** Tanpa teks—fokus pada Mahkota Terpecah yang bersinar + senjata menyilang (atau potret hero).

---

## 6. Tech Stack & Infrastruktur Lengkap

### Struktur Proyek
```text
crown-of-dynasties/
├── server/          # docker-compose.yml + Nakama TypeScript/Go runtime + config (heroes.json, gear.json)
└── client/          # Proyek Unity 3D (URP)
```

| Lapisan | Teknologi | Fungsi |
| :--- | :--- | :--- |
| **Client Game** | **Unity 6 LTS (C#, URP)** | Aplikasi 3D lintas platform (Android, iOS, Steam PC dalam 16:9) |
| **UI & Poles** | **uGUI + TextMeshPro + DOTween** | Menu strategi, chat, surat, laporan perang, animasi halus |
| **Streaming Aset** | **Unity Addressables** | Unduh aset hero, skin kastil & bioma peta sesuai kebutuhan |
| **SDK Mobile & PC** | **Nakama Unity SDK, Unity IAP, Steamworks, FCM + APNs** | Login, WebSocket, validasi IAP, cross-play PC, notifikasi push |
| **Server Game** | **Nakama** (Go atau TypeScript) | Akun, Guild, Chat, Leaderboard, Storage, Timer & Pertarungan |
| **Database** | **PostgreSQL 16** (atau CockroachDB di skala besar) | Data pemain, bangunan, hero, gear, guild, peta dunia |
| **Cache / Spasial** | **Redis** | Pencarian koordinat peta `(x, y)` cepat, march aktif, rate limiting |
| **Cloud & CDN** | **Docker → Kubernetes + Caddy/NGINX + Cloudflare R2/S3** | Hosting, SSL (`https://` / `wss://`), CDN Addressables |
| **Pembayaran & API** | **Codashop / UniPin / Xsolla + Cloud Translate / DeepL** | Top-up e-wallet SEA + terjemahan chat otomatis 1-tap (v1.1) |
| **Monitoring & Dev** | **Prometheus + Grafana + Sentry + Firebase Analytics** | Metrik server, laporan crash, analitik retensi pemain |
| **Alat Tim & Seni** | **VS Code, GitHub + Git LFS, Blender + Mixamo, Google Sheets** | Coding, versi file 3D besar, animasi, tabel balance JSON |

### Toolkit Gratis Hari Pertama (Instal Hari Ini — Rp 0)
- **Docker Desktop**, **Unity Hub (Unity 6 LTS)**, **Visual Studio Code**, dan **Git / GitHub Desktop (dengan Git LFS)**.

### Tahapan Infrastruktur
1. **Local Dev (Rp 0):** Docker Desktop (`nakama` + `postgres`) + Unity Editor di `127.0.0.1:7350`.
2. **Alpha / Tes di HP (~\$20–\$50/bulan):** 1 Cloud VM (4 vCPU, 8 GB RAM) menjalankan Docker Compose di balik Caddy/NGINX dengan domain + SSL.
3. **Soft Launch / 1–5k CCU (~\$100–\$300/bulan):** Managed PostgreSQL + Managed Redis + Cloudflare R2 + FCM/APNs.
4. **Skala Multi-Kingdom:** Kubernetes (EKS/GKE) dengan klaster Nakama yang di-shard per Kingdom.

---

## 7. Setup Awal & Link Download Resmi

### Link Download Tools
- **Docker Desktop:** https://www.docker.com/get-started/
- **Unity Hub:** https://unity.com/download
- **Visual Studio Code:** https://code.visualstudio.com/
- **Nakama Server Releases:** https://github.com/heroiclabs/nakama/releases
- **Nakama Project Template:** https://github.com/heroiclabs/nakama-project-template
- **Nakama Unity SDK:** https://github.com/heroiclabs/nakama-unity/releases (atau Git URL di Unity Package Manager: `https://github.com/heroiclabs/nakama-unity.git?path=/Packages/Nakama`)
- **Dokumentasi Resmi Nakama:** https://heroiclabs.com/docs/nakama/

### `docker-compose.yml` Lokal
```yaml
services:
  postgres:
    container_name: postgres
    image: postgres:16.8-alpine
    environment:
      - POSTGRES_DB=nakama
      - POSTGRES_PASSWORD=localdb
    volumes:
      - data:/var/lib/postgresql/data
    expose:
      - "5432"
    ports:
      - "5432:5432"
    healthcheck:
      test: ["CMD", "pg_isready", "-U", "postgres", "-d", "nakama"]
      interval: 3s
      timeout: 3s
      retries: 5

  nakama:
    container_name: nakama
    image: registry.heroiclabs.com/heroiclabs/nakama:3.37.0
    entrypoint:
      - "/bin/sh"
      - "-ecx"
      - >
        /nakama/nakama migrate up --database.address postgres:localdb@postgres:5432/nakama &&
        exec /nakama/nakama --name nakama1 --database.address postgres:localdb@postgres:5432/nakama --logger.level DEBUG
    depends_on:
      postgres:
        condition: service_healthy
    volumes:
      - ./:/nakama/data
    expose:
      - "7349"
      - "7350"
      - "7351"
    ports:
      - "7349:7349"
      - "7350:7350"
      - "7351:7351"
    healthcheck:
      test: ["CMD", "/nakama/nakama", "healthcheck"]
      interval: 10s
      timeout: 5s
      retries: 3

volumes:
  data:
```
Jalankan `docker compose up -d`, lalu buka Nakama Console di `http://localhost:7351`.

### Script Tes Koneksi Unity (`NakamaTest.cs`)
```csharp
using UnityEngine;
using Nakama;

public class NakamaTest : MonoBehaviour
{
    async void Start()
    {
        var client = new Client("http", "127.0.0.1", 7350, "defaultkey");
        var session = await client.AuthenticateDeviceAsync(SystemInfo.deviceUniqueIdentifier);
        Debug.Log($"Connected! User ID: {session.UserId}");
    }
}
```

---

## 8. Manajemen Tim Developer & Roadmap Rilis

### Struktur Tim Ramping (3–5 Orang)
- **Project Lead / Game Designer:** Visi game, cerita hero, keseimbangan ekonomi & pertarungan, prioritas sprint.
- **Unity Client Developer:** UI, bangunan kota (Turf), kamera peta dunia, dan Hero Stages.
- **Backend Developer (Nakama):** Timer & pertarungan di server, Guild, validasi IAP, sinkronisasi peta.
- **1–2 Artist (Freelance / Paruh Waktu):** Potret 2D, UI, dan aset 3D modular (memanfaatkan Unity Asset Store + Mixamo).
- **QA / Playtester:** Uji coba rutin di HP Android & iOS.

### Tools Manajemen Tim
- **Kode & Aset:** GitHub + **Git LFS** (wajib untuk file biner/tekstur Unity).
- **Manajemen Tugas:** Linear, Trello, atau Notion (Sprint 2 mingguan).
- **Data Keseimbangan Game:** Google Sheets → ekspor ke JSON (`heroes.json`, `buildings.json`, `gear.json`).
- **Distribusi Build Tes:** Firebase App Distribution (Android) & TestFlight (iOS).
- **Komunikasi:** Discord/Slack (standup singkat 10 menit, 3x seminggu).

### Tahapan Pengembangan dan Kriteria Kelulusan

1. **Build pertama.** Pilih Indonesia atau Malaysia, mainkan satu Dynasty Siege aktif dengan hero starter, lalu gunakan hadiah untuk memperbaiki Kastil, Tembok, Barak, dan dua bangunan sumber daya. Latih tiga tipe pasukan, selesaikan satu stage Campaign per negara, dan gunakan bonus hero di kota atau pasukan. Lulus saat alur selesai di ponsel dan progres, hadiah, serta timer tetap benar setelah aplikasi dibuka kembali.
2. **Soft launch.** Buka satu Kingdom tiga cincin, gathering, scout, march, Monster Hunt, Forge sederhana, serta laporan pertarungan. Aktifkan Guild, chat, Help, reinforcement, satu rally Dark Citadel, Hospital, dan perisai pemula serta pascakalah. Lulus saat dua Guild bisa menyelesaikan rally dan satu Throne War, termasuk pemulihan pasukan, klaim hadiah, dan hasil yang konsisten setelah koneksi terputus.
3. **Rilis publik v1.0.** Lengkapi target lima negara dan 25 hero setelah Campaign, performa ponsel, dan ekonomi lulus pengujian. Gunakan Throne War sebagai perang utama. Siapkan pemulihan akun, dukungan, moderasi, telemetri crash, mode 30 FPS, serta toko kosmetik dengan validasi pembelian.
4. **Season setelah rilis.** Uji Weekly Fortress War setelah partisipasi dan skor Throne War stabil. Buka KvK dua Kingdom setelah tersedia dua Kingdom aktif dan matchmaking, anti-point-trading, pemulangan, serta revival lulus pengujian. Lanjutkan backlog §16 sesuai dependensi.

### 3 Aturan Emas Manajemen Developer
1. **Sepakati Kontrak JSON Terlebih Dahulu:** Developer Unity dan Nakama mengunci format RPC sebelum mulai coding setiap sprint.
2. **Build Bisa Dimainkan Setiap Jumat:** Pastikan selalu ada APK/IPA yang bisa dites di HP setiap 1–2 minggu.
3. **Kunci Scope Hingga Rilis:** Ide negara atau fitur tambahan masuk ke backlog pasca-rilis agar peluncuran v1.0 tidak tertunda.

---

## 9. Strategi Kompetitif, Referensi & Keunggulan Utama

### Peta Kompetitor & Referensi Genre
| Kategori | Contoh Game | Hal yang Dipelajari |
| :--- | :--- | :--- |
| **4X + Hero RPG Inti** | *Lords Mobile*, *Mobile Royale*, *Viking Rise*, *Doomsday: Last Survivors* | Hero Stages, Gear Forge, Guild Fest, Rallies |
| **Peradaban Sejarah** | *Rise of Kingdoms*, *Age of Empires Mobile*, *Infinity Kingdom*, *Evony* | Pemilihan negara, hero sejarah, pertarungan skuad 5-hero |
| **Hook Modern Hybrid** | *Kingshot* (Century Games), *Whiteout Survival*, *State of Survival* | **Siege/Tower Defense** aktif + simulasi kehidupan kota di 15 menit pertama |
| **4X Klasik / Fantasi** | *Call of Dragons*, *King of Avalon*, *Guns of Glory*, *Clash of Kings* | UX lintas platform PC/Mobile, kontrol wilayah aliansi |

### 4 Keunggulan agar *Crown of Dynasties* Lebih Menjual
1. **Menguasai Niche Asia Tenggara (SEA) + Sejarah Global:** Hampir belum ada game 4X besar yang menghadirkan **Indonesia** (*Gajah Mada, Cut Nyak Dien*) dan **Malaysia** (*Hang Tuah, Tun Perak*) sejajar dengan China, Jepang, dan Jerman—mendorong promosi organik kuat di TikTok, YouTube, dan Discord di salah satu pasar game mobile terbesar dunia.
2. **Aksi Nyata di 15 Menit Pertama ("Bukan Iklan Palsu"):** Menggabungkan mode **Siege Defense** ala *Kingshot* (gerakkan hero, aktifkan Ultimate, tahan gelombang pemberontak) langsung dengan pembangunan kerajaan ala *Lords Mobile*.
3. **Monetisasi Lebih Adil (Mengatasi Kejenuhan P2W Ekstrem):**
   - Kapasitas rumah sakit yang ramah & matchmaking kekuatan musiman agar pemain F2P tidak langsung hancur dalam semalam.
   - Monetisasi fokus pada **Battle Pass (\$4.99–\$9.99)**, **Skin Istana**, **Skin Hero**, **Efek March**, dan kenyamanan—pemain F2P tetap bisa bersaing lewat counter pasukan dan kerja sama Guild.
4. **Ekspansi Steam:** Jadwalkan setelah rilis mobile, setelah kontrol PC, cross-save, dan cross-play lulus pengujian.

---

## 10. Fitur Gameplay Unggulan & Sistem Kelas Pasukan/Hero

### 5 Fitur Gameplay Unggulan (Melampaui Klon 4X Biasa)
1. **Pertarungan Interaktif "Dynasty Siege":** Bukan sekadar auto-play—pemain aktif memposisikan 5 hero di tembok/titik sempit benteng dan mengarahkan skill Ultimate untuk menahan gelombang musuh.
2. **Medan & Cuaca Taktis di Peta Dunia:** Hutan/rimba memperkuat pasukan penyergap (*Mat Kilau*, *Cut Nyak Dien*, *Arminius*), sedangkan Musim Hujan/Monsoon memperlambat Kavaleri berat dan memperkuat unit laut/sungai (*Hang Tuah*, *Sultan Hasanuddin*).
3. **Kombo Rally Guild "United Dynasty":** Setiap negara memiliki 1 Unit Khas (*Bhayangkara Guard*, *Melaka Laksamana*, *Zhuge Crossbow*, *Samurai Matchlock*, *Gothic Knight*). Rally Guild yang menggabungkan hero dari **3+ negara berbeda** memicu buff kombo **"United Dynasty"**.
4. **Pinjam Hero Guild (Sistem Mentor):** Pemain senior dapat meminjamkan 1 Hero ke anggota Guild baru untuk membantu Hero Stage atau pertahanan benteng.
5. **Perlindungan Perang Adil ("No Wipe-Out"):** Kapasitas Rumah Sakit/Sanctuary yang besar (pasukan terluka bisa disembuhkan, tidak hilang permanen) + perisai otomatis setelah kastil kalah sekali.

### Sistem Kelas Pasukan & Hero (3 Inti + 2 Spesialis)

#### 1. 3 Tipe Tempur Inti (Segitiga Counter)
- **Infantry** mengalahkan **Ranged / Archer** *(perisai berat menutup jarak)*
- **Ranged / Archer** mengalahkan **Cavalry** *(serangan jarak jauh menghentikan serbuan kuda)*
- **Cavalry** mengalahkan **Infantry** *(kecepatan flank menembus barisan perisai)*

#### 2. Ditambah 2 Tipe Spesialis
- **Siege / Artillery:** Lemah di pertarungan terbuka, tetapi sangat kuat menghancurkan **Tembok & Menara Kastil** (kunci dalam mode *Dynasty Siege*).
- **Tactician / Support (Campuran / Utilitas):** Memberi heal, shield, atau stun di Hero Stages; memberi buff untuk **semua** tipe pasukan atau mempercepat Pembangunan, Riset, dan Sumber Daya di Kerajaan.

Pasukan Infantry, Ranged, dan Cavalry tersedia untuk semua negara melalui Barak. Peran hero di Campaign berbeda dari kelas pasukan. Setiap negara memakai daftar hero sesuai tabel §2 dan dapat membuka hero negara lain melalui hadiah yang ditentukan. Sediakan sedikitnya satu hero gratis yang mendukung setiap kelas pasukan inti di roster gabungan.

---

## 11. Siklus Perang Endgame — "Sovereign Cycle" 2 Mingguan

### Minggu 1: Perang Saudara — **Throne War** (Guild vs. Guild Menjadi Raja)
- **Format:** Pertarungan berbasis poin selama **4 jam** untuk menguasai **Central Wonder + 4 Outer Sanctum** (menghargai waktu tidur/kerja pemain dibanding maraton 24 jam).
- **Kekuasaan Raja:** Pemimpin Guild pemenang menjadi **Raja (King)** Kerajaan, dapat menunjuk **Gelar Kerajaan** (buff untuk sekutu, debuff untuk rival), mengaktifkan **Buff Seluruh Kerajaan** (+20% Kecepatan Latihan/Riset/Gathering), dan membagikan **Peti Hadiah Kerajaan**.
- **Ciri Khas *Crown of Dynasties*:** **Central Wonder berganti tema sesuai Negara Sang Raja** — skin kastil, panji, crest, dan palet sang pemenang diterapkan pada model Wonder bersama, tanpa geometri arsitektur baru — hingga Throne War berikutnya (§22.8).

### Uji Pertama Throne War

- **Akses dan jadwal.** Jalankan di satu Kingdom setelah rally Dark Citadel, scouting, reinforcement, dan laporan pertahanan lulus pengujian. Tampilkan jadwal, hitung mundur, syarat peserta, dan hadiah sebelum pendaftaran. Anggota mendaftar untuk satu Guild dan tetap membawa identitas Guild tersebut selama event.
- **Rebut dan pertahankan Wonder.** Gunakan satu Central Wonder pada uji pertama. Guild merebutnya dengan mengalahkan garrison atau tiba pertama saat kosong. Anggota Guild penguasa dapat menambah garrison. Server memberi satu poin per detik penguasaan berdasarkan waktu server. Saat kosong, tidak ada poin. Catat setiap perubahan penguasaan dan tampilkan skor serta waktu event.
- **Tentukan pemenang.** Gunakan skor penguasaan tertinggi saat event tutup. Jika seri, pilih Guild yang lebih dulu mencapai skor akhir tersebut. Tanpa poin, tidak ada pemenang. Pemimpin Guild terdaftar menjadi Raja dan Central Wonder memakai skin kastil, panji, serta crest negaranya. Gunakan lencana atau hadiah kosmetik pada uji pertama. Gelar dengan buff dan Outer Sanctum mengikuti format penuh setelah uji berhasil.
- **Tutup event dan pulangkan pasukan.** Saat waktu habis, tolak march baru dan pulangkan march yang belum selesai serta garrison. Hasil pertempuran yang tercatat sebelum waktu tutup tetap berlaku. Rekonsiliasi pasukan selamat dan terluka dengan Hospital pemilik, lalu berikan satu hadiah per peserta yang memenuhi syarat. Simpan hasil dan catatan kontribusi untuk Kingdom Chronicle.
- **Kriteria selesai.** Dua Guild dapat bergantian merebut Wonder, melihat skor yang sama setelah menyambung ulang, dan menerima hasil serta hadiah yang konsisten. Uji seri, event tanpa penguasaan, march yang tiba tepat saat tutup, dan percobaan klaim berulang. Durasi empat jam adalah target format penuh. Gunakan jadwal yang dapat dikonfigurasi untuk uji singkat.

### Aturan Pusat Event

- Tampilkan rally Guild dan Throne War dengan waktu mulai dan selesai setempat, hitung mundur, syarat peserta, tenggat pendaftaran jika berlaku, tujuan, dan hadiah. Waktu server menentukan pergantian fase. Perubahan zona waktu hanya memengaruhi tampilan.
- Untuk rally, tampilkan status Gabung, Sudah Gabung, Berangkat, Dibatalkan, dan Selesai. Untuk Throne War, tampilkan Akan Datang, Pendaftaran Dibuka, Berlangsung, dan Hasil. Selama perang, tampilkan penguasa Wonder, skor, dan sisa waktu. Tautkan event ke target peta, layar rally, atau hasil.
- Periksa ulang kelayakan saat pemain bergabung atau mendaftar. Beri alasan ketika tindakan tidak tersedia, misalnya pendaftaran ditutup, pemain belum masuk Guild, atau rally penuh. Tampilkan apakah hadiah sedang diproses, dapat diklaim, atau sudah diberikan.
- **Uji penerimaan:** Pada perangkat dengan dua zona waktu, event dimulai pada saat yang sama dan menampilkan waktu lokal yang benar. Uji koneksi ulang saat fase berganti, rally dibatalkan, pendaftaran ditutup, dan klaim hadiah berulang.

### Minggu 2: Perang Antar-Kerajaan — **KvK 2-Fase ala Kingshot** ("Clash of Realms")
1. **Matchmaking Adil & Kunci Persatuan:** Pasangkan 2 Kerajaan berdasarkan **Usia Kerajaan & Power Aktif Top-100** (mengabaikan akun mati). Pada Hari Pertempuran, **serangan antar pemain dalam 1 Kerajaan dinonaktifkan** agar semua Guild bersatu melawan server lawan.
2. **Hari 1–5 (Fase Persiapan / Prep Phase):** Lomba harian bertema (Pembangunan/Riset, Hero/Gear, Gathering, Monster Hunt, Latih Pasukan) dengan bar skor langsung. Pemenang Prep mendapat **Buff Perang +10%** dan hak invasi pertama.
3. **Hari 6 (Hari Pertempuran — 12 Jam):** Teleportasi KvK Gratis antar-Kerajaan (otomatis pulang saat KvK selesai), **Papan Nama Musuh Merah Crimson + tag `[K#]`**, skor penguasaan Wonder/Sanctum (dengan aturan anti-curang *point trading*), serta peti hadiah Pribadi/Guild/Kerajaan.
4. **Hari 7 (Fase Kebangkitan / Revival):** **85% pasukan yang gugur selama KvK dihidupkan kembali** di Sanctuary KvK melalui Bantuan Guild, Revival Scroll, dan Gem/Waktu—sehingga pemain berani bertarung habis-habisan.
5. **Pengaman KvK & Penghargaan MVP:**
   - **Braket Seed (A/B/C/D):** Kerajaan dipasangkan secara ketat berdasarkan usia server dan Power Aktif Top-100.
   - **Anti-Point-Trading:** Poin berkurang drastis setelah menyerang target yang sama 3+ kali; 0 poin untuk menyerang akun farm kosong/level rendah.
   - **Auto-Pulang Aman & Overflow Rumah Sakit:** Penyerang otomatis dipulangkan ke dekat Guild Hive saat KvK berakhir; korban KvK masuk ke Sanctuary Kebangkitan 85% meski Rumah Sakit utama penuh.
   - **Gelar MVP 14 Hari:** Lencana & Gem untuk **Kontributor Prep Terbaik** (ramah F2P), **Pemimpin Rally Terbaik**, dan **Pertahanan Garrison Terbaik**.

### Membuat Setiap Kerajaan Unik & Berkarakter
- **Bioma Kerajaan Berbeda:** Kepulauan Tropis (Monsoon & Pelabuhan), Dataran Tinggi (Celah Salju & Tebing), dan Oasis Perbatasan (Lembah Emas & Badai Pasir)—menyerang Kerajaan lain terasa seperti dunia baru.
- **Berkah Warisan Raja (King's Heritage):** Negara Sang Raja pemenang menentukan buff server hingga Throne War berikutnya (*Indonesia:* Maritim +10% March / +15% Gather; *Malaysia:* Benteng Melaka +10% Garrison / +10% Emas; *China:* Akademi Kekaisaran +10% Riset/Siege; *Jepang:* Bushido +10% Infantry/Rally; *Jerman:* Benteng Besi +10% Kavaleri/Armor).
- **Relik Kerajaan Bisa Direbut, Hall of Fame & Dewan Raja:** Memenangkan KvK membuat Kerajaanmu merebut **Relik Regional** lawan selama 14 hari, mencatat rekor kemenangan server, dan membuka saluran **Kings' Council** untuk diplomasi musiman.
- **5 Fitur Khas Perang & Kastil:** **Duel Juara 1v1** (duel 10 detik antar Hero pemimpin sebelum rally besar bertabrakan untuk +10% Morale Attack), **Ruang Takhta 3D Hidup** (Hero di Meja Perang & pajangan Relik), **Festival Budaya Lintas Negara**, **Buff Kebangkitan Underdog** (*Spirit of Resistance* +15% Pertahanan bagi pihak yang tertinggal), dan **Aliansi Suku Netral** (pasukan bayaran peta).

### Mengapa Siklus Ini Paling Ideal untuk Peluncuran
- **Efisien Dibangun di Nakama:** Cukup memasangkan **2 Kerajaan** sekaligus (tidak perlu peta netral 4-Kerajaan yang rumit saat rilis awal).
- **Semua Tipe Pemain Berperan:** Builder memenangkan Prep Phase; petarung memenangkan Battle Day; Guild memenangkan Throne War.

### Event Musiman (1–2 Bulan Sekali): **KvK 3-Kerajaan "Tri-Realm War"**
- **Peta Netral "Shattered Continent":** 3 Kerajaan muncul di 3 sudut luar peta yang dipisahkan Celah Pegunungan & Pelabuhan Laut, bertarung menuju **1 Supreme Crown Wonder** di tengah.
- **Dewan Raja & Pakta Damai Resmi:** Para Raja berunding di **Kings' Council** dan dapat menandatangani **Pakta Non-Agresi 4 Jam** (dengan peringatan wajib 30 menit sebelum memutus aliansi).
- **Penyeimbang Anti-Keroyok 2v1:** Jika 1 Kerajaan diserang oleh kedua lawan sekaligus, **Underdog Resistance** otomatis memberi **+25% Pertahanan Garrison & +20% Kecepatan Penyembuhan Rumah Sakit**.
- **Skor Dinamis & Curi Poin:** Menguasai Wonder/Sanctum memberi **Crown Points/menit**, dan mematahkan Rally Kerajaan lawan mencuri **10% skor Wonder aktif mereka**—membuat persaingan tetap panas hingga jam terakhir.
- **Hadiah Supreme Emperor & Kebangkitan 85%:** Raja pemenang menjadi **Supreme Emperor** selama 30 hari (Skin Kastil Mahkota eksklusif + berkah seluruh server), disertai **Kebangkitan Pasukan 85%** untuk ketiga Kerajaan setelah perang selesai.
- **Mekanik UI, Peta & Poles Tri-Realm:**
  - **Identifikasi 3 Warna:** Biru (Kerajaanmu), Merah Crimson (Kerajaan B), Ungu Royal/Emas (Kerajaan C) pada Kastil, Garis March, dan Cincin Wonder.
  - **Gerbang Jalur Terhubung & Pusat Perebutan:** Rebut Celah Pegunungan/Pelabuhan perbatasan untuk membuka akses pusat; perebutkan **Tambang Gem Lv. 7–8 & Bos Dunia Tri-Realm** sejak awal.
  - **HUD Skor 3-Arah & Lencana Pakta Damai:** Bar Crown Points langsung, lencana Perisai Damai di kastil sekutu, dan hitung mundur 30 menit saat pakta dibatalkan.
  - **Lelang Suku Netral, Kartu Laporan Perang & Trofi 30 Hari:** Buff tentara bayaran untuk Kerajaan peringkat ke-3, kartu statistik perang yang bisa dibagikan ke TikTok/Discord, serta Trofi Emas Tri-Realm 30 hari di Ibu Kota pemenang.

### Tingkat 3 (Setiap 3 Bulan — Semua Kerajaan): **The Grand Emperor War**
- **Peserta yang Lolos:** Setiap **Raja** dari masing-masing Kerajaan dan Guild terkuat menerima **Undangan Kekaisaran** ke **Imperial Throne Map** (dibagi ke Divisi Regional jika sudah ada 50+ Kerajaan).
- **Pertempuran (4–6 Jam):** Guild dari seluruh Kerajaan bertarung memperebutkan **1 Istana Kekaisaran Emas** dan **6 Benteng Kekaisaran**.
- **Kekuasaan Kaisar Agung (90 Hari):** Skin Kastil Kaisar & aura eksklusif di semua server, **Gelar Kerajaan Global** (memberi buff atau debuff lucu ke pemain mana pun di Kerajaan mana pun), **Buff Festival Global** (+15% Gathering/Latihan), **Peti Harta Kaisar**, dan nama diabadikan di **Hall of Emperors Global**.

### Mode Perang Kompetitif & Unik Tambahan
- **Guild War Arena (30v30 Instanced):** Pertarungan Guild vs. Guild terjadwal selama 1 jam dengan **0% pasukan mati permanen** (100% pulih setelah selesai)—murni adu taktik dan kerja sama tim.
- **Perang Benteng Mingguan (*Baron / Fortress War*):** Pertempuran 1–2 jam tiap minggu memperebutkan 6–8 Benteng Kerajaan berhadiah buff Guild 7 hari (*+15% Latihan, +15% Emas, +10% Attack*) untuk Guild menengah.
- **Nations Cup (*Turnamen Warisan Dunia*):** Turnamen musiman antar-Negara di mana Guild perwakilan **Indonesia, Malaysia, China, Jepang, dan Jerman** bertanding membawa bendera bangsanya.
- **Perang Armada Laut (*Battle of the Straits*):** Peta Kepulauan Laut khusus di mana **Kapal Perang** yang dipimpin hero laut (*Hang Tuah, Sultan Hasanuddin, Barbarossa, Nelson*) merebut Pulau Rempah & Rute Dagang Laut.
- **Kejuaraan Skill Setara (*Zero Pay-to-Win*):** Turnamen bulanan di mana semua pemain mendapat jumlah pasukan dan level Hero yang sama persis—kemenangan ditentukan 100% oleh Counter Hero, Medan, dan Timing Guild.
- **Malam Bulan Darah (*Blood Moon Night — Event 2 Jam*):** Event berkala 2 jam di Peta Dunia yang memberi **2x Poin Perang & Drop Gem** serta **2x kecepatan penyembuhan Rumah Sakit**.
- **Invasi Kekaisaran NPC (*Pertahanan Ko-op Seluruh Server*):** Pasukan Kegelapan AI menyerbu Kerajaan—semua Guild harus bersatu sementara mempertahankan Central Wonder dari 10 gelombang bos.
- **Urutan rilis:** Throne War terlebih dahulu, lalu Weekly Fortress War dan KvK dua Kingdom setelah memenuhi kriteria §8. Mode lainnya masuk season berikutnya.

---

## 12. Alur Cerita Awal & Pengalaman Pemain Baru (FTUE)

### Fitur Pertama — Dynasty Siege

- Gunakan satu peta benteng bersama dengan gerbang, dua posisi hero, dan beberapa gelombang musuh yang berakhir dengan bos.
- Setelah memilih negara, pemain mengendalikan Pattimura (Indonesia) atau Parameswara (Malaysia). Berikan Ultimate terarah yang berbeda untuk masing-masing hero. Tambahkan hero Legendaris uji coba setelah alur dasar berjalan.
- Pemain menang jika bos kalah dan gerbang masih berdiri. Jika kalah, pemain bisa langsung mencoba lagi. Kemenangan membuka perbaikan Kastil pertama yang dibayar dengan hadiah pertempuran.
- Simpan hasil pertempuran, status klaim hadiah, dan progres perbaikan. Membuka ulang aplikasi atau menyambung kembali tidak menggandakan hadiah.
- **Kriteria selesai:** Pemain baru dapat memilih salah satu negara, menang, dan mulai memperbaiki Kastil dalam lima menit di ponsel. Setelah itu, lanjutkan ke Barak dan latihan pasukan, lalu Campaign Bab 1.

### Alur 5 Menit Pertama (Setelah Registrasi)
1. **Cutscene Pembuka 30 Detik (Ada Tombol Skip):** 3–4 ilustrasi 2D bergaya sinematik dengan efek pan/zoom, sulih suara, dan teks cerita tentang **Crown of Ages** yang hancur, retaknya waktu, dan benteng perbatasan yang membutuhkan **Pewaris (Successor)**.
2. **Pilih Negaramu (Menit 0:30):** Pemain memilih **Indonesia, Malaysia, China, Jepang, atau Jerman**, lengkap dengan pratinjau pose Hero Legendaris utama, kutipan khas, dan bonus awal negara.
3. **Aksi Langsung — Pertempuran "Dynasty Siege" Pertama (Menit 1:00–3:00):** Tanpa tutorial membosankan di awal, pemain langsung mempertahankan kastil yang terbakar dari gelombang pemberontak bersama **Hero Starter** + **Hero Legendaris Uji Coba** (*Gajah Mada* / *Hang Tuah* membantu untuk 1 pertempuran), serta mengarahkan skill Ultimate untuk menumbangkan bos.
4. **Bangun Ulang & Masuk ke Kerajaan (Menit 3:00–5:00):** **Penasihat Negara** (*Raden Wijaya*, *Tun Perak*, dll.) memandu pemain memperbaiki **Kastil**, melatih pasukan awal (timer instan 5 detik), membuka **Bab 1 Campaign**, dan bergabung ke **Guild**.

### Campaign Bab 1 — Indonesia dan Malaysia

- **Akses.** Selesaikan batch latihan pasukan pertama di Barak untuk membuka stage negara pilihan. Pasukan yang dilatih tetap berada di garnisun untuk march di peta Kingdom. Hero yang bertarung di Campaign.
- **Indonesia — Sumpah Palapa.** Pattimura membantu mempertahankan pembawa pesan di pos Majapahit. Pemain menang setelah mengalahkan komandan musuh dan menjaga pembawa pesan sampai akhir. Ini adalah pertemuan fiksi dalam cerita *The Shattered Crown*.
- **Malaysia — Pertahanan Melaka.** Parameswara memimpin pertahanan di pintu masuk pelabuhan. Pemain menang setelah menghentikan gelombang terakhir dan menjaga gerbang pelabuhan tetap berdiri.
- **Kontrol.** Gunakan kembali kontrol penempatan hero dan pengarahan Ultimate dari Dynasty Siege. Buka masing-masing stage dengan dialog singkat yang mengenalkan situasi dan tujuan. Tampilkan kondisi menang dan kalah sebelum pemain mulai.
- **Hadiah.** Kemenangan pertama memberikan 100 EXP ke hero starter dan 50 Kayu ke kota. Tampilkan progres EXP hero pada layar hasil. Berikan satu Heritage Dossier setelah pemain menang sambil menjaga pengawal sekutu sampai akhir. Pemain dapat mengulang stage untuk menyelesaikan tujuan bonus. Heritage Dossier membuka catatan budaya dan ilustrasi koleksi tanpa bonus tempur.
- **Penyimpanan.** Server menyimpan kemenangan pertama dan pencapaian bonus secara terpisah. Setiap hadiah diberikan satu kali per akun per stage, termasuk saat aplikasi dibuka kembali atau permintaan dikirim ulang. Pemain dapat mengulang stage setelah kalah tanpa kehilangan pasukan kota.

**Kriteria selesai.** Di ponsel, pemain dari kedua negara dapat menyelesaikan latihan pertama, membuka stage, melihat tujuan, dan menang. Setelah koneksi ulang, pastikan 100 EXP dan 50 Kayu diberikan tepat satu kali, jumlah pasukan kota tetap benar, dan tujuan bonus dapat diselesaikan saat replay untuk memperoleh satu Heritage Dossier.

**Fitur berikutnya.** Buka gathering dan Monster Hunt di peta Kingdom. Hubungkan material yang diperoleh dari Monster Hunt ke resep awal Forge.

### Panduan Tujuan Pemain

- **Urutan:** Menangkan Dynasty Siege pembuka → perbaiki Kastil dan Tembok → latih batch pertama di Barak → selesaikan Campaign Bab 1 → selesaikan satu march gathering → menangkan Monster Hunt pemula → buat dan pasang Bracer Perunggu → gabung Guild → selesaikan rally Dark Citadel.
- **Navigasi:** Tampilkan tujuan yang tersedia dan tombol menuju layar terkait. Gunakan panel yang sama untuk menjelaskan prasyarat dan menunjukkan tujuan opsional seperti Heritage Dossier.
- **Penyelesaian:** Baca progres dari aktivitas yang disimpan. Hitung aktivitas yang sudah memenuhi syarat sebelum panduan dibuka kembali. Panduan menampilkan hadiah tiap fitur. Status selesai di panduan tidak memberikan salinan hadiah tambahan.
- **Uji penerimaan:** Kedua negara awal dapat mengikuti panduan hingga Campaign. Saat multiplayer dibuka, panduan berlanjut sampai rally pertama. Buka kembali permainan di tengah alur, selesaikan tujuan di luar panduan, lalu periksa bahwa tujuan berikutnya dan progres tersimpan tampil dengan benar.

### Alur Cerita Jangka Panjang (Hemat Biaya Produksi)
- **Dialog Campaign:** Dialog singkat 3 baris dengan potret 2D hero sebelum melawan bos di Hero Stage.
- **Lore Hero (Bab 1–3):** Terbuka bertahap seiring kenaikan level dan bintang hero.
- **Kronik Kerajaan (Sejarah Hidup):** Monumen di dalam server yang mencatat sejarah nyata para pemain (misalnya *"Hari ke-14: Guild X menaklukkan Central Wonder Pertama"*).

---

## 13. Sistem Item Lengkap (Item Standar + 40 Item Unik Khas)

### Item Standar Wajib 4X
- **Perlindungan & Perang:** Peace Shield (4j, 8j, 24j, 3h), Anti-Scout (8j, 24j), Boost Attack/Defense Pasukan (+20%), Boost Kapasitas Pasukan (+25%, +50%), Relocator (Acak/Target/Guild), Recall & Speedup March.
- **Progresi & Ekonomi:** Speedup Pembangunan, Riset, Latihan, Penyembuhan, dan Universal (1m–24j); Paket Sumber Daya di Tas (aman dari jarahan); Tome EXP Hero, Medali Hero, Energi Monster Hunt, Peti Material Gear, Scroll Reset Talent.

### Item Berdasarkan Fase Rilis

- **Build pertama:** Kayu dan Makanan masuk saldo kota. Hadiah Campaign masuk langsung sebagai EXP hero dan Kayu. Heritage Dossier disimpan sebagai koleksi saat tujuan bonus selesai. Hero EXP Tome menyusul saat pemain dapat memilih hero yang akan ditingkatkan.
- **Soft launch:** Buka inventaris untuk Forge Token, material, gear, Peace Shield, Resource Pack, dan March Recall. Mulai dengan Forge Pattern Voucher jika pilihan resep tersedia. Gunakan pin Guild untuk koordinasi. Aktifkan Signal Flare jika pengujian menunjukkan kebutuhan penanda sementara.
- **Season:** Aktifkan item yang bergantung pada KvK, cuaca, peminjaman hero, atau migrasi setelah sistemnya tersedia. Speedup baru masuk setelah timer progres reguler diuji.

Untuk setiap item yang aktif, tetapkan cara memperoleh, syarat penggunaan, efek, target, durasi, batas pemakaian, dan pesan kegagalan. Simpan perubahan stok dan efek bersama agar satu permintaan hanya berlaku sekali.

### 40 Item Unik Khas *Crown of Dynasties*

Katalog kandidat. Rilis item saat sistem terkait aktif. Mulai dengan item dasar seperti Peace Shield, resource pack, EXP, material Forge, dan speedup.
1. **Guardian's Seal (Perangkap Auto-Shield):** Dipasang sebelum tidur; otomatis mengaktifkan Peace Shield 4 jam setelah serangan pertama masuk.
2. **Phantom Banner (Fatamorgana):** Menampilkan jumlah pasukan palsu kepada pengintai (scout) musuh selama 4 jam.
3. **Weather Horn (Terompet Cuaca Guild):** Memicu Kabut atau Hujan Monsoon lokal di sekitar Guild Hive selama 2 jam.
4. **Dynasty Charter (Tukar Negara):** Mengubah Negara pemain tanpa kehilangan level Kastil.
5. **KvK Revival Scroll:** Langsung menghidupkan kembali pasukan yang gugur setelah perang besar Kerajaan.
6. **Mentor Summon Token:** Meminjam Hero Legendaris milik anggota Guild untuk 1 pertarungan *Dynasty Siege* atau Campaign.
7. **Shadow Cloak (March Siluman):** Menyembunyikan garis pergerakan pasukan hingga 30 detik sebelum tiba (ditangkal oleh level Watchtower tinggi).
8. **War Drum (Percepat Rally):** Memotong waktu tunggu Rally Guild sebesar 50%.
9. **Scout Hawk (Elang Pengintai):** Dapat menembus sebagian Anti-Scout dengan perkiraan kekuatan pasukan musuh.
10. **Soul Link Stone (Sinkronisasi Level Hero):** Menyamakan level 1 hero baru dengan hero tertinggimu selama 24 jam.
11. **Kontrak Tukang ke-2:** Membuka slot antrean bangunan ke-2 selama 24 jam atau 7 hari.
12. **Royal Ceasefire Pact:** Mengunci perjanjian damai resmi (Non-Aggression Pact) 24 jam antar dua Guild di dalam game.
13. **Relic Compass:** Memunculkan Reruntuhan Kuno / Mini-Bos pribadi di dekat kastilmu selama 1 jam.
14. **Bounty Warrant ("Poster Buronan"):** Memasang hadiah Gem/Gold pada rival agresif selama 24 jam bagi siapa saja yang mengalahkannya.
15. **Sanctuary Bell (Lonceng Darurat):** Memanggil pulang seluruh pasukan yang sedang march/gathering ke kastil dalam 1 detik.
16. **Festival Lantern:** Menyalakan lentera di Guild Hive, memunculkan Peti Hadiah gratis dan +10% kecepatan Gathering/Healing selama 2 jam.
17. **Merchant Caravan Permit:** Mengirim konvoi sumber daya berpengawal ke sesama anggota Guild.
18. **Tactical Retrain Scroll:** Mengubah sementara 10–20% satu tipe pasukan ke tipe lain selama 4 jam.
19. **Timekeeper's Hourglass:** Menjeda (pause) durasi Boost Attack/Defense/Anti-Scout saat sedang memakai Peace Shield.
20. **Cetak Biru Jebakan Tembok (Oil Gate / Duri Besi):** Jebakan satu kali yang melukai/men-stun gelombang musuh pertama di gerbang kastil.
21. **Battle Elixir (Minyak Api / Ramuan Herbal):** Item konsumsi 1 jam sebelum perang (+15% Damage Tembok Siege atau +15% rasio pasukan masuk Rumah Sakit).
22. **Signal Flare:** Menjatuhkan penanda taktis Guild di Peta Dunia selama 30 menit.
23. **Pardon Decree (Dekrit Pengampunan Raja):** Menghapus Gelar Kerajaan negatif atau status hukuman setelah perjanjian damai.
24. **Monster Lure ("Umpan Monster"):** Memanggil Monster Peta Dunia level tinggi tepat di dekat Guild Hive.
25. **Fortune Incense (Dupa Keberuntungan):** Menggandakan drop Material Gear & Hadiah Guild dari Monster Hunt selama 1 jam.
26. **Rebirth Scroll (Reset Hero):** Mengembalikan 100% Tome EXP & Material Upgrade dari hero lama untuk dipakai ke hero baru.
27. **Kingdom Migration Pass ("Paspor Lintas Kerajaan"):** Memindahkan Kastil secara permanen ke Kerajaan teman (dengan batas usia & Power Kerajaan).
28. **Outpost Banner:** Mengklaim jalur pegunungan strategis atau zona sumber daya di luar Guild Hive.
29. **Royal Vault Lock:** Melindungi 100% sumber daya terbuka di kota dari jarahan selama 24 jam.
30. **Triumph Fireworks (Kembang Api Kemenangan):** Menembakkan kembang api di atas Kastil/Wonder yang memberi hadiah Gem/Speedup gratis bagi pemain yang mengetuknya.
31. **Mercenary Contract:** Memanggil pasukan penjaga NPC sementara selama 1 jam tanpa mempertaruhkan pasukan sendiri.
32. **Supply Drop Beacon:** Menjatuhkan Peti Suplai Guild yang bisa diklaim oleh hingga 10 anggota Guild.
33. **Chameleon Banner:** Menyamarkan Bendera & gaya papan nama Kastil di Peta Dunia selama 4 jam.
34. **Siege Engineer's Kit:** Langsung memulihkan 50% HP Tembok Kastil di tengah pengepungan (cooldown 12 jam).
35. **Dynasty Tailor Token:** Membuka Skin Hero kosmetik dari event atau Battle Pass.

**Kandidat tambahan sesuai fase fitur**

36. **Siege Practice Writ (Campaign):** Diperoleh dari milestone awal Campaign. Membuka satu latihan Dynasty Siege opsional dengan susunan hero uji coba tanpa hadiah progres.
37. **Guild Muster Notice (Soft launch):** Diperoleh dari milestone Guild Help. Pengurus Guild dapat mengirim satu undangan latihan rally atau pengingat event dengan konfirmasi kehadiran. Item ini tidak mengirim pasukan atau mengubah statistik tempur.
38. **Forge Pattern Voucher (Soft launch):** Diperoleh dari milestone Monster Hunt pertama. Membuka satu resep awal pilihan di Forge. Pembuatan gear tetap memerlukan material sesuai resep.
39. **Heritage Dossier (Campaign):** Diperoleh dengan menyelesaikan tujuan bonus pada stage Campaign suatu negara. Membuka satu catatan budaya opsional beserta ilustrasi koleksi, tanpa bonus tempur.
40. **Wonder Chronicle Seal (Throne War dan Kronik):** Diperoleh dengan berpartisipasi dalam Throne War. Menambahkan satu catatan kontribusi pribadi ke Kronik pemain, misalnya pengiriman bala bantuan atau pertahanan objektif.

**Aturan pemakaian:** Periksa syarat sebelum memotong item. Percobaan gagal tidak mengurangi stok. Simpan pengurangan stok dan hasil pemakaian dalam satu transaksi agar koneksi ulang tidak menggandakannya. Terapkan izin pengurus dan cooldown untuk Guild Muster Notice.

---

## 14. Sistem Inti Kerajaan (Target Desain dan Rilis Bertahap)

### Bangunan Kota / Turf (Maksimal Level 25 di v1.0; Level 30 di v1.5/v2.0)
- **Bangunan Inti Unik (Masing-Masing 1 di Dalam Tembok):**
  - **Kastil (Citadel):** Pusat kerajaan (**Maksimal Rilis v1.0 = Level 25:** T2 di Lv. 9, T3 di Lv. 17, T4 di Lv. 25; **Ekspansi v1.5/v2.0 = Level 26–30 + Pasukan T5** pada 6–12 bulan pasca-rilis).
  - **Tembok & Gerbang Kastil:** HP Tembok, Jebakan Tembok, dan Garrison Hero untuk *Dynasty Siege*.
  - **Menara Pengawas (Watchtower):** Peringatan dini scout/rally masuk; menangkal *Shadow Cloak*.
  - **Akademi:** Membuka 4 Pohon Riset.
  - **Forge (Pandai Besi):** Menempa dan meningkatkan Gear Komandan/Lord & Permata.
  - **Kedutaan (Embassy):** Mengaktifkan Bantuan Guild (Reinforcement) dan kapasitas Help.
  - **War Pavilion (Aula Perang):** Meningkatkan **kapasitas Rally Guild**.
  - **Tavern / Throne Hall:** Rekrutmen Hero, Dispatch Offline, dan **Ruang Takhta 3D Hidup**.
  - **Gudang (Vault):** Melindungi batas minimum sumber daya dari jarahan.
  - **Pasar / Pos Dagang:** Mengirim sumber daya ke anggota Guild. **Karavan Dagang** menyusul di v1.2.
- **Militer & Penyembuhan (1–2 Bangunan Saja — Lebih Rapi dari 10 Klon Duplikat):**
  - **Barak:** Melatih pasukan Infantry, Cavalry, dan Ranged.
  - **Bengkel Siege (Siege Workshop):** Membangun Pendobrak Gerbang, Ketapel, dan Meriam.
  - **Rumah Sakit (Hospital / Sanctuary):** Kapasitas pasukan terluka & kecepatan penyembuhan.
- **Lahan Sumber Daya Luar (12–16 Plot di Luar Tembok):** Farm (Makanan), Lumber Mill (Kayu), Quarry (Batu), Ore Mine (Bijih), Manor (Emas + Kecepatan Latihan).
- **Landmark Kota & Tambahan Pasca-Rilis:**
  - **Pelabuhan Dagang / Kapal Kargo:** Berlabuh tiap 6 jam membawa penawaran diskon (tukar sumber daya berlebih dengan Speedup, Gem, atau Fragmen Hero).
  - **Monumen Kerajaan:** Akses **Kronik Kerajaan**, **Hall of Fame KvK**, dan **Hall of Relics**.
  - **Patung Colosseum (v1.1):** Patung arena emas di gerbang kota untuk masuk ke **Colosseum Hero 5v5**.
  - **Beast Sanctuary (v1.2):** Menetaskan, memberi makan, dan menaikkan level Guardian Beasts.

### Pembangunan Ulang Kastil & Latihan Pasukan Pertama

1. **Klaim hadiah siege.** Kemenangan pertama menambahkan 150 Kayu dan 100 Makanan ke saldo kota. Mengulang siege tidak memberikan hadiah ini lagi.
2. **Bangun ulang kota.** Perbaiki Kastil dan Tembok dengan total 50 Kayu, aktifkan Ladang dan Penggergajian Kayu dengan biaya masing-masing 25 Kayu, lalu buka Barak dengan 50 Kayu. Penasihat memandu pemain mengikuti urutan ini. Perbaikan tutorial selesai langsung dan pemain dapat melanjutkan tanpa gathering.
3. **Latih pasukan pertama.** Barak membuka Infantry, Ranged, dan Cavalry Tier 1 sekaligus. Pesanan pertama memerlukan 100 Makanan dan melatih 10 pasukan dari setiap tipe dalam satu batch selama lima detik. Pasukan otomatis bergabung dengan garnisun kota saat latihan selesai. Hadiah siege mencukupi semua langkah wajib.
4. **Ajarkan counter pasukan.** Setelah latihan, gunakan simulasi dengan pasukan pinjaman untuk menunjukkan Infantry mengalahkan Ranged, Ranged mengalahkan Cavalry, dan Cavalry mengalahkan Infantry. Simulasi tidak menggunakan sumber daya kota atau menimbulkan korban permanen. Pasukan yang dilatih digunakan untuk march di peta Kingdom. Stage Campaign menggunakan hero.
5. **Buka Campaign Bab 1.** Selesainya batch pertama membuka stage Campaign pertama untuk negara pilihan. Kemenangan pertama pada stage itu memberikan 100 EXP kepada hero starter dan 50 Kayu kepada kota. Kedua hadiah diberikan satu kali per akun untuk stage tersebut.

**Penyimpanan dan percobaan ulang.** Server menyimpan progres perbaikan, saldo sumber daya, pesanan latihan, waktu selesai, jumlah pasukan, dan catatan kemenangan pertama. Pengurangan sumber daya dan pencatatan tindakan dilakukan dalam satu transaksi. Timer terus berjalan saat aplikasi ditutup. Saat pemain kembali, server menyelesaikan pesanan yang sudah jatuh tempo satu kali dan memperbarui saldo serta fitur yang terbuka. Ketukan berulang atau koneksi ulang tidak boleh menggandakan biaya, pasukan, atau hadiah kemenangan pertama.

**Kriteria selesai.** Setelah siege pembuka, pemain baru dapat membayar semua perbaikan tutorial dan melatih batch pertama tanpa gathering atau pembelian. Pastikan pemain yang menutup aplikasi saat latihan dan membukanya kembali setelah timer selesai memperoleh tepat 30 pasukan di garnisun dan dapat membuka Bab 1. Pastikan percobaan ulang untuk perbaikan, pesanan, atau klaim hadiah menjaga saldo dan progres tetap benar.

### Pohon Riset / Tech Tree (4 Cabang)
1. **Ekonomi:** Produksi sumber daya, kecepatan Gathering, kecepatan Konstruksi & Riset.
2. **Militer:** Attack/Defense/HP pasukan, bonus Counter, membuka pasukan T2/T3/T4/T5.
3. **Monster Hunt:** Batas energi, damage ke monster, pemulihan energi, kualitas loot.
4. **Siege & Wonder:** Pertahanan tembok, kekuatan jebakan, kapasitas Rally, kecepatan merebut Wonder.

### Sistem Guild & Event Mingguan
- **Struktur:** Peringkat Guild (R1–R5), Bantuan Guild (mempercepat timer), Hadiah Guild (dari pembelian & Monster Hunt), Lambang Guild Kustom & Stiker Chat Hero.
- **Event:** **Guild Fest** (maraton misi mingguan), **Rally Dark Citadel** (benteng bos PvE yang membutuhkan 2–5 anggota Guild), dan **Perangkap Berburu Guild (Guild Hunting Trap)** (*ala Bear Hunt* — tiap 2 hari aktifkan Perangkap Bos di Guild Hive selama 30 menit untuk Rally cepat 5 menit berhadiah Material Gear & Medali Hero).

### Guild Pertama dan Rally Dark Citadel

1. **Buat atau gabung Guild.** Sediakan daftar Guild, daftar anggota, serta peran Pemimpin dan Anggota. Pemimpin mengelola keanggotaan dan membuka rally. Anggota dapat ikut rally, membantu upgrade, dan memakai chat Guild dengan kontrol bisukan dan laporkan.
2. **Bantu upgrade kota.** Pemain dapat meminta bantuan untuk satu upgrade aktif yang memenuhi syarat. Setiap anggota Guild lain boleh membantu satu kali per permintaan. Tampilkan nama pemberi bantuan dan total waktu yang dipangkas. Tutup permintaan saat upgrade selesai.
3. **Buka rally Dark Citadel.** Pemimpin memilih satu Dark Citadel PvE dan menetapkan waktu keberangkatan. Pemimpin dan minimal satu anggota lain harus menyumbang pasukan. Tampilkan hitung mundur serta kontribusi setiap peserta. Cadangkan pasukan dan slot march saat bergabung. Jika peserta kurang saat hitung mundur selesai, batalkan rally dan lepaskan pasukan serta slot march.
4. **Selesaikan pertempuran dan bagikan hasil.** Server menyelesaikan pertempuran sekali. Tampilkan hasil, kontribusi, dan pasukan terluka di laporan peserta. Kirim pasukan terluka ke Hospital sesuai aturan pemulihan. Pasukan yang selamat kembali dan slot march tersedia setelah perjalanan pulang. Berikan hadiah kemenangan satu kali kepada setiap peserta yang berangkat bersama rally.

**Penyimpanan dan percobaan ulang.** Server menyimpan keanggotaan, bantuan yang diterapkan, jadwal dan peserta rally, pasukan yang dicadangkan, hasil pertempuran, serta hadiah. Saat pemain menyambung kembali, tampilkan status terkini. Permintaan ulang tidak menambah bantuan, menggandakan pasukan atau hadiah, maupun menjalankan ulang pertempuran.

**Kriteria selesai.** Dua pemain dapat bergabung di Guild yang sama, mempercepat satu upgrade kota, dan menuntaskan satu rally Dark Citadel. Uji koneksi ulang saat hitung mundur dan setelah pertempuran. Pastikan pasukan yang selamat dan yang terluka tercatat dengan benar dan setiap peserta yang memenuhi syarat menerima satu hadiah. Uji juga pembatalan dan pemulihan slot march saat peserta kurang.

**Fitur berikutnya.** Tambahkan scouting PvP dan reinforcement antaranggota Guild, lalu uji Throne War untuk perebutan Central Wonder.

### Monetisasi & Sistem VIP (Fokus Fair-Play)

Rilis dimulai dengan kosmetik. Mekanik VIP, paket hero, Battle Pass, top-up web, dan belanja Gem di bawah ini adalah kandidat setelah pengujian ekonomi dan fair play.
- **VIP (1–15):** Poin VIP gratis harian dari login beruntun; membuka antrean ekstra, Help lebih cepat, dan diskon Toko VIP.
- **Sumber Pendapatan Utama:** **Battle Pass Bulanan (\$4.99–\$9.99)**, Paket Hero Starter, **Skin Kastil/Hero & Efek March Kosmetik**, serta **Toko Top-Up Web Langsung** (*Codashop / UniPin / Xsolla* untuk GoPay, OVO, DANA, Touch 'n Go) + **Kode Dukungan Kreator**.
- **Ekonomi Gem (Sumber & Pengeluaran):**
  - *Sumber Gratis:* Misi Harian, Hadiah Guild, Monster Hunt, Tambang Gem, Colosseum (v1.1), **Bank Gem Kerajaan (Treasure Trove — simpan Gem selama 7/14/30 hari untuk bunga +20%–50%)**, dan Event.
  - *Pengeluaran:* Poin VIP, Peace Shield, Relocator, Speedup, material upgrade War Pavilion/Akademi, Roda Summon Hero, serta **Mini-Game Labyrinth & Kingdom Tycoon** (pakai Token Bintang/Dadu dari event untuk Material Gear & Jackpot Gem).

### Layar Status dan Pemulihan Pasukan

- Tampilkan pasukan milik pemain per kelas dan tier di garnisun, dalam march, ditempatkan sebagai reinforcement, sedang pulang, terluka, atau menunggu di antrean pemulihan pemula. Tandai pasukan yang dicadangkan sebagai tidak tersedia dan tampilkan korban permanen dalam laporan pertarungan. Setiap pasukan selamat hanya tercatat dalam satu status.
- Tautkan march ke target dan perkiraan waktu tiba. Izinkan recall sesuai aturan march dan tampilkan waktu pulang. Pisahkan reinforcement sekutu yang datang dari pasukan milik pemain.
- Pada Hospital, tampilkan kapasitas terisi, antrean luka, pilihan pemulihan, biaya, dan waktu selesai. Server mengembalikan pasukan yang sembuh ke garnisun pemilik. Saat ruang tersedia, masukkan korban pemula sesuai urutan antrean. Untuk jenis korban lain, tampilkan aturan kelebihan kapasitas sebelum pertarungan jika memungkinkan.
- **Uji penerimaan:** Cocokkan jumlah pasukan sebelum dan sesudah march, pertahanan, pemulangan reinforcement, dan pemulihan. Uji masuknya antrean ke Hospital, koneksi terputus, serta permintaan recall dan pemulihan berulang. Pengulangan tidak memotong biaya atau memindahkan pasukan yang sama dua kali.

### Kotak Surat (Mail) & Laporan Pertarungan Detail
- **Tab Kotak Masuk:** **Surat Sistem**, **Surat Guild**, **Laporan Scout**, dan **Laporan Pertarungan**.
- **Rincian Laporan Pertarungan:** Menampilkan Pasukan Tewas vs. Terluka, Skill Ultimate Hero yang aktif, perbandingan Gear/Buff, Sumber Daya yang dijarah, dan tombol 1-tap **"Bagikan ke Chat Guild"**.

---

## 15. Sistem Produksi, Live-Ops & Pertumbuhan

- **Level Lord & Pohon Talent:** Terpisah dari level Hero; dapatkan Poin Talent untuk build **Perang** atau **Ekonomi** dengan Preset 1-Tap.
- **Misi, Pencapaian & Peti Idle Offline:** Misi Harian, Misi Cerita Turf, Pencapaian, serta hasil pasif Tavern Spoils (Emas/EXP/Fragmen) saat login kembali.
- **Audio Budaya & Sulih Suara Hero:** Musik latar khas tiap negara (*Gamelan*, *Kompang/Seruling*, *Guzheng*, *Taiko/Shamisen*, *Orkestra Brass*) + 3–5 kalimat suara ikonik per hero.
- **Kalender Event Live-Ops:** Rotasi event mingguan otomatis (*Solo/Hell Events, Monster Hunt Frenzy, Gathering Rush, Hero Summon Festival*) lewat JSON di server Nakama tanpa update aplikasi.
- **Keamanan & Anti-Cheat:** Pengikatan akun (**Google Play / Apple ID / Email**), rate limiting di server, validasi struk IAP Apple/Google, dan filter moderasi chat.
- **Pertumbuhan & Lokalisasi:** Target lokalisasi bertahap **6 bahasa (EN, ID, MS, ZH, JA, DE)**, **Mode Hemat Baterai / Spek Rendah (30 FPS)** untuk HP Android terjangkau, **Notifikasi Push Pintar** dengan jam tenang, kode **Ajak Teman**, dan **Telemetri Firebase/Grafana**.

---

## 16. Roadmap Fitur Pasca-Rilis (Backlog v1.1 – v3.0)

*Simpan fitur-fitur ini di luar v1.0 agar tim bisa merilis tepat waktu, lalu luncurkan sebagai update musiman besar:*

**Prioritas:** Steam, cuaca taktis, peminjaman hero, dan item yang bergantung pada sistem season masuk backlog. Aktifkan United Dynasty setelah setidaknya tiga negara punya unit khas yang dapat mengikuti rally. Sediakan EN dan ID pada soft launch, lalu tambahkan MS, ZH, JA, dan DE saat konten bahasa sudah diuji.

**Prioritas:** Cuaca taktis dan peminjaman hero dijadwalkan setelah rilis. Aktifkan United Dynasty setelah minimal tiga negara memiliki unit khas untuk rally. Mulai soft launch dengan EN dan ID, lalu tambahkan MS, ZH, JA, dan DE setelah pengujian lokalisasi.

### v1.1 — Update Sosial & Kompetitif
- **Colosseum (Arena Hero 5v5):** PvP murni antar 5 Hero berhadiah Gem gratis setiap jam.
- **Terjemahan Chat Otomatis 1-Tap:** Komunikasi lancar di Guild lintas negara.
- **Auto-Join Rally:** Preset skuad offline untuk ikut Rally Guild secara otomatis saat tidur.
- **Ikatan Sejarah Hero (Hero Bonds):** Buff sinergi pasif saat memakai hero yang berhubungan (misal *Gajah Mada + Hayam Wuruk*).
- **Benteng Guild & Teknologi Aliansi:** Citadel Guild bersama di peta + riset donasi Guild.

### v1.2 — Update Hewan Penjaga, Relik & Simulasi
- **Guardian Beasts (Hewan Mitologi — Dibuka lewat Beast Sanctuary di v1.2):** Tetaskan dan latih hewan khas tiap negara untuk buff Kerajaan & skill perang:
  - 🇮🇩 **Indonesia:** *Garuda* (Serangan Langit Surya + Kecepatan March)
  - 🇲🇾 **Malaysia:** *Naga Tasik Chini* (Perisai Pasang Surut + Emas/Dagang)
  - 🇨🇳 **China:** *Naga Biru / Qinglong* (AoE Petir + Riset)
  - 🇯🇵 **Jepang:** *Kitsune Ekor Sembilan* (Ilusi Crit + Penyergapan)
  - 🇩🇪 **Jerman:** *Rhine Griffin* (Serbuan Besi + Serangan Kavaleri)
- **Endless Tower ("Trial of Ages"):** Menara tantangan PvE solo 100 lantai.
- **Kode Hukum / Dekrit Kerajaan:** Kebijakan aktif kota & Kerajaan (*Festival Panen, Hukum Darurat Militer, Era Cendekia*).
- **Hall of Relics & Karavan Dagang:** Museum artefak sejarah + rute dagang antar sekutu.

### v2.0+ — Update Ekspansi Besar
- **Penangkapan & Tebusan Pemimpin (Capture & Ransom):** Tangkap Komandan musuh yang kalah untuk buff perang atau tebusan Gold/Gem.
- **Pelabuhan Pesisir & Perang Laut:** Rebut pelabuhan dan titik sempit strategis di Peta Dunia.
- **Hero Awakening (Tier Mythic) & Replay Pertempuran 3D yang Bisa Dibagikan.**
- **Musim Blitz Kingdom:** Server cepat 7 hari (kecepatan 5x) di mana semua pemain mulai setara dari Level 1.
- **Program Mentor & Murid + Buletin Mingguan Kerajaan + Event Pemain Kembali.**
- **Ekspansi Roster 90 Hero:** Rilis sisa 5 hero tiap negara awal + **Thailand, Vietnam, Ottoman/Turki, dan Inggris**.

---

## 17. Arsitektur & Fitur Lengkap Peta Dunia (World Map)

### Tata Letak Peta Kerajaan 3-Cincin (3-Ring Layout)
- **Cincin Luar (Zona 1 — Pemula & Farming):** Kastil Awal, Lahan Sumber Daya Lv. 1–2, Monster Lv. 1–2.
- **Cincin Tengah (Zona 2 — Guild Hive & Titik Sempit):** lokasi event netral, 4 Outer Sanctum, Celah Pegunungan, Sumber Daya & Monster Lv. 3–4.
- **Cincin Kekaisaran (Zona 3 — Perang Endgame):** Lahan Kaya Lv. 5–6, Dark Citadel, Tambang Gem, dan **Central Wonder** (berubah menjadi Istana Negara Sang Raja).

**Scope soft launch:** Kastil, tile sumber daya, monster, scout, garis march, koordinat, pencarian, dan Central Wonder. Benteng netral untuk event berbeda dari Benteng Guild yang dibangun pemain (v1.1). Pelabuhan, cuaca dinamis, karavan, dan fitur peta lanjutan mengikuti §16.

### Gathering, Monster Hunt, dan Forge Pertama

1. **Buka area pemula.** Kemenangan pertama di Campaign Bab 1 membuka area pemula di cincin luar. Sediakan satu tile Makanan, satu tile Kayu, satu monster pemula, dan satu slot march per pemain. Buka Hospital, Embassy, dan Forge di tahap ini.
2. **Gathering.** Sebelum mengirim pasukan, tampilkan waktu perjalanan, kapasitas angkut, dan perkiraan hasil berdasarkan sisa sumber daya di tile. Server menghitung hasil saat gathering selesai. Masukkan hasil ke saldo kota ketika pasukan kembali. Jika tile sudah habis saat pasukan tiba, pasukan pulang dan slot march kembali tersedia.
3. **Monster Hunt.** Gunakan Pattimura atau Parameswara untuk memimpin pasukan yang tersedia. Sebelum berangkat, tampilkan tingkat kesulitan, durasi perjalanan, dan hadiah kemenangan pertama. Setelah pertempuran, tampilkan hasil, pasukan terluka yang masuk Hospital, dan loot. Pemain dapat mencoba lagi setelah pasukan pulih. Pada perburuan pemula, pasukan yang kalah tercatat sebagai terluka. Jika Hospital penuh, kelebihannya masuk antrean pemulihan pemula sampai ruang tersedia.
4. **Forge.** Kemenangan pertama atas monster pemula memberikan satu Token Forge pemula yang dijamin. Satu resep Bracer Perunggu tersedia di Forge dan memerlukan satu token tersebut. Gunakan kesempatan ini untuk menunjukkan daftar material sebelum pemain berburu. Setelah dibuat, bracer masuk inventaris. Pemain dapat memasangnya pada hero starter dan melihat model bracer pada karakter.

**Penyimpanan dan percobaan ulang.** Server menyimpan pasukan yang sedang march, status perjalanan, waktu selesai, hadiah pertama, stok material, dan gear terpasang. Satu slot march hanya dapat ditempati satu pesanan aktif. Pemain yang menyambung kembali melihat status terbaru. Pengiriman ulang permintaan tidak menggandakan hasil gathering, hadiah monster, pembuatan gear, atau pengurangan material.

**Kriteria selesai.** Setelah menyelesaikan Campaign Bab 1, pemain dapat mengirim pasukan ke tile sumber daya, menerima hasil ketika pasukan pulang, memenangkan Monster Hunt, lalu membuat dan memasang Bracer Perunggu. Pastikan status march dan saldo benar setelah koneksi terputus, token kemenangan pertama diterima satu kali, dan gear tetap terpasang setelah aplikasi dibuka kembali.

### Scouting PvP, Reinforcement Guild, dan Pertahanan Kastil

1. **Intai kastil lawan.** Tampilkan status perlindungan dan perkiraan waktu tiba sebelum march. Server memeriksa ulang perlindungan saat keberangkatan dan kedatangan. Perisai pemula, Peace Shield, dan perisai pascakalah memblokir pengintaian dan serangan. Anti-Scout menyembunyikan perkiraan kekuatan pasukan dan rincian pertahanan. Laporan mencatat waktu pengamatan, perkiraan kekuatan, serta tembok dan garrison yang terlihat. Jika perisai aktif sebelum scout tiba, tampilkan status terblokir dan pulangkan scout tanpa data.
2. **Kirim reinforcement ke anggota Guild.** Tampilkan kapasitas Embassy yang tersedia, jumlah pasukan yang sedang menuju kastil, dan jumlah yang sudah ditempatkan. Server mencadangkan kapasitas dan slot march saat keberangkatan. Pasukan membantu pertahanan setelah tiba dan tetap milik pengirim. Pengirim dapat memanggil pulang pasukannya. Penerima dapat memulangkan pasukan yang ditempatkan. Jika keanggotaan Guild berubah atau kapasitas tidak tersedia saat tiba, pasukan pulang. Slot march pengirim kembali tersedia setelah pasukan tiba di kota asal.
3. **Selesaikan satu pertahanan kastil.** Server menghitung pertempuran dari pasukan lokal dan reinforcement yang sudah tiba saat serangan mencapai kastil. Proses kedatangan, recall, dan penyelesaian pertempuran dalam urutan server yang konsisten. Pasukan yang masih dalam perjalanan tidak ikut bertempur. Tampilkan hasil, kontribusi, dan korban kepada penyerang, pemain bertahan, serta setiap kontributor reinforcement sesuai informasi yang dapat dilihat masing-masing. Pasukan terluka menggunakan Hospital pemiliknya berdasarkan aturan pemulihan yang berlaku. Pasukan selamat tetap ditempatkan hingga dipulangkan, kecuali kekalahan kastil memaksa mereka kembali. Terapkan perisai pascakalah setelah pertempuran selesai.

**Penyimpanan dan percobaan ulang.** Simpan status march, kapasitas yang dicadangkan, pemilik pasukan, laporan scout, hasil pertempuran, dan korban di server. Permintaan ulang tidak menggandakan pengiriman, pemulangan, korban, atau laporan. Setelah koneksi ulang, tampilkan jumlah pasukan yang sedang bergerak, ditempatkan, pulang, dan dirawat.

**Kriteria selesai.** Seorang penyerang mengintai kastil, anggota Guild memperkuat kastil tersebut, dan serangan tiba setelah reinforcement ditempatkan. Verifikasi bahwa laporan bertanda waktu, peserta melihat hasil yang sesuai, dan jumlah pasukan konsisten setelah koneksi ulang dan pemulangan. Uji juga perisai yang aktif saat scout masih berjalan, Anti-Scout, Embassy penuh, serta reinforcement yang tiba setelah pertempuran.

**Fitur berikutnya.** Gunakan kembali march, reinforcement, laporan, dan pemulihan untuk menguji Throne War pertama di Central Wonder.

### Syarat PvP dan Perlindungan dari Serangan Berulang

- **Kelayakan:** Buka aksi bermusuhan terhadap kastil setelah Campaign Bab 1 selesai dan pemain masuk Kingdom bersama. Pemula tetap terlindungi saat belajar gathering dan bermain kooperatif. Tampilkan waktu perlindungan berakhir. Minta konfirmasi sebelum pengintaian atau serangan pertama mengakhiri perlindungan pemula. Pengiriman yang ditolak tidak menghapus perlindungan.
- **Waktu perisai:** Perlindungan aktif memblokir scout dan serangan saat berangkat dan tiba. Jika perlindungan aktif selama perjalanan, pulangkan march dan laporkan alasannya. Setelah pertarungan selesai, perisai baru berlaku untuk kedatangan berikutnya. Tampilkan aturan ini pada pratinjau pengiriman.
- **Serangan berulang:** Kekalahan bertahan di kastil memicu perisai otomatis setelah pertarungan diselesaikan. Kedatangan bermusuhan selanjutnya dipulangkan selama perisai aktif, termasuk serangan yang sudah dikirim pemain atau Guild yang sama. Atur durasi perlindungan pemula dan pascakalah di server dan tampilkan kepada pemain. Perlindungan untuk objektif perang terjadwal mengikuti aturan event.
- **Uji penerimaan:** Uji target terlindungi, aksi bermusuhan pertama, perisai yang aktif saat march berjalan, dan dua serangan yang tiba bersamaan. Pastikan server memprosesnya secara konsisten, satu kekalahan memicu perlindungan satu kali, dan march terblokir pulang dengan jumlah pasukan utuh.

### Semua Fitur Interaktif di Peta Dunia
1. **Kastil & Wilayah:**
   - Ketuk Kastil untuk **Scout, Attack, Rally, Reinforce, Trade**, atau cek status **Peace Shield / Bounty / Samaran Chameleon**.
   - **Efek Visual Terbakar & Cooldown:** Animasi asap/api pada kastil yang kalah + timer perisai otomatis.
   - **Batas Wilayah Guild, Benteng & Outpost Banner:** Batas warna wilayah dengan buff Guild; Menara Pengawas yang memperluas jarak pandang dan memberi peringatan march masuk.
2. **Navigasi, Pencarian & Penanda (Bookmark):**
   - **Lompat Koordinat `(K:1, X:250, Y:480)`:** Koordinat yang bisa diklik langsung di chat.
   - **Radar Pencarian 1-Tap:** Cari **Lahan Sumber Daya Lv. 1–6** atau **Monster Lv. 1–5** terdekat secara instan tanpa geser peta manual.
   - **Bookmark Pribadi & Pin Guild:** Simpan lokasi farm, target musuh, dan pin bersama R4/R5 Guild.
3. **Sumber Daya, Perdagangan & Spawn PvE:**
   - **Lahan Sumber Daya (Lv. 1–6) + Tambang Gem Pasca-Perang.**
   - **Pelabuhan Pesisir & Karavan Dagang:** Rute dagang Guild dan bonus angkatan laut.
   - **Monster Regional (Lv. 1–5), Dark Citadel (Benteng Bos), Reruntuhan Kuno (Relic Compass),** dan **Pedagang Keliling NPC**.
   - **Event Spawn Meteor / Demam Emas** berkala di Zona 2/3 untuk memicu pertempuran cepat.
4. **Pertempuran Taktis, Cuaca & Kabut Perang (Fog of War):**
   - **Fog of War Awal:** Area baru tertutup kabut; Scout membuka reruntuhan, suku lokal, dan celah pegunungan.
   - **Medan & Cuaca Dinamis:** **Hutan/Rimba** memperkuat penyergapan infantry; **Hujan Monsoon** memperlambat Kavaleri & memperkuat unit laut; **siklus Siang/Malam**; **Weather Horn** memicu Kabut/Hujan lokal.
   - **March Lapangan Terbuka & Kemah Penyergapan:** Arahkan ulang pasukan di tengah jalan atau berkemah di Hutan; **Ikon Hero + Bendera Negara** tampil di atas setiap pasukan.
   - **Garis March & Suar Langsung:** Garis warna berbeda (Biru = Sekutu, Merah = Musuh, Tersembunyi = *Shadow Cloak*), plus **Signal Flare Guild** & **Triumph Fireworks**.
5. **Multi-Zoom & Tampilan Antar-Kerajaan:**
   - **Multi-Zoom LOD:** Kastil/Pasukan 3D saat zoom dekat → Peta Taktis Wilayah Guild & Zona Perang saat zoom jauh → **Tampilan Globe / Daftar Kerajaan** untuk intai KvK & Migrasi.
6. **Sistem Peta Taktis & Visual Lanjutan:**
   - **Keunggulan Dataran Tinggi 3D:** Skuad Ranged/Archer di atas bukit/tebing mendapat **+10% damage & jangkauan ekstra** ke lembah di bawahnya.
   - **Jalan Raya Kerajaan (Royal Highways):** Jalan beraspal batu yang menghubungkan Cincin 1, 2, dan Central Wonder memberi **+30% Kecepatan March**.
   - **Jembatan Bisa Dihancurkan / Diperbaiki:** Sabotase jembatan sungai untuk memperlambat rally musuh atau perbaiki untuk jalan pintas.
   - **Suku & Desa Netral:** Tersembunyi di dalam Fog of War; Scout yang menemukannya mendapat hadiah Teknologi, Pasukan, atau Lore gratis.
   - **Bos Dunia Bisa Dijinakkan (Behemoth Lair):** Bos raid raksasa (*Leviathan, Garuda Vulkanik*) yang dilawan 10+ anggota Guild secara live; bos yang dikalahkan dapat dipanggil sekali saat **Throne War**.
   - **Kuil Buff yang Bisa Direbut (Obelisk):** Kuasai altar (*Shrine of Wisdom, Shrine of Valor*) untuk buff Guild selama 8 jam.
   - **Prakiraan Cuaca 24 Jam & HUD Pertarungan Langsung:** Peringatan Monsoon/Kabut yang akan datang + ketuk bentrokan di peta untuk melihat bar HP dan Ultimate Hero secara live.
   - **Gaya Budaya Wilayah Dinamis:** Zona yang direbut mengadopsi gaya bendera, lentera, dan menara jaga dari Negara Pemimpin Guild pemenang.
   - **Antrean Auto-Gather Pintar, Lencana Kastil & Timelapse Wilayah:** Gathering otomatis untuk VIP/Battle Pass, Patung Trofi/gelembung *"Recruiting!"* di atas kastil, serta replay timelapse perbatasan 10 detik di Kronik Kerajaan.

---

## 18. Admin, Dukungan Pemain & Kesehatan Server Jangka Panjang

- **Konsol GM / Admin Live-Ops:** Mengirim **Surat Kompensasi Sistem** (misal *"Hadiah Maintenance: 500 Gem"*), memeriksa log pertarungan untuk laporan bug, mengembalikan item, dan membisukan/memblokir cheater.
- **Tiket Bantuan 1-Tap di Dalam Game:** Tombol **"Support / Laporkan Bug"** di Pengaturan yang otomatis melampirkan **User ID, Nomor Kerajaan, Model HP, dan Versi Aplikasi**.
- **Moderasi Chat & Auto-Mute:** Ketuk pesan apa pun untuk **Blokir/Laporkan**; filter spam otomatis membisukan bot penjual top-up ilegal.
- **Sistem Penggabungan Kerajaan (Kingdom Merge):** Setelah 6–12 bulan, menggabungkan dua Kerajaan yang mulai sepi ke satu server aktif agar pemain veteran selalu memiliki sekutu dan rival.

---

## 19. Daftar Periksa Eksekutif Rilis v1.0 (7 Pilar Utama)

1. **Platform:** Android dan iOS dalam format landscape, dengan akun dan progres tersimpan. Steam dijadwalkan setelah rilis mobile.
2. **Hero & pengalaman awal:** Target 5 negara dan 25 hero (18 gratis, 7 premium dalam rancangan akuisisi). Mulai dengan Indonesia dan Malaysia, Dynasty Siege aktif, pembangunan ulang, dan Campaign.
3. **Kota & pertarungan:** Bangunan, riset, tiga kelas pasukan inti, gear Monster Hunt, laporan, Hospital, dan perisai.
4. **Kingdom & Guild:** Peta tiga cincin, pencarian, gathering, scout, march, Help, reinforcement, dan rally Dark Citadel.
5. **Perang:** Throne War dan perubahan visual Central Wonder. Weekly Fortress War dan KvK dibuka sesuai §8.
6. **Ekonomi:** Kosmetik saat rilis, dengan validasi pembelian. Paket hero, VIP, Battle Pass, top-up web, dan katalog item tambahan dijadwalkan setelah pengujian yang relevan.
7. **Operasional:** Pemulihan akun, dukungan pemain, moderasi, log pertempuran, telemetri crash, lokalisasi, dan mode 30 FPS untuk ponsel spek rendah.

---

## 20. Fitur Tambahan Kompetitif (Kebutuhan Pasar 2026)

Rencana dasar sudah setara atau melebihi cakupan rilis game 4X yang sudah mapan. Pada 2026, para pemimpin genre — *Last War: Survival* dan *Whiteout Survival* — menang lewat tiga tuas: **minigame akuisisi yang bisa diskalakan untuk iklan**, **loop sesi pendek hybrid-casual**, dan **mesin live-ops serta ekonomi yang disiplin**. Strategi/4X adalah satu-satunya genre mobile yang tumbuh di pendapatan, unduhan, dan waktu bermain (sekitar US$20B IAP pada 2025), tetapi pertumbuhan itu terkonsentrasi pada sedikit judul. Berikut adalah **tambahan** untuk menutup celah tersebut. Bangun sesuai urutan prioritas; item #1 adalah perubahan berdampak paling besar dan yang pertama harus dispesifikasi, diprototipekan, dan diuji.

### 20.1 Daftar Tambahan Berprioritas

| # | Fitur | Alasan Penting | Fase |
| :--- | :--- | :--- | :--- |
| 1 | Minigame Dynasty Siege yang Skalabel | Berfungsi ganda sebagai materi iklan akuisisi dan mode permanen; pada pemimpin genre, minigame serupa menyumbang lebih dari separuh volume impresi UA | v1.0 |
| 2 | Loop Sesi Pendek 3 Menit | Memberi aksi bermakna tanpa menunggu timer; menaikkan D1/D7 | v1.0 |
| 3 | Lapisan Berbagi / Viral | Membuka pertumbuhan organik SEA di TikTok, WhatsApp, dan Discord | v1.0 |
| 4 | Mesin Live-Ops | Battle Pass, meta musiman, event mingguan, remote config, A/B penawaran, dasbor ekonomi | v1.0 |
| 5 | Sistem Banner / Gacha Hero | Monetisasi hero yang stabil dan aliran konten dengan sistem pity | v1.0 |
| 6 | Tangga Monetisasi | First-purchase, kartu bulanan, Battle Pass, paket hero dengan rambu fair-play | v1.0 |
| 7 | PvP Kompetitif Cepat (Arena 5v5) | Tombol "langsung bertarung" untuk streamer dan whale; naikkan dari v1.1 | v1.0 |
| 8 | Kedalaman Lokalisasi SEA | ID + MS + VI + TH + PH (Tagalog) saat rilis untuk ceruk inti SEA | Soft launch |
| 9 | Anti-Cheat + Anti-Fraud | Bot peta dunia, fraud RMT / top-up pihak ketiga, deteksi anomali | v1.0 |
| 10 | Anggaran Performa Perangkat Rendah | Unduh sesuai kebutuhan, instalasi di bawah 1 GB, 30 FPS, preset RAM rendah | v1.0 |

### 20.2 Spesifikasi — #1 Minigame Dynasty Siege yang Skalabel

**Tujuan.** Ubah *Dynasty Siege* pembuka dari sekadar tutorial menjadi mesin pertumbuhan top-of-funnel sekaligus mode permanen. Sistem yang sama harus berfungsi ganda: sebagai hook yang dijual di iklan dan sebagai mode yang dimainkan berulang setiap hari.

**Loop inti.**
- Ronde 30–60 detik: 3–5 gelombang musuh berakhir dengan bos; menang dengan mengalahkan bos selama gerbang masih berdiri.
- Gunakan kembali kontrol penempatan hero dan pengarahan Ultimate dari Dynasty Siege; tanpa skema kontrol baru.
- Satu ketuk untuk mengulang; tanpa biaya sumber daya untuk sesi latihan atau sesi dari iklan.

**Sistem varian (kunci skalabilitas).** Semua ronde digerakkan data dari konfigurasi `siege_variants.json` (komposisi gelombang, medan, batasan hero, kondisi menang). Rilis satu varian baru per minggu melalui remote config Nakama tanpa update app store. Setiap varian menjadi bibit materi iklan.

**Mode.**
- **Story Siege:** pertarungan campaign dan tutorial yang sudah ada.
- **Daily Siege Challenge:** satu varian bergilir per hari dengan hadiah klaim pertama yang kecil.
- **Endless Siege:** gelombang meningkat untuk leaderboard dan rekor pribadi.

**Hook iklan.** Rekam gameplay vertikal 9:16 dari varian; gunakan framing tantangan "bisakah kamu mengalahkan ini?"; jaga durasi di bawah 45 detik agar mudah dipotong untuk video pendek.

**KPI.** Penyelesaian siege sesi pertama ≥ 80%; partisipasi Daily Siege ≥ 40% DAU; satu varian terkirim per minggu; CTR iklan per varian dilacak.

**Kriteria selesai.** Pemain baru memenangkan siege pembuka dan dapat langsung memutar ulang varian Daily tanpa mengeluarkan sumber daya; server mencatat hadiah klaim pertama satu kali per akun; menambah varian hanya perlu perubahan konfigurasi, bukan update klien.

### 20.3 Spesifikasi Singkat — Tambahan #2–#10

2. **Loop Sesi Pendek 3 Menit.** Titik masuk satu ketuk (Daily Siege, satu pertandingan arena cepat, atau satu keputusan kota) yang memberi aksi bermakna dalam tiga menit tanpa menunggu timer konstruksi. Diukur lewat DAU sesi pendek dan kenaikan D1/D7.
3. **Lapisan Berbagi / Viral.** Kartu dan klip berbagi yang dibuat otomatis: pembukaan hero-pull, kartu laporan perang teratas, highlight siege 15 detik, dan loop referral dengan hadiah nyata. Berbagi sekali ketuk ke TikTok, WhatsApp, dan Discord. Wajib untuk mengubah ceruk sejarah SEA menjadi jangkauan organik.
4. **Mesin Live-Ops.** Battle Pass (jalur gratis + berbayar), meta bab musiman, event bergilir mingguan, remote config sisi server, A/B testing penawaran, dan dasbor ekonomi (sumber dan pengeluaran, ARPDAU, komposisi payer). Jalankan irama mingguan, bukan bulanan.
5. **Sistem Banner / Gacha Hero.** Banner dengan penghitung pity yang transparan dan jaminan Legendary pada batas pity keras, plus aliran rilis stabil (satu banner setiap 1–2 minggu).
6. **Tangga Monetisasi.** Urutkan penawaran: paket first-purchase → kartu bulanan → Battle Pass → paket hero → skin kosmetik. Pertahankan rambu fair-play §10 (counter PvP yang bisa diraih, Hospital dan revival) agar pengeluaran mempercepat progres, bukan mengunci progres.
7. **PvP Kompetitif Cepat — Arena Hero 5v5.** Naikkan dari v1.1 ke rilis sebagai tombol "langsung bertarung": murni hero vs hero, tanpa kehilangan pasukan permanen, cocok untuk streaming dan ramah bagi pengeluaran besar.
8. **Kedalaman Lokalisasi SEA.** Rilis ID, MS, VI, TH, dan PH (Tagalog) saat soft launch, bukan setelahnya. Ceruk sejarah SEA adalah pembeda inti dan harus dipasarkan dalam bahasa lokal sejak hari pertama.
9. **Anti-Cheat + Anti-Fraud.** Deteksi bot peta dunia, deteksi fraud RMT dan top-up pihak ketiga, rate limiting sisi server, dan alat tinjauan anomali di konsol GM.
10. **Anggaran Performa Perangkat Rendah.** Addressables unduh-sesuai-kebutuhan, instalasi awal di bawah 1 GB, preset hemat baterai 30 FPS, dan tingkatan kualitas tekstur RAM rendah untuk Android mid-range.

### 20.4 Target KPI

| Metrik | Target |
| :--- | :--- |
| Penyelesaian tutorial / siege sesi pertama | ≥ 80% |
| Retensi D1 | ≥ 40% |
| Retensi D7 | 12–15% |
| Retensi D30 | 6–8% |
| Waktu ke pembelian pertama | ≤ 72 jam (indikatif) |
| Partisipasi Daily Siege | ≥ 40% DAU |

Ini adalah target, bukan tolok ukur untuk disalin: modelkan ARPDAU dari proyeksi LTV dan payback yang teramati, bukan dari angka pesaing.

### 20.5 Rambu-Rambu

- **Bangun #1 sebelum yang lain.** Minigame adalah mesin pertumbuhan; poles dulu sebelum memperlebar daftar fitur.
- **Jangan menambah fitur tanpa memangkas.** Backlog §16 tetap utuh untuk season berikutnya; jaga disiplin cakupan rilis §19. Tim kecil yang merilis satu sistem khas yang matang mengalahkan tim yang merilis banyak fitur dangkal.

---

### 20.6 Fitur dari Perbandingan Lords Mobile dan Kingshot

Terapkan tiga fitur pertama saat soft launch. Uji Guild Credit setelah aktivitas Guild stabil, dan buka jadwal jabatan setelah Throne War teruji.

#### Battle Planner dan Preset March (soft launch)

- Simpan nama preset, hero, formasi, dan komposisi pasukan untuk gathering, Monster Hunt, rally, atau pertahanan. Saat dimuat, tandai hero atau pasukan yang sedang dipakai dan tampilkan perubahan sebelum pemain mengonfirmasi. Server memvalidasi ulang ketersediaan dan kapasitas saat march dikirim.
- Berikan satu saran berdasarkan informasi yang boleh dilihat pemain. Tandai laporan scout yang sudah lama atau tidak lengkap; saran tidak membuka informasi pertahanan tersembunyi. Setelah pertarungan, tampilkan faktor yang didukung catatan hasil, seperti counter pasukan, buff hero, tembok, atau reinforcement, serta satu penyesuaian untuk percobaan berikutnya.
- **Uji penerimaan:** Ulangi latihan counter dengan formasi atau komposisi berbeda dan periksa penjelasan hasil. Muat preset dengan hero yang sedang march dan pastikan pemain dapat memperbaikinya sebelum pengiriman.

#### Papan Operasi Guild (soft launch)

- Tambahkan tab Guild di Pusat Event berisi rally yang disematkan, aturan Guild, pengumuman pengurus, konfirmasi kehadiran, dan riwayat kontribusi. Tampilkan waktu lokal dan status rally dari Pusat Event. Tautkan setiap entri ke layar rally atau target peta yang sama.
- Pemimpin dan pengurus berizin dapat menyematkan serta mengubah pengumuman. Anggota melihat status kehadiran yang diizinkan dan riwayat kontribusi mereka. Gunakan papan yang sama untuk Guild Muster Notice.
- **Uji penerimaan:** Pengurus dapat menyematkan rally, anggota dapat menemukannya dan mengonfirmasi kehadiran, dan pembatalan tetap terlihat setelah koneksi ulang. Uji bahwa anggota tanpa izin tidak dapat mengedit pengumuman.

#### Rincian Timer dan Pintasan Antrean (soft launch)

- Untuk konstruksi, riset, latihan, dan pemulihan, tampilkan waktu dasar, pengaruh riset atau Guild Help yang berlaku, dan waktu tersisa menurut server. Ringkasan kota membuka antrean terkait. Gunakan aturan yang sama pada pratinjau dan saat tindakan dimulai.
- **Uji penerimaan:** Terapkan Guild Help dan periksa bahwa rincian pengurangan serta waktu tersisa cocok dengan antrean. Buka kembali aplikasi dan verifikasi bahwa timer dan status selesai tetap akurat.

#### Guild Credit dan Toko Guild (setelah soft launch)

- Berikan Guild Credit untuk bantuan upgrade yang sah dan partisipasi rally yang benar-benar berangkat. Tetapkan batas per periode di server dan tampilkan progres batas kepada pemain. Mulai toko dengan banner, dekorasi profil, dan material Forge pemula. Gunakan saldo per akun dan akses toko hanya saat menjadi anggota Guild.
- **Uji penerimaan:** Bantuan atau partisipasi yang sama menghasilkan kredit satu kali. Batas periode diterapkan, permintaan pembelian berulang tidak mengurangi saldo dua kali, dan riwayat penukaran tetap tersedia setelah koneksi ulang.

#### Jadwal Jabatan Kerajaan (setelah Throne War tervalidasi)

- Raja dan pengurus berizin mengelola jendela jabatan di Pusat Event. Pemain melihat syarat, waktu lokal, masa berlaku buff, dan status pengajuan. Mulai dengan peran konstruksi, riset, dan pemulihan. Server mencegah bentrok slot pada jabatan yang sama dan satu pemain memegang lebih dari satu jabatan pada waktu yang sama.
- **Uji penerimaan:** Ajukan jadwal dari dua zona waktu. Pastikan jadwal yang bentrok ditolak, buff hanya aktif selama slotnya, dan pergantian penguasa membatalkan slot mendatang yang belum dimulai.

**Referensi:** [Formasi, rally, aturan aliansi, dan timer Kingshot](https://www.centurygames.com/kingshot-december-update/) · [Komposisi pasukan Lords Mobile](https://lordsmobile.igg.com/project/game_tool/index.php?action=tianbingplan&lang=deu) · [Pin Guild Lords Mobile](https://lordsmobile.igg.com/project/game_tool/index.php?action=news_content&en_id=5833&g_id=) · [Guild Coin Lords Mobile](https://lordsmobile.igg.com/jp_new/news_content.php?aid=8233) · [Perencana jabatan Kingshot.net](https://kingshot.net/appointment-planner)

## 21. Checklist Lengkap Fitur Game

Gunakan daftar ini untuk melacak implementasi. Bagian 1–20 memuat aturan dan dependensi. Centang fitur setelah berjalan di build yang dapat dimainkan dan memenuhi kriteria selesai.

### Build pertama

- [ ] **Pembuka dan tutorial.** Intro Mahkota yang Terpecah yang bisa dilewati, pilihan negara, panduan tujuan hingga rally Guild pertama, serta layar menang dan coba lagi.
- [ ] **Hero starter.** Pattimura dan Parameswara, statistik serta Ultimate terarah yang berbeda, Legendaris uji coba setelah tutorial dasar berjalan, dan konsep visual tanpa gear serta gear lengkap.
- [ ] **Dynasty Siege.** Satu peta benteng, posisi hero yang dapat dipilih, gelombang musuh, bos, HP gerbang, dan hadiah kemenangan satu kali.
- [ ] **Pembangunan ulang.** Kastil, Tembok, Barak, Ladang, dan Penggergajian Kayu dengan hadiah siege pembuka sebagai modal.
- [ ] **Latihan pasukan.** Satu pesanan awal, counter Infantry/Ranged/Cavalry, pasukan otomatis masuk garnisun, dan latihan tanpa korban permanen.
- [ ] **Campaign Bab 1.** Satu stage per negara starter, dialog, formasi hero dan Ultimate, EXP serta Kayu kemenangan pertama, replay, dan tujuan bonus Heritage Dossier.
- [ ] **Akun dan penyimpanan.** Login, progres, sumber daya dan timer yang dikelola server, pemulihan koneksi, dan hadiah satu kali.

### Soft launch multiplayer

- [ ] **Kingdom tiga cincin.** Area pemula, zona Guild dan titik sempit, cincin kekaisaran, dan Central Wonder. Tambahkan zoom, tautan koordinat, pencarian, bookmark, pin Guild, dan garis march.
- [ ] **March dan gathering.** Pemilihan pasukan, pratinjau perjalanan, tile Makanan dan Kayu, kapasitas angkut, pengosongan tile, pemulangan, dan recall.
- [ ] **Monster Hunt dan Forge.** Monster pemula, loot dan luka, jaminan Forge Token pertama, resep Bracer Perunggu, pemasangan gear, dan perubahan visual.
- [ ] **Inventaris.** Material, gear, Peace Shield, Resource Pack, dan March Recall saat tersedia. Tampilkan biaya, efek, ketersediaan, dan alasan kegagalan.
- [ ] **Guild.** Buat, gabung, keluar, direktori, peran dan izin anggota, chat, moderasi, Help, dan riwayat kontribusi.
- [ ] **Dark Citadel.** Rally PvE bersama, jadwal berangkat, reservasi pasukan, batas minimum peserta, pembatalan, laporan, pemulihan, dan hadiah.
- [ ] **Scouting dan pertahanan PvP.** Watchtower, laporan scout, Anti-Scout, pemeriksaan perisai dan perlindungan dari serangan berulang, perang kastil, reinforcement Embassy, dan pemulangan pasukan.
- [ ] **Pemulihan dan laporan.** Layar status pasukan, Hospital, antrean pemulihan pemula, perlindungan pemula dan pascakalah, surat sistem serta Guild, dan laporan scout serta pertarungan.
- [ ] **Throne War pertama.** Pusat Event menampilkan jadwal lokal, pendaftaran, skor langsung, dan hadiah. Dua Guild merebut satu Central Wonder dengan skor penguasaan, aturan seri, penyelesaian status pasukan, hadiah kosmetik, dan perubahan tema Wonder sesuai negara (skin kastil, panji, crest pada model bersama).

- [ ] **Battle Planner.** Preset march, saran serangan, dan penjelasan hasil.
- [ ] **Papan Operasi Guild.** Pin rally, aturan, pengumuman, RSVP, dan kontribusi.
- [ ] **Rincian timer.** Waktu dasar, pengurangan, dan pintasan antrean.

### Rilis publik v1.0

- [ ] **Negara dan hero.** Indonesia, Malaysia, China, Jepang, dan Jerman. Target 25 hero, terdiri dari 18 gratis dan 7 kandidat premium. Cakup akuisisi, level, bintang, skill, pasif pasukan dan kota, Might, lore, visual orisinal, dan audio budaya.
- [ ] **Progres kota.** Kastil sampai level 25, tembok dan garnisun, Watchtower, lahan sumber daya dan Vault, Barak, Siege Workshop, Hospital, Academy, Forge, Embassy, War Pavilion, Tavern, Market, dan Monumen Kerajaan.
- [ ] **Riset dan progres tempur.** Riset Ekonomi, Militer, Monster Hunt, dan Siege/Wonder. Tier pasukan sampai T4, spesialis siege dan support, Talent Lord, kelangkaan gear, crafting, dan preset.
- [ ] **Campaign dan aktivitas harian.** Bab negara, lore hero, misi cerita dan harian, pencapaian, hadiah offline, dan kalender event bergilir.
- [ ] **Progres Guild.** Pangkat, gift, lambang, kapasitas rally, Guild Fest, dan progres Dark Citadel. Aktifkan United Dynasty setelah tiga negara memiliki unit khas yang bisa ikut rally.
- [ ] **Objektif Kingdom.** Throne War, perubahan Wonder, skor penguasaan, Kingdom Chronicle, dan leaderboard. Tambahkan Outer Sanctum, gelar Raja, dan berkah setelah format pertama teruji.
- [ ] **Ekonomi dan toko.** Sumber serta penggunaan resource dan gem, skin serta efek march, validasi pembelian, dan uji fair play untuk kandidat pass, VIP, paket hero, dan item kenyamanan.
- [ ] **Pengalaman mobile.** Build landscape Android dan iOS, mode 30 FPS, teks dan subtitle lokal, pengaturan notifikasi dan jam tenang, informasi peta serta tempur yang terbaca, dan pemulihan akun. Mulai soft launch dengan EN dan ID, lalu tambah MS, ZH, JA, dan DE setelah pengujian.
- [ ] **Operasional.** Timer dan pertarungan dikelola server, konsistensi saat koneksi ulang dan klaim hadiah, moderasi dan laporan pemain, telemetri crash, konsol GM, log pertempuran dan ekonomi, dukungan pemain, event dari server, dan pengujian beban serta pemulihan.

### Tambahan kompetitif (pasar 2026)

- [ ] **Minigame Dynasty Siege yang skalabel.** Mode permanen dengan ronde 30–60 detik, konfigurasi `siege_variants.json` berbasis data, mode Daily dan Endless, satu varian terkirim per minggu, dan rekaman untuk materi iklan. Lihat §20.2.
- [ ] **Loop sesi pendek 3 menit.** Titik masuk satu ketuk (Daily Siege, arena cepat, atau keputusan kota) yang memberi aksi bermakna dalam tiga menit tanpa menunggu timer.
- [ ] **Lapisan berbagi / viral.** Pembukaan hero-pull, kartu laporan perang, dan highlight siege 15 detik yang dibuat otomatis, plus loop referral dengan hadiah nyata dan berbagi satu ketuk ke TikTok, WhatsApp, dan Discord.
- [ ] **Mesin live-ops.** Battle Pass, meta bab musiman, event bergilir mingguan, remote config, A/B testing penawaran, dan dasbor ekonomi.
- [ ] **Banner / gacha hero.** Banner dengan penghitung pity transparan, jaminan Legendary pada batas pity, dan aliran rilis stabil.
- [ ] **Tangga monetisasi.** Paket first-purchase, kartu bulanan, Battle Pass, paket hero, dan skin kosmetik, dengan rambu fair-play tetap terjaga.
- [ ] **PvP kompetitif cepat.** Arena Hero 5v5 tanpa kehilangan pasukan permanen, dinaikkan dari v1.1 ke rilis.
- [ ] **Kedalaman lokalisasi SEA.** ID, MS, VI, TH, dan PH (Tagalog) dilokalisasi saat soft launch.
- [ ] **Anti-cheat dan anti-fraud.** Deteksi bot peta dunia, deteksi fraud RMT dan top-up pihak ketiga, rate limiting, dan alat tinjauan anomali GM.
- [ ] **Anggaran performa perangkat rendah.** Unduh sesuai kebutuhan, instalasi di bawah 1 GB, preset 30 FPS, dan tingkatan tekstur RAM rendah.

### Season dan ekspansi setelah rilis

- [ ] **Weekly Fortress War dan KvK dua Kingdom.** Benteng netral, matchmaking server, skor persiapan, objektif pertempuran, anti-point-trading, pemulangan otomatis, revival, dan hadiah kontribusi.
- [ ] **Mode perang tambahan.** Tri-Realm War, Grand Emperor War, Guild War Arena, Nations Cup, Naval Armada, kejuaraan skill setara, Blood Moon, dan invasi NPC.

---

## 22. Standar UI Kit (Satu Template)

Mengikat untuk setiap layar dan setiap negara. Mockup atau build yang melanggar aturan di sini ditolak, bukan disesuaikan. §5 memuat kebijakan; bagian ini adalah spesifikasinya. Referensi visual resmi: key art HUD City di `Assets/UI`, dan mockup kanonik yang sesuai kit di `Assets/UI-V2/CITY_HUD_v3_approved.png` (chat kiri-bawah di atas dock, satu chip Kingdom War, slot dock WORLD, maksimal dua badge non-chat, baris jam/kingdom/Settings, slot MARCH).

### 22.1 Inventaris Komponen dan State
| Komponen | State wajib | Aturan |
| :--- | :--- | :--- |
| Panel / frame | default, modal, locked | Satu bahasa frame emas ber-bevel. Tidak ada frame biru, permata, atau varian lain. |
| Tombol | primary, secondary, danger, disabled, pressed | Primary = isi emas; secondary = bezel gelap + rim emas; danger = trim crimson. |
| Tab | active, inactive, locked, alert | Komponen tab yang sama di setiap layar. |
| Badge | alert dot, count, claimable | Maksimal dua badge alert terlihat sekaligus. |
| Resource pill | normal, capped, full | Ikon + nilai + opsional "+"; tampilkan cap dan timer saat relevan. |
| Progress bar | determinate, indeterminate, complete | Persentase di dalam bar, bukan teks "(34%)" saja. |
| Quest tracker | active, blocked, completed | Terpaku di atas dock, tengah. |
| Chat widget | preview, badge, expanded overlay | Hadir permanen di setiap layar; badge jumlah belum dibaca; tidak pernah disembunyikan (§22.2). |
| Dock | normal, alert, locked | Hanya satu dock. Tidak pernah dua kelompok navigasi mengambang. |
| Modal / tooltip / toast | ukuran dan durasi standar | Toast: error, success, info saja. |

### 22.2 Grid Tata Letak, Safe Area, dan Tipografi
- **Frame referensi:** 1920×1080 landscape (16:9). Semua layar dirancang pada ukuran ini; diskalakan lewat satu konfigurasi Canvas Scaler.
- **Safe area:** margin 48 px pada 1080p; satu komponen SafeArea menangani notch dan sudut membulat. Tidak ada elemen interaktif di luar area ini.
- **Anchor HUD (tetap, tidak boleh berpindah antar-layar):** plate profil/power kiri-atas; notifikasi tengah-atas; resource dan ikon event kanan-atas; chat kiri-bawah di atas dock, dengan slot march/troop tepat di kanannya pada baseline yang sama; quest tracker tengah-bawah di atas dock; dock di bawah; minimap kanan-bawah di City dan World.
- **Chat permanen:** widget chat selalu terlihat di **setiap** layar — gaya Lords Mobile, terpaku kiri-bawah di atas dock. Layar standar menampilkan preview ringkas dua baris dengan badge belum dibaca; layar battle, siege, dialog, detail/showcase hero full-bleed, dan layar imersif lain mengecilkannya menjadi tombol badge-only pada anchor yang sama. Tidak pernah dihapus, tidak pernah dipindah, dan tidak menutupi aksi utama atau kontrol tempur. Ketuk untuk membuka overlay chat dari layar mana pun dan kembali ke layar yang sama saat ditutup. Jumlah belum dibaca adalah status badge dan tidak dihitung dalam batas dua alert.
- **Font:** maksimal dua — satu display untuk judul, satu UI untuk sisanya. Semua teks lewat TextMeshPro; teks tidak pernah dibakar ke dalam gambar.
- **Ukuran teks pada 1080p:** header ≥ 34 px, body ≥ 24 px, label ≥ 26 px, angka ≥ 28 px. Line height 1.2.
- **Target sentuh:** ≥ 96×96 px pada 1080p (≈ 44–48 dp).
- **Anggaran lokalisasi:** +35% lebar untuk ID/DE, metrik asli untuk ZH/JA; auto-fit dengan batas minimum; angka tidak pernah terpotong.

### 22.3 Token Warna, Rarity, dan Frame
| Token | Nilai | Penggunaan |
| :--- | :--- | :--- |
| Surface | `#0E1116` | Panel, dock, latar modal |
| Frame | `#D4AF37` | Border dan trim emas utama |
| Text primary | `#F0E6D2` | Label, nilai |
| Text muted | krem 70% | Baris sekunder, preview chat |
| Text disabled | krem 40% | State terkunci |
| Alert | `#D64545` | Badge dan trim error saja |
| Aksen negara | satu hue per negara | Motif panji header dan trim saja |

Warna rarity mengikuti §5 (Putih → Hijau → Biru → Ungu → Emas → Merah) dan tidak pernah dipakai ulang untuk warna state. Pergantian negara hanya menukar tiga token — sprite crest, motif panji header, hue aksen — tidak ada yang lain. Slot art layar pilih: §22.8.

### 22.4 Elemen HUD Wajib (Semua Negara)
- Plate profil yang menggabungkan portrait, nama, Might/power, VIP, dan tag aliansi.
- Waktu, server/ID kingdom, dan akses Settings.
- Resource dengan cap dan timer produksi.
- **Entry World Map di slot dock utama** — City adalah layar saat ini, bukan tombol.
- Plate level bangunan dan bubble timer produksi/upgrade di City.
- Slot march/pasukan.
- Widget chat permanen di setiap layar, terpaku kiri-bawah di atas dock: preview dengan badge belum dibaca di layar standar, badge-only di layar imersif dan detail/showcase hero full-bleed; ketuk untuk membuka overlay chat. Slot march/troop berada tepat di kanannya pada baseline yang sama.
- Maksimal dua badge alert/CTA aktif sekaligus di seluruh HUD.

### 22.5 Pola Terlarang
- Label fitur ganda (misalnya dua chip "Kingdom War").
- Slot dock utama yang tidak berfungsi dalam konteksnya (misalnya "CITY" saat sedang di City).
- Lebih dari dua badge alert/CTA sekaligus.
- Bar buff atau status tanpa label.
- Menyembunyikan atau menghapus widget chat di layar mana pun, atau membiarkannya menutupi aksi utama dan kontrol tempur.
- Teks di bawah minimum §22.2 atau dibakar ke dalam gambar.
- Kit ikon campuran (garis datar, emas terukir, permata biru) atau dua kelompok navigasi.
- Minimap atau ikon kualitas placeholder yang diajukan untuk review.

### 22.6 Daftar Layar (v1.0)
| Layar | Komponen kit wajib |
| :--- | :--- |
| City | plate HUD, resource, dock, quest tracker, chat strip, minimap, bubble bangunan |
| World Map | HUD peta, zoom, lompat koordinat, slot march, minimap |
| Campaign | peta bab, panel stage, HUD pertarungan, hasil |
| Heroes | grid roster, detail hero, slot gear, skill, bintang |
| Bag | grid inventaris, detail item, pakai/konfirmasi |
| Guild | direktori, daftar anggota, peran, chat, Help |
| Guild Ops | board, pin, RSVP, kontribusi |
| Shop | kartu penawaran, mata uang, konfirmasi pembelian |
| Mail / Reports | inbox, detail laporan, ringkasan pertarungan |
| Events / Event Hub | jadwal, pendaftaran, skor langsung, hasil |
| Throne War / KvK | HUD skor langsung, panel target, state truce dan shield |
| Rally | gabung/keluar, reservasi, hitung mundur |
| Hospital / Recovery | kapasitas, antrean, konfirmasi heal |
| Research | pohon tech, prasyarat, antrean |
| Settings | audio, bahasa, notifikasi, akun |

Layar baru wajib ditambahkan ke tabel ini dalam perubahan yang sama yang memperkenalkannya. Setiap layar membawa widget chat permanen (§22.2); tabel hanya mencantumkan komponen khusus layar.

### 22.7 Penegakan
- **Satu kit di engine:** satu theme asset Unity (TMP styles, token warna, sprite atlas) plus satu library prefab. Layar hanya menyusun prefab kit; tidak ada prefab tombol atau frame lokal per layar.
- **Gate review:** setiap mockup dan PR diperiksa terhadap §22.1–22.6; yang gagal ditolak, bukan diberi pengecualian. Mockup layar tanpa widget chat dalam salah satu dari dua state-nya ditolak.
- **Gate rilis (plan.md paket 27):** verifikasi EN dan ID di HP pada 1080p dan 720p — kontras AA, ukuran teks minimum, safe area, ≤ 2 badge alert, satu bahasa frame, entry World Map ada, tanpa teks di dalam gambar.
- **Sumber prompt:** `hero-build-prompts.md` menurunkan blok gayanya dari bagian ini. Jika prompt dan §22 berbeda, §22 yang berlaku.
- **Kontrol perubahan:** perubahan §22 wajib masuk ke dokumen EN dan ID dalam perubahan yang sama.

### 22.8 Standar Diferensiasi Negara (Layar Pilih vs. In-Game)
Satu kit bukan berarti satu tampilan — tetapi diferensiasinya sengaja minimal: **hero awal dan identitas kastil yang membawa negara**; sisanya memakai kit bersama.

**Boleh berbeda per negara:**
| Lapisan | Layar pilih negara | HUD in-game |
| :--- | :--- | :--- |
| Hero awal (portrait, nama, role) | Wajib — pembeda utama | Hanya di roster hero |
| Identitas kastil (skin, panji, crest pada model kastil bersama) | Wajib — ditampilkan di layar pilih | Hanya kastil di City |
| Crest / lambang | Wajib | Plate profil saja |
| Motif panji header | Ya | Header top bar saja |
| Hue aksen (satu per negara) | Ribbon, glow seleksi, trim | Trim dan state terpilih saja |
| Nama negara + tagline satu baris | Ya, terlokalisasi | Tidak |
| Key art / backdrop | Opsional — boleh menyusul setelah v1.0 | Tidak diizinkan |
| Trio hero / art unit khas | Opsional | Tidak |

**Wajib identik:** grid tata letak, ukuran kartu dan tombol, gaya panel dan frame, font dan skala tipografi, kit ikon, state, dan motion.

**Hue aksen (hanya trim dan seleksi; frame emas `#D4AF37` tidak pernah diwarnai):**
| Negara | Aksen |
| :--- | :--- |
| 🇮🇩 Indonesia | Crimson `#C0392B` |
| 🇲🇾 Malaysia | Royal Blue `#2B5D9B` |
| 🇨🇳 China | Jade `#2E7D5B` |
| 🇯🇵 Jepang | Indigo `#3F4E8C` |
| 🇩🇪 Jerman | Steel `#8FA0B3` |

**Aturan:**
- Saat rilis, konten wajib per negara hanyalah hero awal dan identitas kastil. Sisanya memakai kit bersama.
- Identitas kastil adalah lapisan kosmetik — skin, panji, crest, palet — pada model kastil bersama. Tanpa mesh arsitektur khusus per negara.
- Crest dan hue aksen dipertahankan karena biayanya satu sprite dan satu warna, dan menjaga negara tetap dikenali di HUD.
- Layar pilih memakai grid dan komponen yang sama dengan layar lain; hanya slot art dan tiga token yang berubah.
- Key art, backdrop, dan art trio hero bersifat opsional; tidak pernah mengubah tata letak atau komponen.
- Negara baru wajib membawa art hero awal, skin kastil, crest, dan hue aksen — bukan panel, frame, atau font baru.
- Mockup yang menambahkan panel, frame, atau font khusus negara ditolak.
- [ ] **Sistem sosial Guild dan hero.** Benteng yang dibangun Guild, riset aliansi, terjemahan chat, auto-join rally, pinjam hero dan mentor, serta ikatan sejarah hero.
- [ ] **Taktik peta lanjutan.** Fog of war, medan dan cuaca, jalan serta dataran tinggi, jembatan yang bisa diperbaiki, pos, kuil, suku netral, bos dunia, rute perairan, karavan, dan tampilan taktis.
- [ ] **Mode dan koleksi.** PvP Hero Colosseum, Guardian Beasts, Trial of Ages, relik dan museum, festival budaya, Dekrit Raja, dan Ruang Takhta.
- [ ] **Ekspansi progres dan dunia.** Kastil level 26–30 serta T5, Hero Awakening, penangkapan dan tebusan, replay pertarungan, Blitz Kingdom, event pemain kembali, dan buletin Kingdom. Perluas hingga 90 hero dan sembilan negara.
- [ ] **Item dan perdagangan.** Rilis katalog 40 kandidat item mengikuti sistem terkait. Tinjau pemakaian dan dampak ekonomi sebelum mengaktifkan speedup tambahan, top-up web, dan kode kreator.
- [ ] **Platform dan kesehatan Kingdom.** Steam, cross-play dan cross-save, migrasi, penggabungan Kingdom, serta penyesuaian kapasitas infrastruktur sesuai jumlah pemain.
- [ ] **Guild Credit dan Toko Guild.** Hadiah kontribusi dengan batas periode dan riwayat penukaran.
- [ ] **Jadwal jabatan kerajaan.** Pengajuan slot, izin pengurus, dan buff terjadwal setelah Throne War tervalidasi.
