export class Serpent extends EventTarget {
	static UP = "up"
	static RIGHT = "right"
	static DOWN = "down"
	static LEFT = "left"

	static levels = [
		{ width: 10, height: 10, fruit: 1, speed: 520, targetLength: 6 },
		{ width: 14, height: 14, fruit: 2, speed: 430, targetLength: 12 },
		{ width: 18, height: 18, fruit: 3, speed: 340, targetLength: 20 },
		{ width: 22, height: 22, fruit: 4, speed: 260, targetLength: 28 },
	]

	#loop = null
	#expansionLoop = null
	#levelIndex = 0
	#dimensions = { width: 10, height: 10 }
	#speed = 520
	#serpent = []
	#direction = Serpent.RIGHT
	#queuedDirection = null
	#fruits = []
	#score = 0
	#status = "ready"

	constructor() {
		super()
		this.init()
	}

	init() {
		this.#stopLoop()
		this.#stopExpansion()
		this.#levelIndex = 0
		this.#applyLevel(0)
		this.#serpent = [{ x: 4, y: 5 }, { x: 3, y: 5 }, { x: 2, y: 5 }]
		this.#direction = Serpent.RIGHT
		this.#queuedDirection = null
		this.#fruits = []
		this.#score = 0
		this.#status = "ready"
		this.#fillFruits()
		this.#emit("state-change")
		return this.state
	}

	get state() {
		return {
			dimensions: { ...this.#dimensions },
			level: this.#levelIndex + 1,
			levelCount: Serpent.levels.length,
			speed: this.#speed,
			serpent: this.#serpent.map((point) => ({ ...point })),
			direction: this.#direction,
			fruits: this.#fruits.map((point) => ({ ...point })),
			score: this.#score,
			status: this.#status,
			targetLength: Serpent.levels[this.#levelIndex].targetLength,
		}
	}

	start() {
		if (this.#status === "lost" || this.#status === "won" || this.#status === "expanding") {
			return
		}

		this.#status = "running"
		this.#startLoop()
		this.#emit("state-change")
	}

	pause() {
		if (this.#status !== "running") {
			return
		}

		this.#status = "paused"
		this.#stopLoop()
		this.#emit("state-change")
	}

	reset() {
		this.init()
	}

	directionUp() {
		this.#queueDirection(Serpent.UP)
	}

	directionRight() {
		this.#queueDirection(Serpent.RIGHT)
	}

	directionDown() {
		this.#queueDirection(Serpent.DOWN)
	}

	directionLeft() {
		this.#queueDirection(Serpent.LEFT)
	}

	#applyLevel(index) {
		const level = Serpent.levels[index]
		this.#dimensions = { width: level.width, height: level.height }
		this.#speed = level.speed
	}

	#startLoop() {
		this.#stopLoop()
		this.#loop = setInterval(() => this.#tick(), this.#speed)
	}

	#stopLoop() {
		if (this.#loop) {
			clearInterval(this.#loop)
			this.#loop = null
		}
	}

	#stopExpansion() {
		if (this.#expansionLoop) {
			clearTimeout(this.#expansionLoop)
			this.#expansionLoop = null
		}
	}

	#tick() {
		if (this.#status !== "running") {
			return
		}

		if (this.#queuedDirection) {
			this.#direction = this.#queuedDirection
			this.#queuedDirection = null
		}

		const nextHead = this.#nextHead()
		const fruitIndex = this.#fruits.findIndex((fruit) => this.#samePoint(fruit, nextHead))
		const eating = fruitIndex !== -1

		if (this.#hitsWall(nextHead) || this.#hitsSelf(nextHead, eating)) {
			this.#lose()
			return
		}

		this.#serpent.unshift(nextHead)

		if (eating) {
			this.#fruits.splice(fruitIndex, 1)
			this.#score += 1
		} else {
			this.#serpent.pop()
		}

		if (this.#shouldWin()) {
			this.#win()
			return
		}

		if (eating && this.#shouldExpand()) {
			this.#expand()
			return
		}

		this.#fillFruits()
		this.#emit("tick")
	}

	#queueDirection(direction) {
		if (this.#status !== "running" && this.#status !== "ready" && this.#status !== "paused") {
			return
		}

		if (this.#queuedDirection || this.#isOpposite(this.#direction, direction)) {
			return
		}

		this.#queuedDirection = direction
		this.#emit("state-change")
	}

	#nextHead() {
		const head = this.#serpent[0]
		const offsets = {
			[Serpent.UP]: { x: 0, y: -1 },
			[Serpent.RIGHT]: { x: 1, y: 0 },
			[Serpent.DOWN]: { x: 0, y: 1 },
			[Serpent.LEFT]: { x: -1, y: 0 },
		}
		const offset = offsets[this.#direction]
		return { x: head.x + offset.x, y: head.y + offset.y }
	}

	#hitsWall(point) {
		return point.x < 0 || point.y < 0 || point.x >= this.#dimensions.width || point.y >= this.#dimensions.height
	}

	#hitsSelf(point, eating) {
		const body = eating ? this.#serpent : this.#serpent.slice(0, -1)
		return body.some((segment) => this.#samePoint(segment, point))
	}

	#shouldExpand() {
		const level = Serpent.levels[this.#levelIndex]
		return this.#serpent.length >= level.targetLength && this.#levelIndex < Serpent.levels.length - 1
	}

	#shouldWin() {
		const level = Serpent.levels[this.#levelIndex]
		return this.#levelIndex === Serpent.levels.length - 1 && this.#serpent.length >= level.targetLength
	}

	#expand() {
		this.#stopLoop()
		this.#status = "expanding"
		this.#levelIndex += 1
		const target = Serpent.levels[this.#levelIndex]
		this.#speed = target.speed
		this.#fruits = []
		this.#emit("level-change")

		const grow = () => {
			const widthDone = this.#dimensions.width >= target.width
			const heightDone = this.#dimensions.height >= target.height

			if (widthDone && heightDone) {
				this.#expansionLoop = null
				this.#status = "running"
				this.#fillFruits()
				this.#startLoop()
				this.#emit("level-ready")
				return
			}

			if (!widthDone) {
				this.#dimensions = { ...this.#dimensions, width: this.#dimensions.width + 1 }
			} else if (!heightDone) {
				this.#dimensions = { ...this.#dimensions, height: this.#dimensions.height + 1 }
			}

			this.#emit("grid-change")
			this.#expansionLoop = setTimeout(grow, 70)
		}

		grow()
	}

	#lose() {
		this.#status = "lost"
		this.#stopLoop()
		this.#emit("lose")
	}

	#win() {
		this.#status = "won"
		this.#stopLoop()
		this.#emit("win")
	}

	#fillFruits() {
		const needed = Serpent.levels[this.#levelIndex].fruit - this.#fruits.length
		for (let i = 0; i < needed; i += 1) {
			const fruit = this.#randomFruit()
			if (fruit) {
				this.#fruits.push(fruit)
			}
		}
	}

	#randomFruit() {
		const open = []
		for (let y = 0; y < this.#dimensions.height; y += 1) {
			for (let x = 0; x < this.#dimensions.width; x += 1) {
				const point = { x, y }
				if (!this.#occupies(point)) {
					open.push(point)
				}
			}
		}

		if (open.length === 0) {
			return null
		}

		return open[Math.floor(Math.random() * open.length)]
	}

	#occupies(point) {
		return this.#serpent.some((segment) => this.#samePoint(segment, point))
			|| this.#fruits.some((fruit) => this.#samePoint(fruit, point))
	}

	#samePoint(a, b) {
		return a.x === b.x && a.y === b.y
	}

	#isOpposite(a, b) {
		return (a === Serpent.UP && b === Serpent.DOWN)
			|| (a === Serpent.DOWN && b === Serpent.UP)
			|| (a === Serpent.LEFT && b === Serpent.RIGHT)
			|| (a === Serpent.RIGHT && b === Serpent.LEFT)
	}

	#emit(type) {
		this.dispatchEvent(new CustomEvent(type, { detail: this.state }))
		if (type !== "state-change") {
			this.dispatchEvent(new CustomEvent("state-change", { detail: this.state }))
		}
	}
}
