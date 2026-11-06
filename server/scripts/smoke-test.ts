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
const { httpServer, io } = createGameServer({ clientOrigin: "*", reconnectGraceMs: GRACE_MS });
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
    assert.equal(resumed.state.status, "playing");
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

  console.log(`\n${passed} passed`);
} finally {
  clients.forEach((c) => c.disconnect());
  io.close();
}
