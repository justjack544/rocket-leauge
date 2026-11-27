(() => {
  "use strict";

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");

  // Arena & pitch dimensions
  const WIDTH = 960;
  const HEIGHT = 600;
  const WALL_MARGIN = 24;
  const GOAL_DEPTH = 28;
  const GOAL_HEIGHT = 180;
  const GOAL_TOP = (HEIGHT - GOAL_HEIGHT) / 2;
  const GOAL_BOTTOM = GOAL_TOP + GOAL_HEIGHT;
  const PLAY_LEFT = WALL_MARGIN + GOAL_DEPTH;
  const PLAY_RIGHT = WIDTH - WALL_MARGIN - GOAL_DEPTH;
  const PLAY_TOP = WALL_MARGIN;
  const PLAY_BOTTOM = HEIGHT - WALL_MARGIN;

  // Palette
  const COLORS = {
    green: "#228b22",
    darkGreen: "#1c731c",
    white: "#ffffff",
    blue: "#3282ff",
    darkBlue: "#194ba0",
    orange: "#ff8c00",
    darkOrange: "#a55000",
    yellow: "#ffe600",
    black: "#141414",
    hudBg: "rgba(15, 23, 42, 0.85)",
  };

  // Focus handling for embedded environments
  canvas.focus();
  canvas.addEventListener("click", () => canvas.focus());

  // Input state
  const keys = {};
  window.addEventListener("keydown", (e) => {
    keys[e.code] = true;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
      e.preventDefault();
    }
    if (e.code === "KeyR") {
      resetMatch();
    }
  });

  window.addEventListener("keyup", (e) => {
    keys[e.code] = false;
  });

  // Cross-browser rounded rectangle helper
  function drawRoundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  class BoostPad {
    constructor(x, y, cooldown = 6.0, amount = 40.0) {
      this.x = x;
      this.y = y;
      this.radius = 14;
      this.cooldown = cooldown;
      this.amount = amount;
      this.timer = 0;
    }

    get active() {
      return this.timer <= 0;
    }

    reset() {
      this.timer = 0;
    }

    update(dt) {
      if (this.timer > 0) {
        this.timer = Math.max(0, this.timer - dt);
      }
    }

    draw() {
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
      if (this.active) {
        ctx.fillStyle = "#ffd700";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = COLORS.white;
        ctx.stroke();
      } else {
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#3c5a3c";
        ctx.stroke();
      }
    }
  }

  class Car {
    constructor(x, y, angle, color, trimColor, controls, name) {
      this.startX = x;
      this.startY = y;
      this.startAngle = angle;
      this.color = color;
      this.trimColor = trimColor;
      this.controls = controls;
      this.name = name;
      this.radius = 20;
      this.maxSpeed = 460;
      this.reset();
    }

    reset() {
      this.x = this.startX;
      this.y = this.startY;
      this.angle = this.startAngle;
      this.vx = 0;
      this.vy = 0;
      this.boost = 100;
      this.boosting = false;
    }

    collectBoost(amount) {
      this.boost = Math.min(100, this.boost + amount);
    }

    update(dt) {
      const speed = Math.hypot(this.vx, this.vy);
      const turnScale = speed > 10 ? Math.max(0.55, Math.min(1.0, speed / 120.0)) : 0.75;
      const turnSpeed = 230.0 * turnScale;

      if (keys[this.controls.left]) this.angle -= turnSpeed * dt;
      if (keys[this.controls.right]) this.angle += turnSpeed * dt;
      this.angle = (this.angle + 360) % 360;

      const rad = (this.angle * Math.PI) / 180;
      let accel = 0;
      if (keys[this.controls.up]) accel = 640;
      else if (keys[this.controls.down]) accel = -430;

      this.boosting = false;
      const boostPressed = this.controls.boost.some((k) => keys[k]);
      if (boostPressed && this.boost > 0) {
        accel = 1150;
        this.boost = Math.max(0, this.boost - 45 * dt);
        this.boosting = true;
      } else {
        this.boost = Math.min(100, this.boost + 10 * dt);
      }

      this.vx += Math.cos(rad) * accel * dt;
      this.vy += Math.sin(rad) * accel * dt;

      const damping = Math.pow(0.25, dt);
      this.vx *= damping;
      this.vy *= damping;

      const currentSpeed = Math.hypot(this.vx, this.vy);
      const cap = this.maxSpeed * (this.boosting ? 1.25 : 1.0);
      if (currentSpeed > cap) {
        const scale = cap / currentSpeed;
        this.vx *= scale;
        this.vy *= scale;
      }

      this.x += this.vx * dt;
      this.y += this.vy * dt;

      // Arena boundary collisions
      if (this.x - this.radius < PLAY_LEFT) {
        this.x = PLAY_LEFT + this.radius;
        this.vx = Math.abs(this.vx) * 0.4;
      } else if (this.x + this.radius > PLAY_RIGHT) {
        this.x = PLAY_RIGHT - this.radius;
        this.vx = -Math.abs(this.vx) * 0.4;
      }

      if (this.y - this.radius < PLAY_TOP) {
        this.y = PLAY_TOP + this.radius;
        this.vy = Math.abs(this.vy) * 0.4;
      } else if (this.y + this.radius > PLAY_BOTTOM) {
        this.y = PLAY_BOTTOM - this.radius;
        this.vy = -Math.abs(this.vy) * 0.4;
      }
    }

    draw() {
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate((this.angle * Math.PI) / 180);

      if (this.boosting) {
        ctx.beginPath();
        ctx.moveTo(-22, -7);
        ctx.lineTo(-22, 7);
        ctx.lineTo(-38, 0);
        ctx.closePath();
        ctx.fillStyle = COLORS.yellow;
        ctx.fill();
      }

      // Car body
      ctx.fillStyle = this.color;
      drawRoundRect(-22, -13, 44, 26, 6);
      ctx.fill();

      // Trim
      ctx.strokeStyle = this.trimColor;
      ctx.lineWidth = 2;
      drawRoundRect(-20, -11, 40, 22, 6);
      ctx.stroke();

      // Windshield
      ctx.fillStyle = COLORS.black;
      drawRoundRect(3, -9, 11, 18, 3);
      ctx.fill();

      ctx.restore();
    }
  }

  class Ball {
    constructor() {
      this.radius = 22;
      this.maxSpeed = 760;
      this.reset();
    }

    reset() {
      this.x = (PLAY_LEFT + PLAY_RIGHT) / 2;
      this.y = (PLAY_TOP + PLAY_BOTTOM) / 2;
      this.vx = 0;
      this.vy = 0;
    }

    update(dt) {
      this.x += this.vx * dt;
      this.y += this.vy * dt;

      const damping = Math.pow(0.65, dt);
      this.vx *= damping;
      this.vy *= damping;

      const speed = Math.hypot(this.vx, this.vy);
      if (speed > this.maxSpeed) {
        const scale = this.maxSpeed / speed;
        this.vx *= scale;
        this.vy *= scale;
      }

      if (this.y - this.radius < PLAY_TOP) {
        this.y = PLAY_TOP + this.radius;
        this.vy = Math.abs(this.vy) * 0.85;
      } else if (this.y + this.radius > PLAY_BOTTOM) {
        this.y = PLAY_BOTTOM - this.radius;
        this.vy = -Math.abs(this.vy) * 0.85;
      }

      const inGoalY =
        GOAL_TOP + this.radius * 0.4 < this.y && this.y < GOAL_BOTTOM - this.radius * 0.4;

      if (!inGoalY) {
        if (this.x - this.radius < PLAY_LEFT) {
          this.x = PLAY_LEFT + this.radius;
          this.vx = Math.abs(this.vx) * 0.85;
        } else if (this.x + this.radius > PLAY_RIGHT) {
          this.x = PLAY_RIGHT - this.radius;
          this.vx = -Math.abs(this.vx) * 0.85;
        }
      }
    }

    checkGoal() {
      if (GOAL_TOP < this.y && this.y < GOAL_BOTTOM) {
        if (this.x + this.radius < PLAY_LEFT) return "ORANGE";
        if (this.x - this.radius > PLAY_RIGHT) return "BLUE";
      }
      return null;
    }

    draw() {
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
      ctx.fillStyle = COLORS.white;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = COLORS.black;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(this.x, this.y, 7, 0, Math.PI * 2);
      ctx.fillStyle = COLORS.black;
      ctx.fill();
    }
  }

  // Physics helpers
  function resolveCarBall(car, ball) {
    const dx = ball.x - car.x;
    const dy = ball.y - car.y;
    const dist = Math.hypot(dx, dy);
    const minDist = car.radius + ball.radius;

    if (dist > 0 && dist < minDist) {
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = minDist - dist;

      car.x -= nx * overlap * 0.35;
      car.y -= ny * overlap * 0.35;
      ball.x += nx * overlap * 0.65;
      ball.y += ny * overlap * 0.65;

      const relVx = ball.vx - car.vx;
      const relVy = ball.vy - car.vy;
      const velAlongNormal = relVx * nx + relVy * ny;

      if (velAlongNormal < 0) {
        const restitution = 1.35;
        const impulse = -(1 + restitution) * velAlongNormal;
        ball.vx += impulse * nx + car.vx * 0.35;
        ball.vy += impulse * ny + car.vy * 0.35;
        car.vx -= impulse * nx * 0.25;
        car.vy -= impulse * ny * 0.25;
      }
    }
  }

  function resolveCarCar(c1, c2) {
    const dx = c2.x - c1.x;
    const dy = c2.y - c1.y;
    const dist = Math.hypot(dx, dy);
    const minDist = c1.radius + c2.radius;

    if (dist > 0 && dist < minDist) {
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = (minDist - dist) * 0.5;

      c1.x -= nx * overlap;
      c1.y -= ny * overlap;
      c2.x += nx * overlap;
      c2.y += ny * overlap;

      const relVx = c2.vx - c1.vx;
      const relVy = c2.vy - c1.vy;
      const velAlongNormal = relVx * nx + relVy * ny;

      if (velAlongNormal < 0) {
        const impulse = -(1 + 0.6) * velAlongNormal * 0.5;
        c1.vx -= impulse * nx;
        c1.vy -= impulse * ny;
        c2.vx += impulse * nx;
        c2.vy += impulse * ny;
      }
    }
  }

  // Game entities
  const blueCar = new Car(
    PLAY_LEFT + 140,
    HEIGHT / 2,
    0,
    COLORS.blue,
    COLORS.darkBlue,
    { up: "KeyW", down: "KeyS", left: "KeyA", right: "KeyD", boost: ["ShiftLeft"] },
    "BLUE"
  );

  const orangeCar = new Car(
    PLAY_RIGHT - 140,
    HEIGHT / 2,
    180,
