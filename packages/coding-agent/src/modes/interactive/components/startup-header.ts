import type { Component, TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import { logoDrawing, logoLines, SMALL_LOGO } from "./orchestra-logo.ts";
import { ThemedText } from "./themed-text.ts";

/** Columns kept free at both edges of the header. */
const PADDING = 1;
/** Columns between the logo and the text. */
const GAP = 2;
const LOGO_WIDTH = SMALL_LOGO.rows[0]!.length;
/** The narrowest text the logo may leave beside it. Narrower terminals show the text alone. */
const MIN_TEXT_WIDTH = 20;

/**
 * The built-in startup header: the small logo with the version and key hints beside it. Text shorter than the logo is
 * centered on it. Terminals too narrow for a logo show the text alone.
 */
export class StartupHeader implements Component {
	/** Called on a click on the logo. */
	onLogoClick: (() => void) | undefined;
	private readonly text: ThemedText;
	private expanded: boolean;
	private showsLogo = false;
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
		const besideLogo = width - LOGO_WIDTH - GAP - PADDING * 2;
		this.showsLogo = besideLogo >= MIN_TEXT_WIDTH;
		const textLines = this.text.render(this.showsLogo ? besideLogo : Math.max(1, width - PADDING * 2));
		if (this.cache?.width === width && this.cache.textLines === textLines) return this.cache.lines;

		const padding = " ".repeat(width > PADDING * 2 ? PADDING : 0);
		const art = this.showsLogo ? logoLines(SMALL_LOGO) : [];
		const blank = " ".repeat(this.showsLogo ? LOGO_WIDTH : 0);
		const gap = " ".repeat(this.showsLogo ? GAP : 0);
		const textTop = Math.max(0, Math.floor((art.length - textLines.length) / 2));
		const lines = Array.from(
			{ length: Math.max(art.length, textLines.length) },
			(_, row) => padding + (art[row] ?? blank) + gap + (textLines[row - textTop] ?? ""),
		);
		this.cache = { width, textLines, lines };
		return lines;
	}

	handleMouse(event: TuiMouseEvent): TuiMouseEventResult | undefined {
		if (event.type !== "click" || !this.showsLogo || !this.onLogoClick) return undefined;
		const column = event.x - PADDING;
		if (column < 0 || column >= LOGO_WIDTH || event.y >= logoDrawing(SMALL_LOGO).rows.length / 2) return undefined;
		this.onLogoClick();
		return { handled: true };
	}
}
