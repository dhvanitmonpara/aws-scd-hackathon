import 'dotenv/config'
import app from './app.js'

import { getAIProvider } from './ai-provider.js'

// Validate explicit provider configuration before accepting requests.
getAIProvider()
app.listen(Number(process.env.PORT) || 5000, '127.0.0.1', () =>
  console.log('Wellnest listening on port ' + (process.env.PORT || 5000)),
)
