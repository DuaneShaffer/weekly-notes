import { createHashRouter, Outlet, RouterProvider, ScrollRestoration } from 'react-router-dom'
import { ToastProvider } from './components/Toast'
import { UpdateBanner } from './components/UpdateBanner'
import { HomePage } from './pages/HomePage'
import { EditProjectPage, NewProjectPage } from './pages/ProjectFormPage'
import { ProjectPage } from './pages/ProjectPage'
import { QuestionsEditorPage } from './pages/QuestionsEditorPage'
import { ImportPage } from './pages/ImportPage'
import { SessionPage } from './pages/SessionPage'
import { SessionQuestionPage } from './pages/SessionQuestionPage'
import { QuestionPage } from './pages/QuestionPage'
import { SettingsPage } from './pages/SettingsPage'
import { NotFound } from './components/States'

function Root() {
  return (
    <ToastProvider>
      <Outlet />
      <ScrollRestoration />
      <UpdateBanner />
    </ToastProvider>
  )
}

const router = createHashRouter([
  {
    element: <Root />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/projects/new', element: <NewProjectPage /> },
      { path: '/projects/:projectId', element: <ProjectPage /> },
      { path: '/projects/:projectId/edit', element: <EditProjectPage /> },
      { path: '/projects/:projectId/questions', element: <QuestionsEditorPage /> },
      { path: '/projects/:projectId/import', element: <ImportPage /> },
      { path: '/sessions/:sessionId', element: <SessionPage /> },
      { path: '/sessions/:sessionId/q/:questionId', element: <SessionQuestionPage /> },
      { path: '/questions/:questionId', element: <QuestionPage /> },
      { path: '/settings', element: <SettingsPage /> },
      { path: '*', element: <NotFound what="Page" /> },
    ],
  },
])

export function App() {
  return <RouterProvider router={router} />
}
