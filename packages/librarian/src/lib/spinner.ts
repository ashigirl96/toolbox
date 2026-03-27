const FRAMES = ["⣾", "⣽", "⣻", "⢿", "⡿", "⣟", "⣯", "⣷"]
const INTERVAL_MS = 80

function ansi(code: number, text: string): string {
	if (!process.stderr.isTTY || process.env.NO_COLOR) return text
	return `\u001B[${code}m${text}\u001B[0m`
}

export const c = {
	green: (t: string) => ansi(32, t),
	red: (t: string) => ansi(31, t),
	yellow: (t: string) => ansi(33, t),
	dim: (t: string) => ansi(2, t),
	cyan: (t: string) => ansi(36, t),
}

export interface Spinner {
	start(text?: string): void
	stop(): void
	succeed(text?: string): void
	fail(text?: string): void
	update(text: string): void
}

export function createSpinner(): Spinner {
	let frameIndex = 0
	let timer: ReturnType<typeof setInterval> | null = null
	let currentText = ""
	const isTTY = process.stderr.isTTY

	const clearLine = () => {
		if (isTTY) process.stderr.write("\r\u001B[2K")
	}

	const renderFrame = () => {
		const frame = FRAMES[frameIndex % FRAMES.length]!
		frameIndex++
		clearLine()
		process.stderr.write(`${c.cyan(frame)} ${currentText}`)
	}

	const stopTimer = () => {
		if (timer) {
			clearInterval(timer)
			timer = null
		}
	}

	return {
		start(text) {
			if (text !== undefined) currentText = text
			stopTimer()
			if (isTTY) {
				renderFrame()
				timer = setInterval(renderFrame, INTERVAL_MS)
			}
		},

		stop() {
			stopTimer()
			clearLine()
		},

		succeed(text) {
			stopTimer()
			clearLine()
			if (text !== undefined) currentText = text
			process.stderr.write(`${c.green("✓")} ${currentText}\n`)
		},

		fail(text) {
			stopTimer()
			clearLine()
			if (text !== undefined) currentText = text
			process.stderr.write(`${c.red("✗")} ${currentText}\n`)
		},

		update(text) {
			currentText = text
			if (isTTY && timer) renderFrame()
		},
	}
}
