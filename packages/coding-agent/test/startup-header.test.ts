import { stripVTControlCharacters } from "node:util";
import { inflateSync } from "node:zlib";
import {
	type ImageProtocol,
	resetCapabilitiesCache,
	setCapabilities,
	setCellDimensions,
	type TuiMouseEvent,
	visibleWidth,
} from "@earendil-works/pi-tui";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
	LOGO,
	LOGO_COLORS,
	type Logo,
	logoLines,
	MEDIUM_LOGO,
	SMALL_LOGO,
} from "../src/modes/interactive/components/orchestra-logo.ts";
import { logoImage } from "../src/modes/interactive/components/orchestra-logo-image.ts";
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

/** Images are off by default, so that the tests do not depend on the terminal they run in. */
function stubImages(images: ImageProtocol): void {
	setCapabilities({ images, trueColor: true, hyperlinks: true });
}

/** The color of a pixel in an RGBA PNG written without line filters, as [red, green, blue, alpha]. */
function pngPixel(png: Buffer, x: number, y: number): number[] {
	const width = png.readUInt32BE(16);
	const dataLength = png.readUInt32BE(33);
	const pixels = inflateSync(png.subarray(41, 41 + dataLength));
	const start = y * (1 + width * 4) + 1 + x * 4;
	return [...pixels.subarray(start, start + 4)];
}

beforeAll(() => {
	initTheme("dark");
});

beforeEach(() => {
	stubImages(null);
	vi.stubEnv("WT_SESSION", undefined);
	for (const name of ["TERM_PROGRAM", "LC_TERMINAL", "ITERM_SESSION_ID"]) vi.stubEnv(name, "");
});

afterEach(() => {
	resetCapabilitiesCache();
	setCellDimensions({ widthPx: 9, heightPx: 18 });
	Object.defineProperty(process, "platform", platform);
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

describe("logoImage", () => {
	const imageIds = [1, 2, 3, 4, 5, 6, 7];

	it("draws every pixel of the logo, in one strip per line", () => {
		stubImages("kitty");
		// Narrow cells, as in iTerm2: 22 columns of 14 pixels for 28 columns, 11 pixels each.
		setCellDimensions({ widthPx: 14, heightPx: 36 });
		const image = logoImage(imageIds)!;
		expect(image.strips).toHaveLength(7);
		const pngs = image.strips.map((strip) => Buffer.from(/;([^;]*)\x1b\\$/.exec(strip)![1]!, "base64"));
		LOGO.rows.forEach((row, y) => {
			[...row].forEach((letter, x) => {
				// 7 lines of 36 pixels for 18 rows: 14 pixels each. Look at the middle of each square.
				const imageY = y * 14 + 7;
				const pixel = pngPixel(pngs[Math.floor(imageY / 36)]!, x * 11 + 5, imageY % 36);
				expect(pixel).toEqual(letter === "." ? [0, 0, 0, 0] : [...LOGO_COLORS[letter]!, 255]);
			});
		});
	});

	it("is undefined without image support, and in iTerm2, which would ask for permission", () => {
		expect(logoImage(imageIds)).toBeUndefined();
		stubImages("iterm2");
		expect(logoImage(imageIds)).toBeUndefined();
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

	it("shows the medium logo from 73 columns, the small one in narrower terminals, and none in tiny ones", () => {
		const header = new StartupHeader(
			() => collapsed,
			() => expanded,
			false,
			() => true,
		);
		expect(shows(header.render(73), MEDIUM_LOGO)).toBe(true);
		expect(header.render(80).join("\n")).toContain("v1.2.3");
		expect(shows(header.render(72), SMALL_LOGO)).toBe(true);
		expect(stripVTControlCharacters(header.render(30)[0]!).trim()).toBe("orchestra_");
		expect(stripVTControlCharacters(header.render(30)[1]!)).toBe(" ");
		expect(stripVTControlCharacters(header.render(30)[2]!).trim()).toBe("v1.2.3");
	});

	it.each([
		["Apple_Terminal", SMALL_LOGO],
		["iTerm.app", SMALL_LOGO],
		["vscode", MEDIUM_LOGO],
	])("picks the logo for %s on a Mac", (program, logo) => {
		stubMacTerminal(program);
		const header = new StartupHeader(
			() => collapsed,
			() => expanded,
			false,
			() => true,
		);
		expect(shows(header.render(120), logo)).toBe(true);
	});

	it("shows the small logo in tmux inside iTerm2, but not in a Kitty graphics terminal started from iTerm2", () => {
		vi.stubEnv("TERM_PROGRAM", "tmux");
		vi.stubEnv("LC_TERMINAL", "iTerm2");
		const header = () =>
			new StartupHeader(
				() => collapsed,
				() => expanded,
				false,
				() => true,
			).render(120);
		expect(shows(header(), SMALL_LOGO)).toBe(true);
		stubImages("kitty");
		expect(header()[0]).toContain("\x1b_G");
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
		expect(header.render(100)).toHaveLength(26);
		expect(header.render(100).join("\n")).toContain("hint 21");
	});

	it("reports clicks on the logo only", () => {
		const header = new StartupHeader(
			() => collapsed,
			() => expanded,
			false,
			() => true,
		);
		const origins: unknown[] = [];
		header.onLogoClick = (origin) => origins.push(origin);
		header.render(80);
		expect(header.handleMouse(click(21, 5))).toEqual({ handled: true });
		expect(header.handleMouse(click(0, 0))).toBeUndefined();
		expect(header.handleMouse(click(22, 0))).toBeUndefined();
		expect(header.handleMouse(click(1, 6))).toBeUndefined();
		header.render(60);
		expect(header.handleMouse(click(5, 3))).toEqual({ handled: true });
		expect(origins).toEqual([undefined, undefined]);
	});

	it("shows the full logo as an image with Kitty graphics, and reports its place on screen on a click", () => {
		stubImages("kitty");
		let showImages = true;
		const header = new StartupHeader(
			() => collapsed,
			() => expanded,
			false,
			() => showImages,
		);
		const lines = header.render(80);
		expect(lines.map((line) => line.includes("\x1b[2G\x1b_G"))).toEqual(lines.map((_, row) => row < 7));
		expect(header.render(80)).toBe(lines);
		for (const line of lines) expect(visibleWidth(line)).toBeLessThanOrEqual(80);

		const origins: unknown[] = [];
		header.onLogoClick = (origin) => origins.push(origin);
		expect(header.handleMouse(click(22, 6))).toEqual({ handled: true });
		expect(header.handleMouse(click(23, 0))).toBeUndefined();
		expect(header.handleMouse(click(1, 7))).toBeUndefined();
		expect(origins).toEqual([{ column: 11, row: 5, pixelColumns: 7 / 9 }]);

		expect(shows(header.render(60), SMALL_LOGO)).toBe(true);
		showImages = false;
		expect(shows(header.render(80), MEDIUM_LOGO)).toBe(true);
	});
});
