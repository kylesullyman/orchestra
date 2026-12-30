import { stripVTControlCharacters } from "node:util";
import { type TuiMouseEvent, visibleWidth } from "@earendil-works/pi-tui";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { LOGO, type Logo, logoLines, SMALL_LOGO } from "../src/modes/interactive/components/orchestra-logo.ts";
import { titleLines } from "../src/modes/interactive/components/orchestra-title.ts";
import { StartupHeader } from "../src/modes/interactive/components/startup-header.ts";
import { initTheme } from "../src/modes/interactive/theme/theme.ts";

const collapsed = `v1.2.3\n${"hint ".repeat(16)}\nPress ctrl+o.\n\n${"about ".repeat(14)}`;
const expanded = Array.from({ length: 22 }, (_, index) => `hint ${index}`).join("\n");

function click(x: number, y: number): TuiMouseEvent {
	const modifiers = { shift: false, alt: false, ctrl: false };
	return { type: "click", button: "left", x, y, screenX: x + 10, screenY: y + 5, width: 80, height: 9, ...modifiers };
}

const platform = Object.getOwnPropertyDescriptor(process, "platform")!;

function stubMacTerminal(program: string): void {
	Object.defineProperty(process, "platform", { ...platform, value: "darwin" });
	vi.stubEnv("TERM_PROGRAM", program);
}

beforeAll(() => {
	initTheme("dark");
});

afterEach(() => {
	Object.defineProperty(process, "platform", platform);
});

describe("logoLines", () => {
	it.each([
		["full", LOGO],
		["small", SMALL_LOGO],
	])("draws the %s logo with two pixel rows per line, all equally wide", (_, logo) => {
		const width = logo.rows[0]!.length;
		expect(logo.rows.every((row) => row.length === width)).toBe(true);
		const lines = logoLines(logo);
		expect(lines).toHaveLength(logo.rows.length / 2);
		expect(lines.map((line) => visibleWidth(line))).toEqual(lines.map(() => width));
	});

	describe("in Apple Terminal, which misplaces half blocks", () => {
		it.each([
			["full", LOGO],
			["small", SMALL_LOGO],
		])("draws the %s logo as wide as elsewhere, with half blocks only for the slot and the buttons", (_, logo) => {
			const usual = logoLines(logo);
			stubMacTerminal("Apple_Terminal");
			const lines = logoLines(logo);
			expect(lines).not.toEqual(usual);
			for (const line of lines) expect(visibleWidth(line)).toBe(visibleWidth(usual[0]!));

			const { rows } = logo.appleTerminal;
			for (let y = 0; y < rows.length; y += 2) {
				for (let x = 0; x < rows[y]!.length; x++) {
					const pair = rows[y]![x]! + rows[y + 1]![x]!;
					if (pair[0] !== pair[1]) expect(["WK", "KW"]).toContain(pair);
				}
			}
		});
	});

	it("types faces in the exact middle of their screens", () => {
		for (const { rows, text } of [LOGO.appleTerminal, SMALL_LOGO, SMALL_LOGO.appleTerminal]) {
			const screenRows = rows.flatMap((row, y) => (row.includes("B") ? [y] : []));
			const middle = rows[text!.line * 2]!;
			expect(text!.line * 2 + 0.5).toBe((screenRows[0]! + screenRows.at(-1)!) / 2);
			expect(text!.column + (text!.value.length - 1) / 2).toBe((middle.indexOf("B") + middle.lastIndexOf("B")) / 2);
		}
		expect(stripVTControlCharacters(logoLines(SMALL_LOGO)[1]!)).toContain("^ w ^");
	});
});

describe("titleLines", () => {
	it("draws the title in large letters where they fit, and types it elsewhere", () => {
		const large = titleLines(46);
		expect(large).toHaveLength(3);
		expect(Math.max(...large.map((line) => visibleWidth(line)))).toBe(46);
		expect(titleLines(45).map((line) => stripVTControlCharacters(line))).toEqual(["orchestra_"]);
	});
});

describe("StartupHeader", () => {
	const shows = (lines: readonly string[], logo: Logo) =>
		logoLines(logo).every((line, row) => lines[row]?.startsWith(` ${line}`));

	it("shows the full logo from 80 columns, the small one in narrower terminals, and none in tiny ones", () => {
		const header = new StartupHeader(
			() => collapsed,
			() => expanded,
			false,
		);
		expect(shows(header.render(80), LOGO)).toBe(true);
		expect(header.render(80).join("\n")).toContain("v1.2.3");
		expect(shows(header.render(79), SMALL_LOGO)).toBe(true);
		expect(stripVTControlCharacters(header.render(30)[0]!).trim()).toBe("orchestra_");
		expect(stripVTControlCharacters(header.render(30)[1]!).trim()).toBe("v1.2.3");
	});

	it.each([
		["Apple_Terminal", SMALL_LOGO],
		["iTerm.app", LOGO],
		["ghostty", LOGO],
	])("picks the logo for %s on a Mac", (program, logo) => {
		stubMacTerminal(program);
		const header = new StartupHeader(
			() => collapsed,
			() => expanded,
			false,
		);
		expect(shows(header.render(120), logo)).toBe(true);
	});

	it("never exceeds the terminal width", () => {
		for (const isExpanded of [false, true]) {
			const header = new StartupHeader(
				() => collapsed,
				() => expanded,
				isExpanded,
			);
			for (let width = 1; width <= 130; width++) {
				for (const line of header.render(width)) expect(visibleWidth(line)).toBeLessThanOrEqual(width);
			}
		}
	});

	it("expands, and returns the same lines until something changes", () => {
		const header = new StartupHeader(
			() => collapsed,
			() => expanded,
			false,
		);
		const lines = header.render(100);
		expect(header.render(100)).toBe(lines);
		header.setExpanded(true);
		expect(header.render(100)).toHaveLength(25);
		expect(header.render(100).join("\n")).toContain("hint 21");
	});

	it("reports clicks on the logo, with the full logo's place on screen", () => {
		const header = new StartupHeader(
			() => collapsed,
			() => expanded,
			false,
		);
		const origins: unknown[] = [];
		header.onLogoClick = (origin) => origins.push(origin);
		header.render(80);
		expect(header.handleMouse(click(28, 8))).toEqual({ handled: true });
		expect(header.handleMouse(click(0, 0))).toBeUndefined();
		expect(header.handleMouse(click(29, 0))).toBeUndefined();
		expect(header.handleMouse(click(1, 9))).toBeUndefined();
		header.render(60);
		expect(header.handleMouse(click(5, 3))).toEqual({ handled: true });
		expect(origins).toEqual([{ column: 11, row: 5 }, undefined]);
	});
});
