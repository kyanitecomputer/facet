// SPDX-License-Identifier: Apache-2.0 OR MIT
// Copyright (c) The Kyanite Authors

import { isUnanswered } from "#lib/transport/unanswered.ts";

/** Only plain values: changes inside an object or array would go unnoticed. */
export type Fields<T> = Record<keyof T, string | number | boolean>;

/**
 * The editable copy of one section of settings. It holds only what the user
 * edited: every other field shows the saved value, so a value that changes on
 * the device neither looks like an edit nor is written back by a save.
 */
export class Draft<T extends Fields<T>> {
	#load: () => T | undefined;
	#reload: () => Promise<void>;
	#submit: (value: T) => Promise<void>;
	#saved: T | undefined = $derived.by(() => this.#load());
	#edits = $state<Partial<T>>({});
	#saving = $state(false);
	#problem = $state<"failed" | "unconfirmed">();
	#fields = new Proxy({} as T, {
		get: (_, key) =>
			(key in this.#edits ? this.#edits : this.#saved)?.[key as keyof T],
		set: (_, key, value) => {
			this.#edits[key as keyof T] = value;
			this.#problem = undefined;
			this.#prune();
			return true;
		},
	});

	/** Fields that differ from what is saved. */
	readonly changed: (keyof T)[] = $derived(
		(Object.keys(this.#edits) as (keyof T)[]).filter(
			(key) => this.#edits[key] !== this.#saved?.[key],
		),
	);

	/**
	 * `load` reads the saved value reactively; `reload` fetches it from the
	 * device and `submit` writes it there, both rejecting if that fails.
	 */
	constructor(
		load: () => T | undefined,
		reload: () => Promise<void>,
		submit: (value: T) => Promise<void>,
	) {
		this.#load = load;
		this.#reload = reload;
		this.#submit = submit;
	}

	/** The fields to bind inputs to; undefined until the section is loaded. */
	get value(): T | undefined {
		return this.#saved && this.#fields;
	}

	get saving(): boolean {
		return this.#saving;
	}

	/**
	 * What went wrong with the last save, until something is edited; the edits are
	 * kept. "unconfirmed": the device did not answer and may have saved them.
	 */
	get problem(): "failed" | "unconfirmed" | undefined {
		return this.#problem;
	}

	discard(): void {
		this.#edits = {};
		this.#problem = undefined;
	}

	/**
	 * Save the edits. Those made meanwhile stay unsaved. The device takes only
	 * whole sections, so the other fields are read again first: they may have
	 * changed there since the page was opened. Without an answer they are read once
	 * more, which forgets the edits if the device did save them.
	 */
	async save(): Promise<void> {
		if (!this.#saved || this.#saving || this.changed.length === 0) return;
		const submitted = $state.snapshot(this.#edits) as Partial<T>;
		this.#saving = true;
		this.#problem = undefined;
		let sent = false;
		try {
			await this.#reload();
			if (!this.#saved) throw new Error("section is gone");
			sent = true;
			await this.#submit({ ...this.#saved, ...submitted });
			for (const key of Object.keys(submitted) as (keyof T)[]) {
				if (this.#edits[key] === submitted[key]) delete this.#edits[key];
			}
		} catch (err) {
			this.#problem = sent && isUnanswered(err) ? "unconfirmed" : "failed";
			if (this.#problem === "unconfirmed") {
				await this.#reload().catch(() => {});
			}
		} finally {
			this.#saving = false;
			this.#prune();
		}
	}

	/**
	 * Forget edits that restore the saved value. Not during a save, which may be
	 * about to change that value.
	 */
	#prune(): void {
		if (this.#saving) return;
		for (const key of Object.keys(this.#edits) as (keyof T)[]) {
			if (this.#edits[key] === this.#saved?.[key]) delete this.#edits[key];
		}
	}
}
