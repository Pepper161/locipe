import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';

// Parse connection string and add SSL configuration (local DB can skip SSL)
const connectionString =
  process.env.locipe_POSTGRES_URL_NON_POOLING ?? process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('Missing connection string for seeding');
}

const url = new URL(connectionString);
const sslMode = url.searchParams.get('sslmode');
const useSsl =
  (sslMode && sslMode !== 'disable') ||
  url.hostname.endsWith('supabase.co') ||
  url.hostname.endsWith('supabase.net');

const pool = new Pool({
  host: url.hostname,
  port: parseInt(url.port),
  user: url.username,
  password: url.password,
  database: url.pathname.slice(1),
  ssl: useSsl ? { rejectUnauthorized: false } : undefined,
});
const adapter = new PrismaPg(pool);

const prisma = new PrismaClient({ adapter });

type IngredientSeed = {
  name: string;
  nameJa?: string;
  aliases: string[];
  imageUrl?: string;
};

type RecipeSeed = {
  name: string;
  nameJa: string;
  description?: string;
  descriptionJa?: string;
  imageUrl?: string;
  baseServings: number;
  spiceLevel: number;
  region?: string;
  instructions: string;
  instructionsJa: string;
  items: {
    ingredient: string;
    amount?: number;
    unit?: string;
    note?: string;
  }[];
};

const JAPANESE_CHAR_PATTERN = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9faf]/;
const TITLE_NORMALIZE_PATTERN = /[^a-z0-9]+/g;
const normalizeTitle = (value: string) => value.toLowerCase().replace(TITLE_NORMALIZE_PATTERN, "").trim();
const normalizeTitleSafe = (value: string, fallback: string) => {
  const normalized = normalizeTitle(value);
  return normalized ? normalized : fallback;
};

function findJapaneseAlias(aliases: string[]) {
  return aliases.find((alias) => JAPANESE_CHAR_PATTERN.test(alias));
}

const ingredientSeeds: IngredientSeed[] = [
  {
    name: 'okra',
    nameJa: '\u30aa\u30af\u30e9',
    aliases: ['bendi', "lady's finger", 'ladyfinger', 'ガンボ', 'オクラ'],
    imageUrl: '/images/ingredients/okra.jpg',
  },
  {
    name: 'kangkung',
    nameJa: '\u7a7a\u82af\u83dc',
    aliases: ['water spinach', '空芯菜', 'カンクン'],
    imageUrl: '/images/ingredients/kangkung.jpg',
  },
  {
    name: 'eggplant',
    nameJa: '\u30ca\u30b9',
    aliases: ['brinjal', 'ナス'],
    imageUrl: '/images/ingredients/eggplant.jpg',
  },
  {
    name: 'chicken thigh',
    nameJa: '\u9d8f\u3082\u3082\u8089',
    aliases: ['ayam', '鶏もも肉'],
    imageUrl: '/images/ingredients/chicken-thigh.jpg',
  },
  {
    name: 'shrimp',
    nameJa: '\u30a8\u30d3',
    aliases: ['udang', 'エビ'],
    imageUrl: '/images/ingredients/shrimp.jpg',
  },
  {
    name: 'squid',
    nameJa: '\u30a4\u30ab',
    aliases: ['sotong', 'イカ'],
    imageUrl: '/images/ingredients/squid.jpg',
  },
  {
    name: 'coconut milk',
    nameJa: '\u30b3\u30b3\u30ca\u30c3\u30c4\u30df\u30eb\u30af',
    aliases: ['santan', 'ココナッツミルク'],
    imageUrl: '/images/ingredients/coconut-milk.jpg',
  },
  {
    name: 'dried anchovies',
    nameJa: '\u716e\u5e72\u3057',
    aliases: ['ikan bilis', '煮干し', 'アンチョビ'],
    imageUrl: '/images/ingredients/dried-anchovies.jpg',
  },
  {
    name: 'jasmine rice',
    nameJa: '\u30b8\u30e3\u30b9\u30df\u30f3\u7c73',
    aliases: ['beras wangi', 'ジャスミンライス'],
    imageUrl: '/images/ingredients/jasmine-rice.jpg',
  },
  {
    name: 'rice noodles',
    nameJa: '\u30d3\u30fc\u30d5\u30f3',
    aliases: ['bee hoon', 'bihun', 'ビーフン'],
    imageUrl: '/images/ingredients/rice-noodles.jpg',
  },
  {
    name: 'flat rice noodles',
    nameJa: '\u30af\u30a4\u30c6\u30a3\u30a2\u30aa',
    aliases: ['kuey teow', 'kuay teow', 'クイティオ'],
    imageUrl: '/images/ingredients/flat-rice-noodles.jpg',
  },
  {
    name: 'lemongrass',
    nameJa: '\u30ec\u30e2\u30f3\u30b0\u30e9\u30b9',
    aliases: ['serai', 'レモングラス'],
    imageUrl: '/images/ingredients/lemongrass.jpg',
  },
  {
    name: 'pandan leaf',
    nameJa: '\u30d1\u30f3\u30c0\u30f3\u30ea\u30fc\u30d5',
    aliases: ['daun pandan', 'パンダンリーフ'],
    imageUrl: '/images/ingredients/pandan-leaf.jpg',
  },
  {
    name: 'red chili',
    nameJa: '\u8d64\u5510\u8f9b\u5b50',
    aliases: ['cili merah', '赤唐辛子'],
    imageUrl: '/images/ingredients/red-chili.jpg',
  },
  {
    name: "bird's eye chili",
    nameJa: '\u5c0f\u7c92\u5510\u8f9b\u5b50',
    aliases: ['cili padi', '小さい青唐辛子'],
    imageUrl: '/images/ingredients/birds-eye-chili.jpg',
  },
  {
    name: 'garlic',
    nameJa: '\u306b\u3093\u306b\u304f',
    aliases: ['bawang putih', 'にんにく'],
    imageUrl: '/images/ingredients/garlic.jpg',
  },
  {
    name: 'shallot',
    nameJa: '\u30a8\u30b7\u30e3\u30ed\u30c3\u30c8',
    aliases: ['bawang merah', '小玉ねぎ', 'エシャロット'],
    imageUrl: '/images/ingredients/shallot.jpg',
  },
  {
    name: 'ginger',
    nameJa: '\u751f\u59dc',
    aliases: ['halia', '生姜'],
    imageUrl: '/images/ingredients/ginger.jpg',
  },
  {
    name: 'turmeric powder',
    nameJa: '\u30bf\u30fc\u30e1\u30ea\u30c3\u30af\u30d1\u30a6\u30c0\u30fc',
    aliases: ['serbuk kunyit', 'ターメリックパウダー'],
    imageUrl: '/images/ingredients/turmeric-powder.jpg',
  },
  {
    name: 'cucumber',
    nameJa: '\u304d\u3085\u3046\u308a',
    aliases: ['timun', 'きゅうり'],
    imageUrl: '/images/ingredients/cucumber.jpg',
  },
  {
    name: 'egg',
    nameJa: '\u5375',
    aliases: ['telur', '卵'],
    imageUrl: '/images/ingredients/egg.jpg',
  },
  {
    name: 'coconut flakes',
    nameJa: '\u30b3\u30b3\u30ca\u30c3\u30c4\u30d5\u30ec\u30fc\u30af',
    aliases: ['kelapa parut', 'ココナッツフレーク'],
    imageUrl: '/images/ingredients/coconut-flakes.jpg',
  },
  {
    name: 'soy sauce',
    nameJa: '\u91a4\u6cb9',
    aliases: ['kicap', '醤油'],
    imageUrl: '/images/ingredients/soy-sauce.jpg',
  },
];

const recipeSeeds: RecipeSeed[] = [
  {
    name: 'Nasi Lemak',
    nameJa: 'ナシレマッ (Nasi Lemak)',
    description:
      "Malaysia's iconic coconut milk rice served with crispy ikan bilis, egg, and sambal.",
    descriptionJa: 'ココナッツミルクで炊いたご飯に、イカンビリスや卵を添えたマレーシアの国民食。',
    imageUrl: '/images/recipes/nasi-lemak.jpg',
    baseServings: 1,
    spiceLevel: 2,
    region: 'MY',
    instructions: [
      'Rinse jasmine rice and place it in a pot or rice cooker.',
      'Add coconut milk, water, pandan leaf, and a pinch of salt, then cook as usual.',
      'In a separate pan, fry dried anchovies until crisp and prepare boiled eggs and sliced cucumber.',
      'Serve the rice with anchovies, egg, cucumber, and spicy sambal on the side.',
    ].join('\n'),
    instructionsJa: [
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
    name: 'Kari Ayam',
    nameJa: 'カリーアヤム (Kari Ayam)',
    description:
      'A coconut milk-based chicken curry that pairs perfectly with rice or roti.',
    descriptionJa: 'ココナッツミルクベースのチキンカレー。ご飯にもロティにも合う定番家庭料理。',
    imageUrl: '/images/recipes/kari-ayam.jpg',
    baseServings: 1,
    spiceLevel: 3,
    region: 'MY',
    instructions: [
      'Cut chicken thighs into bite-sized pieces and season with a little salt.',
      'Heat oil in a pot and sauté sliced shallots, garlic, ginger, and lemongrass.',
      'Add turmeric powder and red chilies, stirring until fragrant.',
      'Add the chicken and cook until the surface changes color, then pour in coconut milk and water and gently simmer.',
      'Season with salt to finish.',
    ].join('\n'),
    instructionsJa: [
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
    name: 'Meehun Goreng',
    nameJa: 'ミーフンゴレン (Meehun Goreng)',
    description:
      'Light fried rice vermicelli often enjoyed for breakfast or as a quick snack.',
    descriptionJa: 'ビーフンを使った軽めの焼きそば。朝ごはんや軽食として人気の一品。',
    imageUrl: '/images/recipes/meehun-goreng.jpg',
    baseServings: 1,
    spiceLevel: 2,
    region: 'MY',
    instructions: [
      'Soak rice vermicelli in lukewarm water until softened, then drain.',
      'Heat oil in a pan and stir-fry garlic, shallots, and red chili.',
      'Add shrimp and kangkung, stir quickly, then add the noodles.',
      'Season with soy sauce and toss everything together.',
    ].join('\n'),
    instructionsJa: [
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
    name: 'Char Kuey Teow',
    nameJa: 'チャークイティオ (Char Kuey Teow)',
    description:
      'Penang-style flat rice noodles stir-fried over high heat with seafood and chili.',
    descriptionJa: '平たい米麺を強火で炒めたペナン発祥の人気屋台麺。',
    imageUrl: '/images/recipes/char-kuey-teow.jpg',
    baseServings: 1,
    spiceLevel: 2,
    region: 'MY',
    instructions: [
      'Loosen the flat rice noodles ahead of time.',
      'Heat a wok until very hot, add oil, and stir-fry the garlic.',
      'Add shrimp and squid, then toss in the noodles.',
      'Season with soy sauce and chili, stir-frying everything quickly over high heat.',
      'Crack in the egg at the end and coat the noodles.',
    ].join('\n'),
    instructionsJa: [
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
    name: 'Sambal Bendi',
    nameJa: 'サンバルオクラ (Sambal Bendi)',
    description:
      'A spicy Malaysian side where okra is simmered in a rich sambal sauce.',
    descriptionJa: 'オクラをピリ辛サンバルで炒め煮にしたマレーシアの定番副菜。',
    imageUrl: '/images/recipes/sambal-okra.jpg',
    baseServings: 1,
    spiceLevel: 3,
    region: 'MY',
    instructions: [
      'Slice okra diagonally.',
      'Pound or finely chop garlic, shallots, and red chili into a paste.',
      'Heat oil in a pan and sauté the paste until fragrant.',
      'Add okra and dried anchovies, stir-fry briefly, then add a splash of water and simmer quickly.',
      'Season with salt.',
    ].join('\n'),
    instructionsJa: [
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
    name: 'Sambal Kangkung',
    nameJa: 'サンバルカンクン (Sambal Kangkung)',
    description:
      'Quick-fried water spinach tossed with sambal for a punchy rice-side dish.',
    descriptionJa: '空芯菜をサンバルでさっと炒めた、ご飯が進む定番おかず。',
    imageUrl: '/images/recipes/sambal-kangkung.jpg',
    baseServings: 1,
    spiceLevel: 3,
    region: 'MY',
    instructions: [
      'Cut kangkung into 5 cm lengths and rinse.',
      'Chop garlic, shallots, and red chili.',
      'Heat oil in a pan and stir-fry the aromatics.',
      'Add the kangkung and stir-fry quickly over high heat.',
      'Season with salt or soy sauce.',
    ].join('\n'),
    instructionsJa: [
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
    name: 'Laksa Lemak',
    nameJa: 'ラクサレマック (Laksa Lemak)',
    description:
      'A creamy coconut-based laksa with gentle heat and springy noodles.',
    descriptionJa: 'ココナッツミルクベースのクリーミーなラクサ。マイルドな辛さで食べやすい麺料理。',
    imageUrl: '/images/recipes/laksa-lemak.jpg',
    baseServings: 1,
    spiceLevel: 3,
    region: 'MY',
    instructions: [
      'Heat oil in a pot and sauté garlic, ginger, lemongrass, and red chili.',
      'Pour in coconut milk and water, bring to a boil, then reduce the heat.',
      'Add shrimp and cook through.',
      'Cook rice vermicelli separately, portion into bowls, and ladle the soup over the noodles.',
      'Serve with a boiled egg and lime if desired.',
    ].join('\n'),
    instructionsJa: [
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
    name: 'Nasi Goreng Kampung',
    nameJa: 'ナシゴレンカンポン (Nasi Goreng Kampung)',
    description:
      'Rustic kampung-style fried rice studded with anchovies and kangkung.',
    descriptionJa: 'イカンビリスとカンクンが入った、素朴でスパイシーなマレー風チャーハン。',
    imageUrl: '/images/recipes/nasi-goreng-kampung.jpg',
    baseServings: 1,
    spiceLevel: 3,
    region: 'MY',
    instructions: [
      'Prepare chilled rice and break up any clumps.',
      "Heat oil in a pan and stir-fry garlic, shallots, and bird's eye chilies.",
      'Add dried anchovies and cook until crispy.',
      'Add the rice and kangkung, seasoning with soy sauce as you stir-fry.',
      'Fry an egg separately and place it on top.',
    ].join('\n'),
    instructionsJa: [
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
    name: 'Ayam Goreng Kunyit',
    nameJa: 'アヤムゴレンクニット (Ayam Goreng Kunyit)',
    description:
      'Street-style fried chicken seasoned with turmeric for color and aroma.',
    descriptionJa: 'ターメリックで色付けしたチキンの素揚げ。屋台でも定番の一品。',
    imageUrl: '/images/recipes/ayam-goreng-kunyit.jpg',
    baseServings: 1,
    spiceLevel: 1,
    region: 'MY',
    instructions: [
      'Cut chicken thighs into bite-sized pieces.',
      'Rub with turmeric powder, salt, and a little soy sauce, then let rest for 10-15 minutes.',
      'Heat plenty of oil and fry the chicken until crisp.',
      'Quickly fry sliced red chili and shallots and serve them on top.',
    ].join('\n'),
    instructionsJa: [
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
    name: 'Sotong Masak Kunyit',
    nameJa: 'ソトンマサッククニット (Sotong Masak Kunyit)',
    description:
      'Squid quickly stir-fried with turmeric and chilies for a speedy rice topper.',
    descriptionJa: 'イカをターメリックとチリで炒めた、ご飯が進むおかず。',
    imageUrl: '/images/recipes/sotong-masak-kunyit.jpg',
    baseServings: 1,
    spiceLevel: 2,
    region: 'MY',
    instructions: [
      'Slice squid into rings and pat dry.',
      'Coat with turmeric powder and a pinch of salt.',
      'Heat oil in a pan and sauté shallots and red chili.',
      'Add the squid and stir-fry briefly over high heat, removing it as soon as it cooks through.',
    ].join('\n'),
    instructionsJa: [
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
    name: 'Coconut Turmeric Rice',
    nameJa: 'ココナッツ香るターメリックライス',
    description:
      'Vibrant rice cooked with coconut milk and turmeric, perfect as a side.',
    descriptionJa: 'ターメリックとココナッツで色鮮やかに炊き上げたご飯。おかずの付け合わせにも最適。',
    imageUrl: '/images/recipes/turmeric-rice.jpg',
    baseServings: 1,
    spiceLevel: 0,
    region: 'MY',
    instructions: [
      'Rinse jasmine rice and place it in a pot or rice cooker.',
      'Add coconut milk, water, turmeric powder, and a pinch of salt.',
      'Cook as usual and fluff the rice when done.',
      'Sprinkle with coconut flakes to finish.',
    ].join('\n'),
    instructionsJa: [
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
];


async function main() {
  console.info('🌱 Start seeding database...');

  await prisma.recipeIngredient.deleteMany();
  await prisma.recipe.deleteMany();
  await prisma.ingredient.deleteMany();

  const ingredientIdMap = new Map<string, number>();

  for (const ingredient of ingredientSeeds) {
    const nameJa = ingredient.nameJa ?? findJapaneseAlias(ingredient.aliases) ?? '';
    const created = await prisma.ingredient.create({
      data: {
        name: ingredient.name,
        nameJa,
        aliases: ingredient.aliases,
        imageUrl: ingredient.imageUrl,
      },
    });
    const keys = [ingredient.name, nameJa, ...ingredient.aliases];
    keys.forEach((key) => ingredientIdMap.set(key.toLowerCase(), created.id));
  }

  let recipeIndex = 0;
  for (const recipe of recipeSeeds) {
    const fallbackKey = `t_seed_${recipeIndex.toString().padStart(4, "0")}`;
    recipeIndex += 1;
    const { items, ...recipeData } = recipe;
    const createdRecipe = await prisma.recipe.create({
      data: {
        ...recipeData,
        description: recipe.description ?? null,
        normalizedTitle: normalizeTitleSafe(recipe.name, fallbackKey),
      },
    });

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




