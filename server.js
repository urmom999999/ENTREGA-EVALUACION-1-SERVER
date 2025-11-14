const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

//PONER LOS catch (error) CORRECTAMENTE


//CORRECTA
mongoose.connect('mongodb+srv://alvarod_db_user:djB9u4FbJXd4wdLI@clusterrestaurante.eef3ovc.mongodb.net/restaurante?appName=ClusterRestaurante')
  .then(() => console.log('Conectado a MongoDB Atlas'))
  .catch(err => console.error('Error de conexión:', err));
//CORRECTA

//mesa
//const mesaSchema = new mongoose.Schema({
//  numero: Number,
//  clientes: Array
//}, { collection: 'mesas' });

//pedidos
const pedidoSchema = new mongoose.Schema({
  nombre: String,
  precio: Number
}, { collection: 'pedidos' });
//Mesa con array clientes, clientes con array pedidos
//const Mesa = mongoose.model('Mesa', mesaSchema);
//const Pedido = mongoose.model('Pedido', pedidoSchema);
//CREAR CLIENTE AGREGADO A MESA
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
  //Agregado a mesa
  mesaId: { type: mongoose.Schema.Types.ObjectId, ref: 'Mesa' }
}, { collection: 'clientes' });

//array clientes en mesa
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


//resturante/mesas?

//TODAS LAS MESAS
app.get('/mesas', async (req, res) => {
  try {
    const mesas = await Mesa.find().populate('clientes');;
    res.json(mesas);
  } catch (error) {
    res.status(500).json({ error: 'Error mesas' });
  }
});

//TODOS LOS PEDIDOS
app.get('/pedidos', async (req, res) => {
  try {
    const pedidos = await Pedido.find();
    res.json(pedidos);
  } catch (error) {
    res.status(500).json({ error: 'Error pedidos' });
  }
});
//TODOS LOS CLIENTES
app.get('/clientes', async (req, res) => {
  try {
    const clientes = await Cliente.find().populate('mesaId').populate('pedidos.plato');
    res.json(clientes);
  } catch (error) {
    res.status(500).json({ error: 'Error clientes' });
  }
});
//CREACION DE NUEVO CLIENTE
app.post('/clientes', async (req, res) => {
  try {
    const { mesaId } = req.body;

const mesa = await Mesa.findById(mesaId);
    if (!mesa) return res.status(404).json({ error: 'Error con la mesa' });
//ENVIAR ERROR DESDE LA APP MOVIL!!!
//COMPROBAR SI HAY 4 PERSONAS EN ELLA
if(mesa.clientes.length>=4) return res.status(500).json({ error: 'Mesa ocupada'});

const numeroCliente = mesa.clientes.length + 1;
//nuevo
    const nuevoCliente = new Cliente({
      numeroCliente,
      mesaId,
      pedidos: [],
      totalPedidos: 0,
      estado: 'pidiendo'
    });
//error?
    const clienteGuardado = await nuevoCliente.save();
    mesa.clientes.push(clienteGuardado._id);
    mesa.estado = 'ocupada';
    await mesa.save()
    } catch (error) {
        res.status(500).json({ error: 'Error al añadir cliente' });
      }});
//AWAIT EN LOS SAVE


//AGREGAR PLATOS
app.post('/clientes/:id/pedidos', async (req, res) => {
  try {
    const { platoId, cantidad = 1 } = req.body;
const plato = await Pedido.findById(platoId);
const cliente = await Cliente.findById(req.params.id);
        //BUSCAR PLATO
 const pedidoExistente = cliente.pedidos.find(p => p.plato.toString() === platoId);

    if (pedidoExistente) { pedidoExistente.cantidad += cantidad;
    } else {
      cliente.pedidos.push({
        plato: platoId,
        cantidad,
        precio: plato.precio,
        nombre: plato.nombre
      });
}

//Buscar otro metodo
cliente.totalPedidos = cliente.pedidos.reduce((total, pedido) => {
      return total + (pedido.precio * pedido.cantidad);
    }, 0);
   // await cliente.save();
    const clienteActualizado = await Cliente.findById(req.params.id).populate('pedidos.plato');
    res.json(clienteActualizado);
} catch (error) {
        res.status(500).json({ error: 'Error al añadir cliente' });
      }});

//ELIMINAR PLATO

//ACTUALIZAR TOTAL

//ESTADO ESPERANDO AL PAGAR

//CAMBIAR A SERVIDO

//REINICIARTODO





//LIBERAR MESA
app.put('/mesas/:id/liberar', async (req, res) => {
  try {
    const mesa = await Mesa.findById(req.params.id);

    //mesa eliminar
    for (const clienteId of mesa.clientes) {
      await Cliente.findByIdAndDelete(clienteId);
    }

    //mesa reiniciar
    mesa.clientes = [];
    mesa.estado = 'libre';
    await mesa.save();

    const mesaActualizada = await Mesa.findById(req.params.id);
    res.json(mesaActualizada);
  } catch (error) {
    res.status(500).json({ error: 'Error liberar mesa' });
  }
});

app.get('/', (req, res) => {
  res.json({
    rutas: {
      mesas: '/mesas',
      pedidos: '/pedidos',
      clientes: '/clientes'
    }
  });
});

//http://localhost:5000
const PORT = 5000;
app.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
});