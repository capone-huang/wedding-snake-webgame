import type { QuizQuestion } from '../../shared/types.js';

export const DEFAULT_QUIZ_QUESTIONS: QuizQuestion[] = [
  {
    prompt: '台灣尾牙／婚禮最常聽到的「敬酒」口號，下一句通常是什麼？「感情深，＿＿＿！」',
    options: ['一口悶', '慢慢喝', '明天見', '先乾杯'],
    correctIndex: 0,
  },
  {
    prompt: '以下哪一種水果在傳統習俗中象徵「旺旺來、好運到」？',
    options: ['蘋果', '鳳梨', '香蕉', '西瓜'],
    correctIndex: 1,
  },
  {
    prompt: '在經典街機遊戲《小蜜蜂 Galaxian》裡，玩家駕駛的是什麼？',
    options: ['潛水艇', '太空戰機', '賽車', '魔法掃帚'],
    correctIndex: 1,
  },
  {
    prompt: '世界上哪一個國家的國旗不是四邊形？',
    options: ['瑞士', '尼泊爾', '不丹', '冰島'],
    correctIndex: 1,
  },
  {
    prompt: '台灣夜市經典美食「珍珠奶茶」最早發源於哪裡？',
    options: ['台北士林', '台中／台南', '高雄六合', '花蓮東大門'],
    correctIndex: 1,
  },
  {
    prompt: '太陽系中體積最大的行星是哪一顆？',
    options: ['土星', '火星', '木星', '天王星'],
    correctIndex: 2,
  },
  {
    prompt: '「一秒鐘有 1000 毫秒」，那 1 分鐘總共有多少毫秒？',
    options: ['6,000', '36,000', '60,000', '600,000'],
    correctIndex: 2,
  },
  {
    prompt: '今天參加這場派對遊戲，最想拿到什麼？',
    options: ['滿滿的紅包與大獎！', '加班通知單', '塞車兩小時', '手機沒電'],
    correctIndex: 0,
  },
];
