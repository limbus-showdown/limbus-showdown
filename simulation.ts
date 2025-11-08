import * as fs from 'fs';

// --- Event Definitions ---
// Changed all event definitions from 'interface' to 'type' to prevent module conflicts.
type TurnStartEvent = { type: 'TURN_START'; turnNumber: number; };
type CombatantStateEvent = { type: 'COMBATANT_STATE'; combatantName: string; hp: number; sp: number; staggerDuration: number; statuses: StatusInstance[]; };
type ReshuffleDeckEvent = { type: 'RESHUFFLE_DECK'; combatantName: string; };
type SkillSelectEvent = { type: 'SKILL_SELECT'; combatantName: string; skillName: string; physicalType: PhysicalType; sinType: SinType; };
type OnUseEffectEvent = { type: 'ON_USE_EFFECT'; userName: string; skillName: string; effectDescription: string; };
type StatusAppliedEvent = { type: 'STATUS_APPLIED'; targetName: string; statusId: string; statusName: string; value: number; count: number; newPotency: number; newCount: number; };
type StatusTriggerEvent = { type: 'STATUS_TRIGGER'; message: string; targetName: string; newHp: number; newSp: number; };
type ClashWinEvent = { type: 'CLASH_WIN'; winnerName: string; loserName: string; spGain: number; spLoss: number; winnerNewSp: number; loserNewSp: number; };
type AttackPhaseStartEvent = { type: 'ATTACK_PHASE_START'; attackerName: string; };
type ResistanceInfoEvent = { type: 'RESISTANCE_INFO'; defenderName: string; physicalRes: number; sinRes: number; finalMultiplier: number; isStaggered: boolean; };
type AttackCoinHitEvent = {
    type: 'ATTACK_COIN_HIT';
    attackerName: string;
    defenderName: string;
    coinIndex: number;
    wasHeads: boolean;
    isCrit: boolean;
    damage: number;
    newHp: number;
    finalPower: number; // <-- ADDED
};
type AttackCoinFinishEvent = { type: 'ATTACK_COIN_FINISH'; attackerName: string; coinIndex: number; };
type StaggerEvent = { type: 'STAGGER'; targetName: string; newLevel: number; newVulnerability: number; wasAlreadyStaggered: boolean; };
type EffectTriggerOnHitEvent = { type: 'EFFECT_TRIGGER_ON_HIT'; attackerName: string; coinIndex: number; effectDescription: string; };
type CoinReuseEvent = { type: 'COIN_REUSE'; combatantName: string; coinIndex: number; reusesLeft: number; };
type StatusFadeEvent = { type: 'STATUS_FADE'; combatantName: string; statusName: string; reason: string; };
type EndOfTurnEffectEvent = { type: 'END_OF_TURN_EFFECT'; message: string; targetName: string; newHp: number; };
type UnopposedAttackEvent = { type: 'UNOPPOSED_ATTACK'; attackerName: string; defenderName: string; skillName: string; };
type CombatantActionSkippedEvent = { type: 'ACTION_SKIPPED'; combatantName: string; reason: string; };
type BattleEndEvent = { type: 'BATTLE_END'; winnerName: string; };
type DrawEvent = { type: 'DRAW'; reason: string; };
type ClashUpdateEvent = {
    type: 'CLASH_UPDATE';
    clashIteration: number;
    combatantAData: ClashParticipantData;
    combatantBData: ClashParticipantData;
};
type ClashParticipantData = {
    skillName: string;
    sinType: SinType;
    coinPower: number;
    finalPower: number;
    coins: boolean[];
    coinCount: number;
    originalCoinCount: number;
};
type UnopposedAttackSetupEvent = {
    type: 'UNOPPOSED_ATTACK_SETUP';
    combatantAData: ClashParticipantData;
    combatantBData: ClashParticipantData;
};
type UnopposedAttackBeginEvent = {
    type: 'UNOPPOSED_ATTACK_BEGIN';
    winnerName: string;
    loserName: string;
};


export type GameEvent =
    | TurnStartEvent | CombatantStateEvent | ReshuffleDeckEvent | SkillSelectEvent | OnUseEffectEvent | StatusAppliedEvent
    | ClashUpdateEvent | StatusTriggerEvent | ClashWinEvent | AttackPhaseStartEvent | ResistanceInfoEvent | AttackCoinHitEvent
    | StaggerEvent | EffectTriggerOnHitEvent | CoinReuseEvent | StatusFadeEvent | EndOfTurnEffectEvent | UnopposedAttackEvent
    | CombatantActionSkippedEvent | BattleEndEvent | DrawEvent | AttackCoinFinishEvent | UnopposedAttackSetupEvent | UnopposedAttackBeginEvent;

// --- Data Structures ---
interface StatusBehavior {
    onEndOfTurn?: { effect: 'damage'; damageSource: 'potency'; message: string; canStagger?: boolean; };
    onClashIteration?: { effect: 'fixedDamage', damageSource: 'potency', message: string; canStagger?: boolean; };
    onAttackCoin?: { effect: 'fixedDamage', damageSource: 'potency', message: string; canStagger?: boolean; };
    onHit?: { effect: 'fixedDamage' | 'spDamage', damageSource: 'potency', message: string; canStagger?: boolean; };
    modifyStat?: { stat: 'coinPower'; valueSource: 'potency'; };
    modifyCritChance?: { chancePerPotency: number };
    onBurst?: { effect: 'raiseStaggerThreshold', valueSource: 'potency' };
    decay?: 'count' | 'onTurnStart' | { onTurnEnd?: number, onClashIteration?: number, onAttackCoin?: number, onHit?: number, onCrit?: number };
}
interface StatusDefinition { id: string; name: string; type: 'Buff' | 'Debuff'; isMetaStatus?: boolean; properties: { hasPotency: boolean; hasCount: boolean; }; behavior: StatusBehavior; }
type EffectType = 'status' | 'coinPowerBonus' | 'damageBonus' | 'clashPowerBonus' | 'reuseCoin';
type EffectTrigger = 'On Use' | 'On Hit' | 'After Attack' | 'On Crit' | 'Always';
type PhysicalType = 'Slash' | 'Pierce' | 'Blunt';
type SinType = 'Wrath' | 'Lust' | 'Sloth' | 'Gluttony' | 'Gloom' | 'Pride' | 'Envy';
interface Condition { statusId: string; threshold?: number; }
interface SkillEffect { type: EffectType; trigger?: EffectTrigger; coinIndex?: number; statusId?: string; value?: number; count?: number; conditionLogic?: 'AND' | 'OR'; conditions?: Condition[]; threshold?: number; maxValue?: number; maxReuses?: number; target?: 'self' | 'opponent'; }
interface Skill { name: string; basePower: number; coinCount: number; coinPower: number; physicalType: PhysicalType; sinType: SinType; effects?: SkillEffect[]; }
interface Resistances { physical: Partial<Record<PhysicalType, number>>; sin: Partial<Record<SinType, number>>; }
interface SanityRule { baseValue: number; growth: number; }
interface SanityBehavior { onClashWin?: SanityRule; onClashLose?: SanityRule; }
interface StatusInstance { id: string; potency: number; count: number; }
interface StaggerState { level: number; duration: number; thresholdsBrokenThisTurn: number; alreadyBrokenThresholds: boolean[]; }

// Changed 'export interface' to 'export type'
export type Combatant = { name: string; type: 'sinner' | 'enemy'; maxHp: number; hp: number; sp: number; staggerThresholds: number[]; resistances: Resistances; sanityBehavior: SanityBehavior; skills: { skill1: Skill; skill2: Skill; skill3: Skill; }; skillDeck: ('skill1' | 'skill2' | 'skill3')[]; statusEffects: Map<string, StatusInstance>; staggerState: StaggerState; }

// --- Global Data & Constants ---
const statusDefinitions: Map<string, StatusDefinition> = new Map(Object.entries(JSON.parse(fs.readFileSync('statuses.json', 'utf-8'))));
const participantData = JSON.parse(fs.readFileSync('participants.json', 'utf-8'));
const MIN_SP = -45; const MAX_SP = 45;
const STAGGER_VULNERABILITIES = [1.0, 2.0, 2.5, 3.0];
const CRIT_DAMAGE_MULTIPLIER = 1.2;

// --- Core Logic (Functions unchanged unless noted) ---
function flipCoin(sp: number): boolean { const headsChance = Math.max(0, Math.min(100, 50 + sp)); return Math.random() * 100 < headsChance; }
function createSkillDeck(): ('skill1' | 'skill2' | 'skill3')[] { return ['skill1', 'skill1', 'skill1', 'skill2', 'skill2', 'skill3']; }
function shuffleDeck(deck: string[]): void { for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[deck[i], deck[j]] = [deck[j], deck[i]]; } }

function selectSkill(combatant: Combatant, events: GameEvent[]): Skill {
    if (combatant.type === 'sinner') {
        if (combatant.skillDeck.length === 0) {
            events.push({ type: 'RESHUFFLE_DECK', combatantName: combatant.name });
            combatant.skillDeck = createSkillDeck();
            shuffleDeck(combatant.skillDeck);
        }
        const skillKey = combatant.skillDeck.shift()!;
        return combatant.skills[skillKey as keyof Combatant['skills']];
    } else {
        const availableSkills = [combatant.skills.skill1, combatant.skills.skill2, combatant.skills.skill3];
        return availableSkills[Math.floor(Math.random() * availableSkills.length)];
    }
}

function applySanityChanges(winner: Combatant, loser: Combatant, clashIterations: number, events: GameEvent[]) {
    const winRule = winner.sanityBehavior.onClashWin;
    const spGain = winRule ? Math.floor(winRule.baseValue * (1 + (clashIterations - 1) * winRule.growth)) : 0;
    winner.sp += spGain;
    const loseRule = loser.sanityBehavior.onClashLose;
    const spLoss = loseRule ? Math.floor(loseRule.baseValue * (1 + (clashIterations - 1) * loseRule.growth)) : 0;
    loser.sp -= spLoss;
    winner.sp = Math.max(MIN_SP, Math.min(MAX_SP, winner.sp));
    loser.sp = Math.max(MIN_SP, Math.min(MAX_SP, loser.sp));
    events.push({ type: 'CLASH_WIN', winnerName: winner.name, loserName: loser.name, spGain, spLoss, winnerNewSp: winner.sp, loserNewSp: loser.sp });
}

function checkConditions(user: Combatant, target: Combatant, conditions?: Condition[], logic: 'AND' | 'OR' = 'AND'): boolean {
    if (!conditions || conditions.length === 0) return true;
    const results = conditions.map(condition => {
        const userStatus = user.statusEffects.get(condition.statusId);
        const targetStatus = target.statusEffects.get(condition.statusId);
        switch (condition.statusId) {
            case 'poise': return (userStatus?.potency || 0) >= (condition.threshold ?? 0);
            case 'staggered': return target.staggerState.duration > 0;
            case 'defeated': return target.hp <= 0;
            default: const statusToCheck = targetStatus || userStatus; return (statusToCheck?.potency || 0) >= (condition.threshold ?? 0) || (statusToCheck?.count || 0) >= (condition.threshold ?? 0);
        }
    });
    return logic === 'OR' ? results.some(res => res) : results.every(res => res);
}

function getDynamicCoinPower(skill: Skill, attacker: Combatant, target: Combatant): number {
    let bonus = 0;
    if (skill.effects) {
        for (const effect of skill.effects) {
            if (effect.type === 'coinPowerBonus' && checkConditions(attacker, target, effect.conditions, effect.conditionLogic)) {
                const status = attacker.statusEffects.get(effect.statusId!) || target.statusEffects.get(effect.statusId!);
                const valueToCheck = status?.potency || 0;
                const calculatedBonus = Math.floor(valueToCheck / effect.threshold!) * effect.value!;
                bonus += Math.min(calculatedBonus, effect.maxValue!);
            }
        }
    }
    for (const status of attacker.statusEffects.values()) {
        const definition = statusDefinitions.get(status.id);
        if (definition?.behavior.modifyStat?.stat === 'coinPower') bonus += status.potency;
    }
    return skill.coinPower + bonus;
}

function applyStatus(target: Combatant, statusId: string, value: number, count: number, events: GameEvent[]) {
    const definition = statusDefinitions.get(statusId);
    if (!definition || definition.isMetaStatus) return;
    let existingStatus = target.statusEffects.get(statusId);
    if (existingStatus) {
        if (definition.properties.hasPotency) existingStatus.potency += value;
        if (definition.properties.hasCount) existingStatus.count += count;
    } else {
        existingStatus = { id: statusId, potency: value, count: count };
        if (definition.properties.hasCount && existingStatus.count === 0 && value > 0) existingStatus.count = 1;
        if (definition.properties.hasPotency && existingStatus.potency === 0 && count > 0) existingStatus.potency = 1;
    }
    target.statusEffects.set(statusId, existingStatus);
    events.push({ type: 'STATUS_APPLIED', targetName: target.name, statusId, statusName: definition.name, value, count, newPotency: existingStatus.potency, newCount: existingStatus.count });
}

function checkAndApplyStagger(combatant: Combatant, events: GameEvent[]) {
    const stagger = combatant.staggerState;
    const oldLevel = stagger.level;
    let thresholdsNewlyBroken = 0;
    combatant.staggerThresholds.forEach((thresholdPercent, index) => {
        if (combatant.hp < (combatant.maxHp * thresholdPercent) && !stagger.alreadyBrokenThresholds[index]) {
            stagger.alreadyBrokenThresholds[index] = true;
            thresholdsNewlyBroken++;
        }
    });
    if (thresholdsNewlyBroken > 0) {
        const wasAlreadyStaggered = stagger.duration > 0;
        if (!wasAlreadyStaggered) stagger.duration = 2;
        stagger.thresholdsBrokenThisTurn += thresholdsNewlyBroken;
        stagger.level = stagger.thresholdsBrokenThisTurn;
        if (stagger.level > oldLevel) {
            events.push({ type: 'STAGGER', targetName: combatant.name, newLevel: stagger.level, newVulnerability: STAGGER_VULNERABILITIES[stagger.level], wasAlreadyStaggered });
        }
    }
}

function executeAttack(attacker: Combatant, defender: Combatant, skill: Skill, coinsLeft: number, events: GameEvent[]) {
    events.push({ type: 'ATTACK_PHASE_START', attackerName: attacker.name });
    let currentAttackPower = skill.basePower;
    const coinReuseCounters = new Map<number, number>();
    const attackSequence = Array.from({ length: coinsLeft }, (_, k) => skill.coinCount - coinsLeft + k);
    let resistanceInfoPushed = false;

    for (let i = 0; i < attackSequence.length; i++) {
        const originalCoinIndex = attackSequence[i];
        handleStatusTrigger(attacker, 'onAttackCoin', 1, events);
        if (attacker.hp <= 0) break;

        const isCrit = Math.random() < (attacker.statusEffects.get('poise')?.potency || 0) * (statusDefinitions.get('poise')?.behavior.modifyCritChance?.chancePerPotency || 0);
        const staggerMultiplier = STAGGER_VULNERABILITIES[defender.staggerState.level];
        const isStaggered = defender.staggerState.level > 0;
        const physicalRes = isStaggered ? staggerMultiplier : (defender.resistances.physical[skill.physicalType] ?? 1.0);
        const sinRes = defender.resistances.sin[skill.sinType] ?? 1.0;
        let damageBonusMultiplier = 1;
        if (skill.effects) for (const effect of skill.effects) if (effect.type === 'damageBonus' && checkConditions(attacker, defender, effect.conditions)) damageBonusMultiplier += effect.value!;
        const finalMultiplier = physicalRes * sinRes * damageBonusMultiplier * (isCrit ? CRIT_DAMAGE_MULTIPLIER : 1);

        if (!resistanceInfoPushed) {
            events.push({ type: 'RESISTANCE_INFO', defenderName: defender.name, physicalRes, sinRes, finalMultiplier, isStaggered });
            resistanceInfoPushed = true;
        }

        const didFlipHeads = flipCoin(attacker.sp);
        currentAttackPower += didFlipHeads ? getDynamicCoinPower(skill, attacker, defender) : 0;
        const damageDealt = Math.floor(currentAttackPower * finalMultiplier);
        defender.hp -= damageDealt;
        events.push({
            type: 'ATTACK_COIN_HIT',
            attackerName: attacker.name,
            defenderName: defender.name,
            coinIndex: originalCoinIndex + 1,
            wasHeads: didFlipHeads,
            isCrit,
            damage: damageDealt,
            newHp: Math.max(0, defender.hp),
            finalPower: currentAttackPower // <-- ADDED
        });

        handleStatusTrigger(defender, 'onHit', 1, events);
        checkAndApplyStagger(defender, events);

        if (skill.effects) {
            for (const effect of skill.effects) {
                const target = effect.target === 'self' ? attacker : defender;
                const conditionMet = checkConditions(attacker, defender, effect.conditions, effect.conditionLogic);
                if (conditionMet) {
                    if (effect.trigger === 'On Hit' && effect.type === 'status' && effect.coinIndex === originalCoinIndex) {
                        applyStatus(target, effect.statusId!, effect.value || 0, effect.count || 0, events);
                    } else if (effect.trigger === 'After Attack' && effect.type === 'status' && effect.coinIndex === originalCoinIndex) {
                        applyStatus(attacker, effect.statusId!, effect.value || 0, effect.count || 0, events);
                    } else if (isCrit && effect.trigger === 'On Crit' && effect.coinIndex === originalCoinIndex) {
                        if (effect.type === 'status') {
                            applyStatus(target, effect.statusId!, effect.value || 0, effect.count || 0, events);
                        } else if (effect.type === 'reuseCoin') {
                            const currentReuses = coinReuseCounters.get(originalCoinIndex) || 0;
                            if (currentReuses < effect.maxReuses!) {
                                coinReuseCounters.set(originalCoinIndex, currentReuses + 1);
                                attackSequence.splice(i + 1, 0, originalCoinIndex);
                                events.push({ type: 'COIN_REUSE', combatantName: attacker.name, coinIndex: originalCoinIndex + 1, reusesLeft: effect.maxReuses! - (currentReuses + 1) });
                            }
                        }
                    }
                }
            }
        }
        // --- NEW ---
        // After all effects for a single coin have been processed, dispatch the finish event.
        events.push({ type: 'ATTACK_COIN_FINISH', attackerName: attacker.name, coinIndex: originalCoinIndex + 1 });
        // --- END NEW ---

        if (isCrit) handleStatusTrigger(attacker, 'onCrit', 1, events);
        if (defender.hp <= 0) break;
    }
}

function handleStatusTrigger(combatant: Combatant, trigger: 'onHit' | 'onClashIteration' | 'onAttackCoin' | 'onCrit', countReduction: number, events: GameEvent[]) {
    if (combatant.hp <= 0) return;
    for (const [statusId, status] of combatant.statusEffects.entries()) {
        const definition = statusDefinitions.get(statusId);
        const action = definition?.behavior?.[trigger as keyof StatusBehavior] as any;
        if (action && status.potency > 0) {
            const value = (action.damageSource === 'potency') ? status.potency : 0;
            if (action.effect === 'fixedDamage') {
                combatant.hp -= value;
                if(action.canStagger ?? true) checkAndApplyStagger(combatant, events);
            } else if (action.effect === 'spDamage') {
                combatant.sp = Math.max(MIN_SP, combatant.sp - value);
            }
            events.push({ type: 'STATUS_TRIGGER', message: action.message.replace('{damage}', value.toString()), targetName: combatant.name, newHp: Math.max(0, combatant.hp), newSp: combatant.sp });
        }
        const decay = definition?.behavior?.decay as any;
        if (decay?.[trigger]) {
            status.count -= countReduction;
            if (status.count <= 0) {
                events.push({ type: 'STATUS_FADE', combatantName: combatant.name, statusName: definition.name, reason: 'used up' });
                combatant.statusEffects.delete(statusId);
            }
        }
    }
}

function getOnUseClashPower(user: Combatant, target: Combatant, skill: Skill, events: GameEvent[]): number {
    let bonus = 0;
    if (!skill.effects) return bonus;
    for (const effect of skill.effects) {
        if (effect.trigger === 'On Use' && checkConditions(user, target, effect.conditions, effect.conditionLogic)) {
            if (effect.type === 'status') {
                applyStatus(effect.target === 'self' ? user : target, effect.statusId!, effect.value || 0, effect.count || 0, events);
            } else if (effect.type === 'clashPowerBonus') {
                bonus += effect.value!;
                events.push({ type: 'ON_USE_EFFECT', userName: user.name, skillName: skill.name, effectDescription: `gains +${effect.value} Clash Power.` });
            }
        }
    }
    return bonus;
}

function simulateUnopposedAttack(attacker: Combatant, defender: Combatant, events: GameEvent[]) {
    const skill = selectSkill(attacker, events);
    events.push({ type: 'SKILL_SELECT', combatantName: attacker.name, skillName: skill.name, physicalType: skill.physicalType, sinType: skill.sinType });
    getOnUseClashPower(attacker, defender, skill, events);

    const attackerData: ClashParticipantData = {
        skillName: skill.name,
        sinType: skill.sinType,
        coinPower: getDynamicCoinPower(skill, attacker, defender),
        finalPower: skill.basePower,
        coins: [],
        coinCount: skill.coinCount,
        originalCoinCount: skill.coinCount, // <-- ADD THIS
    };

    const defenderData: ClashParticipantData = {
        skillName: "Staggered",
        sinType: "Gloom",
        coinPower: 0,
        finalPower: 0,
        coins: [],
        coinCount: 0,
        originalCoinCount: 0, // <-- ADD THIS
    };

    // MODIFIED: Dispatch the new UNOPPOSED_ATTACK_SETUP event
    events.push({
        type: 'UNOPPOSED_ATTACK_SETUP',
        combatantAData: attacker.name.includes(" 1") ? attackerData : defenderData,
        combatantBData: attacker.name.includes(" 1") ? defenderData : attackerData,
    });

    // MODIFIED: Dispatch the new UNOPPOSED_ATTACK_BEGIN event
    events.push({
        type: 'UNOPPOSED_ATTACK_BEGIN',
        winnerName: attacker.name,
        loserName: defender.name,
    });

    events.push({ type: 'UNOPPOSED_ATTACK', attackerName: attacker.name, defenderName: defender.name, skillName: skill.name });
    executeAttack(attacker, defender, skill, skill.coinCount, events);
}

function simulateClash(participantA: Combatant, participantB: Combatant, events: GameEvent[]) {
    const skillA = selectSkill(participantA, events);
    events.push({ type: 'SKILL_SELECT', combatantName: participantA.name, skillName: skillA.name, physicalType: skillA.physicalType, sinType: skillA.sinType });
    const skillB = selectSkill(participantB, events);
    events.push({ type: 'SKILL_SELECT', combatantName: participantB.name, skillName: skillB.name, physicalType: skillB.physicalType, sinType: skillB.sinType });

    const clashBonusA = getOnUseClashPower(participantA, participantB, skillA, events);
    const clashBonusB = getOnUseClashPower(participantB, participantA, skillB, events);

    let coinsA = Array(skillA.coinCount).fill(1), coinsB = Array(skillB.coinCount).fill(1);
    let iteration = 1, MAX_ITERATIONS = 99;

    while (coinsA.length > 0 && coinsB.length > 0 && iteration <= MAX_ITERATIONS) {
        const coinPowerA = getDynamicCoinPower(skillA, participantA, participantB);
        const coinPowerB = getDynamicCoinPower(skillB, participantB, participantA);

        const flipsA = coinsA.map(() => flipCoin(participantA.sp));
        const flipsB = coinsB.map(() => flipCoin(participantB.sp));

        const powerA = skillA.basePower + flipsA.filter(Boolean).length * coinPowerA + clashBonusA;
        const powerB = skillB.basePower + flipsB.filter(Boolean).length * coinPowerB + clashBonusB;

        events.push({
            type: 'CLASH_UPDATE',
            clashIteration: iteration, // <-- ADD THIS
            combatantAData: {
                skillName: skillA.name,
                sinType: skillA.sinType,
                coinPower: coinPowerA,
                finalPower: powerA,
                coins: flipsA,
                coinCount: skillA.coinCount,
                originalCoinCount: skillA.coinCount,
            },
            combatantBData: {
                skillName: skillB.name,
                sinType: skillB.sinType,
                coinPower: coinPowerB,
                finalPower: powerB,
                coins: flipsB,
                coinCount: skillB.coinCount,
                originalCoinCount: skillB.coinCount,
            }
        });

        handleStatusTrigger(participantA, 'onClashIteration', 1, events);
        handleStatusTrigger(participantB, 'onClashIteration', 1, events);
        if (participantA.hp <= 0 || participantB.hp <= 0) break;

        if (powerA > powerB) coinsB.shift(); else if (powerB > powerA) coinsA.shift();
        iteration++;
    }

    if (iteration > MAX_ITERATIONS) { events.push({ type: 'DRAW', reason: 'Max clash iterations reached.' }); return; }
    if (coinsA.length > 0 && coinsB.length > 0) { return; }

    const [winner, loser, winnerSkill, coinsLeft] = coinsA.length > 0
        ? [participantA, participantB, skillA, coinsA.length]
        : coinsB.length > 0
            ? [participantB, participantA, skillB, coinsB.length]
            : [null, null, null, 0];

    if (winner && loser && winnerSkill) {
        applySanityChanges(winner, loser, iteration - 1, events);
        executeAttack(winner, loser, winnerSkill, coinsLeft, events);
    } else {
        events.push({ type: 'DRAW', reason: 'Both combatants lost all coins.' });
    }
}

function handleEndOfTurnEffects(combatant: Combatant, events: GameEvent[]) {
    if (combatant.hp <= 0) return;
    for (const [statusId, status] of combatant.statusEffects.entries()) {
        const definition = statusDefinitions.get(statusId)!;
        const onEndOfTurn = definition.behavior.onEndOfTurn;
        if (onEndOfTurn && status.potency > 0 && (definition.properties.hasCount ? status.count > 0 : true)) {
            if (onEndOfTurn.effect === 'damage' && onEndOfTurn.damageSource === 'potency') {
                const damage = status.potency;
                combatant.hp -= damage;
                checkAndApplyStagger(combatant, events);
                const message = onEndOfTurn.message.replace('{damage}', damage.toString());
                events.push({ type: 'END_OF_TURN_EFFECT', message, targetName: combatant.name, newHp: Math.max(0, combatant.hp) });
            }
        }

        const decay = definition.behavior.decay as any;
        if (decay?.onTurnEnd) status.count -= decay.onTurnEnd;
        if (decay === 'count' && definition.id === 'burn') status.count--;

        if (status.count <= 0) {
            events.push({ type: 'STATUS_FADE', combatantName: combatant.name, statusName: definition.name, reason: 'duration ended' });
            combatant.statusEffects.delete(statusId);
        }
    }
}

// --- Simulation Runner ---
export function createCombatant(unitId: string, nameCounts: Map<string, number>): Combatant {
    const data = participantData[unitId];
    if (!data) throw new Error(`Could not find data for unit ID "${unitId}"`);
    const count = (nameCounts.get(data.name) || 0) + 1;
    nameCounts.set(data.name, count);
    const finalName = count > 1 ? `${data.name} ${count}` : data.name;
    const initialDeck = data.type === 'sinner' ? createSkillDeck() : [];
    if (data.type === 'sinner') shuffleDeck(initialDeck);
    const staggerState: StaggerState = { level: 0, duration: 0, thresholdsBrokenThisTurn: 0, alreadyBrokenThresholds: Array(data.staggerThresholds?.length || 0).fill(false) };
    return { ...data, name: finalName, maxHp: data.hp, skillDeck: initialDeck, statusEffects: new Map(), staggerState };
}

export function runTurn(combatantA: Combatant, combatantB: Combatant, turn: number): GameEvent[] {
    const events: GameEvent[] = [];
    events.push({ type: 'TURN_START', turnNumber: turn });

    [combatantA, combatantB].forEach(c => {
        for (const [statusId, status] of c.statusEffects.entries()) {
            const definition = statusDefinitions.get(statusId)!;
            if (definition.behavior.decay === 'onTurnStart') {
                events.push({ type: 'STATUS_FADE', combatantName: c.name, statusName: definition.name, reason: 'wore off at turn start' });
                c.statusEffects.delete(statusId);
            }
        }
        c.staggerState.thresholdsBrokenThisTurn = 0;
        if (c.staggerState.duration > 0) {
            c.staggerState.duration--;
            if (c.staggerState.duration === 0) {
                events.push({ type: 'STATUS_FADE', combatantName: c.name, statusName: 'Stagger', reason: 'recovered' });
                c.staggerState.level = 0;
                c.staggerState.alreadyBrokenThresholds.fill(false);
            }
        }
    });

    [combatantA, combatantB].forEach(c => events.push({ type: 'COMBATANT_STATE', combatantName: c.name, hp: c.hp, sp: c.sp, staggerDuration: c.staggerState.duration, statuses: Array.from(c.statusEffects.values()) }));

    const isAStaggered = combatantA.staggerState.duration > 0, isBStaggered = combatantB.staggerState.duration > 0;
    if (isAStaggered && isBStaggered) {
        events.push({ type: 'ACTION_SKIPPED', combatantName: combatantA.name, reason: 'Staggered' });
        events.push({ type: 'ACTION_SKIPPED', combatantName: combatantB.name, reason: 'Staggered' });
    } else if (isAStaggered) {
        events.push({ type: 'ACTION_SKIPPED', combatantName: combatantA.name, reason: 'Staggered' });
        simulateUnopposedAttack(combatantB, combatantA, events);
    } else if (isBStaggered) {
        events.push({ type: 'ACTION_SKIPPED', combatantName: combatantB.name, reason: 'Staggered' });
        simulateUnopposedAttack(combatantA, combatantB, events);
    } else {
        simulateClash(combatantA, combatantB, events);
    }

    if (combatantA.hp > 0) handleEndOfTurnEffects(combatantA, events);
    if (combatantB.hp > 0) handleEndOfTurnEffects(combatantB, events);

    return events;
}

