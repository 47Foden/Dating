export const landmarks = [
  { id: 'namsan', name: 'N서울타워', en: 'N SEOUL TOWER', district: '용산구', lat: 37.55117, lng: 126.98823, color: '#ef9d99', category: '전망' },
  { id: 'ddp', name: '동대문디자인플라자', en: 'DDP', district: '중구', lat: 37.56654, lng: 127.00913, color: '#9ba9e6', category: '문화' },
  { id: 'bukchon', name: '북촌한옥마을', en: 'BUKCHON HANOK VILLAGE', district: '종로구', lat: 37.58260, lng: 126.98333, color: '#dea98b', category: '역사' },
  { id: 'gwanghwamun', name: '광화문', en: 'GWANGHWAMUN', district: '종로구', lat: 37.57603, lng: 126.97691, color: '#c88e86', category: '역사' },
  { id: 'gyeongbokgung', name: '경복궁', en: 'GYEONGBOKGUNG', district: '종로구', lat: 37.57962, lng: 126.97704, color: '#ba9986', category: '역사' },
  { id: 'lotte-tower', name: '롯데월드타워', en: 'LOTTE WORLD TOWER', district: '송파구', lat: 37.51255, lng: 127.10254, color: '#a1adde', category: '전망' },
  { id: 'myeongdong', name: '명동성당', en: 'MYEONGDONG CATHEDRAL', district: '중구', lat: 37.56315, lng: 126.98692, color: '#e49492', category: '역사' },
  { id: 'cheonggyecheon', name: '청계천', en: 'CHEONGGYECHEON', district: '종로구 · 중구', lat: 37.56911, lng: 126.97867, color: '#75c4c4', category: '산책' },
  { id: 'lotte-world', name: '롯데월드', en: 'LOTTE WORLD', district: '송파구', lat: 37.51106, lng: 127.09807, color: '#caa1e4', category: '놀이' },
  { id: 'museum', name: '국립중앙박물관', en: 'NATIONAL MUSEUM OF KOREA', district: '용산구', lat: 37.52392, lng: 126.98044, color: '#d2a17f', category: '문화' },
  { id: 'stadium', name: '잠실야구장', en: 'JAMSIL BASEBALL STADIUM', district: '송파구', lat: 37.51213, lng: 127.07191, color: '#83bc9b', category: '스포츠' },
  { id: '63', name: '63빌딩', en: '63 BUILDING', district: '영등포구', lat: 37.51981, lng: 126.94010, color: '#e4be74', category: '전망' },
  { id: 'banpo', name: '반포대교', en: 'BANPO BRIDGE', district: '서초구 · 용산구', lat: 37.51487, lng: 126.99554, color: '#91bded', category: '산책' },
  { id: 'forest', name: '서울숲', en: 'SEOUL FOREST', district: '성동구', lat: 37.54439, lng: 127.03741, color: '#84bd9b', category: '산책' },
  { id: 'nodeul', name: '노들섬', en: 'NODEUL ISLAND', district: '용산구', lat: 37.51780, lng: 126.95834, color: '#78b9b3', category: '문화' },
];

export const landmarkById = new Map(landmarks.map(place => [place.id, place]));
