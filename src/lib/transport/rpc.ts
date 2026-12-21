/**
 * rpc.ts — request subjects mapped onto the schema's Connect services.
 *
 * The data layer speaks in request subjects (`inventory.list`, …) because that
 * is the NATS contract. On the Connect path the same call is a unary RPC on
 * `schema.v1.<Service>/<Method>`; this table is the single place that says
 * which. The Connect adapter and the in-process mock Connect backend are both
 * driven from it, so they cannot drift apart.
 */

import type { DescMethodUnary } from "@bufbuild/protobuf";
import { UserService } from "@kyanite/schema/schema/v1/auth_pb";
import { InventoryService } from "@kyanite/schema/schema/v1/node_pb";
import { SettingsService } from "@kyanite/schema/schema/v1/settings_pb";
import { SwitchService } from "@kyanite/schema/schema/v1/switch_pb";
import { ManagementService } from "@kyanite/schema/schema/v1/system_pb";
import { requestSubjects } from "./subjects";

/** A request subject the Connect adapter can serve. */
export type RpcSubject = (typeof requestSubjects)[keyof typeof requestSubjects];

/** Unary RPC behind each request subject. */
export const rpcMethods: Record<RpcSubject, DescMethodUnary> = {
	[requestSubjects.inventoryList]: InventoryService.method.listInventory,
	[requestSubjects.serialTargets]: InventoryService.method.listSerialTargets,
	[requestSubjects.switchDetail]: SwitchService.method.getSwitch,
	[requestSubjects.switchSetPort]: SwitchService.method.setPortAdmin,
	[requestSubjects.switchSetVlan]: SwitchService.method.setVlan,
	[requestSubjects.switchDeleteVlan]: SwitchService.method.deleteVlan,
	[requestSubjects.settingsGet]: SettingsService.method.getSettings,
	[requestSubjects.settingsSetTime]: SettingsService.method.setTimeSettings,
	[requestSubjects.settingsSetNetwork]:
		SettingsService.method.setNetworkSettings,
	[requestSubjects.settingsSetServices]:
		SettingsService.method.setServiceSettings,
	[requestSubjects.systemGet]: ManagementService.method.getSystem,
	[requestSubjects.powerReset]: ManagementService.method.reset,
	[requestSubjects.usersList]: UserService.method.listUsers,
	[requestSubjects.usersCreate]: UserService.method.createUser,
	[requestSubjects.usersDelete]: UserService.method.deleteUser,
	[requestSubjects.usersSetRole]: UserService.method.setUserRole,
};

/** The RPC for `subject`, or undefined when it has no Connect mapping. */
export function rpcFor(subject: string): DescMethodUnary | undefined {
	return (rpcMethods as Record<string, DescMethodUnary | undefined>)[subject];
}
