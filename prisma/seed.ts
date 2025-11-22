import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';

const { Pool } = pg;

// Parse connection string and add SSL configuration
const connectionString = process.env.locipe_POSTGRES_URL_NON_POOLING;
const url = new URL(connectionString!);
const pool = new Pool({
  host: url.hostname,
  port: parseInt(url.port),
  user: url.username,
  password: url.password,
  database: url.pathname.slice(1),
  ssl: { rejectUnauthorized: false },
});
const adapter = new PrismaPg(pool);

const prisma = new PrismaClient({ adapter });

type IngredientSeed = {
  name: string;
  aliases: string[];
  imageUrl?: string;
};

type RecipeSeed = {
  name: string;
  description?: string;
  imageUrl?: string;
  baseServings: number;
  spiceLevel: number;
  region?: string;
  instructions: string;
  items: {
    ingredient: string;
    amount?: number;
    unit?: string;
    note?: string;
  }[];
};

const ingredientSeeds: IngredientSeed[] = [
  {
    name: 'okra',
    aliases: ['bendi', "lady's finger", 'ladyfinger', 'ガンボ', 'オクラ'],
    imageUrl: '/images/ingredients/okra.jpg',
  },
  {
    name: 'kangkung',
    aliases: ['water spinach', '空芯菜', 'カンクン'],
    imageUrl: '/images/ingredients/kangkung.jpg',
  },
  {
    name: 'eggplant',
    aliases: ['brinjal', 'ナス'],
    imageUrl: '/images/ingredients/eggplant.jpg',
  },
  {
    name: 'chicken thigh',
    aliases: ['ayam', '鶏もも肉'],
    imageUrl: '/images/ingredients/chicken-thigh.jpg',
  },
  {
    name: 'shrimp',
    aliases: ['udang', 'エビ'],
    imageUrl: '/images/ingredients/shrimp.jpg',
  },
  {
    name: 'squid',
    aliases: ['sotong', 'イカ'],
    imageUrl: '/images/ingredients/squid.jpg',
  },
  {
    name: 'coconut milk',
    aliases: ['santan', 'ココナッツミルク'],
    imageUrl: '/images/ingredients/coconut-milk.jpg',
  },
  {
    name: 'dried anchovies',
    aliases: ['ikan bilis', '煮干し', 'アンチョビ'],
    imageUrl: '/images/ingredients/dried-anchovies.jpg',
  },
  {
    name: 'jasmine rice',
    aliases: ['beras wangi', 'ジャスミンライス'],
    imageUrl: '/images/ingredients/jasmine-rice.jpg',
  },
  {
    name: 'rice noodles',
    aliases: ['bee hoon', 'bihun', 'ビーフン'],
    imageUrl: '/images/ingredients/rice-noodles.jpg',
  },
  {
    name: 'flat rice noodles',
    aliases: ['kuey teow', 'kuay teow', 'クイティオ'],
    imageUrl: '/images/ingredients/flat-rice-noodles.jpg',
  },
  {
    name: 'lemongrass',
    aliases: ['serai', 'レモングラス'],
    imageUrl: '/images/ingredients/lemongrass.jpg',
  },
  {
    name: 'pandan leaf',
    aliases: ['daun pandan', 'パンダンリーフ'],
    imageUrl: '/images/ingredients/pandan-leaf.jpg',
  },
  {
    name: 'red chili',
    aliases: ['cili merah', '赤唐辛子'],
    imageUrl: '/images/ingredients/red-chili.jpg',
  },
  {
    name: "bird's eye chili",
    aliases: ['cili padi', '小さい青唐辛子'],
    imageUrl: '/images/ingredients/birds-eye-chili.jpg',
  },
  {
    name: 'garlic',
    aliases: ['bawang putih', 'にんにく'],
    imageUrl: '/images/ingredients/garlic.jpg',
  },
  {
    name: 'shallot',
    aliases: ['bawang merah', '小玉ねぎ', 'エシャロット'],
    imageUrl: '/images/ingredients/shallot.jpg',
  },
  {
    name: 'ginger',
    aliases: ['halia', '生姜'],
    imageUrl: '/images/ingredients/ginger.jpg',
  },
  {
    name: 'turmeric powder',
    aliases: ['serbuk kunyit', 'ターメリックパウダー'],
    imageUrl: '/images/ingredients/turmeric-powder.jpg',
  },
  {
    name: 'cucumber',
    aliases: ['timun', 'きゅうり'],
    imageUrl: '/images/ingredients/cucumber.jpg',
  },
  {
    name: 'egg',
    aliases: ['telur', '卵'],
    imageUrl: '/images/ingredients/egg.jpg',
  },
  {
    name: 'coconut flakes',
    aliases: ['kelapa parut', 'ココナッツフレーク'],
    imageUrl: '/images/ingredients/coconut-flakes.jpg',
  },
  {
    name: 'soy sauce',
    aliases: ['kicap', '醤油'],
    imageUrl: '/images/ingredients/soy-sauce.jpg',
  },
  {
    name: 'instant noodles',
    aliases: ['maggi', 'indomie', 'mi segera', 'インスタント麺'],
    imageUrl: '/images/ingredients/instant-noodles.jpg',
  },
  {
    name: 'tempeh',
    aliases: ['tempe', 'テンペ'],
    imageUrl: '/images/ingredients/tempeh.jpg',
  },
  {
    name: 'tofu',
    aliases: ['tauhu', '豆腐'],
    imageUrl: '/images/ingredients/tofu.jpg',
  },
  {
    name: 'long beans',
    aliases: ['kacang panjang', '長豆', 'ささげ'],
    imageUrl: '/images/ingredients/long-beans.jpg',
  },
  {
    name: 'belacan',
    aliases: ['shrimp paste', 'エビペースト', 'ブラチャン'],
    imageUrl: '/images/ingredients/belacan.jpg',
  },
  {
    name: 'cabbage',
    aliases: ['kobis', 'キャベツ'],
    imageUrl: '/images/ingredients/cabbage.jpg',
  },
];

const recipeSeeds: RecipeSeed[] = [
  {
    name: 'ナシレマッ (Nasi Lemak)',
    description: 'ココナッツミルクで炊いたご飯に、イカンビリスや卵を添えたマレーシアの国民食。',
    imageUrl: '/images/recipes/nasi-lemak.jpg',
    baseServings: 1,
    spiceLevel: 2,
    region: 'MY',
    instructions: [
      'ジャスミンライスを研ぎ、鍋または炊飯器に入れる。',
      'ココナッツミルクと水、パンダンリーフと塩少々を加えて炊く。',
      '別鍋でイカンビリスをカリッと揚げ、ゆで卵ときゅうりを用意する。',
      '皿にご飯を盛り、イカンビリス、卵、きゅうり、好みでサンバルチリを添える。',
    ].join('\n'),
    items: [
      { ingredient: 'jasmine rice', amount: 90, unit: 'g' },
      { ingredient: 'coconut milk', amount: 120, unit: 'ml' },
      { ingredient: 'pandan leaf', amount: 1, unit: 'piece' },
      { ingredient: 'dried anchovies', amount: 15, unit: 'g', note: '軽く揚げる' },
      { ingredient: 'egg', amount: 1, unit: 'piece', note: 'ゆで卵' },
      { ingredient: 'cucumber', amount: 40, unit: 'g', note: 'スライス' },
      { ingredient: 'red chili', amount: 0.5, unit: 'piece', note: 'お好みでサンバルに' },
    ],
  },
  {
    name: 'カリーアヤム (Kari Ayam)',
    description: 'ココナッツミルクベースのチキンカレー。ご飯にもロティにも合う定番家庭料理。',
    imageUrl: '/images/recipes/kari-ayam.jpg',
    baseServings: 1,
    spiceLevel: 3,
    region: 'MY',
    instructions: [
      '鶏もも肉を一口大に切り、塩少々をふる。',
      '鍋で油を熱し、薄切りのシャロット・にんにく・生姜・レモングラスを炒める。',
      'ターメリックパウダーと赤唐辛子を加えてさらに炒め、香りを出す。',
      '鶏肉を加えて表面の色が変わるまで炒め、ココナッツミルクと水を注ぎ、弱火で煮込む。',
      '塩で味を調える。',
    ].join('\n'),
    items: [
      { ingredient: 'chicken thigh', amount: 120, unit: 'g' },
      { ingredient: 'shallot', amount: 20, unit: 'g', note: 'スライス' },
      { ingredient: 'garlic', amount: 1, unit: 'clove', note: 'みじん切り' },
      { ingredient: 'ginger', amount: 5, unit: 'g', note: '薄切り' },
      { ingredient: 'lemongrass', amount: 1, unit: 'stalk', note: '根元をつぶす' },
      { ingredient: 'turmeric powder', amount: 0.5, unit: 'tsp' },
      { ingredient: 'coconut milk', amount: 150, unit: 'ml' },
      { ingredient: 'red chili', amount: 1, unit: 'piece' },
    ],
  },
  {
    name: 'ミーフンゴレン (Meehun Goreng)',
    description: 'ビーフンを使った軽めの焼きそば。朝ごはんや軽食として人気の一品。',
    imageUrl: '/images/recipes/meehun-goreng.jpg',
    baseServings: 1,
    spiceLevel: 2,
    region: 'MY',
    instructions: [
      'ビーフンをぬるま湯で戻し、水気を切る。',
      'フライパンに油を熱し、にんにく・シャロット・赤唐辛子を炒める。',
      'エビとカンクンを加えてさっと炒め、ビーフンを入れる。',
      '醤油で味付けし、全体をよく混ぜ合わせる。',
    ].join('\n'),
    items: [
      { ingredient: 'rice noodles', amount: 80, unit: 'g' },
      { ingredient: 'shrimp', amount: 4, unit: 'piece' },
      { ingredient: 'kangkung', amount: 40, unit: 'g', note: 'ざく切り' },
      { ingredient: 'garlic', amount: 1, unit: 'clove', note: 'みじん切り' },
      { ingredient: 'shallot', amount: 15, unit: 'g', note: 'スライス' },
      { ingredient: 'red chili', amount: 1, unit: 'piece', note: '斜め切り' },
      { ingredient: 'soy sauce', amount: 1, unit: 'tbsp' },
    ],
  },
  {
    name: 'チャークイティオ (Char Kuey Teow)',
    description: '平たい米麺を強火で炒めたペナン発祥の人気屋台麺。',
    imageUrl: '/images/recipes/char-kuey-teow.jpg',
    baseServings: 1,
    spiceLevel: 2,
    region: 'MY',
    instructions: [
      'クイティオ（平たい米麺）を軽くほぐしておく。',
      'フライパンまたは中華鍋をしっかり熱し、油を入れてにんにくを炒める。',
      'エビとイカを加えて炒め、麺を投入する。',
      '醤油とお好みでチリを加え、全体を強火で一気に炒める。',
      '最後に卵を割り入れて絡める。',
    ].join('\n'),
    items: [
      { ingredient: 'flat rice noodles', amount: 120, unit: 'g' },
      { ingredient: 'shrimp', amount: 3, unit: 'piece' },
      { ingredient: 'squid', amount: 40, unit: 'g', note: '輪切り' },
      { ingredient: 'garlic', amount: 1, unit: 'clove', note: 'みじん切り' },
      { ingredient: 'soy sauce', amount: 1, unit: 'tbsp' },
      { ingredient: "bird's eye chili", amount: 1, unit: 'piece', note: 'お好みで' },
      { ingredient: 'egg', amount: 1, unit: 'piece' },
    ],
  },
  {
    name: 'サンバルオクラ (Sambal Bendi)',
    description: 'オクラをピリ辛サンバルで炒め煮にしたマレーシアの定番副菜。',
    imageUrl: '/images/recipes/sambal-okra.jpg',
    baseServings: 1,
    spiceLevel: 3,
    region: 'MY',
    instructions: [
      'オクラを斜め切りにする。',
      'にんにく・シャロット・赤唐辛子をペースト状にすりつぶす（簡単にするならみじん切りでも可）。',
      'フライパンで油を熱し、ペーストを香りが立つまで炒める。',
      'オクラとイカンビリスを加え、軽く炒めてから少量の水を加えてさっと煮る。',
      '塩で味を整える。',
    ].join('\n'),
    items: [
      { ingredient: 'okra', amount: 120, unit: 'g', note: '斜め切り' },
      { ingredient: 'shallot', amount: 15, unit: 'g' },
      { ingredient: 'garlic', amount: 1, unit: 'clove' },
      { ingredient: 'red chili', amount: 1, unit: 'piece' },
      { ingredient: 'dried anchovies', amount: 10, unit: 'g' },
    ],
  },
  {
    name: 'サンバルカンクン (Sambal Kangkung)',
    description: '空芯菜をサンバルでさっと炒めた、ご飯が進む定番おかず。',
    imageUrl: '/images/recipes/sambal-kangkung.jpg',
    baseServings: 1,
    spiceLevel: 3,
    region: 'MY',
    instructions: [
      'カンクンを5cm長さに切り、水洗いしておく。',
      'にんにく・シャロット・赤唐辛子を刻む。',
      'フライパンで油を熱し、にんにく・シャロット・チリを炒める。',
      'カンクンを加え、強火でさっと炒める。',
      '塩または醤油で味を整える。',
    ].join('\n'),
    items: [
      { ingredient: 'kangkung', amount: 80, unit: 'g' },
      { ingredient: 'garlic', amount: 1, unit: 'clove' },
      { ingredient: 'shallot', amount: 15, unit: 'g' },
      { ingredient: 'red chili', amount: 1, unit: 'piece' },
      { ingredient: 'soy sauce', amount: 0.5, unit: 'tbsp', note: 'または塩少々' },
    ],
  },
  {
    name: 'ラクサレマック (Laksa Lemak)',
    description: 'ココナッツミルクベースのクリーミーなラクサ。マイルドな辛さで食べやすい麺料理。',
    imageUrl: '/images/recipes/laksa-lemak.jpg',
    baseServings: 1,
    spiceLevel: 3,
    region: 'MY',
    instructions: [
      '鍋に油を熱し、にんにく・生姜・レモングラス・赤唐辛子を炒める。',
      'ココナッツミルクと水を加え、沸騰したら火を弱める。',
      'エビを加えて火を通す。',
      '別鍋でビーフンを茹でて器に盛り、上からスープをかける。',
      'ゆで卵とお好みでライムを添える。',
    ].join('\n'),
    items: [
      { ingredient: 'rice noodles', amount: 80, unit: 'g' },
      { ingredient: 'shrimp', amount: 4, unit: 'piece' },
      { ingredient: 'coconut milk', amount: 180, unit: 'ml' },
      { ingredient: 'lemongrass', amount: 1, unit: 'stalk' },
      { ingredient: 'garlic', amount: 1, unit: 'clove' },
      { ingredient: 'ginger', amount: 5, unit: 'g' },
      { ingredient: 'red chili', amount: 1, unit: 'piece' },
      { ingredient: 'egg', amount: 1, unit: 'piece', note: 'ゆで卵' },
    ],
  },
  {
    name: 'ナシゴレンカンポン (Nasi Goreng Kampung)',
    description: 'イカンビリスとカンクンが入った、素朴でスパイシーなマレー風チャーハン。',
    imageUrl: '/images/recipes/nasi-goreng-kampung.jpg',
    baseServings: 1,
    spiceLevel: 3,
    region: 'MY',
    instructions: [
      '冷やご飯を用意し、ダマをほぐしておく。',
      'フライパンに油を熱し、にんにく・シャロット・チリパディを炒める。',
      'イカンビリスを加えてカリッとするまで炒める。',
      'ご飯とカンクンを加え、醤油で味付けしながら炒め合わせる。',
      '別途目玉焼きを作り、上にのせる。',
    ].join('\n'),
    items: [
      { ingredient: 'jasmine rice', amount: 150, unit: 'g', note: '炊いて冷ましたもの' },
      { ingredient: 'dried anchovies', amount: 15, unit: 'g' },
      { ingredient: 'kangkung', amount: 40, unit: 'g' },
      { ingredient: 'garlic', amount: 1, unit: 'clove' },
      { ingredient: 'shallot', amount: 15, unit: 'g' },
      { ingredient: "bird's eye chili", amount: 2, unit: 'piece' },
      { ingredient: 'soy sauce', amount: 1, unit: 'tbsp' },
      { ingredient: 'egg', amount: 1, unit: 'piece', note: '目玉焼き' },
    ],
  },
  {
    name: 'アヤムゴレンクニット (Ayam Goreng Kunyit)',
    description: 'ターメリックで色付けしたチキンの素揚げ。屋台でも定番の一品。',
    imageUrl: '/images/recipes/ayam-goreng-kunyit.jpg',
    baseServings: 1,
    spiceLevel: 1,
    region: 'MY',
    instructions: [
      '鶏もも肉を一口大に切る。',
      'ターメリックパウダー、塩、少量の醤油をもみ込み、10〜15分置く。',
      'フライパンまたは鍋に多めの油を熱し、鶏肉をカリッと揚げる。',
      '仕上げに赤唐辛子とシャロットのスライスを一緒にさっと揚げて添える。',
    ].join('\n'),
    items: [
      { ingredient: 'chicken thigh', amount: 120, unit: 'g' },
      { ingredient: 'turmeric powder', amount: 0.5, unit: 'tsp' },
      { ingredient: 'soy sauce', amount: 0.5, unit: 'tbsp' },
      { ingredient: 'red chili', amount: 1, unit: 'piece', note: 'スライス' },
      { ingredient: 'shallot', amount: 15, unit: 'g', note: 'スライス' },
    ],
  },
  {
    name: 'ソトンマサッククニット (Sotong Masak Kunyit)',
    description: 'イカをターメリックとチリで炒めた、ご飯が進むおかず。',
    imageUrl: '/images/recipes/sotong-masak-kunyit.jpg',
    baseServings: 1,
    spiceLevel: 2,
    region: 'MY',
    instructions: [
      'イカを輪切りにし、水気をふき取る。',
      'ボウルでターメリックパウダーと塩少々をイカにもみ込む。',
      'フライパンで油を熱し、シャロットと赤唐辛子を炒める。',
      'イカを加えてさっと強火で炒め、火が通ったらすぐに火を止める。',
    ].join('\n'),
    items: [
      { ingredient: 'squid', amount: 80, unit: 'g', note: '輪切り' },
      { ingredient: 'turmeric powder', amount: 0.5, unit: 'tsp' },
      { ingredient: 'shallot', amount: 15, unit: 'g' },
      { ingredient: 'red chili', amount: 1, unit: 'piece' },
    ],
  },
  {
    name: 'ココナッツ香るターメリックライス',
    description: 'ターメリックとココナッツで色鮮やかに炊き上げたご飯。おかずの付け合わせにも最適。',
    imageUrl: '/images/recipes/turmeric-rice.jpg',
    baseServings: 1,
    spiceLevel: 0,
    region: 'MY',
    instructions: [
      'ジャスミンライスを研いで鍋または炊飯器に入れる。',
      'ココナッツミルクと水、ターメリックパウダー、塩少々を加える。',
      '通常通り炊飯し、炊き上がったら軽く混ぜる。',
      '仕上げにココナッツフレークを散らす。',
    ].join('\n'),
    items: [
      { ingredient: 'jasmine rice', amount: 90, unit: 'g' },
      { ingredient: 'coconut milk', amount: 120, unit: 'ml' },
      { ingredient: 'turmeric powder', amount: 0.5, unit: 'tsp' },
      { ingredient: 'coconut flakes', amount: 1, unit: 'tbsp' },
    ],
  },
  {
    name: 'ミーゴレンママッ (Mee Goreng Mamak)',
    description: 'インスタント麺で作る本格マレー風焼きそば。甘辛くてスパイシー、5分で完成。',
    imageUrl: '/images/recipes/mee-goreng-mamak.jpg',
    baseServings: 1,
    spiceLevel: 3,
    region: 'MY',
    instructions: [
      'フライパンで油を熱し、にんにくとシャロットを炒める。',
      'インスタント麺を乾麺のまま投入し、少量の水（大さじ2-3）を加えて蒸し焼きにする。',
      '醤油、チリ、付属の調味料を加えて炒め合わせる。',
      '卵を割り入れてさっと混ぜ、キャベツを加えて完成。',
    ].join('\n'),
    items: [
      { ingredient: 'instant noodles', amount: 1, unit: 'pack' },
      { ingredient: 'garlic', amount: 1, unit: 'clove', note: 'みじん切り' },
      { ingredient: 'shallot', amount: 15, unit: 'g', note: 'スライス' },
      { ingredient: 'soy sauce', amount: 1, unit: 'tbsp' },
      { ingredient: 'red chili', amount: 1, unit: 'piece', note: '斜め切り' },
      { ingredient: 'egg', amount: 1, unit: 'piece' },
      { ingredient: 'cabbage', amount: 50, unit: 'g', note: 'ざく切り' },
    ],
  },
  {
    name: 'ゴレンテンペ (Goreng Tempeh)',
    description: 'カリッと揚げ焼きにしたテンペ。ご飯のおかずやおつまみに最適な定番料理。',
    imageUrl: '/images/recipes/goreng-tempeh.jpg',
    baseServings: 1,
    spiceLevel: 1,
    region: 'MY',
    instructions: [
      'テンペを1cm厚さにスライスする。',
      '塩少々と醤油をもみ込み、5分置く。',
      'フライパンに多めの油を熱し、テンペをカリッと揚げ焼きにする。',
      '両面がきつね色になったら完成。チリソースを添えても美味しい。',
    ].join('\n'),
    items: [
      { ingredient: 'tempeh', amount: 100, unit: 'g', note: '1cm厚さ' },
      { ingredient: 'soy sauce', amount: 0.5, unit: 'tbsp' },
    ],
  },
  {
    name: '長豆のブラチャン炒め (Kacang Panjang Belacan)',
    description: '長豆とエビペーストの香ばしい炒め物。ご飯が進む定番おかず。',
    imageUrl: '/images/recipes/long-beans-belacan.jpg',
    baseServings: 1,
    spiceLevel: 2,
    region: 'MY',
    instructions: [
      '長豆を5cm長さに切る。',
      'フライパンで油を熱し、ブラチャンとにんにくを香りが出るまで炒める。',
      '長豆を加えて強火でさっと炒める。',
      '醤油少々で味を整え、シャキシャキ感を残して火を止める。',
    ].join('\n'),
    items: [
      { ingredient: 'long beans', amount: 100, unit: 'g', note: '5cm長さ' },
      { ingredient: 'belacan', amount: 0.5, unit: 'tsp', note: '小さじ半分' },
      { ingredient: 'garlic', amount: 2, unit: 'clove', note: 'みじん切り' },
      { ingredient: 'soy sauce', amount: 0.5, unit: 'tbsp' },
    ],
  },
  {
    name: '豆腐の醤油炒め (Tauhu Goreng Kicap)',
    description: '豆腐を醤油ベースで炒めたシンプルで美味しい一品。10分で完成。',
    imageUrl: '/images/recipes/tofu-kicap.jpg',
    baseServings: 1,
    spiceLevel: 1,
    region: 'MY',
    instructions: [
      '豆腐をキッチンペーパーで水気を取り、2cm角に切る。',
      'フライパンで油を熱し、豆腐を両面焼き色がつくまで焼く。',
      '醤油、にんにく、赤唐辛子を加えてさっと炒め合わせる。',
      'シャロットを散らして完成。',
    ].join('\n'),
    items: [
      { ingredient: 'tofu', amount: 150, unit: 'g', note: '2cm角' },
      { ingredient: 'soy sauce', amount: 1, unit: 'tbsp' },
      { ingredient: 'garlic', amount: 1, unit: 'clove', note: 'みじん切り' },
      { ingredient: 'red chili', amount: 1, unit: 'piece', note: '斜め切り' },
      { ingredient: 'shallot', amount: 10, unit: 'g', note: 'スライス' },
    ],
  },
];


async function main() {
  console.info('🌱 Start seeding database...');

  await prisma.recipeIngredient.deleteMany();
  await prisma.recipe.deleteMany();
  await prisma.ingredient.deleteMany();

  const ingredientIdMap = new Map<string, number>();

  for (const ingredient of ingredientSeeds) {
    const created = await prisma.ingredient.create({ data: ingredient });
    const keys = [ingredient.name, ...ingredient.aliases];
    keys.forEach((key) => ingredientIdMap.set(key.toLowerCase(), created.id));
  }

  for (const recipe of recipeSeeds) {
    const { items, ...recipeData } = recipe;
    const createdRecipe = await prisma.recipe.create({ data: recipeData });

    for (const item of items) {
      const ingredientId = ingredientIdMap.get(item.ingredient.toLowerCase());
      if (!ingredientId) {
        throw new Error(`Ingredient "${item.ingredient}" is missing from seed list`);
      }

      await prisma.recipeIngredient.create({
        data: {
          recipeId: createdRecipe.id,
          ingredientId,
          amount: item.amount,
          unit: item.unit,
          note: item.note,
        },
      });
    }
  }

  console.info('✅ Seeding completed');
}

main()
  .catch((error) => {
    console.error('❌ Seeding failed', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
