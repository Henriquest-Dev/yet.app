import { createBrowserRouter } from 'react-router'
import { ROUTES } from './routes'
import { Broken, Private, Shell } from './Shell'

export const routes = [
  {
    element: <Shell />,
    errorElement: <Broken />,
    children: ROUTES.map((r) => ({ path: r.path, element: r.open ? r.page : <Private>{r.page}</Private> })),
  },
]
export const makeRouter = () => createBrowserRouter(routes, { basename: import.meta.env.BASE_URL })
