# 우리의 서울

서울에서 함께한 데이트를 지도에 기록하고, 둘만의 **3D ASCII 연말 영상**으로 만들어 보세요.

[우리의 서울 체험하기](https://dating-lyart-five.vercel.app/)

![서울 지도에서 랜드마크의 방문 날짜와 방문 완료 스탬프를 확인하는 화면](docs/images/seoul-map.webp)

## 만든 이야기

최근 인스타그램에서 글자 하나하나가 모여 입체적인 크리스마스 트리가 되는 영상을 자주 봤어요. 그걸 보다가 연말을 보내는 커플들이 올해 함께 걸었던 서울도 그런 영상으로 다시 볼 수 있으면 좋겠다고 생각했습니다.

실제 서울 지도에서 다녀온 장소와 날짜를 기록하면, 남산타워와 DDP 같은 랜드마크가 눈 내리는 마을 위에서 ASCII 문자로 하나씩 만들어져요. 둘이 나눈 시간을 짧은 영상으로 간직할 수 있게 만들었습니다.

## 서울 데이트 타임라인

1. **방문 기록하기** — 지도에서 15개 랜드마크 중 다녀온 곳을 누르고 날짜를 정하면 **방문 완료** 스탬프가 찍힙니다.
2. **데이트 순서 정리하기** — 같은 장소도 여러 날에 기록할 수 있습니다. 타임라인에서 화살표로 같은 날의 방문 순서를 바꾸고, **×**로 해당 기록을 지울 수 있습니다.
3. **영상 만들기** — 오래된 날짜부터 장소당 6초씩 재생되는 1080×1920 영상을 만듭니다. 같은 날의 첫 장면에만 날짜가 표시됩니다. 날짜가 사라지면 눈 내리는 산타 마을 위로 랜드마크가 그려지고, 영문 이름이 필기체 ASCII로 가운데부터 펼쳐집니다. 미리보기를 끝까지 재생하면 MP4 또는 WebM으로 저장할 수 있습니다.

| 광화문 | N서울타워 |
| --- | --- |
| <img src="docs/images/gwanghwamun-ascii.webp" alt="산타 마을 위에서 회전하는 광화문과 영문 필기체 ASCII" width="300"> | <img src="docs/images/n-seoul-tower-ascii.webp" alt="눈 내리는 밤의 N서울타워와 영문 필기체 ASCII" width="300"> |

## 배경음악

영상 제작 전에 타임라인 아래 **배경음악 추가**를 열고 사용 가능한 음원 파일을 선택하세요. 예를 들어 Wham!의 **Last Christmas** 파일을 선택하고, 곡의 특정 부분부터 넣으려면 **음원 시작 위치 (초)**를 지정합니다. 음원은 미리보기와 다운로드 파일에 함께 들어가며, 선택한 파일을 서버로 전송하지 않습니다. 음원을 선택하지 않으면 무음 영상이 만들어집니다. 실제 곡 파일은 앱에 포함되어 있지 않습니다.

## 로컬 실행

Node.js 22 이상이 필요합니다.

```sh
npm ci
npm start
```

[http://localhost:3000](http://localhost:3000)을 여세요. 방문 기록은 사용하는 브라우저에 남고 영상도 브라우저에서 제작합니다. API 키나 환경 변수가 필요 없습니다.

`npm test`에서 날짜 정렬, 중복 방지, 같은 날짜의 순서 변경과 영상 전환 시점을 검증합니다. 이전 버전에서 남은 2026년 12월 9~11일 임시 기록은 처음 접속할 때 한 번만 정리합니다.

## Vercel 배포

Vercel의 **Add New → Project**에서 GitHub 저장소 `47Foden/Dating`을 가져옵니다. 저장소 루트의 `vercel.json`이 빌드 명령과 출력 폴더를 설정합니다.

```sh
npm ci
npm run build
```

정적 배포 파일은 `dist/`에 생성됩니다. 로컬에서 확인하려면 `python -m http.server 3012 --bind 127.0.0.1 --directory dist`를 실행합니다.

## 지도와 이미지 출처

실제 도로·공원·수계는 [OpenStreetMap](https://www.openstreetmap.org/copyright) 기여자 데이터입니다. [서울 지도 데이터 스냅샷](https://github.com/karczael/bapjangsa-map-data/tree/fbb2b3c9564dc3699ed703106e9a6d60edf4f0df)에서 필요한 피처를 추려 좌표를 단순화했습니다. [정리된 좌표 데이터](public/assets/seoul-map.json)는 [ODbL 1.0](public/assets/ODbL-1.0.txt)으로 배포됩니다. 지도에 표시되는 점선은 선택한 날의 방문 순서입니다.

랜드마크는 직접 만든 3D 일러스트입니다. 위 이미지는 앱의 지도와 ASCII 영상 장면을 캡처한 것입니다. 영상의 영문 필기체는 [Dancing Script](https://github.com/google/fonts/tree/d09e8d5f6625799e52fd953a339dac3b3f18683b/ofl/dancingscript) 글꼴을 [SIL Open Font License](public/assets/DancingScript-OFL.txt)로 사용합니다.
