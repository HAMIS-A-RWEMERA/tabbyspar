import { db, isDatabaseConfigured } from './index.ts';
import { tournaments, liveBallots, users } from './schema.ts';
import { eq, and } from 'drizzle-orm';

// In-memory fallback stores when PostgreSQL/Cloud SQL is not provisioned
const memoryUsers = new Map<string, any>();
const memoryTournaments = new Map<string, any>();
const memoryLiveBallots = new Map<string, any>();

export async function getOrCreateUser(uid: string, email: string, name?: string) {
  if (!isDatabaseConfigured) {
    if (memoryUsers.has(uid)) {
      return memoryUsers.get(uid);
    }
    const record = { id: memoryUsers.size + 1, uid, email, name: name ?? null, createdAt: new Date() };
    memoryUsers.set(uid, record);
    return record;
  }

  try {
    const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (existing.length > 0) {
      return existing[0];
    }
    const inserted = await db.insert(users).values({ uid, email, name }).returning();
    return inserted[0];
  } catch (err) {
    console.warn('getOrCreateUser DB fallback to memory:', err);
    if (memoryUsers.has(uid)) return memoryUsers.get(uid);
    const record = { id: memoryUsers.size + 1, uid, email, name: name ?? null, createdAt: new Date() };
    memoryUsers.set(uid, record);
    return record;
  }
}

export async function saveTournament(tournamentData: any, ownerUid: string) {
  const id = tournamentData.id;

  const saveInMemory = () => {
    const existing = memoryTournaments.get(id);
    const record = {
      id,
      ownerUid: existing?.ownerUid || ownerUid,
      name: tournamentData.name,
      format: tournamentData.format,
      currentRound: tournamentData.currentRound,
      totalRounds: tournamentData.totalRounds,
      prepTimeMinutes: tournamentData.prepTimeMinutes,
      tournamentData: JSON.stringify(tournamentData),
      createdAt: existing?.createdAt || new Date(),
      updatedAt: new Date(),
    };
    memoryTournaments.set(id, record);
    return record;
  };

  if (!isDatabaseConfigured) {
    return saveInMemory();
  }

  try {
    const existing = await db.select().from(tournaments).where(eq(tournaments.id, id)).limit(1);

    if (existing.length > 0) {
      const updated = await db
        .update(tournaments)
        .set({
          name: tournamentData.name,
          format: tournamentData.format,
          currentRound: tournamentData.currentRound,
          totalRounds: tournamentData.totalRounds,
          prepTimeMinutes: tournamentData.prepTimeMinutes,
          tournamentData: JSON.stringify(tournamentData),
          updatedAt: new Date(),
        })
        .where(eq(tournaments.id, id))
        .returning();
      return updated[0];
    } else {
      const inserted = await db
        .insert(tournaments)
        .values({
          id,
          ownerUid,
          name: tournamentData.name,
          format: tournamentData.format,
          currentRound: tournamentData.currentRound,
          totalRounds: tournamentData.totalRounds,
          prepTimeMinutes: tournamentData.prepTimeMinutes,
          tournamentData: JSON.stringify(tournamentData),
        })
        .returning();
      return inserted[0];
    }
  } catch (err) {
    console.warn('saveTournament DB fallback to memory:', err);
    return saveInMemory();
  }
}

export async function getTournamentById(id: string) {
  if (!isDatabaseConfigured) {
    const rec = memoryTournaments.get(id);
    return rec ? JSON.parse(rec.tournamentData) : null;
  }

  try {
    const records = await db.select().from(tournaments).where(eq(tournaments.id, id)).limit(1);
    if (records.length === 0) return null;
    return JSON.parse(records[0].tournamentData);
  } catch (err) {
    console.warn('getTournamentById DB fallback to memory:', err);
    const rec = memoryTournaments.get(id);
    return rec ? JSON.parse(rec.tournamentData) : null;
  }
}

export async function publishLiveBallotSlots(
  tournamentId: string,
  roundNumber: number,
  pairings: any[],
  teams: any[],
  adjudicators: any[]
) {
  const publishInMemory = () => {
    const results = [];
    for (const p of pairings) {
      const ballotId = `${tournamentId}-r${roundNumber}-${p.id}`;
      const govTeam = teams.find((t: any) => t.id === p.govTeamId);
      const oppTeam = teams.find((t: any) => t.id === p.oppTeamId);
      const chair = adjudicators.find((a: any) => a.id === p.chairId);
      const pin = p.pin || Math.floor(1000 + Math.random() * 9000).toString();

      if (!memoryLiveBallots.has(ballotId)) {
        const record = {
          id: ballotId,
          tournamentId,
          roundNumber,
          roomName: p.roomName,
          pin,
          chairName: chair?.name || 'Chair Adjudicator',
          govTeamName: govTeam?.name || 'Proposition',
          oppTeamName: oppTeam?.name || 'Opposition',
          isSubmitted: p.ballotSubmitted || false,
          winner: p.wsdcBallot?.winner || null,
          ballotPayload: p.wsdcBallot ? JSON.stringify(p.wsdcBallot) : null,
          submittedAt: null,
          createdAt: new Date(),
        };
        memoryLiveBallots.set(ballotId, record);
        results.push(record);
      } else {
        results.push(memoryLiveBallots.get(ballotId));
      }
    }
    return results;
  };

  if (!isDatabaseConfigured) {
    return publishInMemory();
  }

  try {
    const results = [];
    for (const p of pairings) {
      const ballotId = `${tournamentId}-r${roundNumber}-${p.id}`;
      const govTeam = teams.find((t: any) => t.id === p.govTeamId);
      const oppTeam = teams.find((t: any) => t.id === p.oppTeamId);
      const chair = adjudicators.find((a: any) => a.id === p.chairId);

      // Generate consistent 4-digit PIN for this room
      const pin = p.pin || Math.floor(1000 + Math.random() * 9000).toString();

      const existing = await db.select().from(liveBallots).where(eq(liveBallots.id, ballotId)).limit(1);

      if (existing.length === 0) {
        const inserted = await db
          .insert(liveBallots)
          .values({
            id: ballotId,
            tournamentId,
            roundNumber,
            roomName: p.roomName,
            pin,
            chairName: chair?.name || 'Chair Adjudicator',
            govTeamName: govTeam?.name || 'Proposition',
            oppTeamName: oppTeam?.name || 'Opposition',
            isSubmitted: p.ballotSubmitted || false,
            winner: p.wsdcBallot?.winner || null,
            ballotPayload: p.wsdcBallot ? JSON.stringify(p.wsdcBallot) : null,
          })
          .returning();
        results.push(inserted[0]);
      } else {
        results.push(existing[0]);
      }
    }
    return results;
  } catch (err) {
    console.warn('publishLiveBallotSlots DB fallback to memory:', err);
    return publishInMemory();
  }
}

export async function getLiveBallotsForRound(tournamentId: string, roundNumber: number) {
  const getFromMemory = () =>
    Array.from(memoryLiveBallots.values()).filter(
      (b) => b.tournamentId === tournamentId && b.roundNumber === roundNumber
    );

  if (!isDatabaseConfigured) {
    return getFromMemory();
  }

  try {
    return await db
      .select()
      .from(liveBallots)
      .where(and(eq(liveBallots.tournamentId, tournamentId), eq(liveBallots.roundNumber, roundNumber)));
  } catch (err) {
    console.warn('getLiveBallotsForRound DB fallback to memory:', err);
    return getFromMemory();
  }
}

export async function submitLiveBallot(ballotId: string, pin: string, ballotData: any) {
  const submitInMemory = () => {
    const record = memoryLiveBallots.get(ballotId);
    if (!record) {
      throw new Error('Ballot room not found');
    }
    if (record.pin !== pin) {
      throw new Error('Invalid room PIN. Please check the PIN provided by the Tab Director.');
    }
    const updated = {
      ...record,
      isSubmitted: true,
      winner: ballotData.winner,
      ballotPayload: JSON.stringify(ballotData),
      submittedAt: new Date(),
    };
    memoryLiveBallots.set(ballotId, updated);
    return updated;
  };

  if (!isDatabaseConfigured) {
    return submitInMemory();
  }

  try {
    const record = await db.select().from(liveBallots).where(eq(liveBallots.id, ballotId)).limit(1);
    if (record.length === 0) {
      throw new Error('Ballot room not found');
    }
    if (record[0].pin !== pin) {
      throw new Error('Invalid room PIN. Please check the PIN provided by the Tab Director.');
    }

    const updated = await db
      .update(liveBallots)
      .set({
        isSubmitted: true,
        winner: ballotData.winner,
        ballotPayload: JSON.stringify(ballotData),
        submittedAt: new Date(),
      })
      .where(eq(liveBallots.id, ballotId))
      .returning();

    return updated[0];
  } catch (err) {
    console.error('submitLiveBallot error:', err);
    throw new Error(err instanceof Error ? err.message : 'Failed to submit ballot', { cause: err });
  }
}
