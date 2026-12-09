import { Route, Routes } from 'react-router-dom'
import Home from './pages/Home'
import Host from './pages/Host'
import Tv from './pages/Tv'
import Ask from './pages/Ask'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/host/:sid" element={<Host />} />
      <Route path="/tv/:sid" element={<Tv />} />
      <Route path="/q/:sid" element={<Ask />} />
      <Route path="*" element={<Home />} />
    </Routes>
  )
}
