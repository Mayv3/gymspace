import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import http from 'http';
import { Server } from 'socket.io';

import alumnosRoutes from './routes/alumnos.routes.js';
import pagosRoutes from './routes/pagos.routes.js';
import rolesRoutes from './routes/roles.routes.js';
import asistenciasRoutes from './routes/asistencias.routes.js';
import clasesDiariasRoutes from './routes/clasesDiarias.routes.js';
import cajaRoutes from './routes/caja.routes.js';
import planes from './routes/planes.routes.js';
import anotaciones from './routes/anotaciones.routes.js';
import clasesClubRoutes from './routes/clasesElClub.routes.js';
import turnosRoutes from './routes/turnos.routes.js';
import dashboardRoutes from './routes/dashboard.routes.js'
import egresosRoutes from './routes/egresos.routes.js';
import deudaRoutes from "./routes/deudas.routes.js"
import puntosRoutes from "./routes/puntos.routes.js";
import { emailsRouter } from './routes/emails.routes.js'
import rewindRoutes from './routes/rewind.routes.js';

import { getAlumnosFromSheet } from './services/googleSheets.js';
import { enviarRankingEmail, enviarRecordatoriosPorLotes } from './services/recordatorioEmail.js';
import { iniciarWhatsapp, triggerRecordatorios, simularRecordatorios, simularError, difusionWhatsapp, estadoWhatsapp, vincularWhatsapp, avisarANico } from './services/whatsappBaileysService.js';

dotenv.config();

const app = express();

// Loguea las requests que tardan más de LENTA_MS, o que el cliente abandona antes de recibir respuesta.
// Sirve para saber si las requests que el navegador ve "pending" llegan a la app y dónde se traban.
const LENTA_MS = 3000;
// Una request colgada que el cliente nunca cancela no dispara 'finish' ni 'close', y si después se
// redeploya no deja rastro. Este aviso la registra mientras sigue abierta (a los 10s y cada 30s).
const AVISO_PENDIENTE_MS = 10000;
const REPETIR_AVISO_MS = 30000;
app.use((req, res, next) => {
  const inicio = Date.now();
  let registrado = false;
  let aviso = setTimeout(function avisar() {
    console.warn(`⏳ Request sin responder tras ${Date.now() - inicio}ms: ${req.method} ${req.originalUrl}`);
    aviso = setTimeout(avisar, REPETIR_AVISO_MS);
    aviso.unref();
  }, AVISO_PENDIENTE_MS);
  aviso.unref();
  const registrar = (evento) => {
    if (registrado) return;
    registrado = true;
    clearTimeout(aviso);
    const ms = Date.now() - inicio;
    if (evento === 'abandonada') console.warn(`🐢 Request abandonada por el cliente tras ${ms}ms: ${req.method} ${req.originalUrl}`);
    else if (ms > LENTA_MS) console.warn(`🐢 Request lenta ${ms}ms (${res.statusCode}): ${req.method} ${req.originalUrl}`);
  };
  res.on('finish', () => registrar('terminada'));
  res.on('close', () => registrar(res.writableFinished ? 'terminada' : 'abandonada'));
  next();
});

// Va después del log: express.json() espera el cuerpo completo, y si se traba ahí también hay que verlo.
app.use(cors());
app.use(express.json());

app.use('/api/alumnos', alumnosRoutes);
app.use('/api/pagos', pagosRoutes);
app.use('/api/roles', rolesRoutes);
app.use('/api/asistencias', asistenciasRoutes);
app.use('/api/clases-diarias', clasesDiariasRoutes);
app.use('/api/caja', cajaRoutes);
app.use('/api/planes', planes);
app.use('/api/anotaciones', anotaciones);
app.use('/api/clases-el-club', clasesClubRoutes)
app.use('/api/turnos', turnosRoutes);
app.use('/api/dashboard', dashboardRoutes)
app.use('/api/egresos', egresosRoutes);
app.use('/api/deudas', deudaRoutes)
app.use("/api/puntos", puntosRoutes);
app.use('/api/emails', emailsRouter)
app.use('/api/rewind', rewindRoutes);

app.get('/ping', (req, res) => res.sendStatus(200));

app.post('/api/test-whatsapp-error', async (req, res) => {
  await simularError()
  return res.status(200).json({ message: 'Error simulado enviado' })
});

app.post('/api/simulate-whatsapp', async (req, res) => {
  try {
    const resultado = await simularRecordatorios()
    return res.status(200).json(resultado)
  } catch (err) {
    console.error('❌ Error en simulate-whatsapp:', err.message)
    return res.status(500).json({ error: err.message })
  }
});

app.post('/api/trigger-whatsapp', async (req, res) => {
  try {
    const resultado = await triggerRecordatorios()
    return res.status(200).json(resultado)
  } catch (err) {
    console.error('❌ Error en trigger-whatsapp:', err.message)
    return res.status(500).json({ error: err.message })
  }
});

app.post('/api/whatsapp/difusion', async (req, res) => {
  const { planes, mensaje, dryRun, sinDeduplicar } = req.body || {}
  if (!Array.isArray(planes) || planes.length === 0 || !String(mensaje || '').trim()) {
    return res.status(400).json({ error: 'Faltan "planes" y "mensaje"' })
  }
  try {
    const resultado = await difusionWhatsapp({ planes, mensaje, dryRun: Boolean(dryRun), sinDeduplicar: Boolean(sinDeduplicar) })
    return res.status(200).json(resultado)
  } catch (err) {
    console.error('❌ Error en difusion whatsapp:', err.message)
    return res.status(500).json({ error: err.message })
  }
});

app.get('/api/whatsapp/estado', (req, res) => {
  if (!whatsappHabilitado) return res.status(200).json({ estado: 'deshabilitado' })
  return res.status(200).json(estadoWhatsapp())
});

app.post('/api/whatsapp/vincular', async (req, res) => {
  if (!whatsappHabilitado) {
    return res.status(400).json({ error: 'WhatsApp está deshabilitado en este servidor' })
  }
  try {
    return res.status(200).json(await vincularWhatsapp())
  } catch (err) {
    console.error('❌ Error en vincular whatsapp:', err.message)
    return res.status(500).json({ error: err.message })
  }
});

app.post('/api/whatsapp/me-paso-algo', async (req, res) => {
  const { detalle, origen } = req.body || {}
  try {
    const resultado = await avisarANico({
      detalle: String(detalle || '').slice(0, 1000),
      origen: String(origen || '').slice(0, 100)
    })
    return res.status(200).json(resultado)
  } catch (err) {
    console.error('❌ Error en me-paso-algo:', err.message)
    return res.status(500).json({ error: 'No se pudo enviar el aviso' })
  }
});

app.post('/api/enviar-ranking', async (req, res) => {
  try {
    console.log('📊 Iniciando envío de ranking...');
    await enviarRankingEmail();
    return res.status(200).json({
      message: 'Ranking enviado correctamente',
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    console.error('❌ Error al enviar ranking:', err);
    return res.status(500).json({
      message: 'Error al enviar ranking',
      error: err.message
    });
  }
});

app.post('/api/trigger-recordatorios', async (req, res) => {
  try {
    const alumnos = await getAlumnosFromSheet();
    await enviarRecordatoriosPorLotes(alumnos, 20, 30000, { previewOnly: false })
    return res.status(200).send('Envío ejecutado');
  } catch (err) {
    console.error(err);
    return res.status(500).send('Error interno');
  }
});


const PORT = process.env.PORT || 3001;
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
  },
});

app.set('socketio', io);

io.on('connection', (socket) => {
  console.log('Nuevo cliente conectado:', socket.id);
  socket.on('disconnect', () => {
    console.log('Cliente desconectado:', socket.id);
  });
});

// WhatsApp solo se conecta en Render (que define RENDER=true). En local comparte la sesión
// con producción y las dos instancias se desconectan entre sí. WHATSAPP_ENABLED=true|false lo fuerza.
const whatsappHabilitado = process.env.WHATSAPP_ENABLED
  ? process.env.WHATSAPP_ENABLED === 'true'
  : Boolean(process.env.RENDER);

// Render free duerme el servicio tras ~15 min sin tráfico entrante. Pegarle a la URL pública
// (no a localhost) cuenta como tráfico y lo mantiene despierto. RENDER_EXTERNAL_URL lo define Render.
const KEEP_ALIVE_MS = 10 * 60 * 1000;
function iniciarKeepAlive() {
  const url = process.env.RENDER_EXTERNAL_URL;
  if (!url) return;
  setInterval(() => {
    fetch(`${url}/ping`, { signal: AbortSignal.timeout(30000) })
      .catch(err => console.error('⚠️ Keep-alive falló:', err.message));
  }, KEEP_ALIVE_MS);
}

server.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
  iniciarKeepAlive();
  if (whatsappHabilitado) {
    iniciarWhatsapp().catch(err => console.error('❌ Error iniciando WhatsApp:', err.message))
  } else {
    console.log('WhatsApp deshabilitado en este entorno');
  }
});
