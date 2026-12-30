import {
	type Component,
	isAppleTerminalSession,
	type TuiMouseEvent,
	type TuiMouseEventResult,
	truncateToWidth,
} from "@earendil-works/pi-tui";
import { LOGO, type Logo, logoDrawing, logoLines, SMALL_LOGO } from "./orchestra-logo.ts";
import { titleLines } from "./orchestra-title.ts";
import { ThemedText } from "./themed-text.ts";

/** Columns kept free at both edges of the header. */
const PADDING = 1;
/** Columns between the logo and the text. */
const GAP = 2;
/** Each logo with the narrowest text it may leave beside it. The first one that fits shows; 80 columns fit the full one. */
const LOGO_CHOICES: ReadonlyArray<{ logo: Logo; minTextWidth: number }> = [
	{ logo: LOGO, minTextWidth: 48 },
	{ logo: SMALL_LOGO, minTextWidth: 20 },
];
/** Apple Terminal misplaces half blocks and can only show the full logo simplified, so it gets the small one. */
const APPLE_TERMINAL_CHOICES = LOGO_CHOICES.filter(({ logo }) => logo === SMALL_LOGO);

/**
 * The built-in startup header: the logo with the title, version and key hints beside it. Title and text shorter than
 * the logo are centered on it. Terminals too narrow for a logo show the title and text alone.
 */
export class StartupHeader implements Component {
	/** Called on a click on the logo. `origin` is the screen cell of the full logo's top-left corner. */
	onLogoClick: ((origin: { column: number; row: number } | undefined) => void) | undefined;
	private readonly text: ThemedText;
	private expanded: boolean;
	private logo: Logo | undefined;
	private cache: { width: number; textLines: readonly string[]; lines: string[] } | undefined;

	constructor(getCollapsedText: () => string, getExpandedText: () => string, expanded: boolean) {
		this.expanded = expanded;
		this.text = new ThemedText(() => (this.expanded ? getExpandedText() : getCollapsedText()), 0, 0);
	}

	setExpanded(expanded: boolean): void {
		this.expanded = expanded;
		this.invalidate();
	}

	invalidate(): void {
		this.text.invalidate();
		this.cache = undefined;
	}

	render(width: number): readonly string[] {
		const textWidth = (logo: Logo) => width - logo.rows[0]!.length - GAP - PADDING * 2;
		const choices = isAppleTerminalSession() ? APPLE_TERMINAL_CHOICES : LOGO_CHOICES;
		this.logo = choices.find(({ logo, minTextWidth }) => textWidth(logo) >= minTextWidth)?.logo;
		const availableWidth = this.logo ? textWidth(this.logo) : Math.max(1, width - PADDING * 2);
		const textLines = this.text.render(availableWidth);
		if (this.cache?.width === width && this.cache.textLines === textLines) return this.cache.lines;

		const content = [
			...titleLines(availableWidth).map((line) => truncateToWidth(line, availableWidth, "")),
			...textLines,
		];
		const padding = " ".repeat(width > PADDING * 2 ? PADDING : 0);
		const art = this.logo ? logoLines(this.logo) : [];
		const blank = " ".repeat(this.logo ? this.logo.rows[0]!.length : 0);
		const gap = " ".repeat(this.logo ? GAP : 0);
		const contentTop = Math.max(0, Math.floor((art.length - content.length) / 2));
		const lines = Array.from(
			{ length: Math.max(art.length, content.length) },
			(_, row) => padding + (art[row] ?? blank) + gap + (content[row - contentTop] ?? ""),
		);
		this.cache = { width, textLines, lines };
		return lines;
	}

	handleMouse(event: TuiMouseEvent): TuiMouseEventResult | undefined {
		if (event.type !== "click" || !this.logo || !this.onLogoClick) return undefined;
		const column = event.x - PADDING;
		const { rows } = logoDrawing(this.logo);
		if (column < 0 || column >= rows[0]!.length || event.y >= rows.length / 2) return undefined;
		this.onLogoClick(
			this.logo === LOGO ? { column: event.screenX - column, row: event.screenY - event.y } : undefined,
		);
		return { handled: true };
	}
}
