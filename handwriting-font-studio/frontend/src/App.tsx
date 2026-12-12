import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from './components/AppLayout'
import { CollectionPage } from './pages/CollectionPage'
import { DashboardPage } from './pages/DashboardPage'
import { PlannedPage } from './pages/PlannedPage'

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="projects/:projectId">
            <Route index element={<Navigate to="collect" replace />} />
            <Route path="collect" element={<CollectionPage />} />
            <Route
              path="editor"
              element={
                <PlannedPage
                  title="글리프 편집"
                  phase="다음 단계(글리프 분리·편집)"
                  items={['글자별 원본 이미지와 분리된 글리프 비교', '잡티 제거·굵기·위치 보정', '개별 글자 다시 그리기']}
                />
              }
            />
            <Route
              path="preview"
              element={<PlannedPage title="폰트 미리보기" phase="폰트 생성 단계" items={['문장 입력', '만든 폰트로 미리보기', '글자 간격·크기 확인']} />}
            />
            <Route
              path="export"
              element={<PlannedPage title="내보내기" phase="폰트 생성 단계" items={['TTF / OTF 생성', '폰트 다운로드', '지원 문자와 누락 문자 확인']} />}
            />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
