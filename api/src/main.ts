import { http } from './config/http'
import { createApp } from './http/app'
import { createServices } from './services'

const services = createServices({ uploadDir: http.UPLOAD_DIR })
const app = createApp(services, { webOrigin: http.WEB_ORIGIN, jwtSecret: http.JWT_SECRET })

app.listen(http.PORT, () => {
  console.log(`API rodando na porta ${http.PORT}`)
})
