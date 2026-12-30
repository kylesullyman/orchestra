import {
	backgroundAnsi,
	type Component,
	foregroundAnsi,
	isAppleTerminalSession,
	rgbColor,
} from "@earendil-works/pi-tui";
import { theme } from "../theme/theme.ts";

/** A pixel drawing of the Orchestra computer. Each terminal cell shows two square pixels, one above the other. */
export interface Logo {
	/** One string per pixel row, one letter of `LOGO_COLORS` per pixel; "." is empty. An even number of rows. */
	rows: readonly string[];
	/** Letters typed over the drawing, one per cell, starting at cell `column` of terminal line `line`. */
	text?: { value: string; column: number; line: number };
}

/** The drawing's colors as red, green, blue. They stay fixed across themes and follow the terminal's color mode. */
export const LOGO_COLORS: Readonly<Record<string, readonly [number, number, number]>> = {
	W: [240, 240, 234],
	g: [205, 204, 196],
	s: [150, 149, 143],
	m: [118, 117, 112],
	d: [80, 79, 77],
	K: [24, 24, 26],
	B: [22, 22, 245],
};

/** The full logo. */
export const LOGO: Logo = {
	rows: [
		".....sgWWWWWWWWWWWWWWWWWWWg.",
		"....dgWWWWWWWWWWWWWWWWWWWWWg",
		"....dWWWWBBBBBBBBBBBBBBBWWWg",
		"..ggdWWWBBBBBBBBBBBBBBBBBWWg",
		"ggssdWWWBBBBBBBBBBBBBBBBBWWg",
		"sgssdWWWBBBBBBBBBBBBBBBBBWWg",
		"ssssdWWWBBBBBBBBBBBBBBBBBWWg",
		"ssssdWWWBBWBBBWBWBWBBBWBBWWg",
		"ssssdWWWBWBWBBBWBWBBBWBWBWWg",
		"ssssdWWWBBBBBBBBBBBBBBBBBWWg",
		"sssmdWWWBBBBBBBBBBBBBBBBBWWg",
		"sssmdWWWBBBBBBBBBBBBBBBBBWWg",
		"sssmdWWWBBBBBBBBBBBBBBBBBWWg",
		"sssmdWWWWBBBBBBBBBBBBBBBWWWg",
		"ddmmdWWWWWWWWWWWWWWWWWWWWWWg",
		"..dddWWWWKWWKWWWKKKKKKKWWWWg",
		"....dgWWWWWWWWWWWWWWWWWWWWgg",
		".....ssggggggggggggggggggss.",
	],
};

/** The logo for narrow terminals. Its face is typed, as it is too small to draw in pixels. */
export const SMALL_LOGO: Logo = {
	rows: [
		"..WWWWWWWWW",
		"gdWBBBBBBBW",
		"sdWBBBBBBBW",
		"sdWBBBBBBBW",
		"mdWBBBBBBBW",
		"mdWWWWWWWWW",
		"ddWKKKWKWKW",
		".dWWWWWWWWW",
	],
	text: { value: "^ w ^", column: 4, line: 1 },
};

const RESET = "\x1b[0m";
const REVERSE = "\x1b[7m";

/**
 * Renders the logo, one string per terminal line, each as wide as the logo.
 *
 * Apple Terminal fills backgrounds exactly but draws "▀" about a seventh of a line too low, so the color below it also
 * shows above it. "▄" is nearly in place there. So a cell of two colors is "▄" on the upper pixel's background.
 */
export function logoLines(logo: Logo): string[] {
	const mode = theme.getColorMode();
	const color = (pixel: string) => (pixel === "." ? undefined : rgbColor(...LOGO_COLORS[pixel]!));
	const lines: string[] = [];
	for (let y = 0; y < logo.rows.length; y += 2) {
		const typed = logo.text?.line === y / 2 ? logo.text : undefined;
		let line = "";
		let lastStyle = "";
		for (let x = 0; x < logo.rows[y]!.length; x++) {
			const top = color(logo.rows[y]![x]!);
			const bottom = color(logo.rows[y + 1]![x]!);
			const letter = typed?.value[x - typed.column] ?? " ";
			let style = "";
			let glyph = " ";
			if (letter !== " " && top) {
				style = `\x1b[1m${foregroundAnsi(color("W")!, mode)}${backgroundAnsi(top, mode)}`;
				glyph = letter;
			} else if (top && logo.rows[y]![x] === logo.rows[y + 1]![x]) {
				style = backgroundAnsi(top, mode);
			} else if (bottom) {
				style = foregroundAnsi(bottom, mode) + (top ? backgroundAnsi(top, mode) : "");
				glyph = "▄";
			} else if (top) {
				// Reversed, "▄" is a hole in the terminal's own background color. Only for Apple Terminal, as the hole would
				// show as a solid patch in terminals with a transparent background.
				const hole = isAppleTerminalSession();
				style = (hole ? REVERSE : "") + foregroundAnsi(top, mode);
				glyph = hole ? "▄" : "▀";
			}
			if (style !== lastStyle) line += (lastStyle ? RESET : "") + style;
			line += glyph;
			lastStyle = style;
		}
		lines.push(lastStyle ? line + RESET : line);
	}
	return lines;
}

/** The logo on its own, after one column of padding: the full one, or the small one where that does not fit. */
export class LogoComponent implements Component {
	private cache: { width: number; lines: string[] } | undefined;

	invalidate(): void {
		this.cache = undefined;
	}

	render(width: number): readonly string[] {
		if (this.cache?.width !== width) {
			const logo = [LOGO, SMALL_LOGO].find(({ rows }) => rows[0]!.length + 2 <= width);
			this.cache = { width, lines: logo ? logoLines(logo).map((line) => ` ${line}`) : [] };
		}
		return this.cache.lines;
	}
}
