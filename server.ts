import express from 'express';
import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { createCombatant, runTurn } from './simulation';
import type { Combatant, GameEvent } from './simulation'; // Assuming you export these types from simulation.ts

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

const PORT = 8080;


console.log('Server is starting...');

wss.on('connection', (ws: WebSocket) => {
    console.log('Client connected');

    // Each connection gets its own simulation instance.
    let turn = 1;
    const nameCounts = new Map<string, number>();

    // --- Initialize the battle state for this client ---
    // You can change these IDs to simulate different battles
    let combatantA = createCombatant('pequod_yi_sang_nebulizer', nameCounts);
    let combatantB = createCombatant('ganger_strong', nameCounts);

    // Send the initial state to the newly connected client
    ws.send(JSON.stringify({
        type: 'INIT',
        payload: { combatantA, combatantB }
    }));

    // --- Handle messages from the client ---
    ws.on('message', (message: string) => {
        const command = JSON.parse(message);

        if (command.type === 'RUN_TURN') {
            if (combatantA.hp > 0 && combatantB.hp > 0) {
                const turnEvents = runTurn(combatantA, combatantB, turn);
                turn++;

                // Check for a winner after the turn
                if (combatantA.hp <= 0) {
                    turnEvents.push({ type: 'BATTLE_END', winnerName: combatantB.name });
                } else if (combatantB.hp <= 0) {
                    turnEvents.push({ type: 'BATTLE_END', winnerName: combatantA.name });
                }

                // Send the collected events for the turn to the client
                ws.send(JSON.stringify({ type: 'TURN_EVENTS', payload: turnEvents }));
            }
        }
    });

    ws.on('close', () => {
        console.log('Client disconnected');
    });

    ws.on('error', (error) => {
        console.error('WebSocket error:', error);
    });
});

server.listen(PORT, () => {
    console.log(`Server is listening on http://localhost:${PORT}`);
});