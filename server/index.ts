import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import { Player, Team, GameState } from '../src/game/MultiplayerManager';

const app = express();
app.use(cors());

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: process.env.CLIENT_URL || 'http://localhost:3000',
    methods: ['GET', 'POST']
  }
});

// Game state
const gameState: GameState = {
  players: [],
  gameStarted: false,
  currentWave: 1,
  score: {
    defenders: 0,
    attackers: 0
  }
};

// Player management
const players = new Map<string, Player>();

io.on('connection', (socket) => {
  console.log('Player connected:', socket.id);

  // Player joins game
  socket.on('joinGame', (data: { name: string; team: Team; role: string }) => {
    const player: Player = {
      id: socket.id,
      name: data.name,
      team: data.team,
      role: data.role as any
    };

    players.set(socket.id, player);
    gameState.players = Array.from(players.values());

    // Notify all players
    io.emit('playerJoined', player);
    io.emit('gameStateUpdate', gameState);
  });

  // Player leaves game
  socket.on('disconnect', () => {
    const player = players.get(socket.id);
    if (player) {
      players.delete(socket.id);
      gameState.players = Array.from(players.values());
      io.emit('playerLeft', socket.id);
      io.emit('gameStateUpdate', gameState);
    }
  });

  // Game events
  socket.on('startGame', () => {
    if (!gameState.gameStarted) {
      gameState.gameStarted = true;
      io.emit('gameStarted');
      io.emit('gameStateUpdate', gameState);
    }
  });

  socket.on('endGame', () => {
    gameState.gameStarted = false;
    io.emit('gameEnded');
    io.emit('gameStateUpdate', gameState);
  });

  // Team events
  socket.on('switchTeam', (team: Team) => {
    const player = players.get(socket.id);
    if (player) {
      player.team = team;
      io.emit('teamUpdate', { playerId: socket.id, team });
      io.emit('gameStateUpdate', gameState);
    }
  });

  // Game actions
  socket.on('aircraftSpawned', (aircraft: any) => {
    socket.broadcast.emit('aircraftSpawned', aircraft);
  });

  socket.on('missileFired', (missile: any) => {
    socket.broadcast.emit('missileFired', missile);
  });

  socket.on('targetLocked', (target: any) => {
    socket.broadcast.emit('targetLocked', target);
  });

  socket.on('scoreUpdate', (score: number) => {
    const player = players.get(socket.id);
    if (player) {
      if (player.team === 'defender') {
        gameState.score.defenders += score;
      } else {
        gameState.score.attackers += score;
      }
      io.emit('gameStateUpdate', gameState);
    }
  });
});

const PORT = process.env.PORT || 3001;
httpServer.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
}); 