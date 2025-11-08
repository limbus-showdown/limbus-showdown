import { createCombatant, runTurn } from './simulation';
import * as fs from 'fs';

// This file demonstrates how to use the event-driven simulation.
// In a real application, this logic would live on your Node.js server.

const combatant1Id = 'pequod_yi_sang_nebulizer';
const combatant2Id = 'vergilius_fraud';

const nameCounts = new Map<string, number>();
const combatantA = createCombatant(combatant1Id, nameCounts);
const combatantB = createCombatant(combatant2Id, nameCounts);

let turn = 1;
const maxTurns = 100;
const allEvents = [];

while (combatantA.hp > 0 && combatantB.hp > 0 && turn <= maxTurns) {
    const turnEvents = runTurn(combatantA, combatantB, turn);
    allEvents.push(...turnEvents);
    turn++;
}

// Add the final battle result event
if (combatantA.hp <= 0) {
    allEvents.push({ type: 'BATTLE_END', winnerName: combatantB.name });
} else if (combatantB.hp <= 0) {
    allEvents.push({ type: 'BATTLE_END', winnerName: combatantA.name });
} else {
    allEvents.push({ type: 'DRAW', reason: `Battle exceeded max turns (${maxTurns})` });
}


// In a server, you would send these events over a WebSocket.
// Here, we'll just print them to the console as a single JSON object.
console.log(JSON.stringify(allEvents, null, 2));

// You can also write the output to a file to inspect it.
fs.writeFileSync('battle_log.json', JSON.stringify(allEvents, null, 2));
