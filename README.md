# CHUNG HANJUN — Photography

[Liquid Glass UI](https://liquidglass.onemorethink.dev)(React · WebGL2)로 만든 사진 포트폴리오입니다.

## 사진 추가하기 (이전과 동일)

1. `photos/<id>/` 폴더에 사진(`.webp` 권장)을 올립니다.
2. `content/series.js`에 항목을 추가합니다. 형식은 이전 사이트와 그대로입니다.
   `show: false` 로 숨기고, 배열 순서가 곧 화면 순서입니다.

## 화면 구성과 글래스 사용처

| 화면 | 글래스 컴포넌트 | 역할 |
| --- | --- | --- |
| 상단 바 (모든 화면) | `GlassMenu`, `GlassButton` | Index 버튼이 시리즈 목록으로 자라나고, 현재 시리즈에 체크 표시. Instagram 버튼 |
| 홈 | `GlassButton` (clear) | 전체 화면 대표 사진 위 “View series” 버튼이 사진을 굴절 |
| 시리즈 | `GlassButton`, `GlassTabs` | “All series” 뒤로가기, Grid / Large 레이아웃 전환(렌즈가 이동) |
| 시리즈 끝 | `GlassButton` | 다음 시리즈 카드 |
| 사진 뷰어 | `GlassButtonGroup`, `GlassPopover`, `GlassToaster` | 하단 툴바(그리드 · 이전/번호/다음 · 공유), 촬영 정보(EXIF) 팝오버, 링크 복사 알림 |

키보드: 사진 뷰어에서 ← → 로 이동, Esc 로 그리드로 돌아갑니다. 모바일은 좌우 스와이프.

## 개발

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # dist/ 에 정적 사이트 생성 (photos/, content/ 포함)
```

`src/components/liquid-glass/` 는 shadcn CLI로 설치한 원본 파일입니다. 직접 수정하지 말고 props와 className으로만 꾸밉니다.

## 배포 (GitHub Pages)

이제 빌드가 필요하므로 GitHub Actions로 배포합니다 (`.github/workflows/deploy.yml`).
main 에 머지한 뒤 한 번만: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
