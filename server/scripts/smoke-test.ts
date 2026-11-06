// End-to-end check of the lobby flow: starts a server on a random port,
// connects real socket.io clients and asserts on the results.
// Run: npm run smoke
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";
import { io as connect, type Socket } from "socket.io-client";
import { createGameServer } from "../src/server.js";
import type {
  ClientToServerEvents,
  Result,
  RoomState,
  ServerToClientEvents,
  Session,
} from "../../shared/types.js";

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

const GRACE_MS = 300;
const { httpServer, io } = createGameServer({
  clientOrigin: "*",
  reconnectGraceMs: GRACE_MS,
  timing: { countdownMs: 100, revealMs: 100, minCodeRoundMs: 0 },
  roundMsOverride: 400,
  // Fake judge: passes any code containing "SOLVED", after a short delay.
  judge: async (req) => {
    await sleep(30);
    const passed = req.code.includes("SOLVED") ? req.tests.length : 0;
    return { status: passed ? "passed" : "failed", passed, total: req.tests.length, tests: [] };
  },
});
await new Promise<void>((r) => httpServer.listen(0, r));
const url = `http://localhost:${(httpServer.address() as AddressInfo).port}`;

const clients: Client[] = [];
function newClient(): Promise<Client> {
  const c: Client = connect(url, { transports: ["websocket"], reconnection: false });
  clients.push(c);
  return new Promise((r) => c.on("connect", () => r(c)));
}
const nextState = (c: Client) => new Promise<RoomState>((r) => c.once("room:state", r));
function expectOk<T>(res: Result<T>): T {
  assert.ok(res.ok, `expected ok, got: ${!res.ok && res.error}`);
  return res.data;
}
function expectError<T>(res: Result<T>, includes: string) {
  assert.ok(!res.ok, "expected an error");
  assert.match(res.error, new RegExp(includes, "i"));
}
const summary = (s: RoomState) => s.players.map((p) => [p.nickname, p.isHost, p.connected]);

let passed = 0;
async function test(name: string, fn: () => Promise<void>) {
  await fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

try {
  let host = await newClient();
  const alice = await newClient();
  const bob = await newClient();
  let code = "";
  let hostSession: Session;

  await test("host creates a room with custom settings", async () => {
    const { state, session } = expectOk(
      await host.emitWithAck("room:create", {
        nickname: "  Host  ",
        settings: { language: "cpp", difficulty: "intermediate" },
      }),
    );
    code = state.code;
    hostSession = session;
    assert.match(code, /^[A-Z2-9]{5}$/);
    assert.equal(session.code, code);
    assert.equal(state.status, "lobby");
    assert.equal(state.settings.language, "cpp");
    assert.equal(state.settings.roundCount, 5);
    assert.deepEqual(summary(state), [["Host", true, true]]);
    assert.ok(!JSON.stringify(state).includes(session.token), "token must not leak into room state");
  });

  await test("rejects invalid settings on create", async () => {
    const c = await newClient();
    expectError(await c.emitWithAck("room:create", { nickname: "X", settings: { roundCount: 99 } }), "round count");
    expectError(await c.emitWithAck("room:create", { nickname: "X", settings: { language: "java" as never } }), "language");
  });

  await test("player joins with lowercase code; everyone gets the update", async () => {
    const hostUpdate = nextState(host);
    const { state } = expectOk(await alice.emitWithAck("room:join", { code: code.toLowerCase(), nickname: "Alice" }));
    assert.equal(state.players.length, 2);
    assert.equal((await hostUpdate).players.length, 2);
  });

  await test("join errors: unknown room, duplicate nickname, empty nickname, already seated", async () => {
    expectError(await bob.emitWithAck("room:join", { code: "ZZZZZ", nickname: "Bob" }), "not found");
    expectError(await bob.emitWithAck("room:join", { code, nickname: "alice" }), "taken");
    expectError(await bob.emitWithAck("room:join", { code, nickname: "   " }), "required");
    expectError(await alice.emitWithAck("room:join", { code, nickname: "Alice2" }), "already in a room");
  });

  await test("only the host can change settings", async () => {
    expectError(await alice.emitWithAck("room:updateSettings", { roundCount: 4 }), "only the host");
    const aliceUpdate = nextState(alice);
    const state = expectOk(await host.emitWithAck("room:updateSettings", { roundCount: 4, modes: ["numeric_puzzle"] }));
    assert.equal(state.settings.roundCount, 4);
    assert.deepEqual((await aliceUpdate).settings.modes, ["numeric_puzzle"]);
    expectError(await host.emitWithAck("room:updateSettings", { modes: [] }), "at least one");
  });

  await test("refresh: host drops, seat is held, resume restores host role", async () => {
    const offline = nextState(alice);
    host.disconnect();
    assert.deepEqual(summary(await offline), [["Host", true, false], ["Alice", false, true]]);

    host = await newClient();
    const online = nextState(alice);
    const { state, session } = expectOk(await host.emitWithAck("room:resume", { code, token: hostSession.token }));
    assert.equal(session.playerId, hostSession.playerId);
    assert.deepEqual(summary(state), [["Host", true, true], ["Alice", false, true]]);
    assert.deepEqual(summary(await online), summary(state));
    expectOk(await host.emitWithAck("room:updateSettings", { roundCount: 5 }));
  });

  await test("resume rejects a wrong token or unknown room", async () => {
    const c = await newClient();
    expectError(await c.emitWithAck("room:resume", { code, token: "nope" }), "expired");
    expectError(await c.emitWithAck("room:resume", { code: "ZZZZZ", token: hostSession.token }), "expired");
  });

  await test("same session opened in a second tab replaces the first", async () => {
    const tab2 = await newClient();
    const replaced = new Promise<void>((r) => host.once("session:replaced", r));
    expectOk(await tab2.emitWithAck("room:resume", { code, token: hostSession.token }));
    await replaced;
    await sleep(50);
    // The old tab closing must not mark the player offline.
    const state = expectOk(await tab2.emitWithAck("room:updateSettings", { roundCount: 4 }));
    assert.deepEqual(summary(state), [["Host", true, true], ["Alice", false, true]]);
    host = tab2;
  });

  await test("after the grace period the player is removed and host passes on", async () => {
    const removed = new Promise<RoomState>((r) =>
      alice.on("room:state", (s) => s.players.length === 1 && r(s)),
    );
    host.disconnect();
    assert.deepEqual(summary(await removed), [["Alice", true, true]]);
    const c = await newClient();
    expectError(await c.emitWithAck("room:resume", { code, token: hostSession.token }), "expired");
  });

  await test("start locks settings, blocks joins, but allows resume", async () => {
    const { session: bobSession } = expectOk(await bob.emitWithAck("room:join", { code, nickname: "Bob" }));
    expectError(await bob.emitWithAck("room:start"), "only the host");
    const state = expectOk(await alice.emitWithAck("room:start"));
    assert.equal(state.status, "playing");
    expectError(await alice.emitWithAck("room:updateSettings", { roundCount: 5 }), "locked");
    const late = await newClient();
    expectError(await late.emitWithAck("room:join", { code, nickname: "Late" }), "already started");

    bob.disconnect();
    const bobAgain = await newClient();
    const resumed = expectOk(await bobAgain.emitWithAck("room:resume", { code, token: bobSession.token }));
    assert.notEqual(resumed.state.status, "lobby");
  });

  await test("explicit leave removes the player immediately", async () => {
    const c = await newClient();
    const { state } = expectOk(await c.emitWithAck("room:create", { nickname: "Solo" }));
    const { session: s2 } = expectOk(await (await newClient()).emitWithAck("room:join", { code: state.code, nickname: "Two" }));
    c.emit("room:leave");
    await sleep(50);
    const again = await newClient();
    const res = expectOk(await again.emitWithAck("room:resume", { code: state.code, token: s2.token }));
    assert.deepEqual(summary(res.state), [["Two", true, true]]);
  });


  await test("a full match over sockets: live scoreboard, timed rounds, back to lobby", async () => {
    const p1 = await newClient();
    const p2 = await newClient();
    const { state: s0 } = expectOk(
      await p1.emitWithAck("room:create", { nickname: "P1", settings: { roundCount: 3, modes: ["numeric_puzzle"] } }),
    );
    expectOk(await p2.emitWithAck("room:join", { code: s0.code, nickname: "P2" }));
    const phase = (c: Client, p: string, round?: number) =>
      new Promise<RoomState>((r) =>
        c.on("room:state", (s) => s.game?.phase === p && (round === undefined || s.game.round === round) && r(s)),
      );

    const q1 = phase(p2, "question", 1);
    expectOk(await p1.emitWithAck("room:start"));
    const question = (await q1).game!;
    assert.ok(question.phaseEndsAt! > Date.now(), "deadline is in the future");

    // P1 answers; P2 sees the scoreboard move without seeing the answer.
    const p2Sees = new Promise<RoomState>((r) => p2.on("room:state", (s) => s.game?.answered.length === 1 && r(s)));
    const fb = expectOk(await p1.emitWithAck("game:answer", { round: 1, answer: "123456789" }));
    assert.deepEqual(fb, { locked: true }, "no right/wrong until the reveal");
    assert.ok(!JSON.stringify(await p2Sees).includes("123456789"), "answers stay hidden until reveal");

    // Nobody else answers: the round times out on its own, then the next starts.
    const between = await phase(p2, "reveal", 1);
    assert.ok(!JSON.stringify(between).includes("123456789"), "answers stay hidden between rounds");
    await phase(p2, "question", 2);
    const finished = await phase(p2, "finished");
    assert.equal(finished.status, "finished");
    const recap = finished.game!.recap!;
    assert.equal(recap.length, 3);
    assert.equal(recap[0]!.results.find((r) => r.answer !== null)!.answer, "123456789", "revealed at the end");

    expectError(await p2.emitWithAck("game:backToLobby"), "only the host");
    const lobby = expectOk(await p1.emitWithAck("game:backToLobby"));
    assert.equal(lobby.status, "lobby");
    assert.equal(lobby.game, null);
  });


  await test("code round over sockets: judging, private result, everyone's progress", async () => {
    const p1 = await newClient();
    const p2 = await newClient();
    const { state: s0 } = expectOk(
      await p1.emitWithAck("room:create", { nickname: "C1", settings: { roundCount: 3, modes: ["classic_race"] } }),
    );
    expectOk(await p2.emitWithAck("room:join", { code: s0.code, nickname: "C2" }));
    const q1 = new Promise<RoomState>((r) => p2.on("room:state", (s) => s.game?.phase === "question" && r(s)));
    expectOk(await p1.emitWithAck("room:start"));
    const { game } = await q1;
    assert.equal(game!.question!.input.kind, "code");

    let p2GotResult = false;
    p2.on("game:codeResult", () => (p2GotResult = true));
    const p1Result = new Promise((r) => p1.once("game:codeResult", r));
    const p2SeesSolved = new Promise<RoomState>((r) =>
      p2.on("room:state", (s) => s.game?.progress?.[s.players[0]!.id]?.solved && r(s)),
    );
    expectOk(await p1.emitWithAck("game:submitCode", { round: 1, code: "print('SOLVED')" }));
    const feedback = (await p1Result) as { status: string; points: number };
    assert.equal(feedback.status, "passed");
    assert.ok(feedback.points >= 500);
    await p2SeesSolved;
    assert.equal(p2GotResult, false, "results go only to the submitter");
  });


  await test("public rooms: watchers see them appear, fill and switch to in-game live", async () => {
    const watcher = await newClient();
    const host = await newClient();
    const initial = await watcher.emitWithAck("rooms:watch");
    assert.ok(Array.isArray(initial));
    const next = (pred: (l: { code: string; playerCount: number }[]) => boolean) =>
      new Promise<{ code: string; playerCount: number }[]>((r) => watcher.on("rooms:public", (l) => pred(l) && r(l)));

    const appears = next((l) => l.some((r) => r.code.length === 5));
    const { state } = expectOk(await host.emitWithAck("room:create", { nickname: "Pub", settings: { visibility: "public" } }));
    assert.ok((await appears).some((r) => r.code === state.code));

    const fills = next((l) => l.some((r) => r.code === state.code && r.playerCount === 2));
    expectOk(await (await newClient()).emitWithAck("room:join", { code: state.code, nickname: "Guest" }));
    await fills;

    const playing = new Promise((r) =>
      watcher.on("rooms:public", (l) => l.some((x) => x.code === state.code && x.status === "playing") && r(l)),
    );
    expectOk(await host.emitWithAck("room:start"));
    await playing;
    watcher.emit("rooms:unwatch");
  });

  console.log(`\n${passed} passed`);
} finally {
  clients.forEach((c) => c.disconnect());
  io.close();
}
