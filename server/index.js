import 'dotenv/config'
import app from './app.js'
import { getAIProvider } from './ai-provider.js'
import { db } from './db.js'

getAIProvider()
const port = Number(process.env.PORT || 5000)
const server = app.listen(port, '127.0.0.1', () =>
  console.log('Wellnest listening on port ' + server.address().port),
)

// Node watch mode sends SIGTERM when a module changes. Let active chat
// requests finish their transaction and HTTP response before the restart.
process.once('SIGTERM', () => {
  server.close(() => {
    db.close()
    process.exit(0)
  })
  console.log('Wellnest is finishing active requests before shutdown.')
})
