import type { Component, TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import { LOGO, type Logo, logoLines, SMALL_LOGO } from "./orchestra-logo.ts";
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

/**
 * The built-in startup header: the logo with the version and key hints beside it. Text shorter than the logo is
 * centered on it. Terminals too narrow for a logo show the text alone.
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
		this.logo = LOGO_CHOICES.find(({ logo, minTextWidth }) => textWidth(logo) >= minTextWidth)?.logo;
		const textLines = this.text.render(this.logo ? textWidth(this.logo) : Math.max(1, width - PADDING * 2));
		if (this.cache?.width === width && this.cache.textLines === textLines) return this.cache.lines;

		const padding = " ".repeat(width > PADDING * 2 ? PADDING : 0);
		const art = this.logo ? logoLines(this.logo) : [];
		const blank = " ".repeat(this.logo ? this.logo.rows[0]!.length : 0);
		const gap = " ".repeat(this.logo ? GAP : 0);
		const textTop = Math.max(0, Math.floor((art.length - textLines.length) / 2));
		const lines = Array.from(
			{ length: Math.max(art.length, textLines.length) },
			(_, row) => padding + (art[row] ?? blank) + gap + (textLines[row - textTop] ?? ""),
		);
		this.cache = { width, textLines, lines };
		return lines;
	}

	handleMouse(event: TuiMouseEvent): TuiMouseEventResult | undefined {
		if (event.type !== "click" || !this.logo || !this.onLogoClick) return undefined;
		const column = event.x - PADDING;
		if (column < 0 || column >= this.logo.rows[0]!.length || event.y >= this.logo.rows.length / 2) return undefined;
		this.onLogoClick(
			this.logo === LOGO ? { column: event.screenX - column, row: event.screenY - event.y } : undefined,
		);
		return { handled: true };
	}
}
