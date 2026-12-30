import { stripVTControlCharacters } from "node:util";
import { type TuiMouseEvent, visibleWidth } from "@earendil-works/pi-tui";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { LOGO, type Logo, logoLines, SMALL_LOGO } from "../src/modes/interactive/components/orchestra-logo.ts";
import { StartupHeader } from "../src/modes/interactive/components/startup-header.ts";
import { initTheme } from "../src/modes/interactive/theme/theme.ts";

const collapsed = `v1.2.3\n${"hint ".repeat(16)}\nPress ctrl+o.\n\n${"about ".repeat(14)}`;
const expanded = Array.from({ length: 22 }, (_, index) => `hint ${index}`).join("\n");

function click(x: number, y: number): TuiMouseEvent {
	const modifiers = { shift: false, alt: false, ctrl: false };
	return { type: "click", button: "left", x, y, screenX: x + 10, screenY: y + 5, width: 80, height: 9, ...modifiers };
}

beforeAll(() => {
	initTheme("dark");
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

	describe("in Apple Terminal, which draws the upper half block too low", () => {
		const platform = Object.getOwnPropertyDescriptor(process, "platform")!;
		afterEach(() => {
			Object.defineProperty(process, "platform", platform);
		});

		it("draws without the upper half block", () => {
			expect(logoLines(LOGO).join("")).toContain("▀");
			Object.defineProperty(process, "platform", { ...platform, value: "darwin" });
			vi.stubEnv("TERM_PROGRAM", "Apple_Terminal");
			for (const logo of [LOGO, SMALL_LOGO]) {
				const lines = logoLines(logo);
				expect(lines.join("")).not.toContain("▀");
				expect(lines.map((line) => visibleWidth(line))).toEqual(lines.map(() => logo.rows[0]!.length));
			}
		});
	});

	it("draws the upper half block only over the terminal's own background", () => {
		expect(logoLines(LOGO).join("\n")).not.toMatch(/\x1b\[48;[\d;]*m▀/);
	});

	it("types the small logo's face", () => {
		expect(stripVTControlCharacters(logoLines(SMALL_LOGO)[1]!)).toContain("^ w ^");
	});
});

describe("StartupHeader", () => {
	const shows = (lines: readonly string[], logo: Logo) =>
		logoLines(logo).every((line, row) => lines[row]?.startsWith(` ${line}`));

	it("shows the full logo from 80 columns, without growing past it", () => {
		const lines = new StartupHeader(
			() => collapsed,
			() => expanded,
			false,
		).render(80);
		expect(shows(lines, LOGO)).toBe(true);
		expect(lines).toHaveLength(LOGO.rows.length / 2);
		expect(lines.join("\n")).toContain("v1.2.3");
	});

	it("shows the small logo in narrower terminals and no logo in tiny ones", () => {
		const header = new StartupHeader(
			() => collapsed,
			() => expanded,
			false,
		);
		expect(shows(header.render(79), SMALL_LOGO)).toBe(true);
		expect(stripVTControlCharacters(header.render(30)[0]!).trim()).toBe("v1.2.3");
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
		expect(header.render(100)).toHaveLength(22);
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
