import type { QuizQuestion } from '../../shared/types.js';

export const DEFAULT_QUIZ_QUESTIONS: QuizQuestion[] = [
  {
    prompt: '聯發科技（MediaTek）旗艦級 5G 手機晶片系列的名稱是什麼？',
    options: ['天璣（Dimensity）', '銀河（Galaxy）', '獵戶座（Orion）', '神盾（Aegis）'],
    correctIndex: 0,
  },
  {
    prompt: '聯發科技（MediaTek）的品牌精神英文口號是哪一句？',
    options: ['Think Different', 'Everyday Genius', 'Just Do It', 'Connecting People'],
    correctIndex: 1,
  },
  {
    prompt: '聯發科技全球總部座落於台灣的哪裡？',
    options: ['台北內湖科技園區', '新竹科學園區', '台中精密園區', '台南科學園區'],
    correctIndex: 1,
  },
  {
    prompt: '聯發科技旗下的高速 Wi-Fi 7 無線連網晶片平台系列叫什麼名字？',
    options: ['AirWave', 'Filogic', 'SpeedLink', 'HyperNet'],
    correctIndex: 1,
  },
  {
    prompt: '聯發科技進軍智慧汽車領域，推出的車用平台品牌名稱是？',
    options: ['Dimensity Auto', 'MediaCar', 'MTK Drive', 'TurboChip'],
    correctIndex: 0,
  },
  {
    prompt: '聯發科技在半導體產業鏈中，主要扮演哪一種核心角色？',
    options: ['晶圓代工（Foundry）', 'IC 設計（Fabless）', '封裝測試（OSAT）', '光刻機製造'],
    correctIndex: 1,
  },
  {
    prompt: '台灣科技圈大家最常親切地稱呼聯發科技為什麼？',
    options: ['發哥（大M）', '果哥', '藍巨人', '綠巨人'],
    correctIndex: 0,
  },
  {
    prompt: '聯發科技的企業標準代表色（Logo 主色調）是哪一種顏色？',
    options: ['經典科技藍', '活力聯發橘（MediaTek Orange）', '森林翡翠綠', '尊爵皇家紫'],
    correctIndex: 1,
  },
  {
    prompt: '聯發科技的晶片產品橫跨以下哪些領域？',
    options: ['5G 智慧手機', 'Wi-Fi 7 與智慧電視', 'AI 運算與車用座艙', '以上皆是！'],
    correctIndex: 3,
  },
  {
    prompt: '今天參加聯發科尾牙大派對，全場大家最希望發生什麼事？',
    options: ['抽中頭獎大紅包＋今年分紅創高！', '立刻收到 P0 Bug 通知', '光復路塞車兩小時', '筆電忘記存檔'],
    correctIndex: 0,
  },
];
