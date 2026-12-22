// SPDX-License-Identifier: Apache-2.0 OR MIT
// Copyright (c) The Kyanite Authors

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
	#failed = $state(false);
	#fields = new Proxy({} as T, {
		get: (_, key) =>
			(key in this.#edits ? this.#edits : this.#saved)?.[key as keyof T],
		set: (_, key, value) => {
			this.#edits[key as keyof T] = value;
			this.#failed = false;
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

	/** The last save failed and nothing was edited since; the edits are kept. */
	get failed(): boolean {
		return this.#failed;
	}

	discard(): void {
		this.#edits = {};
		this.#failed = false;
	}

	/**
	 * Save the edits. Those made meanwhile stay unsaved. The device takes only
	 * whole sections, so the other fields are read again first: they may have
	 * changed there since the page was opened.
	 */
	async save(): Promise<void> {
		if (!this.#saved || this.#saving || this.changed.length === 0) return;
		const submitted = $state.snapshot(this.#edits) as Partial<T>;
		this.#saving = true;
		this.#failed = false;
		try {
			await this.#reload();
			if (!this.#saved) throw new Error("section is gone");
			await this.#submit({ ...this.#saved, ...submitted });
			for (const key of Object.keys(submitted) as (keyof T)[]) {
				if (this.#edits[key] === submitted[key]) delete this.#edits[key];
			}
		} catch {
			this.#failed = true;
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
