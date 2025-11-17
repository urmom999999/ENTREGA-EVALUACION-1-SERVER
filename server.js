const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const http = require('http');

const app = express();
app.use(cors());
app.use(express.json());

// Crear servidor HTTP para Express y WebSocket
const server = http.createServer(app);

// WebSocket Server
const WebSocket = require('ws');
const wss = new WebSocket.Server({
  server: server,
});

// Almacenar conexiones WebSocket
const wsConnections = {
  android: new Map(), // key: clienteId, value: WebSocket
  admin: new Set()    // conexiones de administración
};

// Configuración WebSocket
wss.on('connection', function connection(ws, request) {
  console.log('Cliente conectado WebSocket');

  // Parsear URL para obtener parámetros
  const url = new URL(request.url, `http://${request.headers.host}`);
  const clientType = url.searchParams.get('type');
  const clientId = url.searchParams.get('clientId');

  console.log(`Tipo: ${clientType}, ID: ${clientId}`);

  if (clientType === 'android' && clientId) {
    // Cliente Android (PayActivity)
    wsConnections.android.set(clientId, ws);

    ws.on('close', () => {
      wsConnections.android.delete(clientId);
      console.log(`Android cliente ${clientId} desconectado`);
    });

  } else if (clientType === 'admin') {
    // Cliente de administración
    wsConnections.admin.add(ws);

    ws.on('close', () => {
      wsConnections.admin.delete(ws);
      console.log('Admin cliente desconectado');
    });
  }

  ws.on('message', function message(data) {
    try {
      const messageData = JSON.parse(data.toString());
      console.log('Mensaje WebSocket recibido:', messageData);

      // Manejar diferentes tipos de mensajes
      handleWebSocketMessage(ws, messageData, clientType, clientId);

    } catch (error) {
      console.error('Error procesando mensaje WebSocket:', error);
    }
  });

  ws.on('error', function error(err) {
    console.error('Error WebSocket:', err);
  });
});

// Función para manejar mensajes WebSocket
function handleWebSocketMessage(ws, data, clientType, clientId) {
  switch (data.type) {
    case 'DISMISS_OVERLAY':
      // Cuando admin envía dismiss, buscar el Android client correspondiente
      if (clientType === 'admin' && data.targetClientId) {
        const androidWs = wsConnections.android.get(data.targetClientId);
        if (androidWs && androidWs.readyState === WebSocket.OPEN) {
          // Enviar mensaje más explícito
          const dismissMessage = {
            type: 'DISMISS_OVERLAY',
            mesaId: data.mesaId,
            action: 'close_overlay',
            timestamp: new Date().toISOString(),
            message: 'Pedido servido - Puede volver al menú principal'
          };

          androidWs.send(JSON.stringify(dismissMessage));
          console.log(`✓ DISMISS_OVERLAY enviado a cliente: ${data.targetClientId}`);

          // Enviar confirmación al admin
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({
              type: 'CONFIRMATION',
              message: `Mensaje enviado a cliente ${data.targetClientId}`,
              timestamp: new Date().toISOString()
            }));
          }
        } else {
          console.log(`✗ Cliente Android ${data.targetClientId} no encontrado o desconectado`);
          // Notificar al admin que el cliente no está conectado
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({
              type: 'ERROR',
              message: `Cliente ${data.targetClientId} no conectado - No se pudo cerrar overlay`
            }));
          }
        }
      }
      break;

    case 'PING':
      // Para mantener la conexión activa
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'PONG', timestamp: new Date().toISOString() }));
      }
      break;

    default:
      console.log('Mensaje WebSocket no reconocido:', data);
  }
}

// Heartbeat para mantener conexiones activas
setInterval(() => {
  const message = JSON.stringify({
    type: 'PING',
    timestamp: new Date().toISOString()
  });

  // Limpiar conexiones Android muertas
  wsConnections.android.forEach((ws, clientId) => {
    if (ws.readyState !== WebSocket.OPEN) {
      wsConnections.android.delete(clientId);
    } else {
      ws.send(message);
    }
  });

  // Limpiar conexiones Admin muertas
  wsConnections.admin.forEach(ws => {
    if (ws.readyState !== WebSocket.OPEN) {
      wsConnections.admin.delete(ws);
    } else {
      ws.send(message);
    }
  });
}, 30000); // Cada 30 segundos

// Función auxiliar para enviar mensajes a clientes Android
function sendToAndroidClient(clientId, message) {
  const androidWs = wsConnections.android.get(clientId);
  if (androidWs && androidWs.readyState === WebSocket.OPEN) {
    androidWs.send(JSON.stringify(message));
    return true;
  }
  return false;
}

// Función auxiliar para broadcast a admins
function broadcastToAdmins(message) {
  let count = 0;
  wsConnections.admin.forEach(ws => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(message));
      count++;
    }
  });
  return count;
}

// Conexión a MongoDB (tu código existente)
mongoose.connect('mongodb+srv://alvarod_db_user:djB9u4FbJXd4wdLI@clusterrestaurante.eef3ovc.mongodb.net/restaurante?appName=ClusterRestaurante')
  .then(() => console.log('Conectado a MongoDB Atlas'))
  .catch(err => console.error('Error de conexión:', err));

// Esquemas y modelos (tu código existente)
const pedidoSchema = new mongoose.Schema({
  nombre: String,
  precio: Number
}, { collection: 'pedidos' });

const clienteSchema = new mongoose.Schema({
  numeroCliente: Number,
  pedidos: [{
    plato: { type: mongoose.Schema.Types.ObjectId, ref: 'Pedido' },
    cantidad: { type: Number, default: 1 },
    precio: Number,
    nombre: String
  }],
  totalPedidos: { type: Number, default: 0 },
  estado: {
    type: String,
    enum: ['pidiendo', 'esperando', 'servido'],
    default: 'pidiendo'
  },
  mesaId: { type: mongoose.Schema.Types.ObjectId, ref: 'Mesa' }
}, { collection: 'clientes' });

const mesaSchema = new mongoose.Schema({
  numero: Number,
  clientes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Cliente' }],
  estado: {
    type: String,
    enum: ['libre', 'ocupada', 'esperando-pedido', 'pedido-servido'],
    default: 'libre'
  }
}, { collection: 'mesas' });

const Mesa = mongoose.model('Mesa', mesaSchema);
const Pedido = mongoose.model('Pedido', pedidoSchema);
const Cliente = mongoose.model('Cliente', clienteSchema);

// ========== RUTAS EXISTENTES (modificadas para integrar WebSocket) ==========

// TODAS LAS MESAS
app.get('/mesas', async (req, res) => {
  try {
    const mesas = await Mesa.find().populate('clientes');
    res.json(mesas);
  } catch (error) {
    res.status(500).json({ error: 'Error mesas' });
  }
});
//MESA ID
app.get('/mesas/:id', async (req, res) => {
  try {
    const mesa = await Mesa.findById(req.params.id).populate('clientes');
    if (!mesa) {
      return res.status(404).json({ error: 'Mesa no encontrada' });
    }
    res.json(mesa);
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo mesa' });
  }
});

// TODOS LOS PEDIDOS
app.get('/pedidos', async (req, res) => {
  try {
    const pedidos = await Pedido.find();
    res.json(pedidos);
  } catch (error) {
    res.status(500).json({ error: 'Error pedidos' });
  }
});

// TODOS LOS CLIENTES
app.get('/clientes', async (req, res) => {
  try {
    const clientes = await Cliente.find().populate('mesaId').populate('pedidos.plato');
    res.json(clientes);
  } catch (error) {
    res.status(500).json({ error: 'Error clientes' });
  }
});

// CLIENTE EN ESPECIFICO PARA FACTURA
app.get('/clientes/:id', async (req, res) => {
  try {
    const cliente = await Cliente.findById(req.params.id).populate('pedidos.plato');

    if (!cliente) {
      return res.status(404).json({ error: 'Cliente no encontrado' });
    }

    const pedidosExpandidos = [];
    cliente.pedidos.forEach(pedido => {
      for (let i = 0; i < pedido.cantidad; i++) {
        pedidosExpandidos.push({
          _id: pedido._id,
          nombre: pedido.nombre || pedido.plato.nombre,
          precio: pedido.precio || pedido.plato.precio,
          plato: {
            _id: pedido.plato._id
          }
        });
      }
    });

    res.json({
      success: true,
      pedidos: pedidosExpandidos,
      total: cliente.totalPedidos,
      cliente: cliente
    });
  } catch (error) {
    console.error('Error al obtener cliente:', error);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});
// ACTUALIZAR CLIENTE COMPLETO (para compatibilidad con Java)
app.put('/clientes/:id', async (req, res) => {
    try {
        const { pedidos, totalPedidos } = req.body;
        const cliente = await Cliente.findById(req.params.id);

        if (!cliente) {
            return res.status(404).json({ error: 'Cliente no encontrado' });
        }

        // Actualizar solo los campos proporcionados
        if (pedidos !== undefined) cliente.pedidos = pedidos;
        if (totalPedidos !== undefined) cliente.totalPedidos = totalPedidos;

        await cliente.save();

        const clienteActualizado = await Cliente.findById(req.params.id).populate('pedidos.plato');
        res.json(clienteActualizado);

    } catch (error) {
        console.error('Error actualizando cliente:', error);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});

// CREACION DE NUEVO CLIENTE
app.post('/clientes', async (req, res) => {
  try {
    const { mesaId } = req.body;
    if (!mesaId) {
      return res.status(400).json({ error: 'mesaId es requerido' });
    }

    const mesa = await Mesa.findById(mesaId);
    if (!mesa) {
      return res.status(404).json({ error: 'Mesa no encontrada' });
    }

    if (mesa.clientes.length >= 4) {
      return res.status(400).json({ error: 'Mesa ocupada' });
    }

    const numeroCliente = mesa.clientes.length + 1;
    const nuevoCliente = new Cliente({
      numeroCliente,
      mesaId,
      pedidos: [],
      totalPedidos: 0,
      estado: 'pidiendo'
    });

    const clienteGuardado = await nuevoCliente.save();
    mesa.clientes.push(clienteGuardado._id);
    mesa.estado = 'ocupada';
    await mesa.save();

    const clientePopulado = await Cliente.findById(clienteGuardado._id).populate('mesaId');

    // Notificar a los admins sobre nuevo cliente
    broadcastToAdmins({
      type: 'NUEVO_CLIENTE',
      mesaId: mesaId,
      clienteId: clienteGuardado._id.toString(),
      numeroMesa: mesa.numero
    });

    res.json({
      success: true,
      cliente: clientePopulado,
      clienteId: clienteGuardado._id.toString(),
      mesa: mesa
    });
 mesa.estado = 'ocupada';
    await mesa.save();
  } catch (error) {
    console.error('Error al crear cliente:', error);
    res.status(500).json({ error: 'Error interno del servidor al crear cliente' });
  }
});

// AGREGAR PLATOS
app.post('/clientes/:id/pedidos', async (req, res) => {
  try {
    const { platoId, cantidad = 1 } = req.body;
    const plato = await Pedido.findById(platoId);
    const cliente = await Cliente.findById(req.params.id);

    if (!cliente) {
      return res.status(404).json({ error: 'Cliente no encontrado' });
    }
    if (!plato) {
      return res.status(404).json({ error: 'Plato no encontrado' });
    }

    const pedidoExistente = cliente.pedidos.find(p => p.plato.toString() === platoId);
    if (pedidoExistente) {
      pedidoExistente.cantidad += cantidad;
    } else {
      cliente.pedidos.push({
        plato: platoId,
        cantidad,
        precio: plato.precio,
        nombre: plato.nombre
      });
    }

    cliente.totalPedidos = cliente.pedidos.reduce((total, pedido) => {
      return total + (pedido.precio * pedido.cantidad);
    }, 0);

    await cliente.save();

    const clienteActualizado = await Cliente.findById(req.params.id).populate('pedidos.plato');

    // Notificar a los admins sobre nuevo pedido
    broadcastToAdmins({
      type: 'NUEVO_PEDIDO',
      clienteId: req.params.id,
      platoNombre: plato.nombre,
      cantidad: cantidad
    });

    res.json(clienteActualizado);

  } catch (error) {
    console.error('Error al añadir pedido:', error);
    res.status(500).json({ error: 'Error al añadir pedido al cliente' });
  }
});

// ELIMINAR PLATO
app.delete('/clientes/:clienteId/pedidos/:pedidoId', async (req, res) => {
  try {
    const cliente = await Cliente.findById(req.params.clienteId);
    if (!cliente) {
      return res.status(404).json({ error: 'Cliente no encontrado' });
    }

    cliente.pedidos = cliente.pedidos.filter(pedido => pedido._id.toString() !== req.params.pedidoId);
    cliente.totalPedidos = cliente.pedidos.reduce((total, pedido) => {
      return total + (pedido.precio * pedido.cantidad);
    }, 0);

    await cliente.save();
    const clienteActualizado = await Cliente.findById(req.params.clienteId).populate('pedidos.plato');
    res.json(clienteActualizado);
  } catch (error) {
    res.status(500).json({ error: 'Error eliminar pedido' });
  }
});

// ACTUALIZAR ESTADO CLIENTE (MODIFICADA PARA WEB SOCKET)
app.put('/clientes/:id/estado', async (req, res) => {
  try {
    const { estado } = req.body;
    const cliente = await Cliente.findByIdAndUpdate(
      req.params.id,
      { estado },
      { new: true }
    ).populate('pedidos.plato');
  if (cliente.mesaId) {
      const mesa = await Mesa.findById(cliente.mesaId);
      if (mesa) {
        // Verificar el estado de todos los clientes de la mesa
        const todosClientes = await Cliente.find({ mesaId: cliente.mesaId });

        if (estado === 'servido') {
          // Si TODOS los clientes están servidos, cambiar estado de la mesa
          const todosServidos = todosClientes.every(c => c.estado === 'servido');
          if (todosServidos) {
            mesa.estado = 'servido';
            await mesa.save();
            console.log(`Mesa ${mesa.numero} cambiada a estado: servido`);
          }
        } else if (estado === 'esperando') {
          // Si algún cliente cambia a esperando, la mesa también
          mesa.estado = 'esperando-pedido';
          await mesa.save();
          console.log(`Mesa ${mesa.numero} cambiada a estado: esperando-pedido`);
        }
      }
    }

    // Notificar al cliente Android si el estado es "servido"
    if (estado === 'servido') {
      const messageSent = sendToAndroidClient(req.params.id, {
        type: 'DISMISS_OVERLAY',
        estado: 'servido',
        timestamp: new Date().toISOString()
      });
      console.log(`Notificación servido enviada a cliente ${req.params.id}: ${messageSent}`);
    }

    // Notificar a los admins
    broadcastToAdmins({
      type: 'ESTADO_CAMBIADO',
      clienteId: req.params.id,
      nuevoEstado: estado
    });

    res.json(cliente);
  } catch (error) {
    res.status(500).json({ error: 'Error actualizar estado' });
  }
});


//LIMPIAR ARRAY PEDIDOS Y TOTAL
app.put('/clientes/:id/limpiar-pedidos', async (req, res) => {
   try {
     const cliente = await Cliente.findById(req.params.id);
     if (!cliente) {
       return res.status(404).json({ error: 'Cliente no encontrado' });
     }

     // Limpiar solo pedidos y total, mantener el estado
     cliente.pedidos = [];
     cliente.totalPedidos = 0;
     await cliente.save();

     console.log(`Pedidos limpiados para cliente: ${req.params.id}`);
     res.json({ success: true, message: 'Pedidos limpiados' });
   } catch (error) {
     console.error('Error limpiando pedidos:', error);
     res.status(500).json({ error: 'Error limpiando pedidos' });
   }
 });
//ACTUALIZAR ESTADO PARA COLOR   QUITAR?
app.put('/mesas/:id/estado', async (req, res) => {
  try {
    const { estado } = req.body;
    const mesa = await Mesa.findByIdAndUpdate(
      req.params.id,
      { estado },
      { new: true }
    ).populate('clientes');

    res.json(mesa);
  } catch (error) {
    res.status(500).json({ error: 'Error actualizar estado mesa' });
  }
});
// LIBERAR MESA (MODIFICADA PARA WEB SOCKET)
app.put('/mesas/:id/liberar', async (req, res) => {
  try {
    const mesa = await Mesa.findById(req.params.id);

    // Notificar a clientes Android antes de eliminarlos
    for (const clienteId of mesa.clientes) {
      sendToAndroidClient(clienteId.toString(), {
        type: 'MESA_LIBERADA',
        message: 'La mesa ha sido liberada'
      });
      await Cliente.findByIdAndDelete(clienteId);
    }

    mesa.clientes = [];
    mesa.estado = 'libre';
    await mesa.save();

    // Notificar a los admins
    broadcastToAdmins({
      type: 'MESA_LIBERADA',
      mesaId: req.params.id,
      numeroMesa: mesa.numero
    });

    const mesaActualizada = await Mesa.findById(req.params.id);
    res.json(mesaActualizada);
  } catch (error) {
    res.status(500).json({ error: 'Error liberar mesa' });
  }
});

// Ruta principal
app.get('/', (req, res) => {
  res.json({
    rutas: {
      mesas: '/mesas',
      pedidos: '/pedidos',
      clientes: '/clientes'
    },
    websocket: {
      android: `Conectar como: ws://localhost:8080?type=android&clientId=CLIENTE_ID`,
      admin: `Conectar como: ws://localhost:8080?type=admin`
    }
  });
});

// Iniciar servidor
const PORT = 5000;
server.listen(PORT, () => {
  console.log(`Servidor Express corriendo en http://localhost:${PORT}`);
  console.log(`Servidor WebSocket corriendo en ws://localhost:${PORT}`);
});

// Manejo de errores no capturados
process.on('unhandledRejection', (err) => {
  console.error('Error no manejado:', err);
});

process.on('uncaughtException', (err) => {
  console.error('Excepción no capturada:', err);
});