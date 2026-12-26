import {
	create,
	type DescMethodUnary,
	fromBinary,
	toBinary,
} from "@bufbuild/protobuf";
import {
	Code,
	ConnectError,
	createRouterTransport,
	type Transport,
} from "@connectrpc/connect";
import {
	AuthService,
	CreateUserRequestSchema,
	ListUsersRequestSchema,
	ListUsersResponseSchema,
	UserRole,
} from "@kyanite/schema/schema/v1/auth_pb";
import {
	ListInventoryRequestSchema,
	ListInventoryResponseSchema,
} from "@kyanite/schema/schema/v1/node_pb";
import {
	GetSettingsRequestSchema,
	GetSettingsResponseSchema,
} from "@kyanite/schema/schema/v1/settings_pb";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
	createMockConnectTransport,
	mj11Bmc,
	rackMixed,
} from "#lib/mock/index.ts";
import { createHttpTransport } from "./connect";
import { ConnectTransport, UnsupportedSubjectError } from "./connect-transport";
import { rpcFor, rpcMethods } from "./rpc";
import { requestSubjects } from "./subjects";
import { isUnanswered } from "./unanswered";

const inventoryRequest = toBinary(
	ListInventoryRequestSchema,
	create(ListInventoryRequestSchema, {}),
);

describe("rpc table", () => {
	it("maps every request subject to a schema.v1 unary RPC", () => {
		for (const subject of Object.values(requestSubjects)) {
			const method = rpcFor(subject);
			expect(method, subject).toBeDefined();
			expect(method?.parent.typeName).toMatch(/^schema\.v1\./);
		}
		expect(Object.keys(rpcMethods).sort()).toEqual(
			Object.values(requestSubjects).sort(),
		);
	});

	it("maps each subject to a distinct RPC", () => {
		const names = Object.values(rpcMethods).map(
			(m) => `${m.parent.typeName}/${m.name}`,
		);
		expect(new Set(names).size).toBe(names.length);
	});

	it("has no mapping for stream subjects", () => {
		expect(rpcFor("telemetry.bmc-1.cpu")).toBeUndefined();
		expect(rpcFor("serial.bmc-1.out")).toBeUndefined();
	});
});

describe("mock scenarios over the rpc table", () => {
	it("binds every route to the schemas of the RPC its subject maps to", () => {
		for (const scenario of [mj11Bmc, rackMixed]) {
			for (const [subject, route] of Object.entries(scenario.requests ?? {})) {
				const method = rpcFor(subject);
				expect(method, `${scenario.name} ${subject}`).toBeDefined();
				expect(route.request).toBe(method?.input);
				expect(route.response).toBe(method?.output);
			}
		}
	});
});

describe("ConnectTransport", () => {
	it("reports the connect kind and no stream path", () => {
		const t = new ConnectTransport(createMockConnectTransport(mj11Bmc));
		expect(t.kind).toBe("connect");
		expect(t.streams).toBe(false);
	});

	it("answers a request as protobuf bytes from the mapped RPC", async () => {
		const t = new ConnectTransport(createMockConnectTransport(mj11Bmc));

		const reply = fromBinary(
			ListInventoryResponseSchema,
			await t.request(requestSubjects.inventoryList, inventoryRequest),
		);

		expect(reply.nodes.map((n) => n.id)).toEqual(["mj11-bmc"]);
		expect(reply.nodes[0]?.capabilities?.powerControl).toBe(true);
		expect(reply.nodes[0]?.capabilities?.kvm).toBe(false);
		expect(reply.nodes[0]?.capabilities?.metrics).toEqual([]);
	});

	it("carries request fields and mutations through to the backend", async () => {
		const t = new ConnectTransport(createMockConnectTransport(mj11Bmc));

		await t.request(
			requestSubjects.usersCreate,
			toBinary(
				CreateUserRequestSchema,
				create(CreateUserRequestSchema, {
					username: "ops",
					password: "correct horse battery",
					role: UserRole.OPERATOR,
				}),
			),
		);
		const list = fromBinary(
			ListUsersResponseSchema,
			await t.request(
				requestSubjects.usersList,
				toBinary(ListUsersRequestSchema, create(ListUsersRequestSchema, {})),
			),
		);

		expect(list.users.map((u) => u.username)).toContain("ops");
		expect(list.users.find((u) => u.username === "ops")?.role).toBe(
			UserRole.OPERATOR,
		);
	});

	it("rejects a subject without a Connect mapping", async () => {
		const t = new ConnectTransport(createMockConnectTransport(mj11Bmc));
		await expect(
			t.request("telemetry.bmc-1.cpu", new Uint8Array()),
		).rejects.toBeInstanceOf(UnsupportedSubjectError);
	});

	it("surfaces an RPC the backend does not implement as a Connect error", async () => {
		const t = new ConnectTransport(createMockConnectTransport(mj11Bmc));
		// mj11-bmc has no switch routes.
		await expect(
			t.request(requestSubjects.switchDetail, new Uint8Array()),
		).rejects.toMatchObject({ code: Code.Unimplemented });
	});

	it("subscribes inertly and refuses to publish", () => {
		const onMessage = vi.fn();
		const t = new ConnectTransport(createMockConnectTransport(mj11Bmc));

		t.subscribe("telemetry.>", onMessage).unsubscribe();

		expect(onMessage).not.toHaveBeenCalled();
		expect(() => t.publish("serial.x.in", new Uint8Array([1]))).toThrow(
			/no stream path/,
		);
	});

	it("passes the request timeout to the transport", async () => {
		const unary = vi.fn(
			async (
				method: DescMethodUnary,
				_signal: AbortSignal | undefined,
				_timeoutMs: number | undefined,
			) => ({ message: create(method.output, {}) }),
		);
		const t = new ConnectTransport({ unary } as unknown as Transport);

		await t.request(requestSubjects.settingsGet, new Uint8Array(), {
			timeoutMs: 250,
		});

		expect(unary.mock.calls[0]?.[2]).toBe(250);
	});

	describe("session expiry", () => {
		it("reports an unauthenticated call and still throws", async () => {
			const onUnauthenticated = vi.fn();
			const backend = createMockConnectTransport(mj11Bmc, {
				hasSession: () => false,
			});
			const t = new ConnectTransport(backend, { onUnauthenticated });

			await expect(
				t.request(requestSubjects.inventoryList, inventoryRequest),
			).rejects.toMatchObject({ code: Code.Unauthenticated });
			expect(onUnauthenticated).toHaveBeenCalledOnce();
		});

		it("serves calls while the session is present", async () => {
			const onUnauthenticated = vi.fn();
			const backend = createMockConnectTransport(mj11Bmc, {
				hasSession: () => true,
			});
			const t = new ConnectTransport(backend, { onUnauthenticated });

			await t.request(requestSubjects.inventoryList, inventoryRequest);

			expect(onUnauthenticated).not.toHaveBeenCalled();
		});

		it("does not treat other failures as an expired session", async () => {
			const onUnauthenticated = vi.fn();
			const backend = createRouterTransport(({ service }) => {
				service(
					rpcFor(requestSubjects.settingsGet)?.parent as never,
					{
						getSettings() {
							throw new ConnectError("denied", Code.PermissionDenied);
						},
					} as never,
				);
			});
			const t = new ConnectTransport(backend, { onUnauthenticated });

			await expect(
				t.request(
					requestSubjects.settingsGet,
					toBinary(
						GetSettingsRequestSchema,
						create(GetSettingsRequestSchema, {}),
					),
				),
			).rejects.toMatchObject({ code: Code.PermissionDenied });
			expect(onUnauthenticated).not.toHaveBeenCalled();
		});
	});
});

describe("createHttpTransport", () => {
	afterEach(() => vi.unstubAllGlobals());

	it("calls the service path on the base URL with the session cookie and Connect header", async () => {
		const fetchMock = vi.fn(async () => {
			const body = toBinary(
				GetSettingsResponseSchema,
				create(GetSettingsResponseSchema, {}),
			);
			return new Response(body, {
				status: 200,
				headers: { "content-type": "application/proto" },
			});
		});
		vi.stubGlobal("fetch", fetchMock);

		const t = new ConnectTransport(
			createHttpTransport("/api/connect", { binary: true }),
		);
		await t.request(
			requestSubjects.settingsGet,
			toBinary(GetSettingsRequestSchema, create(GetSettingsRequestSchema, {})),
		);

		expect(fetchMock).toHaveBeenCalledOnce();
		const [url, init] = fetchMock.mock.calls[0] as unknown as [
			string,
			RequestInit,
		];
		expect(url).toBe("/api/connect/schema.v1.SettingsService/GetSettings");
		expect(init.credentials).toBe("include");
		const headers = new Headers(init.headers);
		expect(headers.get("Connect-Protocol-Version")).toBe("1");
		expect(headers.get("Content-Type")).toBe("application/proto");
		expect(headers.has("Authorization")).toBe(false);
	});

	it.each([
		["another service", '{"error":{"code":"Base.1.19.NoValidSession"}}', true],
		["the API", '{"code":"unauthenticated"}', false],
	])("takes a 401 of %s for what it is", async (_, body, unanswered) => {
		vi.stubGlobal("fetch", async () => {
			const headers = { "content-type": "application/json" };
			return new Response(body, { status: 401, headers });
		});
		const err = await createHttpTransport("/api/connect")
			.unary(AuthService.method.logout, undefined, undefined, undefined, {})
			.catch((e) => e);

		expect(isUnanswered(err)).toBe(unanswered);
		expect(err.code === Code.Unauthenticated).toBe(!unanswered);
	});
});
