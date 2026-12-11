// Illustrative content and prices for the hackathon; not a live inventory or verified trail guide.
const l = (ru, en, ky) => ({ ru, en, ky });
export const categories = [
  "all",
  "nature",
  "hike",
  "stay",
  "tour",
  "food",
  "culture",
];
export const exchange = {
  usdKgs: 87.5,
  source: "demo",
  label: "Демонстрационный курс",
};
export const catalog = [
  {
    id: "song-kol",
    category: "nature",
    region: "naryn",
    name: l("Сон-Көл", "Song Köl", "Соң-Көл"),
    subtitle: l(
      "Там, где небо встречает землю",
      "Where the sky meets the earth",
      "Асман жерге кошулган жерде",
    ),
    description: l(
      "Высокогорное озеро, широкие жайлоо и юрты у воды. Место, чтобы замедлиться, встретить рассвет и познакомиться с кочевой культурой.",
      "An alpine lake, open summer pastures and yurts by the water. Slow down, greet the sunrise and discover nomadic culture.",
      "Бийик тоолуу көл, кең жайлоолор жана жээктеги боз үйлөр. Таңды тосуп, көчмөн маданияты менен таанышыңыз.",
    ),
    image: "song-kol",
    lat: 41.84,
    lng: 75.15,
    price: 0,
    unit: "person",
    duration: 6,
    season: "summer",
    featured: true,
    tags: ["lake", "yurt"],
    altitude: 3016,
  },
  {
    id: "ala-archa",
    category: "hike",
    region: "chuy",
    name: l("Ущелье Ала-Арча", "Ala Archa gorge", "Ала-Арча капчыгайы"),
    subtitle: l(
      "Горы ближе, чем кажется",
      "The mountains are closer than you think",
      "Тоолор сиз ойлогондон жакын",
    ),
    description: l(
      "Прогулка вдоль горной реки среди елей и скальных вершин. Сохраните точку старта и заранее подготовьтесь к перемене погоды. Линия на карте демонстрационная и не предназначена для прохождения маршрута.",
      "Walk along an alpine river among fir trees and rocky peaks. Save the starting point and prepare for changing weather. The map line is illustrative, not a trail for navigation.",
      "Тоо дарыясынын жээгинде карагайлар менен аскалардын арасында сейилдөө. Аба ырайынын өзгөрүшүнө даяр болуңуз. Картадагы сызык багыт алуу үчүн эмес.",
    ),
    image: "ala-archa",
    lat: 42.556,
    lng: 74.483,
    price: 500,
    unit: "person",
    duration: 4,
    season: "summer",
    difficulty: "moderate",
    distance: 6,
    featured: true,
    altitude: 2200,
    route: [
      [42.556, 74.483],
      [42.552, 74.486],
      [42.548, 74.492],
      [42.544, 74.497],
    ],
  },
  {
    id: "issyk-kul",
    category: "nature",
    region: "issyk",
    name: l("Озеро Иссык-Куль", "Issyk-Kul lake", "Ысык-Көл"),
    subtitle: l(
      "Маленькое море среди больших гор",
      "A little sea among great mountains",
      "Бийик тоолордун арасындагы деңиз",
    ),
    description: l(
      "Горные панорамы, просторные берега и спокойный ритм озёрной жизни. Добавьте остановку у воды в своё путешествие по Кыргызстану.",
      "Mountain panoramas, open shores and the gentle rhythm of lakeside life. Add a lakeside stop to your journey through Kyrgyzstan.",
      "Тоолордун көрүнүшү, кең жээктер жана көл боюндагы жайбаракат жашоо. Саякатыңызга көл жээгиндеги эс алууну кошуңуз.",
    ),
    image: "issyk-kul",
    lat: 42.42,
    lng: 77.22,
    price: 0,
    unit: "person",
    duration: 3,
    season: "summer",
    featured: true,
    altitude: 1607,
  },
  {
    id: "jeti-oguz",
    category: "nature",
    region: "issyk",
    name: l("Скалы Джети-Огуз", "Jeti-Ögüz rocks", "Жети-Өгүз аскалары"),
    subtitle: l(
      "Семь быков и тысячи оттенков красного",
      "Seven bulls, a thousand shades of red",
      "Жети өгүз жана кызыл түстүн миң өңү",
    ),
    description: l(
      "Красные скалы на фоне зелёной долины — одна из выразительных остановок на южном берегу. Подойдёт для прогулки и фотографий.",
      "Red rocks against a green valley: a striking stop on the southern shore. A place for a gentle walk and photographs.",
      "Жашыл өрөөндөгү кызыл аскалар — түштүк жээктеги кооз аялдама. Сейилдөө жана сүрөткө тартуу үчүн ылайыктуу.",
    ),
    image: "jeti-oguz",
    lat: 42.329,
    lng: 78.23,
    price: 0,
    unit: "person",
    duration: 2,
    season: "all",
    featured: true,
    altitude: 2200,
  },
  {
    id: "yurt-songkol",
    category: "stay",
    region: "naryn",
    name: l(
      "Ночь в юрте на Сон-Көле",
      "A night in a Song Köl yurt",
      "Соң-Көлдө боз үйдө түнөө",
    ),
    subtitle: l(
      "Тёплый чай, звёзды и тишина",
      "Warm tea, stars and stillness",
      "Ысык чай, жылдыздар жана тынчтык",
    ),
    description: l(
      "Демонстрационное предложение юрточного лагеря: ночь на человека, ужин и завтрак. Удобства общие. Реальные даты и наличие нужно уточнять у поставщика.",
      "Illustrative yurt-camp offer: one night per person, dinner and breakfast. Shared facilities. Actual availability must be confirmed by the host.",
      "Боз үй лагеринин үлгү сунушу: бир кишиге бир түн, кечки жана эртең мененки тамак. Бош орундарды уюштуруучудан тактоо керек.",
    ),
    image: "song-kol",
    lat: 41.793,
    lng: 75.199,
    price: 3500,
    unit: "night",
    duration: 24,
    season: "summer",
    bookable: true,
    capacity: 8,
  },
  {
    id: "lake-tour",
    category: "tour",
    region: "issyk",
    name: l(
      "Южный берег за один день",
      "A day on the southern shore",
      "Түштүк жээкке бир күндүк саякат",
    ),
    subtitle: l(
      "Иссык-Куль с нового ракурса",
      "A different side of Issyk-Kul",
      "Ысык-Көлдүн башка көрүнүшү",
    ),
    description: l(
      "Пример однодневного тура с остановками у озера и красных скал. В демонстрационную цену включены транспорт и сопровождение, питание отдельно.",
      "An example day tour with stops by the lake and red rocks. The illustrative price includes transport and a guide; meals are separate.",
      "Көлдө жана кызыл аскаларда токтоочу бир күндүк турдун үлгүсү. Баага унаа жана коштоо кирет, тамак өзүнчө.",
    ),
    image: "jeti-oguz",
    lat: 42.164,
    lng: 77.524,
    price: 4500,
    unit: "person",
    duration: 8,
    season: "summer",
    bookable: true,
    capacity: 12,
  },
  {
    id: "karakol-guesthouse",
    category: "stay",
    region: "issyk",
    name: l(
      "Гостевой дом в Караколе",
      "Karakol guest house",
      "Караколдогу конок үй",
    ),
    subtitle: l(
      "Уютная база для ваших открытий",
      "A cosy base for your discoveries",
      "Саякатыңыз үчүн жайлуу үй",
    ),
    description: l(
      "Пример гостевого дома с завтраком, Wi-Fi и местом для снаряжения. Демонстрационная цена за человека за ночь.",
      "An example guest house with breakfast, Wi-Fi and gear storage. Illustrative price per person per night.",
      "Эртең мененки тамак, Wi-Fi жана жабдык сактоочу жайы бар конок үйдүн үлгүсү. Баа бир кишиге бир түн үчүн.",
    ),
    image: "karakol",
    lat: 42.49,
    lng: 78.394,
    price: 2200,
    unit: "night",
    duration: 24,
    season: "all",
    bookable: true,
    capacity: 6,
  },
  {
    id: "burana",
    category: "culture",
    region: "chuy",
    name: l("Башня Бурана", "Burana tower", "Бурана мунарасы"),
    subtitle: l(
      "История Великого шёлкового пути",
      "Stories of the Silk Road",
      "Улуу Жибек жолунун тарыхы",
    ),
    description: l(
      "Исторический минарет и открытое пространство с каменными изваяниями. Хорошая остановка по пути из Бишкека к Иссык-Кулю.",
      "A historic minaret and an open landscape with stone sculptures. A rewarding stop between Bishkek and Issyk-Kul.",
      "Тарыхый мунара жана таш айкелдер. Бишкектен Ысык-Көлгө бараткан жолдо токтоого ылайыктуу.",
    ),
    image: "burana",
    lat: 42.746,
    lng: 75.25,
    price: 150,
    unit: "person",
    duration: 1,
    season: "all",
  },
  {
    id: "tash-rabat",
    category: "culture",
    region: "naryn",
    name: l(
      "Караван-сарай Таш-Рабат",
      "Tash Rabat caravanserai",
      "Таш-Рабат кербен сарайы",
    ),
    subtitle: l(
      "Каменная история среди гор",
      "A stone story in the mountains",
      "Тоолордогу таш тарых",
    ),
    description: l(
      "Каменный караван-сарай в горной долине. Планируйте отдельный день на дорогу и посещение, учитывайте сезон и погоду.",
      "A stone caravanserai in a mountain valley. Allow a day for the journey and visit, taking the season and weather into account.",
      "Тоолуу өрөөндөгү таш кербен сарай. Жолго жана зыяратка өзүнчө күн бөлүп, мезгилди жана аба ырайын эске алыңыз.",
    ),
    image: "tash-rabat",
    lat: 40.823,
    lng: 75.289,
    price: 200,
    unit: "person",
    duration: 3,
    season: "summer",
  },
  {
    id: "karakol-food",
    category: "food",
    region: "issyk",
    name: l("Вкус Каракола", "A taste of Karakol", "Караколдун даамы"),
    subtitle: l(
      "Ашлян-фу и местные истории",
      "Ashlyan-fu and local stories",
      "Ашлян-фу жана жергиликтүү окуялар",
    ),
    description: l(
      "Попробуйте местную кухню и знаменитое каракольское ашлян-фу. В бюджете указан демонстрационный средний чек, конкретное заведение не бронируется.",
      "Try local food and Karakol’s well-known ashlyan-fu. The budget uses an illustrative meal cost; this is not a restaurant reservation.",
      "Жергиликтүү тамактарды жана Караколдун белгилүү ашлян-фусун даам татыңыз. Бюджетте үлгү баа көрсөтүлгөн.",
    ),
    image: "karakol",
    lat: 42.494,
    lng: 78.392,
    price: 600,
    unit: "person",
    duration: 1,
    season: "all",
  },
];

export const events = [
  {
    id: "nomad-day",
    name: l(
      "День кочевой культуры",
      "Nomad culture day",
      "Көчмөн маданият күнү",
    ),
    description: l(
      "Музыка, ремёсла и знакомство с традициями. Демонстрационное событие.",
      "Music, crafts and traditions. A sample event.",
      "Музыка, кол өнөрчүлүк жана салттар. Үлгү иш-чара.",
    ),
    region: "naryn",
    placeId: "song-kol",
    price: 800,
    image: "song-kol",
    monthDay: "07-18",
    duration: 1,
  },
  {
    id: "food-day",
    name: l("Вкусы Каракола", "Flavours of Karakol", "Каракол даамдары"),
    description: l(
      "Знакомство с кухней и мастер-класс. Демонстрационное событие.",
      "Local food and a cooking workshop. A sample event.",
      "Жергиликтүү ашкана жана мастер-класс. Үлгү иш-чара.",
    ),
    region: "issyk",
    placeId: "karakol-food",
    price: 1200,
    image: "karakol",
    monthDay: "07-25",
    duration: 1,
  },
  {
    id: "craft-day",
    name: l("Ремесленная ярмарка", "Craft market", "Кол өнөрчүлүк жарманкеси"),
    description: l(
      "Войлок, орнаменты и изделия местных мастеров. Демонстрационное событие.",
      "Felt, patterns and local crafts. A sample event.",
      "Кийиз, оймо-чиймелер жана жергиликтүү усталар. Үлгү иш-чара.",
    ),
    region: "chuy",
    placeId: "burana",
    price: 0,
    image: "burana",
    monthDay: "08-08",
    duration: 2,
  },
];

export function eventDate(event, now = new Date()) {
  const today = new Date(now.getTime() + 6 * 3600000)
    .toISOString()
    .slice(0, 10);
  let year = Number(today.slice(0, 4));
  if (`${year}-${event.monthDay}` < today) year++;
  return `${year}-${event.monthDay}`;
}

export function planTotal(plan) {
  return (
    (plan.items || []).reduce((sum, row) => {
      const item =
        catalog.find((p) => p.id === row.placeId) ||
        events.find((e) => e.id === row.placeId);
      return sum + (item?.price || 0) * plan.people;
    }, 0) + (Number(plan.transport) || 0)
  );
}
