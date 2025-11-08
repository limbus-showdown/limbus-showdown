import React, { useState, useEffect, useRef, useCallback } from 'react';
import './App.css';
import { GameEvent } from '@simulation';

// --- Type Definitions ---
type SinType = 'Wrath' | 'Lust' | 'Sloth' | 'Gluttony' | 'Gloom' | 'Pride' | 'Envy';

interface StatusInstance {
    id: string;
    potency: number;
    count: number;
}

interface Combatant {
    name: string;
    hp: number;
    maxHp: number;
    sp: number;
    statusEffects: Map<string, StatusInstance>;
    staggerState: { level: number; duration: number; };
    staggerThresholds: number[]; // <-- ADDED
}

interface ClashParticipantData {
    skillName: string;
    sinType: SinType;
    coinPower: number;
    finalPower: number;
    coins: boolean[];
    coinCount: number;
    originalCoinCount: number; // <-- ADD THIS
}

interface ClashState {
    combatantA: ClashParticipantData | null;
    combatantB: ClashParticipantData | null;
    active: boolean;
    clashIteration: number;
}

interface AttackState {
    isActive: boolean;
    attackerName: string | null;
    coinsUsed: Array<{ result: 'heads' | 'tails' }>;
    currentCoinPower: number | null;
}

interface GameState {
    combatantA: Combatant | null;
    combatantB: Combatant | null;
    clashState: ClashState;
    attackState: AttackState; // <-- ADDED
    isBattleOver: boolean;
    winner: string | null;
    damageFloaters: { id: number; targetName: string; amount: number }[];
    hitShakeTarget: string | null;
}

type PlaybackMode = 'instant' | 'timed' | 'stepAction' | 'stepEvent';

const cloneGameState = (state: GameState): GameState => {
    if (!state.combatantA || !state.combatantB) {
        // If combatants don't exist, a simple stringify/parse is safe.
        return JSON.parse(JSON.stringify(state));
    }
    return {
        ...state,
        combatantA: {
            ...state.combatantA,
            statusEffects: new Map(state.combatantA.statusEffects),
        },
        combatantB: {
            ...state.combatantB,
            statusEffects: new Map(state.combatantB.statusEffects),
        },
        // Simple objects can still be cloned the easy way.
        clashState: JSON.parse(JSON.stringify(state.clashState)),
    };
};

// --- Helper Function ---
const applyEvent = (prevState: GameState, event: GameEvent): GameState => {
    let newState = cloneGameState(prevState);

    const findCombatant = (name: string) => {
        if (newState.combatantA?.name === name) return newState.combatantA;
        if (newState.combatantB?.name === name) return newState.combatantB;
        return null;
    };

    switch (event.type) {
        case 'TURN_START':
            newState.attackState = {
                isActive: false,
                attackerName: null,
                coinsUsed: [],
                currentCoinPower: null,
            };
            newState.clashState.active = false;
            newState.clashState.clashIteration = 0;
            newState.damageFloaters = [];
            // newState.hitShakeTarget = null; // <-- THIS LINE HAS BEEN REMOVED
            break;
        case 'COMBATANT_STATE':
            const combatantToUpdate = findCombatant(event.combatantName);
            if (combatantToUpdate) {
                combatantToUpdate.hp = event.hp;
                combatantToUpdate.sp = event.sp;
                combatantToUpdate.statusEffects = new Map(event.statuses.map((s: StatusInstance) => [s.id, s]));
                combatantToUpdate.staggerState.duration = event.staggerDuration;
            }
            break;

        case 'UNOPPOSED_ATTACK_SETUP': // <-- THIS IS THE TARGET
        case 'CLASH_UPDATE':
            newState.clashState = {
                combatantA: event.combatantAData,
                combatantB: event.combatantBData,
                active: true,
                // Correctly handle both event types to satisfy TypeScript
                clashIteration: event.type === 'CLASH_UPDATE' ? event.clashIteration : 0,
            };
            break;

        case 'UNOPPOSED_ATTACK_BEGIN':
        case 'CLASH_WIN':
            const winnerName = event.type === 'CLASH_WIN' ? event.winnerName : event.winnerName;
            const loserName = event.type === 'CLASH_WIN' ? event.loserName : event.loserName;

            if (event.type === 'CLASH_WIN') {
                const winner = findCombatant(event.winnerName);
                const loser = findCombatant(event.loserName);
                if(winner) winner.sp = event.winnerNewSp;
                if(loser) loser.sp = event.loserNewSp;
            }

            // --- THIS IS THE FIX ---
            // When a clash is won, explicitly set the loser as the shake target.
            newState.hitShakeTarget = loserName;
            // --- END FIX ---

            newState.attackState = {
                isActive: true,
                attackerName: winnerName,
                coinsUsed: [],
                currentCoinPower: null,
            };
            break;

        case 'ATTACK_COIN_HIT':
            if (newState.attackState.isActive) {
                newState.attackState = {
                    ...newState.attackState,
                    coinsUsed: [...newState.attackState.coinsUsed, { result: event.wasHeads ? 'heads' : 'tails' }],
                    currentCoinPower: event.finalPower,
                };
            }
            const defender = findCombatant(event.defenderName);
            if (defender) defender.hp = event.newHp;
            newState.damageFloaters = [
                ...newState.damageFloaters,
                {
                    id: Date.now() + Math.random(),
                    targetName: event.defenderName,
                    amount: event.damage
                }
            ];
            newState.hitShakeTarget = event.defenderName;
            break;

        case 'ATTACK_COIN_FINISH':
            break;

        case 'COIN_REUSE':
            if (newState.clashState.active) {
                if (newState.combatantA?.name === event.combatantName && newState.clashState.combatantA) {
                    const newCombatantAData = {
                        ...newState.clashState.combatantA,
                        coinCount: newState.clashState.combatantA.coinCount + 1,
                    };
                    newState.clashState = { ...newState.clashState, combatantA: newCombatantAData };

                } else if (newState.combatantB?.name === event.combatantName && newState.clashState.combatantB) {
                    const newCombatantBData = {
                        ...newState.clashState.combatantB,
                        coinCount: newState.clashState.combatantB.coinCount + 1,
                    };
                    newState.clashState = { ...newState.clashState, combatantB: newCombatantBData };
                }
            }
            break;

        case 'STATUS_TRIGGER':
            const triggeredTarget = findCombatant(event.targetName);
            if(triggeredTarget){
                triggeredTarget.hp = event.newHp;
                triggeredTarget.sp = event.newSp;
            }
            break;

        case 'STATUS_APPLIED':
            const target = findCombatant(event.targetName);
            if (target) {
                if (!(target.statusEffects instanceof Map)) {
                    target.statusEffects = new Map(Object.entries(target.statusEffects));
                }
                target.statusEffects.set(event.statusId, { id: event.statusId, potency: event.newPotency, count: event.newCount });
            }
            break;

        case 'STATUS_FADE':
            const combatantToFade = findCombatant(event.combatantName);
            if (combatantToFade) {
                if (!(combatantToFade.statusEffects instanceof Map)) {
                    combatantToFade.statusEffects = new Map(Object.entries(combatantToFade.statusEffects));
                }
                combatantToFade.statusEffects.delete(event.statusName.toLowerCase());
                if (event.statusName === 'Stagger') {
                    combatantToFade.staggerState = { level: 0, duration: 0 };
                }
            }
            break;

        case 'STAGGER':
            const staggeredTarget = findCombatant(event.targetName);
            if(staggeredTarget){
                staggeredTarget.staggerState.level = event.newLevel;
                staggeredTarget.staggerState.duration = 2;
            }
            break;

        case 'BATTLE_END':
            newState.isBattleOver = true;
            newState.winner = event.winnerName;
            newState.clashState.active = false;
            break;
    }
    return newState;
};


// --- Main App Component ---
function App() {
    const [gameState, setGameState] = useState<GameState>({
        combatantA: null,
        combatantB: null,
        clashState: { combatantA: null, combatantB: null, active: false },
        attackState: { isActive: false, attackerName: null, coinsUsed: [], currentCoinPower: null }, // <-- ADDED
        isBattleOver: false,
        winner: null,
        lastDamage: null,
        damageFloaters: [],
        hitShakeTarget: null,
    });
    const [eventLog, setEventLog] = useState<GameEvent[]>([]);
    const [eventQueue, setEventQueue] = useState<GameEvent[]>([]);
    const [isConnected, setIsConnected] = useState(false);
    const [playbackMode, setPlaybackMode] = useState<PlaybackMode>('stepAction');
    const [isAwaitingInput, setIsAwaitingInput] = useState(false);
    const socketRef = useRef<WebSocket | null>(null);
    const processingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
    const removeDamageFloater = useCallback((idToRemove: number) => {
        setGameState(prev => ({
            ...prev,
            damageFloaters: prev.damageFloaters.filter(floater => floater.id !== idToRemove),
        }));
    }, []);
    useEffect(() => {
        if (gameState.hitShakeTarget) {
            const timer = setTimeout(() => {
                setGameState(prev => ({ ...prev, hitShakeTarget: null }));
            }, 400); // Duration should match the CSS animation
            return () => clearTimeout(timer);
        }
    }, [gameState.hitShakeTarget]);
    // Establish WebSocket connection only once
    useEffect(() => {
        socketRef.current = new WebSocket('ws://localhost:8080');
        socketRef.current.onopen = () => setIsConnected(true);
        socketRef.current.onmessage = (event) => {
            const message = JSON.parse(event.data);

            // --- THIS IS THE FIX ---
            if (message.type === 'INIT') {
                const combatantData = message.payload;
                const fullInitialState: GameState = {
                    combatantA: combatantData.combatantA,
                    combatantB: combatantData.combatantB,
                    clashState: { combatantA: null, combatantB: null, active: false },
                    // This line was missing, causing the crash. It's now added.
                    attackState: { isActive: false, attackerName: null, coinsUsed: [], currentCoinPower: null },
                    isBattleOver: false,
                    winner: null,
                    damageFloaters: [],
                    hitShakeTarget: null,
                };

                fullInitialState.combatantA!.statusEffects = new Map();
                fullInitialState.combatantB!.statusEffects = new Map();

                setGameState(fullInitialState);
                setEventLog([]);
                setEventQueue([]);
                setIsAwaitingInput(false);
            }
            // --- END FIX ---

            else if (message.type === 'TURN_EVENTS') {
                setEventQueue(prev => [...prev, ...message.payload]);
            }
        };
        socketRef.current.onclose = () => setIsConnected(false);

        return () => {
            socketRef.current?.close();
            if (processingTimeoutRef.current) clearTimeout(processingTimeoutRef.current);
        };
    }, []);

    const isBreakpointEvent = (event: GameEvent): boolean => {
        return ['SKILL_SELECT', 'CLASH_UPDATE', 'UNOPPOSED_ATTACK_SETUP', 'CLASH_WIN', 'ATTACK_COIN_FINISH'].includes(event.type);
    };

    // Game Loop (Unchanged)
    useEffect(() => {
        if (isAwaitingInput || eventQueue.length === 0) {
            return;
        }

        let eventsToProcess: GameEvent[];
        let remainingEvents: GameEvent[];
        let shouldPauseAfter = false;

        if (playbackMode === 'instant') {
            eventsToProcess = eventQueue;
            remainingEvents = [];
        } else {
            const nextBreakpointIdx = eventQueue.findIndex(isBreakpointEvent);
            switch (playbackMode) {
                case 'stepEvent':
                    eventsToProcess = eventQueue.slice(0, 1);
                    remainingEvents = eventQueue.slice(1);
                    shouldPauseAfter = true;
                    break;

                case 'stepAction':
                case 'timed':
                    if (nextBreakpointIdx !== -1) {
                        eventsToProcess = eventQueue.slice(0, nextBreakpointIdx + 1);
                        remainingEvents = eventQueue.slice(nextBreakpointIdx + 1);
                    } else {
                        eventsToProcess = eventQueue;
                        remainingEvents = [];
                    }
                    shouldPauseAfter = true;
                    break;

                default:
                    eventsToProcess = [];
                    remainingEvents = eventQueue;
                    break;
            }
        }

        if (eventsToProcess.length === 0 && remainingEvents.length > 0) {
            eventsToProcess = remainingEvents;
            remainingEvents = [];
        }

        if (eventsToProcess.length > 0) {
            setGameState(prevState => {
                let state = prevState;
                for (const event of eventsToProcess) {
                    state = applyEvent(state, event);
                }
                return state;
            });
            setEventLog(prev => [...prev, ...eventsToProcess]);
        }

        setEventQueue(remainingEvents);

        if (shouldPauseAfter && remainingEvents.length > 0) {
            setIsAwaitingInput(true);
            if (playbackMode === 'timed') {
                processingTimeoutRef.current = setTimeout(() => {
                    setIsAwaitingInput(false);
                }, 1000);
            }
        }
    }, [eventQueue, playbackMode, isAwaitingInput]);

    const handleRunTurn = () => {
        if (socketRef.current?.readyState === WebSocket.OPEN) {
            setEventLog([]);
            if (processingTimeoutRef.current) clearTimeout(processingTimeoutRef.current);
            setIsAwaitingInput(false);
            socketRef.current.send(JSON.stringify({ type: 'RUN_TURN' }));
        }
    };

    const handleNextStep = () => {
        setIsAwaitingInput(false);
    };

    const isRunTurnDisabled = !isConnected || gameState.isBattleOver || eventQueue.length > 0;
    const isNextStepDisabled = !isAwaitingInput || eventQueue.length === 0 || playbackMode === 'instant' || playbackMode === 'timed';

    return (
        <div className="container">
            <h1>Limbus Company Battle Simulator</h1>

            <div className="controls-container">
                <fieldset className="playback-controls">
                    <legend>Playback Mode</legend>
                    <label>
                        <input type="radio" value="stepAction" checked={playbackMode === 'stepAction'} onChange={(e) => setPlaybackMode(e.target.value as PlaybackMode)} />
                        Manual Step (per action)
                    </label>
                    <label>
                        <input type="radio" value="stepEvent" checked={playbackMode === 'stepEvent'} onChange={(e) => setPlaybackMode(e.target.value as PlaybackMode)} />
                        Manual Step (per event)
                    </label>
                    <label>
                        <input type="radio" value="timed" checked={playbackMode === 'timed'} onChange={(e) => setPlaybackMode(e.target.value as PlaybackMode)} />
                        Timed (per action)
                    </label>
                    <label>
                        <input type="radio" value="instant" checked={playbackMode === 'instant'} onChange={(e) => setPlaybackMode(e.target.value as PlaybackMode)} />
                        Instant Turn
                    </label>
                </fieldset>
            </div>

            <div className="battlefield">
                {gameState.combatantA && <CombatantDisplay
                    combatant={gameState.combatantA}
                    damageFloaters={gameState.damageFloaters}
                    onFloaterEnd={removeDamageFloater}
                    // Pass down the shaking status
                    isShaking={gameState.hitShakeTarget === gameState.combatantA.name}
                />}
                <div className="center-column">
                    <div className="controls">
                        <button onClick={handleRunTurn} disabled={isRunTurnDisabled}>
                            Run Next Turn
                        </button>
                        <button onClick={handleNextStep} disabled={isNextStepDisabled}>
                            Next Step
                        </button>
                        {gameState.isBattleOver && <div className="winner-message">{gameState.winner} wins!</div>}
                    </div>
                    {/* Add a safe access check for clashState */}
                    {(gameState.clashState?.active || gameState.attackState?.isActive) &&
                        <ClashDisplay
                            clashState={gameState.clashState}
                            attackState={gameState.attackState}
                            combatantAName={gameState.combatantA?.name}
                            combatantBName={gameState.combatantB?.name}
                        />
                    }
                </div>
                {gameState.combatantB && <CombatantDisplay
                    combatant={gameState.combatantB}
                    isReversed={true}
                    damageFloaters={gameState.damageFloaters}
                    onFloaterEnd={removeDamageFloater}
                    // Pass down the shaking status
                    isShaking={gameState.hitShakeTarget === gameState.combatantB.name}
                />}
            </div>
            <EventLogDisplay events={eventLog} />
        </div>
    );
}

// --- Child Components (No changes needed for these) ---

const CombatantDisplay = ({ combatant, isReversed = false, damageFloaters, onFloaterEnd, isShaking }: {
    combatant: Combatant,
    isReversed?: boolean,
    damageFloaters: GameState['damageFloaters'],
    onFloaterEnd: (id: number) => void,
    isShaking: boolean
}) => {
    const hpPercentage = (combatant.hp / combatant.maxHp) * 100;
    const statuses = Array.from(combatant.statusEffects.values());
    // Filter the floaters to only get the ones for this specific combatant.
    const myFloaters = damageFloaters.filter(f => f.targetName === combatant.name);

    return (
        <div className={`combatant-card ${isReversed ? 'reversed' : ''} ${isShaking ? 'shake' : ''}`}>
            <div className="damage-floater-container">
                {myFloaters.map(floater => (
                    <DamageFloater
                        key={floater.id}
                        damage={floater.amount}
                        onAnimationEnd={() => onFloaterEnd(floater.id)}
                    />
                ))}
            </div>
            <h3>{combatant.name}</h3>
            <div className="stat-bar hp-bar">
                {/* Stagger Threshold Lines */}
                {combatant.staggerThresholds && combatant.staggerThresholds.map((threshold, index) => (
                    <div
                        key={index}
                        className="stagger-threshold-line"
                        // Thresholds are defined from 0-1, but HP is depleted from right to left,
                        // so a 0.75 threshold is 75% from the left, or 25% from the right.
                        // We use 'right' to align with the health bar fill direction.
                        style={{ right: `${threshold * 100}%` }}
                    ></div>
                ))}
                <div className="bar-fill" style={{ width: `${hpPercentage}%` }}></div>
                <span className="bar-text">HP: {combatant.hp} / {combatant.maxHp}</span>
            </div>
            <div className="stat-bar sp-bar">
                <div className="bar-fill sp-fill" style={{ width: `${(combatant.sp + 45) / 90 * 100}%`, backgroundColor: '#1e88e5' }}></div>
                <span className="bar-text">SP: {combatant.sp}</span>
            </div>
            {combatant.staggerState.duration > 0 && <div className="stagger-indicator">Staggered ({combatant.staggerState.duration})</div>}
            <div className="statuses">
                {statuses.map(status => (
                    <div key={status.id} className={`status-tag ${status.id}`}>{status.id} {status.potency > 0 && `(${status.potency})`}{status.count > 0 && ` [${status.count}]`}</div>
                ))}
            </div>
        </div>
    );
};

const ClashDisplay = ({ clashState, attackState, combatantAName, combatantBName }: {
    clashState: ClashState,
    attackState: AttackState,
    combatantAName?: string,
    combatantBName?: string
}) => {
    const { combatantA, combatantB } = clashState;
    if (!combatantA || !combatantB || !combatantAName || !combatantBName) return null;

    const getParticipantStatus = (participantName: string) => {
        if (!attackState.isActive) return 'clashing';
        return attackState.attackerName === participantName ? 'winner' : 'loser';
    };

    const statusA = getParticipantStatus(combatantAName);
    const statusB = getParticipantStatus(combatantBName);
    const isClashing = !attackState.isActive;

    const isLosingA = (isClashing && combatantA.finalPower < combatantB.finalPower) || statusA === 'loser';
    const isLosingB = (isClashing && combatantB.finalPower < combatantA.finalPower) || statusB === 'loser';

    return (
        <div className="clash-container">
            <ClashParticipantDisplay
                data={combatantA}
                status={statusA}
                attackState={attackState}
                isLosingClash={isLosingA}
                // --- ADD THIS PROP ---
                clashIteration={clashState.clashIteration}
            />
            <div className="clash-center-stack">
                <div className="clash-vs-text">VS</div>
                {clashState.clashIteration > 0 &&
                    <div className="clash-iteration-count">Clash {clashState.clashIteration}</div>
                }
            </div>
            <ClashParticipantDisplay
                data={combatantB}
                status={statusB}
                attackState={attackState}
                isReversed={true}
                isLosingClash={isLosingB}
                // --- ADD THIS PROP ---
                clashIteration={clashState.clashIteration}
            />
        </div>
    );
};

const ClashParticipantDisplay = ({ data, status, attackState, isReversed = false, isLosingClash, clashIteration }: {
    data: ClashParticipantData,
    status: 'clashing' | 'winner' | 'loser',
    attackState: AttackState,
    isReversed?: boolean,
    isLosingClash: boolean,
    // --- RECEIVE THE NEW PROP ---
    clashIteration: number
}) => {
    const sinClass = `sin-${data.sinType.toLowerCase()}`;
    const isLoser = status === 'loser';
    const isWinner = status === 'winner';

    // --- THIS IS THE FIX ---
    const [shouldShake, setShouldShake] = useState(false);

    useEffect(() => {
        // If this participant is losing, trigger the shake effect.
        if (isLosingClash) {
            setShouldShake(true);
            // After the animation duration, reset the state so it can be triggered again.
            const timer = setTimeout(() => {
                setShouldShake(false);
            }, 400); // This duration MUST match your CSS animation time.

            return () => clearTimeout(timer);
        }
    }, [clashIteration, isLoser]); // The effect re-runs when the iteration changes or a final loser is decided.
    // --- END FIX ---

    const finalPower = isWinner
        ? attackState.currentCoinPower ?? data.finalPower
        : data.finalPower;

    const renderCoins = () => {
        const coins = [];
        const coinsLostInClash = data.originalCoinCount - data.coins.length;

        for (let i = 0; i < data.coinCount; i++) {
            const attackCoinIndex = i - coinsLostInClash;

            if (i >= data.originalCoinCount && attackCoinIndex >= attackState.coinsUsed.length) {
                continue;
            }

            let coinStatus = 'unused';

            if (status === 'clashing') {
                if (i < coinsLostInClash) {
                    coinStatus = 'broken';
                } else {
                    const flipIndex = i - coinsLostInClash;
                    coinStatus = data.coins[flipIndex] ? 'heads' : 'tails';
                }
            } else if (status === 'winner') {
                if (i < coinsLostInClash) {
                    coinStatus = 'broken';
                } else {
                    if (attackCoinIndex < attackState.coinsUsed.length) {
                        coinStatus = attackState.coinsUsed[attackCoinIndex].result;
                    } else {
                        coinStatus = 'unused';
                    }
                }
            } else if (status === 'loser') {
                coinStatus = 'broken';
            }

            coins.push(
                <div key={i} className={`clash-coin ${coinStatus}`}>
                    <span className="coin-number">{i + 1}</span>
                </div>
            );
        }
        return coins;
    };

    return (
        // --- UPDATE THIS LINE ---
        <div className={`clash-participant ${isReversed ? 'reversed' : ''} ${isLoser ? 'loser' : ''} ${shouldShake ? 'shake' : ''}`}>
            <div className="clash-coins-container">{renderCoins()}</div>
            <div className={`clash-skill-name ${sinClass}`}>
                <span>{data.skillName}</span>
            </div>
            {!isLoser && (
                <div className="clash-power-details">
                    <div className="clash-coin-power">+{data.coinPower}</div>
                    <div className="clash-final-power">
                        {finalPower}
                    </div>
                </div>
            )}
        </div>
    );
};


const EventLogDisplay = ({ events }: { events: GameEvent[] }) => {
    const logEndRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        logEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [events]);

    const formatEvent = (event: GameEvent) => {
        // A simple formatter to make the log more readable
        let message = `[${event.type}] `;
        switch(event.type) {
            case 'TURN_START': message += `Turn ${event.turnNumber} begins.`; break;
            case 'SKILL_SELECT': message += `${event.combatantName} selects ${event.skillName}.`; break;
            case 'CLASH_WIN': message += `${event.winnerName} wins the clash against ${event.loserName}!`; break;
            case 'ATTACK_COIN_HIT': message += `${event.attackerName} hits ${event.defenderName} for ${event.damage} damage. [${event.isCrit ? "CRIT" : (event.wasHeads ? "Heads" : "Tails")}]`; break;
            case 'STATUS_APPLIED': message += `${event.targetName} gains ${event.value} ${event.statusName}.`; break;
            case 'STAGGER': message += `${event.targetName} is Staggered!`; break;
            case 'BATTLE_END': message += `${event.winnerName} is victorious!`; break;
            default: message = JSON.stringify(event);
        }
        return message;
    }

    // @ts-ignore
    return (
        <div className="event-log">
            <h2>Event Log</h2>
            <div className="log-content">
                {events.map((event, index) => (
                    <div key={index} className="log-entry">
                        {formatEvent(event)}
                    </div>
                ))}
                <div ref={logEndRef} />
            </div>
        </div>
    );
};

const DamageFloater = ({ damage, onAnimationEnd }: { damage: number, onAnimationEnd: () => void }) => {
    useEffect(() => {
        // After 1.4 seconds, tell the parent component to remove this floater from the state.
        const timer = setTimeout(() => {
            onAnimationEnd();
        }, 1400); // This duration should be slightly less than the CSS animation time.

        return () => clearTimeout(timer); // Cleanup on unmount
    }, [onAnimationEnd]);

    return <div className="damage-floater">{damage}</div>;
};

export default App;