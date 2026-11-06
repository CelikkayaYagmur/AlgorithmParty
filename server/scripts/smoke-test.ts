// End-to-end check of the lobby flow: starts a server on a random port,
// connects real socket.io clients and asserts on the results.
// Run: npm run smoke
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { io as connect, type Socket } from "socket.io-client";
import { createGameServer } from "../src/server.js";
import type {
  ClientToServerEvents,
  Result,
  RoomState,
  ServerToClientEvents,
} from "../../shared/types.js";

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

const { httpServer, io } = createGameServer("*");
await new Promise<void>((r) => httpServer.listen(0, r));
const url = `http://localhost:${(httpServer.address() as AddressInfo).port}`;

const clients: Client[] = [];
function newClient(): Promise<Client> {
  const c: Client = connect(url, { transports: ["websocket"] });
  clients.push(c);
  return new Promise((r) => c.on("connect", () => r(c)));
}
const nextState = (c: Client) => new Promise<RoomState>((r) => c.once("room:state", r));
const expectOk = (res: Result<RoomState>) => {
  assert.ok(res.ok, `expected ok, got: ${!res.ok && res.error}`);
  return res.data;
};
const expectError = (res: Result<RoomState>, includes: string) => {
  assert.ok(!res.ok, "expected an error");
  assert.match(res.error, new RegExp(includes, "i"));
};

let passed = 0;
async function test(name: string, fn: () => Promise<void>) {
  await fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

try {
  const host = await newClient();
  const alice = await newClient();
  const bob = await newClient();
  let code = "";

  await test("host creates a room with custom settings", async () => {
    const state = expectOk(
      await host.emitWithAck("room:create", {
        nickname: "  Host  ",
        settings: { language: "cpp", difficulty: "intermediate" },
      }),
    );
    code = state.code;
    assert.match(code, /^[A-Z2-9]{5}$/);
    assert.equal(state.status, "lobby");
    assert.equal(state.settings.language, "cpp");
    assert.equal(state.settings.roundCount, 5);
    assert.deepEqual(state.players.map((p) => [p.nickname, p.isHost]), [["Host", true]]);
  });

  await test("rejects invalid settings on create", async () => {
    const c = await newClient();
    expectError(await c.emitWithAck("room:create", { nickname: "X", settings: { roundCount: 99 } }), "round count");
    expectError(await c.emitWithAck("room:create", { nickname: "X", settings: { language: "java" as never } }), "language");
  });

  await test("player joins with lowercase code; everyone gets the update", async () => {
    const hostUpdate = nextState(host);
    const state = expectOk(await alice.emitWithAck("room:join", { code: code.toLowerCase(), nickname: "Alice" }));
    assert.equal(state.players.length, 2);
    assert.equal((await hostUpdate).players.length, 2);
  });

  await test("join errors: unknown room, duplicate nickname, empty nickname", async () => {
    expectError(await bob.emitWithAck("room:join", { code: "ZZZZZ", nickname: "Bob" }), "not found");
    expectError(await bob.emitWithAck("room:join", { code, nickname: "alice" }), "taken");
    expectError(await bob.emitWithAck("room:join", { code, nickname: "   " }), "required");
  });

  await test("only the host can change settings", async () => {
    expectError(await alice.emitWithAck("room:updateSettings", { roundCount: 4 }), "only the host");
    const aliceUpdate = nextState(alice);
    const state = expectOk(await host.emitWithAck("room:updateSettings", { roundCount: 4, modes: ["numeric_puzzle"] }));
    assert.equal(state.settings.roundCount, 4);
    assert.deepEqual((await aliceUpdate).settings.modes, ["numeric_puzzle"]);
    expectError(await host.emitWithAck("room:updateSettings", { modes: [] }), "at least one");
  });

  await test("host leaving passes the host role on", async () => {
    const aliceUpdate = nextState(alice);
    host.disconnect();
    const state = await aliceUpdate;
    assert.deepEqual(state.players.map((p) => [p.nickname, p.isHost]), [["Alice", true]]);
  });

  await test("start locks settings and blocks new joins", async () => {
    expectOk(await bob.emitWithAck("room:join", { code, nickname: "Bob" }));
    expectError(await bob.emitWithAck("room:start"), "only the host");
    const state = expectOk(await alice.emitWithAck("room:start"));
    assert.equal(state.status, "playing");
    expectError(await alice.emitWithAck("room:updateSettings", { roundCount: 5 }), "locked");
    const late = await newClient();
    expectError(await late.emitWithAck("room:join", { code, nickname: "Late" }), "already started");
  });

  console.log(`\n${passed} passed`);
} finally {
  clients.forEach((c) => c.disconnect());
  io.close();
}
