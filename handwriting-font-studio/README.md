# My Handwriting Font Studio

손글씨를 모아 설치 가능한 TTF/OTF 폰트로 만드는 웹 애플리케이션입니다.
인쇄용 템플릿에 글씨를 쓰고, 스캔하거나 사진을 찍어 올리면 글자마다 원본 손글씨가 저장됩니다.

| 단계 | 상태 |
| --- | --- |
| Phase 1 — 프로젝트 구조, 실행 환경 | 완료 |
| Phase 2 — 문자 체계, PDF 템플릿, 스캔 업로드, 수집 현황 | 완료 |
| 다음 — 글리프 분리·정리, 편집기, 자모 조합, 폰트 생성(TTF/OTF), 미리보기, 내보내기 | 예정 |

## 구성

```
handwriting-font-studio/
├── backend/                      Python · FastAPI
│   ├── app/
│   │   ├── main.py               앱 생성, CORS, 라우터 등록
│   │   ├── config.py             경로·환경 변수
│   │   ├── schemas.py            API 요청/응답 모델
│   │   ├── routers/              health · charsets · templates · scans
│   │   ├── services/
│   │   │   ├── charsets.py       JSON 문자 데이터 → 글리프 목록 (glyphId·Unicode 규칙)
│   │   │   ├── hangul.py         한글 음절 조합/분해
│   │   │   ├── template_pdf.py   PDF 템플릿 + manifest 생성 (ReportLab)
│   │   │   └── scan.py           스캔 정렬·QR 판독·칸 자르기 (OpenCV)
│   │   ├── data/
│   │   │   ├── hangul-jamo.json      초성 19 · 중성 21 · 종성 27
│   │   │   ├── hangul-layout.json    위치별 형태(크기·자리·예시 음절)
│   │   │   └── charsets/*.json       문자 묶음 16개
│   │   └── assets/fonts/         템플릿 라벨용 나눔고딕 (SIL OFL)
│   ├── tests/                    pytest
│   ├── requirements.txt
│   └── requirements-dev.txt
└── frontend/                     React · TypeScript · Vite · Tailwind CSS
    └── src/
        ├── api/client.ts         백엔드 호출 (모든 HTTP는 여기서만)
        ├── types/                catalog(서버 데이터) · project(저장 데이터)
        ├── lib/                  db(IndexedDB) · project(프로젝트 로직) · files
        ├── hooks/                useCatalog · useProject · useImageUrl · useAsync
        ├── components/           ui · CharsetPicker · GlyphGrid · TemplatePanel · ScanUploader …
        └── pages/                Dashboard · Collection · (Editor · Preview · Export: 다음 단계)
```

백엔드는 상태를 저장하지 않습니다. 프로젝트, 템플릿 manifest, 글자 이미지는 모두 브라우저 IndexedDB에 저장되고,
스캔을 올릴 때 프론트엔드가 manifest를 함께 보냅니다.

## 설치와 실행

필요: Python 3.11 이상, Node.js 20 이상.

### 백엔드

```bash
cd handwriting-font-studio/backend
python3 -m venv .venv
source .venv/bin/activate            # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt  # 실행만 할 때는 requirements.txt
uvicorn app.main:app --reload --port 8000
```

API 문서: http://127.0.0.1:8000/docs

### 프론트엔드 (다른 터미널)

```bash
cd handwriting-font-studio/frontend
npm install
npm run dev
```

http://localhost:5173 을 엽니다. 개발 서버가 `/api` 요청을 `http://127.0.0.1:8000`으로 넘깁니다.
백엔드 주소가 다르면 `HFS_API_URL=http://host:port npm run dev`.
빌드한 정적 파일을 다른 곳에서 서비스한다면 `VITE_API_BASE=https://api.example.com npm run build`로 API 주소를 넣고,
백엔드의 `HFS_CORS_ORIGINS`에 그 사이트 주소를 추가하세요.

### 테스트

```bash
cd backend && .venv/bin/python -m pytest -q     # 문자 데이터, PDF, 스캔, API
cd frontend && npm test                          # IndexedDB 저장, 수집 통계, 내보내기/불러오기
cd frontend && npm run build                     # 타입 검사 + 프로덕션 빌드
```

## 사용 흐름

1. **대시보드**에서 새 프로젝트를 만듭니다 (기존 프로젝트 파일 `.hfs.json` 불러오기도 가능).
2. **문자 수집**에서 문자 범위를 고르고 **PDF 템플릿 생성** → 인쇄합니다.
3. 검은 펜으로 칸마다 한 글자씩 씁니다. 위치별 자모는 칸 안의 파란 점선 영역에, 예시 음절 속 크기로 씁니다.
4. 쪽 전체(네 모서리 검은 사각형과 QR 코드 포함)를 스캔하거나 촬영해 **스캔 이미지 올리기**로 올립니다.
   비뚤어지거나 거꾸로 찍힌 사진도 바로잡습니다. QR을 못 읽으면 템플릿과 쪽을 직접 고를 수 있습니다.
5. 글씨가 있는 칸은 `collected`가 되고 원본 이미지가 저장됩니다. 빈 칸은 `pending`으로 남습니다.

## 문자 체계

모든 문자는 `backend/app/data`의 JSON에서 옵니다. 코드에는 문자 목록이 없습니다.

| 묶음 | 수 | 기본 선택 |
| --- | ---: | :---: |
| 한글 초성 / 중성 / 종성 기본형 | 19 / 21 / 27 | ✓ |
| 초성 위치별 형태 (세로·가로·복합 모음 × 받침 유무) | 114 | ✓ |
| 중성 위치별 형태 (받침 유무) | 42 | ✓ |
| 종성 위치별 형태 (앞 모음 세로·가로·복합) | 81 | ✓ |
| 자주 쓰는 한글 음절 | 165 | ✓ |
| 한글 음절 확장 | 479 | |
| KS X 1001 완성형 나머지 (세 음절 묶음 합계 = 2,350자) | 1,706 | |
| 영어 대문자 / 소문자 | 26 / 26 | ✓ |
| 숫자 | 10 | ✓ |
| ASCII 기호 (0x21–0x7E 중 영숫자 제외) | 32 | ✓ |
| 한글 문장부호 | 22 | ✓ |
| 수학 기호 / 통화 기호 | 16 / 5 | |

한글 11,172자를 모두 쓰지 않고, 자모 기본형과 위치별 형태, 그리고 자주 쓰는 음절을 직접 씁니다.
직접 쓴 음절은 `glyphs`에, 자모 조합으로 만들 음절은 `composedGlyphs`에 따로 저장합니다(조합은 다음 단계).

### 식별 번호와 Unicode

- `glyphId` = 묶음 접두어 + Unicode 16진수 (+ 위치별 형태 번호): `LAT-0041`, `SYL-AC00`, `CHO-1100`, `CHO-1100-V3`.
  템플릿 칸에 그대로 인쇄되고, 스캔한 칸이 이 ID로 돌아옵니다. 모든 묶음에서 유일합니다.
- `unicode`: 글리프가 나타내는 코드 포인트. 자모는 첫가끝 조합형(U+1100 블록)이며, 화면과 템플릿에는 호환 자모(ㄱ)를 보여 줍니다.
- 위치별 형태는 Unicode에 별도 코드 포인트가 없으므로 자모의 코드 포인트를 공유하고 `encoded: false`, `variant: "V3"`,
  `glyphName: "uni1100.v3"`을 가집니다. `encoded: true`인 글리프끼리는 코드 포인트가 겹치지 않습니다.

## API

| 메서드 | 경로 | 설명 |
| --- | --- | --- |
| GET | `/api/health` | 상태 |
| GET | `/api/charsets` | 문자 묶음 목록과 수 |
| GET | `/api/charsets/{id}` | 묶음 하나의 글리프 |
| GET | `/api/charsets/glyphs?ids=a,b` | 여러 묶음의 글리프 (카탈로그 순서) |
| POST | `/api/templates` | `{charsetIds, projectName}` → `{templateId, fileName, manifest, pdfBase64}` |
| POST | `/api/scans` | multipart `file`, `manifests`(JSON 배열), 선택 `templateId`·`page` → 칸별 PNG와 잉크 비율 |

오류는 `{"detail": {"code": "...", "message": "..."}}` 형식입니다.

## 템플릿

A4 세로, 쪽당 6×7 = 최대 42자, 쓰기 칸 24×24mm. 각 칸에는 식별 번호, `U+` 코드, 쓸 글자(위치별 형태는 예시 음절),
쓰기 칸, 칸 모서리 정렬 표시, 칸 구분선이 있습니다. 쪽마다 네 모서리 기준 사각형과 QR 코드(`HFS1|템플릿ID|쪽|전체쪽`)가 있습니다.
안내선은 연한 파란색이라 이후 단계에서 색으로 걸러낼 수 있습니다.
