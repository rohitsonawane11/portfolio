// Uses the scene clock so buffering behaves identically for keyboard and touch.
export class JumpInput {
  private pressedUntil = -Infinity;
  private groundedAt = -Infinity;
  private consumed = false;
  private leftGround = false;

  press(time: number) {
    this.pressedUntil = time + 120;
  }
  clear() {
    this.pressedUntil = -Infinity;
    this.groundedAt = -Infinity;
    this.consumed = false;
    this.leftGround = false;
  }
  update(time: number, grounded: boolean) {
    if (!grounded) this.leftGround = true;
    if (grounded && (!this.consumed || this.leftGround)) {
      this.groundedAt = time;
      this.consumed = false;
      this.leftGround = false;
    }
    if (
      !this.consumed &&
      time <= this.pressedUntil &&
      time - this.groundedAt <= 100
    ) {
      this.consumed = true;
      this.leftGround = false;
      this.pressedUntil = -Infinity;
      return true;
    }
    return false;
  }
}
