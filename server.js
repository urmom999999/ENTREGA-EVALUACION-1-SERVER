const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

//CORRECTA
mongoose.connect('mongodb+srv://alvarod_db_user:djB9u4FbJXd4wdLI@clusterrestaurante.eef3ovc.mongodb.net/restaurante?appName=ClusterRestaurante')
  .then(() => console.log('Conectado a MongoDB Atlas'))
  .catch(err => console.error('Error de conexión:', err));
//CORRECTA

//mesa
const mesaSchema = new mongoose.Schema({
  numero: Number,
  clientes: Array
}, { collection: 'mesas' });

//pedidos
const pedidoSchema = new mongoose.Schema({
  nombre: String,
  precio: Number
}, { collection: 'pedidos' });

const Mesa = mongoose.model('Mesa', mesaSchema);
const Pedido = mongoose.model('Pedido', pedidoSchema);

//resturante/mesas?

//TODAS LAS MESAS
app.get('/mesas', async (req, res) => {
  try {
    const mesas = await Mesa.find();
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
    res.status(500).json({ error: 'Error al obtener los pedidos' });
  }
});


app.get('/', (req, res) => {
  res.json({
    mensaje: 'Funciona',
    rutas: {
      mesas: '/mesas',
      pedidos: '/pedidos'
    }
  });
});

//http://localhost:5000
const PORT = 5000;
app.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
});