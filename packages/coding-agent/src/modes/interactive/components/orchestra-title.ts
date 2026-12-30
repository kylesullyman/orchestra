import { foregroundAnsi, rgbColor } from "@earendil-works/pi-tui";
import { theme } from "../theme/theme.ts";
import { LOGO_COLORS } from "./orchestra-logo.ts";

/** The title "orchestra" in braille dots, one string per terminal line, all equally wide. */
const LETTERS = [
	"              ⣿              ⢠⡄          ",
	"⣴⠋⠙⣦ ⣿⠚⠉ ⣴⠋⠉⠁ ⣿⠚⠙⣦ ⣴⣋⣙⣦ ⠰⣏⣉⠁ ⢹⡏⠉ ⣿⠚⠉  ⣉⣙⣦",
	"⠻⣄⣠⠟ ⣿   ⠻⣄⣀⡀ ⣿  ⣿ ⠻⣄⣀⡀ ⢀⣀⣸⠇ ⠸⣇⣀ ⣿   ⠺⣅⡠⣿",
];
/** The cursor after the letters, on their last line. */
const CURSOR = " ⣤⣤⣤⣤";
const TITLE_WIDTH = LETTERS[0]!.length + CURSOR.length;

/** Renders the title "orchestra_" in large letters, or typed on one line where those do not fit `width`. */
export function titleLines(width: number): string[] {
	const cursor = (text: string) =>
		`${foregroundAnsi(rgbColor(...LOGO_COLORS.B!), theme.getColorMode())}${text}\x1b[39m`;
	if (width < TITLE_WIDTH) return [`${theme.bold(theme.fg("text", "orchestra"))}${cursor("_")}`];
	return LETTERS.map((line, row) => theme.fg("text", line) + (row === LETTERS.length - 1 ? cursor(CURSOR) : ""));
}
