# 크리스마스 데이트 ASCII 릴스

20초, 1080×1920, 30fps. 코드 에디터에는 렌더러에서 읽은 실제 파이썬 소스가 표시됩니다. 기본 MP4는 무음입니다.

## 로컬 미리보기

저장소 루트에서 아래 명령을 실행하고 [http://localhost:3001](http://localhost:3001)을 여세요. 저장소에 포함된 MP4를 재생하므로 렌더러나 FFmpeg를 설치하지 않아도 됩니다.

```sh
python -m http.server 3001 --bind 127.0.0.1 --directory christmas
```

## 다시 렌더링

Python 3.10 이상, FFmpeg, DejaVu Sans Mono와 Noto Sans CJK KR 글꼴이 필요합니다. Debian/Ubuntu 패키지 이름은 `ffmpeg`, `fonts-dejavu-core`, `fonts-noto-cjk`입니다. 다른 위치에 글꼴을 설치했다면 `--mono-font`와 `--korean-font`로 경로를 지정할 수 있습니다.

```sh
python -m pip install -r christmas/requirements.txt
python christmas/christmas_tree.py
python christmas/christmas_tree.py --frame 15.6 --output /tmp/christmas-preview.png
```

## 배경음악

사용 권한이 있는 음원 파일을 지정하면 시작 위치에서 20초 분량을 자르고 짧은 페이드와 함께 AAC로 삽입합니다. 음원은 저장소에 포함되어 있지 않습니다.

```sh
python christmas/christmas_tree.py --music "/path/to/Last Christmas.mp3" --music-start 42 --output christmas/with-music.mp4
```

위 시작 시간은 예시입니다. 인스타그램 앱에서 곡을 붙이려면 무음 MP4를 올린 뒤 릴스 음악 라이브러리에서 Wham!의 **Last Christmas**를 검색하세요. 곡 표시 여부는 지역과 계정 유형에 따라 달라질 수 있습니다.
