import { stripVTControlCharacters } from "node:util";
import {
	getCellDimensions,
	resetCapabilitiesCache,
	setCapabilities,
	setCellDimensions,
	type TuiMouseEvent,
	visibleWidth,
} from "@earendil-works/pi-tui";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
	LOGO,
	type Logo,
	logoLines,
	MEDIUM_LOGO,
	SMALL_LOGO,
} from "../src/modes/interactive/components/orchestra-logo.ts";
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

beforeEach(() => {
	setCapabilities({ images: null, trueColor: true, hyperlinks: false });
	vi.stubEnv("WT_SESSION", undefined);
});

afterEach(() => {
	Object.defineProperty(process, "platform", platform);
	resetCapabilitiesCache();
});

describe("logoLines", () => {
	it.each([
		["full", LOGO],
		["medium", MEDIUM_LOGO],
		["small", SMALL_LOGO],
	])("draws the %s logo with two pixel rows per line, all equally wide", (_, logo) => {
		const width = logo.rows[0]!.length;
		expect(logo.rows.every((row) => row.length === width)).toBe(true);
		const lines = logoLines(logo);
		expect(lines).toHaveLength(logo.rows.length / 2);
		expect(lines.map((line) => visibleWidth(line))).toEqual(lines.map(() => width));
	});

	describe.each([
		["Apple Terminal", () => stubMacTerminal("Apple_Terminal"), "appleTerminal"],
		["Windows Terminal", () => vi.stubEnv("WT_SESSION", "1"), "windowsTerminal"],
	] as const)("in %s, which distorts some half blocks", (_, stubTerminal, version) => {
		it.each([
			["full", LOGO],
			["small", SMALL_LOGO],
		])("draws its own version of the %s logo, as wide as elsewhere", (_, logo) => {
			const usual = logoLines(logo);
			stubTerminal();
			const lines = logoLines(logo);
			expect(lines).not.toEqual(usual);
			expect(lines).toHaveLength(logo[version]!.rows.length / 2);
			for (const line of lines) expect(visibleWidth(line)).toBe(visibleWidth(usual[0]!));
		});
	});

	it.each([
		["full logo for Apple Terminal", LOGO.appleTerminal!, ["WK", "KW"]],
		["small logo for Apple Terminal", SMALL_LOGO.appleTerminal!, ["WK", "KW"]],
		["full logo for Windows Terminal", LOGO.windowsTerminal!, ["WK", "KW", "WB", "BW"]],
		["medium logo", MEDIUM_LOGO, ["WK", "KW", "WB", "BW"]],
		["small logo for Windows Terminal", SMALL_LOGO.windowsTerminal!, ["WK", "KW", "WB", "BW"]],
	])("combines only colors in a cell that the terminal draws right: %s", (_, { rows }, allowed) => {
		for (let y = 0; y < rows.length; y += 2) {
			for (let x = 0; x < rows[y]!.length; x++) {
				const pair = rows[y]![x]! + rows[y + 1]![x]!;
				if (pair[0] !== pair[1]) expect(allowed).toContain(pair);
			}
		}
	});

	it("types faces in the exact middle of their screens", () => {
		for (const { rows, text } of [
			LOGO.appleTerminal!,
			MEDIUM_LOGO,
			SMALL_LOGO,
			SMALL_LOGO.appleTerminal!,
			SMALL_LOGO.windowsTerminal!,
		]) {
			const screenRows = rows.flatMap((row, y) => (row.includes("B") ? [y] : []));
			const middle = rows[text!.line * 2]!;
			expect(text!.line * 2 + 0.5).toBe((screenRows[0]! + screenRows.at(-1)!) / 2);
			expect(text!.column + (text!.value.length - 1) / 2).toBe((middle.indexOf("B") + middle.lastIndexOf("B")) / 2);
		}
		expect(stripVTControlCharacters(logoLines(SMALL_LOGO)[1]!)).toContain("^ w ^");
	});
});

describe("StartupHeader", () => {
	const shows = (lines: readonly string[], logo: Logo) =>
		logoLines(logo).every((line, row) => lines[row]?.startsWith(` ${line}`));

	it("shows the medium logo, the small one in narrow terminals, and none in tiny ones", () => {
		const header = new StartupHeader(
			() => collapsed,
			() => expanded,
			false,
			() => true,
		);
		expect(shows(header.render(73), MEDIUM_LOGO)).toBe(true);
		expect(header.render(120)).toHaveLength(MEDIUM_LOGO.rows.length / 2);
		expect(header.render(80).join("\n")).toContain("v1.2.3");
		expect(shows(header.render(72), SMALL_LOGO)).toBe(true);
		expect(stripVTControlCharacters(header.render(30)[0]!).trim()).toBe("v1.2.3");
	});

	it.each([
		["Apple_Terminal", SMALL_LOGO],
		["iTerm.app", MEDIUM_LOGO],
	])("picks the logo for %s on a Mac", (program, logo) => {
		stubMacTerminal(program);
		const header = new StartupHeader(
			() => collapsed,
			() => expanded,
			false,
			() => true,
		);
		expect(shows(header.render(80), logo)).toBe(true);
		expect(shows(header.render(60), SMALL_LOGO)).toBe(true);
	});

	it("never exceeds the terminal width", () => {
		for (const isExpanded of [false, true]) {
			const header = new StartupHeader(
				() => collapsed,
				() => expanded,
				isExpanded,
				() => true,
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
			() => true,
		);
		const lines = header.render(100);
		expect(header.render(100)).toBe(lines);
		header.setExpanded(true);
		expect(header.render(100)).toHaveLength(22);
		expect(header.render(100).join("\n")).toContain("hint 21");
	});

	it("reports clicks on the logo only", () => {
		const header = new StartupHeader(
			() => collapsed,
			() => expanded,
			false,
			() => true,
		);
		const onLogoClick = vi.fn();
		header.onLogoClick = onLogoClick;
		header.render(80);
		expect(header.handleMouse(click(0, 0))).toBeUndefined();
		expect(header.handleMouse(click(22, 0))).toBeUndefined();
		expect(header.handleMouse(click(1, 6))).toBeUndefined();
		expect(onLogoClick).not.toHaveBeenCalled();
		expect(header.handleMouse(click(21, 5))).toEqual({ handled: true });
		expect(onLogoClick).toHaveBeenCalledTimes(1);
	});

	describe("with Kitty graphics, as in Ghostty", () => {
		const cells = getCellDimensions();
		beforeEach(() => {
			setCapabilities({ images: "kitty", trueColor: true, hyperlinks: true });
			setCellDimensions({ widthPx: 9, heightPx: 18 });
		});
		afterEach(() => {
			setCellDimensions(cells);
		});
		const create = (showImages: boolean) =>
			new StartupHeader(
				() => collapsed,
				() => expanded,
				false,
				() => showImages,
			);

		it("shows the full logo as a picture six lines tall, with no text on the line that holds it", () => {
			const lines = create(true).render(120);
			const picture = /^ \x1b_G([^;]*);([^\x1b]*)\x1b\\$/.exec(lines[0]!)!;
			expect(picture[1]!.split(",")).toEqual(expect.arrayContaining(["C=1", "c=19", "r=6"]));
			expect(lines).toHaveLength(6);
			expect(stripVTControlCharacters(lines[1]!)).toBe(`${" ".repeat(22)}v1.2.3${" ".repeat(120 - 23 - 6)}`);

			const png = Buffer.from(picture[2]!, "base64");
			expect(png.subarray(1, 4).toString()).toBe("PNG");
			expect(png.readUInt32BE(16) / png.readUInt32BE(20)).toBe(LOGO.rows[0]!.length / LOGO.rows.length);
		});

		it("follows the terminal's cell size once it is known", () => {
			const header = create(true);
			header.render(120);
			setCellDimensions({ widthPx: 12, heightPx: 18 });
			header.invalidate();
			expect(header.render(120)[0]).toContain("c=14,r=6");
		});

		it("draws in half blocks when images are off, and the small logo in narrow terminals", () => {
			expect(shows(create(false).render(120), MEDIUM_LOGO)).toBe(true);
			expect(shows(create(true).render(60), SMALL_LOGO)).toBe(true);
		});

		it("reports clicks on the picture", () => {
			const header = create(true);
			const onLogoClick = vi.fn();
			header.onLogoClick = onLogoClick;
			header.render(120);
			expect(header.handleMouse(click(20, 0))).toBeUndefined();
			expect(header.handleMouse(click(19, 5))).toEqual({ handled: true });
			expect(onLogoClick).toHaveBeenCalledTimes(1);
		});
	});
});
