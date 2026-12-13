using System;
using System.Collections.Generic;

namespace CrownOfDynasties.UI
{
    // Package 36: SEA localisation drafts (Malay, Vietnamese, Thai, Filipino) for the core screens:
    // HUD, tools, city, map actions, Guild basics and common buttons. Machine-assisted first drafts:
    // each table needs a native speaker's review and device QA (truncation, line breaks, glyphs)
    // before its locale is promoted. Labels not listed here show in English.
    public static partial class Loc
    {
        public struct Locale
        {
            public string Code;
            public string Name;   // in its own language
            public bool Draft;    // still waiting for native review
            public Locale(string code, string name, bool draft) { Code = code; Name = name; Draft = draft; }
        }

        public static readonly Locale[] Locales =
        {
            new Locale(English, "English", false),
            new Locale(Indonesian, "Bahasa Indonesia", true),
            new Locale(Malay, "Bahasa Melayu", true),
            new Locale(Vietnamese, "Tiếng Việt", true),
            new Locale(Thai, "ภาษาไทย", true),
            new Locale(Filipino, "Filipino", true)
        };

        public static string Known(string code)
        {
            foreach (var l in Locales) if (l.Code == code) return code;
            return English;
        }

        public static string NameOf(string code)
        {
            foreach (var l in Locales) if (l.Code == code) return l.Name;
            return "English";
        }

        // The next language in the list (the map overview's language button cycles through them).
        public static string NextLanguage(string code)
        {
            for (int i = 0; i < Locales.Length; i++)
                if (Locales[i].Code == code) return Locales[(i + 1) % Locales.Length].Code;
            return English;
        }

        // Keys every SEA table covers; the EditMode test checks all four tables against it.
        public static readonly string[] CoreKeys =
        {
            "Might", "Build", "Overview", "Production", "Academy", "Military", "More", "Less", "Quests", "Marches",
            "Settings", "Research", "Campaign", "Heroes", "Bag", "Guild", "Shop", "City", "World Map", "Search",
            "Bookmarks", "Go to", "Home", "Kingdom", "Troops", "Timers", "Kingdoms", "Move here", "Claim", "Events",
            "Mail", "Reports", "Close", "Loading…", "Language", "Infantry", "Ranged", "Cavalry", "Farm", "Barracks",
            "Hospital", "Watchtower", "Scout", "Attack", "Reinforce", "Defense", "Recall", "Guilds", "Members", "Chat",
            "Help", "Join", "Accept", "Reject", "Send", "Cancel", "Free", "Premium", "Season Pass", "Choose your nation",
            "Guild Chat", "Upgrade ready", "Troops ready", "Start upgrade", "Maximum level reached."
        };

        private static Dictionary<string, string> Table(params string[] pairs)
        {
            var d = new Dictionary<string, string>(StringComparer.Ordinal);
            for (int i = 0; i + 1 < pairs.Length; i += 2) d[pairs[i]] = pairs[i + 1];
            return d;
        }

        private static readonly Dictionary<string, string> Ms = Table(
            "Might", "Kekuatan", "Build", "Bina", "Overview", "Gambaran", "Production", "Pengeluaran", "Academy", "Akademi",
            "Military", "Ketenteraan", "More", "Lagi", "Less", "Kurang", "Quests", "Misi", "Marches", "Perarakan",
            "Settings", "Tetapan", "Research", "Penyelidikan", "Campaign", "Kempen", "Heroes", "Wira", "Bag", "Beg",
            "Guild", "Guild", "Shop", "Kedai", "City", "Kota", "World Map", "Peta Dunia", "Search", "Cari",
            "Bookmarks", "Penanda", "Go to", "Pergi ke", "Home", "Utama", "Kingdom", "Kerajaan", "Troops", "Tentera",
            "Timers", "Pemasa", "Kingdoms", "Senarai Kerajaan", "Move here", "Pindah ke sini", "Claim", "Tuntut", "Events", "Acara",
            "Mail", "Mel", "Reports", "Laporan", "Close", "Tutup", "Loading…", "Memuatkan…", "Language", "Bahasa",
            "Infantry", "Infantri", "Ranged", "Pemanah", "Cavalry", "Tentera Berkuda", "Farm", "Ladang", "Barracks", "Berek",
            "Hospital", "Hospital", "Watchtower", "Menara Kawal", "Scout", "Tinjau", "Attack", "Serang", "Reinforce", "Bantu",
            "Defense", "Pertahanan", "Recall", "Panggil Balik", "Guilds", "Guild", "Members", "Ahli", "Chat", "Sembang",
            "Help", "Bantu", "Join", "Sertai", "Accept", "Terima", "Reject", "Tolak", "Send", "Hantar",
            "Cancel", "Batal", "Free", "Percuma", "Premium", "Premium", "Season Pass", "Pas Musim", "Choose your nation", "Pilih negara anda",
            "Guild Chat", "Sembang Guild", "Upgrade ready", "Naik taraf sedia", "Troops ready", "Tentera sedia", "Start upgrade", "Mula naik taraf",
            "Maximum level reached.", "Tahap maksimum dicapai.");

        private static readonly Dictionary<string, string> Vi = Table(
            "Might", "Sức mạnh", "Build", "Xây dựng", "Overview", "Tổng quan", "Production", "Sản xuất", "Academy", "Học viện",
            "Military", "Quân sự", "More", "Thêm", "Less", "Bớt", "Quests", "Nhiệm vụ", "Marches", "Hành quân",
            "Settings", "Cài đặt", "Research", "Nghiên cứu", "Campaign", "Chiến dịch", "Heroes", "Anh hùng", "Bag", "Túi đồ",
            "Guild", "Bang hội", "Shop", "Cửa hàng", "City", "Thành", "World Map", "Bản đồ thế giới", "Search", "Tìm kiếm",
            "Bookmarks", "Đánh dấu", "Go to", "Đi đến", "Home", "Nhà", "Kingdom", "Vương quốc", "Troops", "Quân lính",
            "Timers", "Thời gian", "Kingdoms", "Các vương quốc", "Move here", "Chuyển đến đây", "Claim", "Nhận", "Events", "Sự kiện",
            "Mail", "Thư", "Reports", "Báo cáo", "Close", "Đóng", "Loading…", "Đang tải…", "Language", "Ngôn ngữ",
            "Infantry", "Bộ binh", "Ranged", "Cung thủ", "Cavalry", "Kỵ binh", "Farm", "Nông trại", "Barracks", "Doanh trại",
            "Hospital", "Quân y", "Watchtower", "Tháp canh", "Scout", "Do thám", "Attack", "Tấn công", "Reinforce", "Tiếp viện",
            "Defense", "Phòng thủ", "Recall", "Gọi về", "Guilds", "Bang hội", "Members", "Thành viên", "Chat", "Trò chuyện",
            "Help", "Giúp đỡ", "Join", "Gia nhập", "Accept", "Chấp nhận", "Reject", "Từ chối", "Send", "Gửi",
            "Cancel", "Hủy", "Free", "Miễn phí", "Premium", "Cao cấp", "Season Pass", "Thẻ mùa", "Choose your nation", "Chọn quốc gia của bạn",
            "Guild Chat", "Chat bang hội", "Upgrade ready", "Sẵn sàng nâng cấp", "Troops ready", "Quân đã sẵn sàng", "Start upgrade", "Bắt đầu nâng cấp",
            "Maximum level reached.", "Đã đạt cấp tối đa.");

        private static readonly Dictionary<string, string> Th = Table(
            "Might", "พลัง", "Build", "สร้าง", "Overview", "ภาพรวม", "Production", "การผลิต", "Academy", "สถาบัน",
            "Military", "การทหาร", "More", "เพิ่มเติม", "Less", "น้อยลง", "Quests", "ภารกิจ", "Marches", "การเดินทัพ",
            "Settings", "ตั้งค่า", "Research", "วิจัย", "Campaign", "แคมเปญ", "Heroes", "ฮีโร่", "Bag", "กระเป๋า",
            "Guild", "กิลด์", "Shop", "ร้านค้า", "City", "เมือง", "World Map", "แผนที่โลก", "Search", "ค้นหา",
            "Bookmarks", "บุ๊กมาร์ก", "Go to", "ไปที่", "Home", "บ้าน", "Kingdom", "อาณาจักร", "Troops", "กองทหาร",
            "Timers", "ตัวจับเวลา", "Kingdoms", "อาณาจักรทั้งหมด", "Move here", "ย้ายมาที่นี่", "Claim", "รับ", "Events", "กิจกรรม",
            "Mail", "จดหมาย", "Reports", "รายงาน", "Close", "ปิด", "Loading…", "กำลังโหลด…", "Language", "ภาษา",
            "Infantry", "ทหารราบ", "Ranged", "พลธนู", "Cavalry", "ทหารม้า", "Farm", "ฟาร์ม", "Barracks", "ค่ายทหาร",
            "Hospital", "โรงพยาบาล", "Watchtower", "หอสังเกตการณ์", "Scout", "สอดแนม", "Attack", "โจมตี", "Reinforce", "เสริมกำลัง",
            "Defense", "ป้องกัน", "Recall", "เรียกกลับ", "Guilds", "กิลด์", "Members", "สมาชิก", "Chat", "แชท",
            "Help", "ช่วยเหลือ", "Join", "เข้าร่วม", "Accept", "ยอมรับ", "Reject", "ปฏิเสธ", "Send", "ส่ง",
            "Cancel", "ยกเลิก", "Free", "ฟรี", "Premium", "พรีเมียม", "Season Pass", "ซีซันพาส", "Choose your nation", "เลือกชาติของคุณ",
            "Guild Chat", "แชทกิลด์", "Upgrade ready", "พร้อมอัปเกรด", "Troops ready", "กองทหารพร้อม", "Start upgrade", "เริ่มอัปเกรด",
            "Maximum level reached.", "ถึงระดับสูงสุดแล้ว");

        private static readonly Dictionary<string, string> Fil = Table(
            "Might", "Lakas", "Build", "Magtayo", "Overview", "Buod", "Production", "Produksyon", "Academy", "Akademya",
            "Military", "Militar", "More", "Higit pa", "Less", "Bawasan", "Quests", "Mga Misyon", "Marches", "Mga Martsa",
            "Settings", "Mga Setting", "Research", "Pananaliksik", "Campaign", "Kampanya", "Heroes", "Mga Bayani", "Bag", "Bag",
            "Guild", "Guild", "Shop", "Tindahan", "City", "Lungsod", "World Map", "Mapa ng Mundo", "Search", "Hanapin",
            "Bookmarks", "Mga Bookmark", "Go to", "Pumunta sa", "Home", "Tahanan", "Kingdom", "Kaharian", "Troops", "Mga Tropa",
            "Timers", "Mga Timer", "Kingdoms", "Mga Kaharian", "Move here", "Lumipat dito", "Claim", "Kunin", "Events", "Mga Kaganapan",
            "Mail", "Liham", "Reports", "Mga Ulat", "Close", "Isara", "Loading…", "Naglo-load…", "Language", "Wika",
            "Infantry", "Impanterya", "Ranged", "Mamamana", "Cavalry", "Kabalyerya", "Farm", "Sakahan", "Barracks", "Kuwartel",
            "Hospital", "Ospital", "Watchtower", "Bantayan", "Scout", "Magmanman", "Attack", "Umatake", "Reinforce", "Magpadala ng tulong",
            "Defense", "Depensa", "Recall", "Pabalikin", "Guilds", "Mga Guild", "Members", "Mga Miyembro", "Chat", "Chat",
            "Help", "Tulong", "Join", "Sumali", "Accept", "Tanggapin", "Reject", "Tanggihan", "Send", "Ipadala",
            "Cancel", "Kanselahin", "Free", "Libre", "Premium", "Premium", "Season Pass", "Season Pass", "Choose your nation", "Piliin ang iyong bansa",
            "Guild Chat", "Guild Chat", "Upgrade ready", "Handa nang i-upgrade", "Troops ready", "Handa na ang mga tropa", "Start upgrade", "Simulan ang upgrade",
            "Maximum level reached.", "Naabot na ang pinakamataas na antas.");
    }
}
