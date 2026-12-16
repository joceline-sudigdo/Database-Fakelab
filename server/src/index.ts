import 'dotenv/config'
import { createApp } from './app'

const PORT = Number(process.env.PORT || 8000)
const app = createApp()

app.listen(PORT, () => {
  console.log(`FAKELAB server running at http://localhost:${PORT}`)
  console.log(`Swagger docs at http://localhost:${PORT}/api/docs`)
})
