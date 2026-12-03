# Dating
제1회 선봄 AI박람회 - 데이팅 앱

서울 출발지와 데이트 취향을 입력하면 활동 장소와 식당을 검색하고 Google 3D 지도에 코스를 표시한다.

## 실행

Node.js 22 이상과 WebGL이 가능한 브라우저가 필요하다. Google Cloud에서 결제를 연결하고 **Maps JavaScript API**, **Places API (New)**, **Routes API**를 활성화한다. HTTP 리퍼러와 위 API로 제한한 브라우저용 키를 발급한다. 로컬 리퍼러는 `http://localhost:3000/*`를 사용한다.

```powershell
Copy-Item .env.example .env
# .env에 GOOGLE_MAPS_BROWSER_KEY 입력
# AI 추천을 사용하려면 OPENAI_API_KEY도 입력
npm start
```

[localhost:3000](http://localhost:3000)을 연다. 별도 패키지 설치는 필요 없다.

## 체험

1. 서울 출발지와 출발 시각을 지정한다. 메뉴와 분위기는 선택사항이다.
2. Open-Meteo 시간대별 예보에서 강수가 예상되면 실내 활동을 우선 검색한다. OpenAI 키가 있으면 GPT-5.4 mini가 분위기·메뉴 취향과 예보를 바탕으로 활동 유형을 고른다. Google Places로 실제 인근 장소를 찾고 두 구간의 도보 경로를 생성한다. 키가 비어 있거나 AI 호출이 실패하면 기본 추천으로 진행한다.
3. **코스 재생**으로 두 캐릭터가 함께 이동한다. **직접 걷기**에서 조작할 캐릭터를 고르고 ↑/↓, W/S, 화면 버튼으로 경로를 따라 이동한다. 도착 카드에는 제공되는 사진, 예상 체류 시간, 메뉴 확인 링크가 표시된다. 개별 메뉴와 가격은 연결된 장소 페이지에서 확인한다.
4. 같은 코스에서 처음으로 지하철역 75m 이내에 들어가면 탑승 여부를 묻는다. 목적지 입력 후 Google이 지하철 경로를 반환하면 두 캐릭터가 새 목적지까지 이동한다.

Google에서 도보 경로를 제공하지 않으면 OpenStreetMap 기반 FOSSGIS 도보 경로를 사용한다. 공개 도보 서버는 가벼운 시연용이며 운영 배포에는 별도 라우팅 인프라가 필요하다. 날씨 효과는 첫 출발지의 시간대별 예보를 사용한다.

- [Google Maps JavaScript 문서](https://developers.google.com/maps/documentation/javascript)
- [Open-Meteo 예보 문서](https://open-meteo.com/en/docs)
- [FOSSGIS 경로 서버 사용 정책](https://routing.openstreetmap.de/about.html)

OpenAI API 키는 [OpenAI Platform](https://platform.openai.com/api-keys)에서 발급한다. 서버는 AI 요청에 메뉴·분위기 선택값과 강수 여부만 전달한다. 서버는 기본적으로 로컬 주소에 연결된다. 공개 배포 시 AI 엔드포인트에 인증과 요청 제한을 적용한다.
