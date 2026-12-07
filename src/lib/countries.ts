/**
 * 여행지 이름으로 나라를 알아본다. 나라마다 쓰는 돈과 회화 언어가 따라온다.
 * 표가 앱 안에 들어 있어서 밖으로 아무것도 보내지 않고, 인터넷 없이도 된다.
 */
import { currencies, type Currency } from '@/lib/money-math';

/** 회화에 들어 있는 말. 없는 나라는 영어로 보여 준다. */
export type CountryLang = 'ja' | 'zh' | 'en';

export type Country = {
  /** ISO 두 글자 코드(JP, KR …) */
  code: string;
  name: string;
  currency: string;
  lang: CountryLang;
  /** 이 나라로 알아볼 다른 이름과 주요 도시. 영문은 소문자로 적는다. */
  aliases: string[];
};

const c = (
  code: string,
  name: string,
  currency: string,
  aliases: string,
  lang: CountryLang = 'en',
): Country => ({ code, name, currency, lang, aliases: aliases.split(',').map((a) => a.trim()) });

export const countries: Country[] = [
  c(
    'KR',
    '한국',
    'KRW',
    '대한민국,korea,서울,부산,제주,강릉,경주,여수,속초,전주,인천,대구,대전,seoul,busan,jeju',
  ),
  c(
    'JP',
    '일본',
    'JPY',
    'japan,도쿄,동경,오사카,교토,후쿠오카,삿포로,홋카이도,북해도,오키나와,나고야,고베,요코하마,유후인,벳푸,가고시마,히로시마,나가사키,구마모토,센다이,다카마쓰,마쓰야마,대마도,쓰시마,하코네,가나자와,시즈오카,미야코지마,이시가키,tokyo,osaka,kyoto,fukuoka,sapporo,okinawa,nagoya',
    'ja',
  ),
  c(
    'CN',
    '중국',
    'CNY',
    'china,베이징,북경,상하이,상해,칭다오,청도,광저우,선전,심천,청두,시안,항저우,장가계,장자제,하얼빈,충칭,연길,백두산,하이난,싼야,쿤밍,리장,구이린,다롄,대련,톈진,난징,쑤저우,beijing,shanghai',
    'zh',
  ),
  c(
    'TW',
    '대만',
    'TWD',
    '타이완,taiwan,타이베이,타이페이,가오슝,타이중,타이난,화롄,지우펀,taipei',
    'zh',
  ),
  c('HK', '홍콩', 'HKD', 'hongkong,hong kong', 'zh'),
  c('MO', '마카오', 'MOP', 'macau,macao', 'zh'),
  c(
    'TH',
    '태국',
    'THB',
    'thailand,방콕,치앙마이,푸켓,푸껫,파타야,끄라비,크라비,코사무이,치앙라이,후아힌,bangkok,phuket,chiang mai',
  ),
  c(
    'VN',
    '베트남',
    'VND',
    'vietnam,다낭,하노이,호치민,호찌민,나트랑,냐짱,푸꾸옥,달랏,호이안,하롱베이,하롱,무이네,퀴논,danang,da nang,hanoi,nha trang',
  ),
  c(
    'PH',
    '필리핀',
    'PHP',
    'philippines,세부,마닐라,보라카이,보홀,팔라완,클락,엘니도,cebu,manila,boracay',
  ),
  c('SG', '싱가포르', 'SGD', '싱가폴,singapore'),
  c(
    'MY',
    '말레이시아',
    'MYR',
    'malaysia,쿠알라룸푸르,코타키나발루,페낭,랑카위,조호르바루,말라카,kuala lumpur,kota kinabalu',
  ),
  c(
    'ID',
    '인도네시아',
    'IDR',
    'indonesia,발리,자카르타,롬복,족자카르타,욕야카르타,우붓,바탐,bali,jakarta',
  ),
  c('KH', '캄보디아', 'KHR', 'cambodia,씨엠립,시엠립,프놈펜,앙코르와트'),
  c('LA', '라오스', 'LAK', 'laos,비엔티안,루앙프라방,방비엥'),
  c('MM', '미얀마', 'MMK', 'myanmar,양곤,바간'),
  c('MN', '몽골', 'MNT', 'mongolia,울란바토르'),
  c('IN', '인도', 'INR', 'india,델리,뉴델리,뭄바이,자이푸르,아그라,바라나시'),
  c('NP', '네팔', 'NPR', 'nepal,카트만두,포카라'),
  c('LK', '스리랑카', 'LKR', 'sri lanka,srilanka,콜롬보'),
  c('MV', '몰디브', 'MVR', 'maldives'),
  c(
    'US',
    '미국',
    'USD',
    'usa,united states,america,뉴욕,로스앤젤레스,엘에이,샌프란시스코,라스베이거스,라스베가스,하와이,호놀룰루,시애틀,시카고,보스턴,워싱턴,올랜도,마이애미,샌디에이고,그랜드캐니언,new york,newyork,hawaii,los angeles,las vegas',
  ),
  c('GU', '괌', 'USD', 'guam'),
  c('MP', '사이판', 'USD', 'saipan,티니안'),
  c('CA', '캐나다', 'CAD', 'canada,밴쿠버,토론토,몬트리올,퀘벡,캘거리,밴프,vancouver,toronto'),
  c('MX', '멕시코', 'MXN', 'mexico,칸쿤,멕시코시티'),
  c(
    'AU',
    '호주',
    'AUD',
    '오스트레일리아,australia,시드니,멜버른,멜번,브리즈번,골드코스트,케언즈,퍼스,sydney,melbourne',
  ),
  c('NZ', '뉴질랜드', 'NZD', 'new zealand,newzealand,오클랜드,퀸스타운,크라이스트처치'),
  c(
    'GB',
    '영국',
    'GBP',
    'united kingdom,england,런던,에든버러,에딘버러,맨체스터,리버풀,옥스퍼드,스코틀랜드,잉글랜드,london',
  ),
  c('FR', '프랑스', 'EUR', 'france,파리,니스,리옹,마르세유,스트라스부르,몽생미셸,paris'),
  c(
    'DE',
    '독일',
    'EUR',
    'germany,베를린,뮌헨,프랑크푸르트,함부르크,쾰른,하이델베르크,berlin,munich',
  ),
  c(
    'IT',
    '이탈리아',
    'EUR',
    '이태리,italy,로마,베네치아,베니스,피렌체,밀라노,나폴리,아말피,시칠리아,rome,venice,florence,milan',
  ),
  c(
    'ES',
    '스페인',
    'EUR',
    'spain,바르셀로나,마드리드,세비야,그라나다,발렌시아,마요르카,barcelona,madrid',
  ),
  c('PT', '포르투갈', 'EUR', 'portugal,리스본,포르투'),
  c('NL', '네덜란드', 'EUR', 'netherlands,암스테르담,amsterdam'),
  c('BE', '벨기에', 'EUR', 'belgium,브뤼셀,브뤼헤'),
  c('AT', '오스트리아', 'EUR', 'austria,비엔나,잘츠부르크,할슈타트,인스브루크'),
  c('GR', '그리스', 'EUR', 'greece,아테네,산토리니,미코노스'),
  c('HR', '크로아티아', 'EUR', 'croatia,두브로브니크,자그레브,스플리트'),
  c('FI', '핀란드', 'EUR', 'finland,헬싱키,로바니에미'),
  c('IE', '아일랜드', 'EUR', 'ireland,더블린'),
  c('CH', '스위스', 'CHF', 'switzerland,취리히,인터라켄,루체른,제네바,체르마트,그린델발트'),
  c('CZ', '체코', 'CZK', 'czech,프라하,체스키크룸로프,prague'),
  c('HU', '헝가리', 'HUF', 'hungary,부다페스트,budapest'),
  c('PL', '폴란드', 'PLN', 'poland,바르샤바,크라쿠프'),
  c('TR', '튀르키예', 'TRY', '터키,turkey,turkiye,이스탄불,카파도키아,안탈리아,istanbul'),
  c('SE', '스웨덴', 'SEK', 'sweden,스톡홀름'),
  c('NO', '노르웨이', 'NOK', 'norway,오슬로,베르겐,트롬쇠'),
  c('DK', '덴마크', 'DKK', 'denmark,코펜하겐'),
  c('IS', '아이슬란드', 'ISK', 'iceland,레이캬비크'),
  c('RU', '러시아', 'RUB', 'russia,모스크바,블라디보스토크,상트페테르부르크'),
  c('AE', '아랍에미리트', 'AED', 'uae,두바이,아부다비,dubai'),
  c('QA', '카타르', 'QAR', 'qatar,도하'),
  c('SA', '사우디아라비아', 'SAR', '사우디,saudi arabia'),
  c('IL', '이스라엘', 'ILS', 'israel,예루살렘,텔아비브'),
  c('JO', '요르단', 'JOD', 'jordan,페트라,암만'),
  c('EG', '이집트', 'EGP', 'egypt,카이로'),
  c('MA', '모로코', 'MAD', 'morocco,마라케시'),
  c('ZA', '남아프리카공화국', 'ZAR', '남아공,south africa,케이프타운'),
  c('UZ', '우즈베키스탄', 'UZS', 'uzbekistan,타슈켄트,사마르칸트'),
  c('KZ', '카자흐스탄', 'KZT', 'kazakhstan,알마티'),
  c('GE', '조지아', 'GEL', '트빌리시'),
  c('BR', '브라질', 'BRL', 'brazil,리우데자네이루,상파울루'),
  c('AR', '아르헨티나', 'ARS', 'argentina,부에노스아이레스'),
  c('PE', '페루', 'PEN', 'peru,마추픽추,쿠스코'),
  c('CL', '칠레', 'CLP', 'chile,산티아고'),
];

const byCode = new Map(countries.map((country) => [country.code, country]));

export function countryOf(code: string | null | undefined): Country | null {
  return (code && byCode.get(code)) || null;
}

/** JP → 🇯🇵. 국기 그림이 없는 기기에서는 글자 두 개로 보인다. */
export function flagOf(code: string): string {
  if (!/^[A-Z]{2}$/.test(code)) return '';
  return String.fromCodePoint(...[...code].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65));
}

/** 이름에 "로/으로"를 붙인다. 일본 → 일본으로, 프랑스 → 프랑스로, 브라질 → 브라질로 */
export function withRo(name: string): string {
  const last = name.charCodeAt(name.length - 1) - 0xac00;
  if (last < 0 || last > 11171) return `${name}(으)로`;
  const final = last % 28;
  return final === 0 || final === 8 ? `${name}로` : `${name}으로`;
}

export function langName(lang: CountryLang): string {
  if (lang === 'ja') return '일본어';
  if (lang === 'zh') return '중국어';
  return '영어';
}

const isLatin = (text: string) => /^[a-z ]+$/.test(text);
const squeeze = (text: string) => text.replace(/ /g, '');

/** 소문자로 바꾸고, 글자와 숫자가 아닌 것은 빈칸 하나로 줄인다. */
function clean(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9가-힣]+/g, ' ')
    .trim();
}

type Hit = { country: Country; start: number; length: number };

type Needle = { country: Country; text: string; latin: boolean };

// 나라 이름과 다른 이름을 찾기 좋게 미리 펴 둔다.
const needles: Needle[] = countries.flatMap((country) =>
  [country.name, ...country.aliases].map((alias) => {
    const text = clean(alias);
    const latin = isLatin(text);
    // 한글 이름은 띄어 써도 붙여 써도 찾게 빈칸을 뺀다.
    return { country, text: latin ? text : squeeze(text), latin };
  }),
);

function hitsIn(place: string): Hit[] {
  const spaced = clean(place);
  if (!spaced) return [];
  const packed = squeeze(spaced);
  const padded = ` ${spaced} `;
  const hits: Hit[] = [];

  for (const needle of needles) {
    if (needle.latin) {
      // 영문은 낱말 단위로만 찾는다("busan" 안의 "usa"를 미국으로 읽지 않게).
      const at = padded.indexOf(` ${needle.text} `);
      if (at < 0) continue;
      hits.push({
        country: needle.country,
        start: squeeze(padded.slice(0, at)).length,
        length: squeeze(needle.text).length,
      });
    } else {
      const at = packed.indexOf(needle.text);
      if (at >= 0) hits.push({ country: needle.country, start: at, length: needle.text.length });
    }
  }

  // 더 긴 이름 안에 들어 있는 짧은 이름은 버린다("인도네시아" 안의 "인도", "베니스" 안의 "니스").
  return hits.filter(
    (hit) =>
      !hits.some(
        (other) =>
          other !== hit &&
          other.length > hit.length &&
          other.start <= hit.start &&
          other.start + other.length >= hit.start + hit.length,
      ),
  );
}

/** 여행지에 적힌 나라를 적힌 순서대로 돌려준다. "프랑스 · 이탈리아" → 프랑스, 이탈리아 */
export function findCountries(place: string): Country[] {
  const hits = hitsIn(place).sort((a, b) => a.start - b.start || b.length - a.length);
  const found: Country[] = [];
  for (const hit of hits) {
    if (!found.includes(hit.country)) found.push(hit.country);
  }
  return found;
}

/** 여행지의 (첫) 나라. 못 알아보면 null */
export function guessCountry(place: string): Country | null {
  return findCountries(place)[0] ?? null;
}

/** 여행에 적어 둔 나라가 있으면 그것을, 없으면 여행지 이름으로 짐작한다. */
export function tripCountry(trip: { country?: string | null; place: string }): Country | null {
  return countryOf(trip.country) ?? guessCountry(trip.place);
}

function matches(country: Country, query: string): boolean {
  const packed = squeeze(query);
  if (country.code.toLowerCase() === packed) return true;
  return [country.name, ...country.aliases].some((alias) => {
    const text = clean(alias);
    // 영문은 낱말의 앞머리로만 찾는다("aud"로 "saudi arabia"가 나오지 않게).
    if (isLatin(query)) {
      return squeeze(text).startsWith(packed) || text.split(' ').some((w) => w.startsWith(packed));
    }
    return squeeze(text).includes(packed);
  });
}

/** 나라 고르기 화면의 찾기. 빈칸이면 모두 */
export function searchCountries(query: string): Country[] {
  const cleaned = clean(query);
  if (!cleaned) return countries;
  return countries.filter((country) => matches(country, cleaned));
}

/** 그 돈을 쓰는 나라 이름들. "일본", "프랑스, 독일, 이탈리아 …" */
export function currencyCountries(code: string): string {
  const names = countries.filter((country) => country.currency === code).map((x) => x.name);
  if (names.length <= 4) return names.join(', ');
  return `${names.slice(0, 4).join(', ')} 외 ${names.length - 4}곳`;
}

/** 통화 고르기 화면의 찾기. 돈 이름, 코드, 그 돈을 쓰는 나라나 도시 이름으로 찾는다. */
export function searchCurrencies(query: string): Currency[] {
  const cleaned = clean(query);
  if (!cleaned) return currencies;
  const packed = squeeze(cleaned);
  const fromCountries = new Set(
    countries.filter((country) => matches(country, cleaned)).map((country) => country.currency),
  );
  return currencies.filter(
    (currency) =>
      fromCountries.has(currency.code) ||
      currency.code.toLowerCase().includes(packed) ||
      squeeze(currency.name).includes(packed),
  );
}
