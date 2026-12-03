# Dating
제1회 선봄 AI박람회 - 데이팅 앱

서울 출발지와 데이트할 동네, 예상 시간을 선택하면 코스를 추천한다. 서울을 1인칭 Google 거리뷰로 둘러보고 우측 상단 미니맵에서 위치를 확인할 수 있다. 거리뷰는 주변 촬영 위치의 이미지이며, 촬영 범위 밖에서는 현재 좌표의 위성 지도를 표시한다. **위성 보기**를 켜면 공원이나 거리의 전체 배치를 계속 볼 수 있다.

## 실행

Node.js 22 이상이 필요하다. Google Cloud에서 결제를 연결하고 **Maps JavaScript API**, **Places API (New)**, **Routes API**를 활성화한다. HTTP 리퍼러와 위 API로 제한한 브라우저용 키를 발급한다. 로컬 리퍼러는 `http://localhost:3000/*`를 사용한다.

```powershell
Copy-Item .env.example .env
# .env에 GOOGLE_MAPS_BROWSER_KEY 입력
# AI 추천을 사용하려면 OPENAI_API_KEY도 입력
npm start
```

[localhost:3000](http://localhost:3000)을 연다. 별도 패키지 설치는 필요 없다.

## 체험

1. 서울 출발지, 방문할 동네, 출발 시각과 예상 총 시간을 고른다. 메뉴와 분위기는 선택사항이다.
2. 2시간에는 활동과 식사를 중심으로, 3~6시간에는 카페, 산책 또는 전시 등 추가 장소를 검색한다. 이동과 체류 시간을 함께 계산하며, 먼 출발지는 버스나 지하철 경로를 먼저 연결한다. 선택한 시간에 최소 체류까지 담을 수 없으면 코스 아래에 초과 안내가 표시된다.
3. 비가 예상되면 실내 활동을 우선 검색한다. OpenAI 키가 있으면 메뉴·분위기와 예보를 바탕으로 한 활동 추천을 사용할 수 있다.
4. **코스 재생**으로 추천 경로를 따르거나 **직접 걷기**에서 ↑/↓ (W/S)로 바라보는 방향의 연결된 촬영 지점으로 이동한다. ←/→ (A/D)로 시선을 돌려 갈림길을 선택할 수 있다. 촬영 범위 밖의 위성 보기에서는 방향키로 지도 위 위치를 탐색한다. **코스 복귀 · 재생**을 누르면 현재 구간의 가까운 지점부터 코스를 이어간다. 근처 추천 장소나 관광 명소에는 **장소 정보** 버튼이 나타난다.
5. 지하철역 75m 이내에서 **입장** 버튼이나 직접 걷기 중 E 키를 누르고 목적지를 입력하면, Google 경로를 조회해 이동 화면을 표시한 뒤 목적지의 거리뷰나 위성 지도를 표시한다.

Google에서 도보 경로를 제공하지 않으면 OpenStreetMap 기반 FOSSGIS 도보 경로를 사용한다. 공개 도보 서버는 가벼운 시연용이며 운영 배포에는 별도 라우팅 인프라가 필요하다. 날씨 효과는 선택한 동네의 시간대별 예보를 사용한다.

- [Google Maps JavaScript 문서](https://developers.google.com/maps/documentation/javascript)
- [Open-Meteo 예보 문서](https://open-meteo.com/en/docs)
- [FOSSGIS 경로 서버 사용 정책](https://routing.openstreetmap.de/about.html)

OpenAI API 키는 [OpenAI Platform](https://platform.openai.com/api-keys)에서 발급한다. 서버는 AI 요청에 메뉴·분위기 선택값과 강수 여부만 전달한다. 서버는 기본적으로 로컬 주소에 연결된다. 공개 배포 시 AI 엔드포인트에 인증과 요청 제한을 적용한다.
