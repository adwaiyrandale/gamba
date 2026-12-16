import { BrowserRouter, Routes, Route, useParams, useSearchParams } from 'react-router-dom'
import Home from './screens/Home'
import Lobby from './screens/Lobby'
import PlayerTable from './screens/PlayerTable'
import HostTable from './screens/HostTable'
import Settlement from './screens/Settlement'

function RoomRouter() {
  const [params] = useSearchParams()
  const isHost = params.get('host') === 'true'
  const { code } = useParams<{ code: string }>()

  // Recover host token from localStorage
  const storedToken = code ? localStorage.getItem(`host_${code}`) : null
  const effectivelyHost = isHost || !!storedToken

  // Show lobby if room status is waiting, else table
  // We check via a simple heuristic: if no room in store yet, show lobby until WS delivers state
  return effectivelyHost ? <HostTable /> : <PlayerTable />
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/room/:code/lobby" element={<Lobby />} />
        <Route path="/room/:code/settle" element={<Settlement />} />
        <Route path="/room/:code" element={<RoomRouter />} />
      </Routes>
    </BrowserRouter>
  )
}
