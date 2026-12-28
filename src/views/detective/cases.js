/**
 * 小小侦探社的 4 个童话案件。
 * 每个案件 = 一段案情 + 4 位嫌疑人 + 3 条线索（每条线索需要解开一道三年级语文/数学/英语题才能拿到）。
 * 线索会排除嫌疑人：3 条线索分别排除 1 位无辜者，剩下的那位就是真凶。
 */

export const STARS_PER_CASE = 3;

export const CASE_LIST = [
  {
    id: 'cake',
    no: 1,
    icon: '🍰',
    tone: 'pink',
    title: '消失的草莓蛋糕',
    place: '魔法甜品屋',
    summary: '刚出炉的草莓蛋糕不见了，柜台上只留下几处奇怪的痕迹。',
    story:
      '兔店长刚把香喷喷的草莓蛋糕摆上柜台，一转身，蛋糕就不见了！店门口还留着几处奇怪的痕迹。小侦探，请你找齐 3 条线索，从 4 位嫌疑人中找出拿走蛋糕的家伙。',
    culprit: 'bear',
    suspects: [
      {
        id: 'bunny',
        name: '跳跳兔',
        kind: 'bunny',
        accessory: 'bow',
        accent: '#ffb3cf',
        desc: '戴蝴蝶结的小兔子，最爱吃草莓',
        hint: '再想想第一条线索：兔店长说那个身影比它还高大，小兔子可没这么高哦。'
      },
      {
        id: 'bear',
        name: '憨憨熊',
        kind: 'bear',
        accessory: 'hat',
        accent: '#8fd3ff',
        desc: '戴小礼帽的熊，个子比兔店长高',
        hint: ''
      },
      {
        id: 'cat',
        name: '咪咪猫',
        kind: 'cat',
        accessory: 'glasses',
        accent: '#ffd166',
        desc: '戴圆眼镜的小猫，走路轻轻的',
        hint: '现场留下的是又大又圆的脚印，小猫咪的脚印是小小的梅花形呀。'
      },
      {
        id: 'fox',
        name: '奇奇狐',
        kind: 'fox',
        accessory: 'scarf',
        accent: '#ffb067',
        desc: '系着围巾的小狐狸，有一条大尾巴',
        hint: '证人说那个身影没有系围巾，可小狐狸的围巾一直系在脖子上呢。'
      }
    ],
    clues: [
      {
        subject: 'chinese',
        evidence: '兔店长说：“那个身影不是小兔子，它比我还高大！”',
        deduction: '小兔子没有这么高大，排除跳跳兔。',
        eliminates: ['bunny'],
        question: {
          subject: 'chinese',
          grade: 3,
          stem: '“消失”的反义词是哪一个？',
          options: ['出现', '不见了', '藏起来', '离开'],
          answer: 0,
          explain: '“消失”是没有了，“出现”是出来了，它们是一对反义词。'
        }
      },
      {
        subject: 'math',
        evidence: '小狐狸说：“我看清了，那个身影没有系围巾。”',
        deduction: '小狐狸的围巾一直系在脖子上，排除奇奇狐。',
        eliminates: ['fox'],
        question: {
          subject: 'math',
          grade: 3,
          stem: '一块草莓蛋糕 9 元，买 4 块一共要多少元？',
          options: ['13 元', '32 元', '36 元', '40 元'],
          answer: 2,
          explain: '9 × 4 = 36（元），四九三十六。'
        }
      },
      {
        subject: 'english',
        evidence: '柜台边留下了又大又圆的脚印，不是小猫咪那种梅花形的脚印。',
        deduction: '小猫咪的脚印是小小的梅花形，排除咪咪猫。',
        eliminates: ['cat'],
        question: {
          subject: 'english',
          grade: 3,
          stem: '— Would you like some cake? — ___',
          options: ['Yes, please.', "You're welcome.", 'Good morning.', 'See you.'],
          answer: 0,
          explain: '别人问你要不要吃蛋糕，想吃就回答 “Yes, please.”（好的，请给我来一点）。'
        }
      }
    ],
    ending:
      '憨憨熊红着脸说：“对不起，蛋糕太香了，我忍不住把它端到后厨，想研究研究新菜谱。” 大家原谅了它，还一起分享了这块草莓蛋糕。'
  },

  {
    id: 'gem',
    no: 2,
    icon: '💎',
    tone: 'violet',
    title: '谁拿走了月光宝石',
    place: '森林博物馆',
    summary: '展柜没被打碎，月光宝石却不见了，只留下几处小小的痕迹。',
    story:
      '森林博物馆里最珍贵的月光宝石，昨晚还好端端地躺在展柜里，今天早上却不见了！展柜没有被打碎，锁也完好无损，只在周围留下几条奇怪的线索。请你找齐线索，找出拿走宝石的人。',
    culprit: 'hedgehog',
    suspects: [
      {
        id: 'panda',
        name: '圆圆',
        kind: 'panda',
        accessory: 'scarf',
        accent: '#8fd3ff',
        desc: '圆滚滚的大熊猫，围着围巾，走路慢吞吞',
        hint: '展柜的通风口又窄又小，圆滚滚的大熊猫可钻不过去呀。'
      },
      {
        id: 'owl',
        name: '猫头鹰博士',
        kind: 'owl',
        accessory: 'glasses',
        accent: '#7c5cf0',
        desc: '戴圆眼镜的猫头鹰，白天总爱打瞌睡',
        hint: '线索里说那个身影没有翅膀，猫头鹰博士的翅膀就长在身上呢。'
      },
      {
        id: 'mouse',
        name: '灰灰',
        kind: 'mouse',
        accessory: 'bow',
        accent: '#ffd166',
        desc: '系蝴蝶结的小老鼠，个子小小，最爱吃奶酪',
        hint: '现场留下的是圆圆的脚印，小老鼠的脚印细细长长的，不一样哦。'
      },
      {
        id: 'hedgehog',
        name: '球球',
        kind: 'hedgehog',
        accessory: 'hat',
        accent: '#b07be0',
        desc: '戴小礼帽的刺猬，爱打滚，背上长满小刺',
        hint: ''
      }
    ],
    clues: [
      {
        subject: 'math',
        evidence: '展柜的通风口只有铅笔盒那么宽，上面还挂着一小撮毛。',
        deduction: '通风口那么窄，圆滚滚的大熊猫钻不过去，排除圆圆。',
        eliminates: ['panda'],
        question: {
          subject: 'math',
          grade: 3,
          stem: '博物馆的宝石原来摆成 9 排，每排 6 颗。一共有多少颗宝石？',
          options: ['15 颗', '45 颗', '54 颗', '63 颗'],
          answer: 2,
          explain: '9 × 6 = 54，六九五十四。'
        }
      },
      {
        subject: 'english',
        evidence: '窗台上有一根细细的羽毛，证人却说：“那个身影没有翅膀，是一路小跑进来的。”',
        deduction: '猫头鹰博士长着翅膀，排除猫头鹰博士。',
        eliminates: ['owl'],
        question: {
          subject: 'english',
          grade: 3,
          stem: '“moon” 的中文意思是？',
          options: ['太阳', '月亮', '星星', '云朵'],
          answer: 1,
          explain: 'moon 是月亮，月光宝石就是 moon gem。'
        }
      },
      {
        subject: 'chinese',
        evidence: '地板上有一串小小的脚印，是圆圆的，不是细长的一条。',
        deduction: '小老鼠的脚印细细长长的，和现场的不一样，排除灰灰。',
        eliminates: ['mouse'],
        question: {
          subject: 'chinese',
          grade: 3,
          stem: '下面哪个词和“仔细”的意思最接近？',
          options: ['认真', '马虎', '粗心', '着急'],
          answer: 0,
          explain: '“仔细”就是做事很认真、不马虎；马虎和粗心是它的反义词。'
        }
      }
    ],
    ending:
      '大家找了半天，原来月光宝石正稳稳地挂在刺猬球球的背上——它的刺像小衣架，把宝石牢牢“挂”住了！球球红着脸说：“我只是想带它回家看看月亮……”'
  },

  {
    id: 'musicbox',
    no: 3,
    icon: '🎵',
    tone: 'sky',
    title: '音乐盒为什么哑了',
    place: '森林音乐教室',
    summary: '每天都会唱歌的音乐盒，今天一个音符也不肯出来。',
    story:
      '音乐教室里的音乐盒每天都会叮叮咚咚地唱歌，今天却安安静静，一个音符也不肯出来。打开一看，里面的发条被人动过了！是谁动了音乐盒呢？请你找齐 3 条线索，把这件事查个明白。',
    culprit: 'bunny',
    suspects: [
      {
        id: 'chick',
        name: '豆豆',
        kind: 'chick',
        accessory: 'bow',
        accent: '#ff8fb3',
        desc: '爱唱歌的小鸡，嗓门特别大',
        hint: '证人说过，那个身影没有尖尖的嘴巴，小鸡豆豆的嘴巴可是尖尖的呀。'
      },
      {
        id: 'bunny',
        name: '雪球',
        kind: 'bunny',
        accessory: 'hat',
        accent: '#8fd3ff',
        desc: '戴小帽子的兔子，对什么都好奇',
        hint: ''
      },
      {
        id: 'cat',
        name: '咪咪',
        kind: 'cat',
        accessory: 'glasses',
        accent: '#ffd166',
        desc: '戴圆眼镜的小猫，脖子上挂着叮当响的铃铛',
        hint: '咪咪的铃铛一路叮当响，要是它跑过去，大家早就听见啦。'
      },
      {
        id: 'fox',
        name: '阿橘',
        kind: 'fox',
        accessory: 'scarf',
        accent: '#ffb067',
        desc: '系围巾的小狐狸，最爱听音乐',
        hint: '窗台上的绒毛是白色的，阿橘的毛是橘红色的哦。'
      }
    ],
    clues: [
      {
        subject: 'english',
        evidence: '目击的小鸟说：“我只看清那个身影的脑袋上，没有尖尖的嘴巴。”',
        deduction: '小鸡豆豆有尖尖的嘴巴，排除豆豆。',
        eliminates: ['chick'],
        question: {
          subject: 'english',
          grade: 3,
          stem: '“music” 的中文意思是？',
          options: ['美术', '音乐', '体育', '数学'],
          answer: 1,
          explain: 'music 是音乐，music box 就是音乐盒。'
        }
      },
      {
        subject: 'math',
        evidence: '地板上有一串轻轻的脚印，可一整条走廊都没有响起过铃铛声。',
        deduction: '要是咪咪跑过去，脖子上的铃铛一定会叮当作响，排除咪咪。',
        eliminates: ['cat'],
        question: {
          subject: 'math',
          grade: 3,
          stem: '音乐盒里有 36 个小音符，平均排成 6 行，每行有多少个？',
          options: ['5 个', '6 个', '7 个', '30 个'],
          answer: 1,
          explain: '36 ÷ 6 = 6，六六三十六。'
        }
      },
      {
        subject: 'chinese',
        evidence: '窗台上粘着一小撮白色的绒毛，不是橘红色的。',
        deduction: '小狐狸阿橘的毛是橘红色的，排除阿橘。',
        eliminates: ['fox'],
        question: {
          subject: 'chinese',
          grade: 3,
          stem: '“安静”的反义词是哪一个？',
          options: ['吵闹', '平静', '安全', '轻轻'],
          answer: 0,
          explain: '“安静”是没有声音，“吵闹”是很吵，它们是一对反义词。'
        }
      }
    ],
    ending:
      '雪球低着头说：“我想看看音乐盒里是不是藏着一个小乐队，就把发条拆开啦……” 大家一起把发条装回去，音乐盒又叮叮咚咚地唱起了歌。'
  },

  {
    id: 'trophy',
    no: 4,
    icon: '🏆',
    tone: 'amber',
    title: '不翼而飞的冠军奖杯',
    place: '森林小学体育馆',
    summary: '奖杯柜的锁好好的，奖杯却不见了，地上连一个脚印都没有。',
    story:
      '运动会结束后，冠军奖杯本来放在体育馆的奖杯柜里，现在却不见了！柜子的锁没有被撬开，地上也没有脚印。小侦探，快来找齐 3 条线索，看看奖杯到底去哪儿了。',
    culprit: 'owl',
    suspects: [
      {
        id: 'mouse',
        name: '灰灰',
        kind: 'mouse',
        accessory: 'bow',
        accent: '#ffd166',
        desc: '系蝴蝶结的小老鼠，个子小小',
        hint: '气窗开得那么高，小小的灰灰够也够不着呢。'
      },
      {
        id: 'fox',
        name: '阿橘',
        kind: 'fox',
        accessory: 'scarf',
        accent: '#ffb067',
        desc: '系围巾的小狐狸，有一条蓬松的大尾巴',
        hint: '地板上干干净净，没有大尾巴扫过的痕迹，阿橘可不爱走高空。'
      },
      {
        id: 'bear',
        name: '大壮',
        kind: 'bear',
        accessory: 'hat',
        accent: '#8fd3ff',
        desc: '戴小礼帽的熊，脚掌又大又沉',
        hint: '灰尘上一点大脚印也没有，大壮要是走进来，早就印满一地啦。'
      },
      {
        id: 'owl',
        name: '猫头鹰博士',
        kind: 'owl',
        accessory: 'glasses',
        accent: '#7c5cf0',
        desc: '戴圆眼镜的猫头鹰，最喜欢把东西擦得亮亮的',
        hint: ''
      }
    ],
    clues: [
      {
        subject: 'chinese',
        evidence: '奖杯柜的锁好好的，只有高处那扇小小的气窗开着一条缝。',
        deduction: '气窗那么高，个子小小的灰灰够也够不着，排除灰灰。',
        eliminates: ['mouse'],
        question: {
          subject: 'chinese',
          grade: 3,
          stem: '“突然”的近义词是哪一个？',
          options: ['忽然', '慢慢', '渐渐', '永远'],
          answer: 0,
          explain: '“突然”和“忽然”都表示事情一下子发生。'
        }
      },
      {
        subject: 'math',
        evidence: '气窗边的地毯上有几根细小的羽毛，地板上却没有大尾巴拖过的痕迹。',
        deduction: '只有小狐狸阿橘才有一条大尾巴，排除阿橘。',
        eliminates: ['fox'],
        question: {
          subject: 'math',
          grade: 3,
          stem: '一年有 4 个季节，每个季节有 3 个月。一年一共有多少个月？',
          options: ['7 个月', '10 个月', '12 个月', '14 个月'],
          answer: 2,
          explain: '3 × 4 = 12，一年有 12 个月。'
        }
      },
      {
        subject: 'english',
        evidence: '奖杯柜前的灰尘平平整整，一个大脚印也没有。',
        deduction: '大壮熊的脚掌又大又沉，走进去一定会留下大脚印，排除大壮。',
        eliminates: ['bear'],
        question: {
          subject: 'english',
          grade: 3,
          stem: '“honey” 的中文意思是？',
          options: ['蜂蜜', '牛奶', '面包', '果汁'],
          answer: 0,
          explain: 'honey 是蜂蜜，是小熊最爱的甜甜的蜂蜜。'
        }
      }
    ],
    ending:
      '猫头鹰博士从背包里捧出亮闪闪的奖杯，不好意思地说：“奖杯上有一点灰，我想把它擦得亮亮的，再给大家一个惊喜……” 体育馆里响起了掌声，大家约定以后一起爱护奖杯。'
  }
];

export const CASE_IDS = CASE_LIST.map((item) => item.id);

export const CASE_MAP = Object.fromEntries(CASE_LIST.map((item) => [item.id, item]));

export function getCase(id) {
  return CASE_MAP[id] ?? null;
}

export function getCaseIndex(id) {
  return CASE_IDS.indexOf(id);
}
