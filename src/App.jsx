import { Route, Routes } from 'react-router-dom'
import Home from './pages/Home'
import Host from './pages/Host'
import Tv from './pages/Tv'
import Ask from './pages/Ask'
import LinkTest from './pages/LinkTest'
import Report from './pages/Report'
import DevPlayer from './pages/DevPlayer'
import DevUi from './pages/DevUi'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/host/:sid" element={<Host />} />
      <Route path="/tv/:sid" element={<Tv />} />
      <Route path="/q/:sid" element={<Ask />} />
      <Route path="/link/:sid" element={<LinkTest />} />
      <Route path="/report/:sid" element={<Report />} />
      {import.meta.env.DEV && <Route path="/dev/player" element={<DevPlayer />} />}
      {import.meta.env.DEV && <Route path="/dev/ui" element={<DevUi />} />}
      <Route path="*" element={<Home />} />
    </Routes>
  )
}
