# 우리의 서울

서울의 랜드마크를 날짜와 함께 기록하고, 둘이 다녀온 곳을 회전하는 3D ASCII 영상으로 저장하는 데이트 아카이브입니다.

## 실행

Node.js 22 이상에서 실행합니다.

```sh
npm ci
npm start
```

[http://localhost:3000](http://localhost:3000)을 열고 지도에서 랜드마크를 눌러 방문 날짜를 정하고 **방문 기록하기**를 누르면 방문 완료 스탬프가 표시됩니다. 같은 장소를 여러 날에 기록할 수 있고, 타임라인의 화살표로 같은 날짜 안의 방문 순서를 바꿀 수 있습니다. 각 행의 ×로 해당 날짜의 방문 기록을 지울 수 있습니다. 기록은 현재 브라우저의 저장 공간에 남습니다.

**타임라인 영상 제작하기**에서 오래된 날짜부터 코스를 1080×1920 무음 영상으로 제작합니다. 장소당 6초입니다. 고정된 위치에서 같은 날짜의 첫 장소에만 ASCII 날짜가 왼쪽부터 한 칸씩 그려집니다. 날짜가 사라진 뒤 어두운 밤하늘 아래 눈 내리는 산타 마을 위에서 회전하는 ASCII 랜드마크가 위에서 아래로 나타납니다. 랜드마크가 완성되면 영문 이름이 필기체 ASCII로 가운데부터 펼쳐집니다. 영상을 끝까지 미리 보면 기기에서 인코딩한 MP4 또는 WebM을 다운로드할 수 있습니다.

## 지도와 이미지

실제 도로·공원·수계는 [OpenStreetMap](https://www.openstreetmap.org/copyright) 기여자 데이터입니다. [서울 지도 데이터 스냅샷](https://github.com/karczael/bapjangsa-map-data/tree/fbb2b3c9564dc3699ed703106e9a6d60edf4f0df)에서 필요한 피처를 추려 좌표를 단순화했습니다. [정리된 좌표 데이터](public/assets/seoul-map.json)는 [ODbL 1.0](public/assets/ODbL-1.0.txt)으로 배포됩니다. 지도에 표시되는 점선은 선택한 날의 방문 순서입니다. 랜드마크 이미지는 사진 대신 직접 그린 3D 일러스트입니다.

`npm test`에서 날짜 정렬, 중복 방지, 같은 날짜의 순서 변경과 영상 전환 시점을 검증합니다. 이전 버전에서 남은 2026년 12월 9~11일 임시 기록은 처음 접속할 때 한 번만 정리합니다.

영상의 영문 필기체는 [Dancing Script](https://github.com/google/fonts/tree/d09e8d5f6625799e52fd953a339dac3b3f18683b/ofl/dancingscript) 글꼴을 [SIL Open Font License](public/assets/DancingScript-OFL.txt)로 사용합니다.

## Vercel 배포

Vercel의 **Add New → Project**에서 GitHub 저장소 `47Foden/Dating`을 가져옵니다. 저장소 루트의 `vercel.json`이 빌드 명령과 출력 폴더를 설정합니다. 앱은 브라우저에서 기록을 저장하고 영상을 제작하므로 배포 환경 변수는 필요하지 않습니다.

```sh
npm ci
npm run build
```

정적 배포 파일은 `dist/`에 생성됩니다. 로컬에서 확인하려면 `python -m http.server 3012 --bind 127.0.0.1 --directory dist`를 실행합니다.
