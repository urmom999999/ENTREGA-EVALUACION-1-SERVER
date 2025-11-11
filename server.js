const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');

const app = express();
//Con ip no funciona
app.use(cors());
app.use(express.json());  

mongoose.connect('mongodb+srv://Admin:Admin420420@backenddb.f4b02ek.mongodb.net/?retryWrites=true&w=majority&appName=BackendDB')

//año cambiado
const gameSchema = new mongoose.Schema({
  nombre: String,
  tipo: String,
  year: Number,
});

const Game = mongoose.model('Game', gameSchema);
app.get('/api/juegos', async (req, res) => {
  try {
    const juegos = await Game.find();
    res.json(juegos);
  } catch (error) {
    res.json({ error: error.message });
  }
});
//NOMBRE
app.get('/api/juegos/ordenar/nombre', async (req, res) => {
  try {
    const juegos = await Game.find().sort({ nombre: 1 }); 
    res.json(juegos);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

//TIPO
app.get('/api/juegos/ordenar/tipo', async (req, res) => {
  try {
    const juegos = await Game.find().sort({ tipo: 1 });
    res.json(juegos);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

//year
app.get('/api/juegos/ordenar/year', async (req, res) => {
  try {
    const juegos = await Game.find().sort({ year: 1 });
    res.json(juegos);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});



//AGREGAR JUEGO NUEVO
app.post('/api/juegos', async (req, res) => {
  try {
    const juego = new Game(req.body);
    await juego.save();
    res.json(juego);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
//borrar
app.delete('/api/juegos/:nombre', async (req, res) => {
  try {
    const nombre = req.params.nombre;
    const resultado = await Game.findOneAndDelete({ 
      nombre: new RegExp('^' + nombre + '$', 'i') 
    });
    
    if (resultado) {
      res.json({ 
        mensaje: `Eliminado: "${nombre}" `,
        juegoEliminado: resultado 
      });
    } else {
      res.status(404).json({ error: `No se encontro el juego "${nombre}"` });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
app.put('/api/juegos/:nombre', async (req, res) => {
  try {
    const nombreViejo = req.params.nombre;
    const nuevosDatos = req.body;

    const juegoExistente = await Game.findOne({ 
      nombre: new RegExp('^' + nombreViejo + '$', 'i') 
    });

    if (!juegoExistente) {
      return res.status(404).json({ error: `No se encontró el juego "${nombreViejo}"` });
    }

    
    const datosActualizados = {};
    
//Espacio vacio agregar
    if (nuevosDatos.nombre &&  nuevosDatos.nombre.trim() !== '') {
      datosActualizados.nombre = nuevosDatos.nombre;
    }
    if (nuevosDatos.tipo && nuevosDatos.tipo.trim() !== '') {
      datosActualizados.tipo = nuevosDatos.tipo;
    }
    if (nuevosDatos.year !== undefined && nuevosDatos.year !== null && nuevosDatos.year !== '') {
      datosActualizados.year = nuevosDatos.year;
    }

// Actualizar datos
    const juegoActualizado = await Game.findOneAndUpdate(
      { nombre: new RegExp('^' + nombreViejo + '$', 'i') },
      { $set: datosActualizados },
      { new: true }
    );

    res.json({
      mensaje: `Juego "${nombreViejo}" actualizado.`,
      juegoAnterior: juegoExistente,
      juegoActualizado: juegoActualizado
    });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
//http://localhost:5000
//INICIAR 5000
const PORT = 5000;
app.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
});